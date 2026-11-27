import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import VotingReminderJob from "../../jobs/VotingReminderJob";
import Voting from "../../models/votingModel";
import User from "../../models/userModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { createMockUser } from "../utils/users";
import { IUser } from "@tc/types/User";
import { HOUR_MS, embedField, freezeTime, returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/votingModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../models/userModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends VotingReminderJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T17:00:00Z");

function voter(username: string, overrides: Partial<IUser> = {}): IUser {
    return createMockUser({
        username,
        groups: ["tc"],
        isActiveVoter: true,
        discordId: `discord-${username}`,
        ...overrides,
    });
}

interface VotingOptions {
    deadlineOffsetMs: number;
    votedBy?: IUser[];
    abstainedBy?: IUser[];
    title?: string;
}

function voting(options: VotingOptions) {
    return {
        _id: new Types.ObjectId(),
        title: options.title ?? "Some vote",
        deadline: new Date(NOW.getTime() + options.deadlineOffsetMs),
        assignedGroups: ["tc"],
        requiredVotes: 3,
        votes: (options.votedBy ?? []).map((author) => ({ author })),
        abstainedUsers: options.abstainedBy,
    };
}

function given(votings: ReturnType<typeof voting>[], groupMembers: IUser[]) {
    returnQuery(Voting.find, votings);
    returnQuery(User.find, groupMembers);
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("VotingReminderJob", () => {
    const voted = voter("voted");
    const abstained = voter("abstained");
    const missing = voter("missing");
    const members = [voted, abstained, missing];

    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("looks up active voters of the voting's assigned groups", async () => {
        given([voting({ deadlineOffsetMs: 48 * HOUR_MS })], members);

        await run();

        expect(Voting.find).toHaveBeenCalledWith({ isActive: true });
        expect(User.find).toHaveBeenCalledWith({ groups: { $in: ["tc"] }, isActiveVoter: true });
    });

    it("does nothing without active votings", async () => {
        given([], members);

        const job = await run();

        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent reminders for 0 votings");
    });

    describe("more than 24 hours before the deadline", () => {
        it("posts a status update without pings and does not count it as a reminder", async () => {
            given([voting({ deadlineOffsetMs: 48 * HOUR_MS, votedBy: [voted], abstainedBy: [abstained] })], members);

            const job = await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.lightGreen);
            expect(payload.embeds[0].description).toContain("vote is still active!");
            expect(payload.users).toEqual([]);
            expect(embedField(payload, "Missing Voters")).toBe(`[**missing**](${missing.osuProfileUrl})`);
            expect(LogService.generateSystem).not.toHaveBeenCalled();
            expect(job.message).toBe("Sent reminders for 0 votings");
        });

        it("shows *None* when everyone voted or abstained", async () => {
            given(
                [voting({ deadlineOffsetMs: 48 * HOUR_MS, votedBy: [voted, missing], abstainedBy: [abstained] })],
                members,
            );
            await run();
            expect(embedField(sentWebhooks()[0], "Missing Voters")).toBe("*None*");
        });
    });

    describe("within 24 hours of the deadline", () => {
        it.each([
            [24 * HOUR_MS, "24 hours"],
            [5 * HOUR_MS, "5 hours"],
            [1 * HOUR_MS, "1 hour"],
            [30 * 60 * 1000, "30 minutes"],
        ])("warns that the vote is due (%i ms left) without pinging", async (offset, dueText) => {
            given([voting({ deadlineOffsetMs: offset })], members);

            await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.lightRed);
            expect(payload.embeds[0].description).toContain(`vote is due in ${dueText}!`);
            expect(payload.users).toEqual([]);
        });

        it("counts as a reminder", async () => {
            given([voting({ deadlineOffsetMs: 5 * HOUR_MS, title: "Due soon" })], members);

            const job = await run();

            expect(LogService.generateSystem).toHaveBeenCalledWith(expect.stringContaining("Due soon"), "voting");
            expect(job.message).toBe("Sent reminders for 1 votings");
        });

        it("shows None when nobody is missing", async () => {
            given([voting({ deadlineOffsetMs: 5 * HOUR_MS, votedBy: members })], members);
            await run();
            expect(embedField(sentWebhooks()[0], "Missing Voters")).toBe("None");
        });
    });

    describe("past the deadline", () => {
        it.each([
            [-5 * HOUR_MS, "5 hours"],
            [-23 * HOUR_MS, "23 hours"],
            [-24 * HOUR_MS, "1 day"],
            [-60 * HOUR_MS, "2 days"],
        ])("reports it overdue (%i ms) and pings missing voters", async (offset, overdueText) => {
            given([voting({ deadlineOffsetMs: offset, votedBy: [voted], abstainedBy: [abstained] })], members);

            await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.red);
            expect(payload.embeds[0].description).toContain(`vote is overdue by ${overdueText}!`);
            expect(payload.users).toEqual(["discord-missing"]);
            expect(payload.message).toBe("Overdue Vote");
        });

        it("falls back to the username for voters without a Discord ID", async () => {
            const noDiscord = voter("nodiscord", { discordId: undefined });
            given([voting({ deadlineOffsetMs: -5 * HOUR_MS })], [noDiscord]);
            await run();
            expect(sentWebhooks()[0].users).toEqual(["nodiscord"]);
        });
    });

    it("handles several votings and logs only the reminded ones", async () => {
        given(
            [
                voting({ deadlineOffsetMs: 48 * HOUR_MS, title: "Plenty of time" }),
                voting({ deadlineOffsetMs: 5 * HOUR_MS, title: "Due soon" }),
                voting({ deadlineOffsetMs: -5 * HOUR_MS, title: "Overdue" }),
            ],
            members,
        );

        const job = await run();

        expect(sentWebhooks()).toHaveLength(3);
        const [action] = vi.mocked(LogService.generateSystem).mock.calls[0];
        expect(action).toContain("Due soon");
        expect(action).toContain("Overdue");
        expect(action).not.toContain("Plenty of time");
        expect(job.message).toBe("Sent reminders for 2 votings");
    });
});
