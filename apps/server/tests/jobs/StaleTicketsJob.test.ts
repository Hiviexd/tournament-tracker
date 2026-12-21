import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import StaleTicketsJob from "../../jobs/StaleTicketsJob";
import Ticket from "../../models/ticketModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { DAY_MS, daysBefore, embedField, freezeTime, returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/ticketModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends StaleTicketsJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T18:00:00Z");

interface Author {
    username: string;
    discordId?: string;
    isCommittee: boolean;
}

const hostAuthor: Author = { username: "host", isCommittee: false };
const committeeA: Author = { username: "committeeA", discordId: "discord-A", isCommittee: true };
const committeeB: Author = { username: "committeeB", isCommittee: true };

function msg(author: Author, isNote = false) {
    return { author, isCommittee: author.isCommittee, isNote };
}

interface TicketOptions {
    days: number;
    messages?: ReturnType<typeof msg>[];
    snoozedUntil?: Date;
    threadId?: string;
    type?: "report" | "ticket";
    title?: string;
}

function ticket(options: TicketOptions) {
    return {
        _id: new Types.ObjectId(),
        title: options.title ?? "Help",
        type: options.type ?? "ticket",
        lastResponseAt: daysBefore(NOW, options.days),
        messages: options.messages ?? [msg(hostAuthor)],
        author: { username: "host", osuProfileUrl: "https://osu.ppy.sh/users/1" },
        snoozedUntil: options.snoozedUntil,
        threadId: options.threadId,
        save: vi.fn(),
    };
}

function given(...tickets: ReturnType<typeof ticket>[]) {
    returnQuery(Ticket.find, tickets);
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("StaleTicketsJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("only looks at active tickets", async () => {
        given();

        const job = await run();

        expect(Ticket.find).toHaveBeenCalledWith({ isActive: true });
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent reminders for 0 stale tickets");
    });

    it.each([0, 6])("ignores tickets answered %i days ago", async (days) => {
        given(ticket({ days }));
        await run();
        expect(sentWebhooks()).toHaveLength(0);
    });

    it("ignores tickets whose last message is from the committee", async () => {
        given(ticket({ days: 12, messages: [msg(hostAuthor), msg(committeeA)] }));
        await run();
        expect(sentWebhooks()).toHaveLength(0);
    });

    it("ignores committee notes when finding the last message", async () => {
        given(ticket({ days: 12, messages: [msg(hostAuthor), msg(committeeA, true)] }));
        await run();
        expect(sentWebhooks()).toHaveLength(1);
    });

    it("treats a deleted committee reply as absent", async () => {
        given(
            ticket({
                days: 12,
                messages: [msg(hostAuthor), { ...msg(committeeA), deletedAt: new Date() }],
            }),
        );
        await run();
        expect(sentWebhooks()).toHaveLength(1);
    });

    describe("7 to 9 days without a response", () => {
        it.each([7, 9])("posts a reminder without pings at day %i", async (days) => {
            given(ticket({ days, messages: [msg(committeeA), msg(hostAuthor)] }));

            await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.orange);
            expect(payload.embeds[0].description).toContain(`no response for ${days} days!`);
            expect(payload.users).toEqual([]);
            expect(payload.message).toBe("");
            expect(embedField(payload, "Author")).toBe("host");
        });
    });

    describe("10+ days without a response", () => {
        it("pings every committee member who wrote in the ticket, once each", async () => {
            given(
                ticket({
                    days: 10,
                    messages: [msg(committeeA), msg(committeeB, true), msg(committeeA), msg(hostAuthor)],
                }),
            );

            await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.red);
            expect(payload.users).toEqual(["discord-A", "committeeB"]);
            expect(payload.message).toBe("Stale Ticket");
            expect(embedField(payload, "Author")).toBe("[**host**](https://osu.ppy.sh/users/1)");
        });

        it("sends with no pings when no committee member has written yet", async () => {
            given(ticket({ days: 30 }));
            await run();
            expect(sentWebhooks()[0].users).toEqual([]);
        });
    });

    it.each([
        ["report", "Report"],
        ["ticket", "Ticket"],
    ] as const)("labels a %s as %s", async (type, label) => {
        given(ticket({ days: 7, type }));
        await run();
        expect(embedField(sentWebhooks()[0], "Type")).toBe(label);
    });

    it.each([
        ["thread-1", "thread-1"],
        ["", undefined],
        [undefined, undefined],
    ])("uses thread %s when given", async (threadId, expected) => {
        given(ticket({ days: 7, threadId }), ticket({ days: 11, threadId }));
        await run();
        expect(sentWebhooks().map((payload) => payload.threadId)).toEqual([expected, expected]);
    });

    describe("snoozing", () => {
        it("skips snoozed tickets without touching them", async () => {
            const snoozed = ticket({ days: 30, snoozedUntil: new Date(NOW.getTime() + DAY_MS) });
            given(snoozed);

            await run();

            expect(sentWebhooks()).toHaveLength(0);
            expect(snoozed.snoozedUntil).toBeDefined();
            expect(snoozed.save).not.toHaveBeenCalled();
        });

        it("clears an expired snooze and reminds as usual", async () => {
            const expired = ticket({ days: 30, snoozedUntil: daysBefore(NOW, 1) });
            given(expired);

            await run();

            expect(expired.snoozedUntil).toBeUndefined();
            expect(expired.save).toHaveBeenCalledTimes(1);
            expect(sentWebhooks()).toHaveLength(1);
        });

        it("clears an expired snooze even when the ticket is not stale", async () => {
            const expired = ticket({ days: 2, snoozedUntil: daysBefore(NOW, 1) });
            given(expired);

            await run();

            expect(expired.snoozedUntil).toBeUndefined();
            expect(expired.save).toHaveBeenCalledTimes(1);
            expect(sentWebhooks()).toHaveLength(0);
        });
    });

    it("logs and counts every reminded ticket", async () => {
        given(
            ticket({ days: 7, title: "Soft" }),
            ticket({ days: 12, title: "Loud" }),
            ticket({ days: 2, title: "Fresh" }),
        );

        const job = await run();

        expect(LogService.generateSystem).toHaveBeenCalledTimes(1);
        const [action, category] = vi.mocked(LogService.generateSystem).mock.calls[0];
        expect(category).toBe("ticket");
        expect(action).toContain("Soft");
        expect(action).toContain("Loud");
        expect(action).not.toContain("Fresh");
        expect(job.message).toBe("Sent reminders for 2 stale tickets");
    });
});
