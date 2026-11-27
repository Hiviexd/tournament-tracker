import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import ConcludableVotingsJob from "../../jobs/ConcludableVotingsJob";
import Voting from "../../models/votingModel";
import VotingService from "../../services/VotingService";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { freezeTime, returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/votingModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/VotingService", () => ({ default: { generateDiscordVotingResults: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends ConcludableVotingsJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T12:30:00Z");

function voting(title: string) {
    const concludedAt: Date | undefined = undefined;
    return {
        _id: new Types.ObjectId(),
        title,
        isActive: true,
        concludedAt,
        save: vi.fn(),
    };
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("ConcludableVotingsJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
        vi.mocked(VotingService.generateDiscordVotingResults).mockReturnValue([]);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("queries active votings that met their required votes and passed their duration", async () => {
        returnQuery(Voting.find, []);

        await run();

        expect(Voting.find).toHaveBeenCalledWith({
            isActive: true,
            $expr: {
                $and: [
                    { $gte: [{ $size: "$votes" }, "$requiredVotes"] },
                    {
                        $lt: [{ $add: ["$createdAt", { $multiply: ["$duration", 24 * 60 * 60 * 1000] }] }, NOW],
                    },
                ],
            },
        });
    });

    it("does nothing when no voting is concludable", async () => {
        returnQuery(Voting.find, []);

        const job = await run();

        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Automatically concluded 0 votings");
    });

    it("concludes each voting, announces its results and logs it", async () => {
        const first = voting("First");
        const second = voting("Second");
        returnQuery(Voting.find, [first, second]);
        vi.mocked(VotingService.generateDiscordVotingResults).mockReturnValue([
            { name: "Yes", value: "3", inline: true },
            { name: "No", value: "1", inline: true },
        ]);

        const job = await run();

        for (const concluded of [first, second]) {
            expect(concluded.isActive).toBe(false);
            expect(concluded.concludedAt).toEqual(NOW);
            expect(concluded.save).toHaveBeenCalledTimes(1);
        }

        const payloads = sentWebhooks();
        expect(payloads).toHaveLength(2);
        expect(payloads[0].embeds[0].color).toBe(DiscordUtils.webhookColors.darkYellow);
        expect(payloads[0].embeds[0].description).toBe(
            `[**First**](https://example.test/votes/${first._id}) vote has been automatically concluded!`,
        );
        expect(payloads[0].embeds[0].fields).toEqual([
            { name: "Yes", value: "3", inline: true },
            { name: "No", value: "1", inline: true },
        ]);

        expect(LogService.generateSystem).toHaveBeenCalledTimes(2);
        expect(LogService.generateSystem).toHaveBeenCalledWith(expect.stringContaining("First"), "voting");
        expect(job.message).toBe("Automatically concluded 2 votings");
    });

    it("saves the voting before announcing it", async () => {
        const concluded = voting("Ordered");
        returnQuery(Voting.find, [concluded]);

        await run();

        const { default: NotificationDispatchService } = await import("../../services/NotificationDispatchService");
        const saveOrder = concluded.save.mock.invocationCallOrder[0];
        const sendOrder = vi.mocked(NotificationDispatchService.enqueueDiscordWebhook).mock.invocationCallOrder[0];
        expect(saveOrder).toBeLessThan(sendOrder);
    });
});
