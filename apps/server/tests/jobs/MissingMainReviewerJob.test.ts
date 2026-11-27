import { describe, it, expect, beforeEach, vi } from "vitest";
import { Types } from "mongoose";
import MissingMainReviewerJob from "../../jobs/MissingMainReviewerJob";
import Tournament from "../../models/tournamentModel";
import LogService from "../../services/LogService";
import { returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/tournamentModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends MissingMainReviewerJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

function contest(name: string, threadId?: string) {
    return { _id: new Types.ObjectId(), name, type: "contest", threadId };
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("MissingMainReviewerJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("only targets active contests that have reviewers but no main reviewer", async () => {
        returnQuery(Tournament.find, []);

        await run();

        expect(Tournament.find).toHaveBeenCalledWith({
            type: "contest",
            isActive: true,
            mainReviewer: null,
            "assignedReviewers.0": { $exists: true },
        });
    });

    it("does nothing when every contest has a main reviewer", async () => {
        returnQuery(Tournament.find, []);

        const job = await run();

        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent missing main reviewer reminders for 0 contests");
    });

    it("pings the contest committee role in each contest's thread", async () => {
        const withThread = contest("Contest A", "thread-a");
        const withoutThread = contest("Contest B");
        returnQuery(Tournament.find, [withThread, withoutThread]);

        const job = await run();

        const payloads = sentWebhooks();
        expect(payloads).toHaveLength(2);
        for (const payload of payloads) {
            expect(payload.roles).toEqual(["contest"]);
            expect(payload.users).toEqual([]);
            expect(payload.message).toBe("Main Reviewer Needed");
        }
        expect(payloads.map((payload) => payload.threadId)).toEqual(["thread-a", undefined]);
        expect(payloads[0].embeds[0].description).toContain(
            `[**Contest A**](https://example.test/tournaments/${withThread._id})`,
        );
        expect(payloads[0].embeds[0].description).toContain("still has no main reviewer");
        expect(job.message).toBe("Sent missing main reviewer reminders for 2 contests");
    });

    it("logs the reminded contests", async () => {
        returnQuery(Tournament.find, [contest("Contest A"), contest("Contest B")]);

        await run();

        expect(LogService.generateSystem).toHaveBeenCalledTimes(1);
        const [action, category] = vi.mocked(LogService.generateSystem).mock.calls[0];
        expect(category).toBe("tournament");
        expect(action).toContain("Contest A");
        expect(action).toContain("Contest B");
    });
});
