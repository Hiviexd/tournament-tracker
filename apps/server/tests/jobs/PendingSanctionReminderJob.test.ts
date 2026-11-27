import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import PendingSanctionReminderJob from "../../jobs/PendingSanctionReminderJob";
import Voting from "../../models/votingModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { getSanctionApplyState } from "@tc/utils/server";
import { daysBefore, embedField, freezeTime, returnQuery, sentWebhooks, HOUR_MS } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("@tc/utils/server", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tc/utils/server")>();
    return { ...actual, getSanctionApplyState: vi.fn() };
});
vi.mock("../../models/votingModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends PendingSanctionReminderJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T17:05:00Z");

type ApplyState = ReturnType<typeof getSanctionApplyState>;

function applyState(overrides: Partial<ApplyState> = {}): ApplyState {
    return {
        showButton: true,
        disabled: false,
        isWarning: false,
        isContest: false,
        isNoAction: false,
        isFirstPlaceTie: false,
        ...overrides,
    };
}

interface VotingOptions {
    title?: string;
    concludedAt?: Date;
    deadline?: Date;
    targetUsers?: { username: string; osuProfileUrl: string }[];
}

function voting(options: VotingOptions = {}) {
    return {
        _id: new Types.ObjectId(),
        title: options.title ?? "Sanction vote",
        concludedAt: options.concludedAt,
        deadline: options.deadline ?? daysBefore(NOW, 10),
        targetUsers: options.targetUsers ?? [],
    };
}

function target(username: string) {
    return { username, osuProfileUrl: `https://osu.ppy.sh/users/${username}` };
}

function given(...votings: ReturnType<typeof voting>[]) {
    returnQuery(Voting.find, votings);
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("PendingSanctionReminderJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
        vi.mocked(getSanctionApplyState).mockReturnValue(applyState({ phrase: "1 month ban" }));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("looks for concluded sanction votes whose sanction was never applied", async () => {
        given();

        const job = await run();

        expect(Voting.find).toHaveBeenCalledWith({
            isSanctionVote: true,
            isActive: false,
            sanctionAppliedAt: { $exists: false },
        });
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent reminders for 0 pending sanctions");
    });

    it.each([
        ["no apply button", applyState({ showButton: false })],
        ["a disabled apply button", applyState({ disabled: true })],
    ])("skips votes with %s", async (_label, state) => {
        vi.mocked(getSanctionApplyState).mockReturnValue(state);
        given(voting());

        await run();

        expect(sentWebhooks()).toHaveLength(0);
    });

    it("reminds about an applicable sanction", async () => {
        const pending = voting({ title: "Ban X", concludedAt: daysBefore(NOW, 3), targetUsers: [target("x")] });
        given(pending);

        const job = await run();

        const [payload] = sentWebhooks();
        expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.red);
        expect(payload.embeds[0].description).toBe(
            `[**Ban X**](https://example.test/votes/${pending._id}) sanction vote concluded 3 days ago but the sanction has not been applied!`,
        );
        expect(embedField(payload, "Target User")).toBe("[**x**](https://osu.ppy.sh/users/x)");
        expect(embedField(payload, "Outcome")).toBe("1 month ban");
        expect(embedField(payload, "Concluded")).toContain("<t:");
        expect(payload.users).toEqual([]);
        expect(LogService.generateSystem).toHaveBeenCalledWith(expect.stringContaining("Ban X"), "voting");
        expect(job.message).toBe("Sent reminders for 1 pending sanctions");
    });

    describe("conclusion date", () => {
        it("says today when concluded less than a day ago", async () => {
            given(voting({ concludedAt: new Date(NOW.getTime() - 5 * HOUR_MS) }));
            await run();
            expect(sentWebhooks()[0].embeds[0].description).toContain("concluded today");
        });

        it("clamps a conclusion date in the future to today", async () => {
            given(voting({ concludedAt: new Date(NOW.getTime() + 5 * HOUR_MS) }));
            await run();
            expect(sentWebhooks()[0].embeds[0].description).toContain("concluded today");
        });

        it("uses the deadline when the conclusion date is missing", async () => {
            given(voting({ deadline: daysBefore(NOW, 1) }));
            await run();
            expect(sentWebhooks()[0].embeds[0].description).toContain("concluded 1 day ago");
        });
    });

    describe("embed fields", () => {
        it("pluralises the target field for several users", async () => {
            given(voting({ targetUsers: [target("x"), target("y")] }));
            await run();
            const payload = sentWebhooks()[0];
            expect(embedField(payload, "Target User")).toBeUndefined();
            expect(embedField(payload, "Target Users")).toContain("**y**");
        });

        it("omits the target field without target users", async () => {
            given(voting());
            await run();
            const payload = sentWebhooks()[0];
            expect(embedField(payload, "Target User")).toBeUndefined();
            expect(embedField(payload, "Target Users")).toBeUndefined();
        });

        it("falls back to the winning option when there is no phrase", async () => {
            vi.mocked(getSanctionApplyState).mockReturnValue(applyState({ winnerOption: "Warning" }));
            given(voting());
            await run();
            expect(embedField(sentWebhooks()[0], "Outcome")).toBe("Warning");
        });

        it("omits the outcome when neither phrase nor winner is known", async () => {
            vi.mocked(getSanctionApplyState).mockReturnValue(applyState());
            given(voting());
            await run();
            expect(embedField(sentWebhooks()[0], "Outcome")).toBeUndefined();
        });
    });

    it("only logs and counts the votes it reminded about", async () => {
        const skipped = voting({ title: "Skipped" });
        const reminded = voting({ title: "Reminded" });
        // votings are checked in query order: skipped first, then reminded
        vi.mocked(getSanctionApplyState)
            .mockReturnValueOnce(applyState({ showButton: false }))
            .mockReturnValueOnce(applyState());
        given(skipped, reminded);

        const job = await run();

        expect(sentWebhooks()).toHaveLength(1);
        const [action] = vi.mocked(LogService.generateSystem).mock.calls[0];
        expect(action).toContain("Reminded");
        expect(action).not.toContain("Skipped");
        expect(job.message).toBe("Sent reminders for 1 pending sanctions");
    });
});
