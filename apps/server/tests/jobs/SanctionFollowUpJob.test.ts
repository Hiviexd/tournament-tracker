import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import SanctionFollowUpJob from "../../jobs/SanctionFollowUpJob";
import Voting from "../../models/votingModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { daysBefore, embedField, freezeTime, returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/votingModel", () => ({ default: { find: vi.fn(), updateOne: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends SanctionFollowUpJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-28T12:15:00Z");
const PINGED_USERS = ["341321481390784512", "140893290647126017", "181817053596876800"];

function voting(title = "Ban X", targetUsers: { username: string; osuProfileUrl: string }[] = []) {
    return {
        _id: new Types.ObjectId(),
        title,
        sanctionAppliedAt: daysBefore(NOW, 3),
        targetUsers,
    };
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("SanctionFollowUpJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("looks for sanctions applied 3 to 7 days ago that were not followed up yet", async () => {
        returnQuery(Voting.find, []);

        const job = await run();

        expect(Voting.find).toHaveBeenCalledWith({
            isSanctionVote: true,
            sanctionAppliedAt: { $lte: daysBefore(NOW, 3), $gte: daysBefore(NOW, 7) },
            sanctionFollowUpSentAt: { $exists: false },
        });
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent follow-up pings for 0 applied sanctions");
    });

    it("pings the sanction handlers and marks the vote as followed up", async () => {
        const applied = voting("Ban X", [{ username: "x", osuProfileUrl: "https://osu.ppy.sh/users/x" }]);
        returnQuery(Voting.find, [applied]);

        const job = await run();

        const [payload] = sentWebhooks();
        expect(payload.users).toEqual(PINGED_USERS);
        expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.orange);
        expect(payload.embeds[0].description).toBe(
            `[**Ban X**](https://example.test/votes/${applied._id}) sanction was applied at least 3 days ago. See if it needs a follow-up (appeal, ban, etc.)`,
        );
        expect(embedField(payload, "Target User")).toBe("[**x**](https://osu.ppy.sh/users/x)");
        expect(embedField(payload, "Applied")).toContain("<t:");
        expect(Voting.updateOne).toHaveBeenCalledWith(
            { _id: applied._id },
            { $set: { sanctionFollowUpSentAt: NOW } },
        );
        expect(LogService.generateSystem).toHaveBeenCalledWith(expect.stringContaining("Ban X"), "voting");
        expect(job.message).toBe("Sent follow-up pings for 1 applied sanctions");
    });

    it("sends one ping per vote", async () => {
        returnQuery(Voting.find, [voting("A"), voting("B")]);

        await run();

        expect(sentWebhooks()).toHaveLength(2);
        expect(Voting.updateOne).toHaveBeenCalledTimes(2);
    });
});
