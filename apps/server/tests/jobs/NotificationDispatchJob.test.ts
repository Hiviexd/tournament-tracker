import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import NotificationDispatchJob from "../../jobs/NotificationDispatchJob";
import NotificationDispatchService from "../../services/NotificationDispatchService";
import DiscordSender from "../../services/notifications/DiscordSender";
import OsuSender from "../../services/notifications/OsuSender";
import DiscordUtils from "../../services/discord/DiscordUtils";
import Article from "../../models/articleModel";
import { INotificationJob } from "@tc/types/NotificationJob";
import { freezeTime } from "./jobTestUtils";

vi.mock("../../services/NotificationDispatchService", () => ({
    default: {
        requeueStaleProcessingJobs: vi.fn(),
        claimNextJobs: vi.fn(),
        markSent: vi.fn(),
        markFailed: vi.fn(),
        scheduleRetry: vi.fn(),
        shouldRetry: vi.fn(),
    },
}));
vi.mock("../../services/notifications/DiscordSender", () => ({ default: { send: vi.fn() } }));
vi.mock("../../services/notifications/OsuSender", () => ({ default: { send: vi.fn() } }));
vi.mock("../../services/discord/DiscordUtils", () => ({ default: { sendErrorWebhook: vi.fn() } }));
vi.mock("../../models/articleModel", () => ({ default: { findByIdAndUpdate: vi.fn() } }));

class TestableJob extends NotificationDispatchJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T12:00:00Z");

function notificationJob(overrides: Partial<INotificationJob> = {}): INotificationJob {
    // SAFETY: the dispatch job only reads these fields; the rest of the mongoose document is irrelevant here.
    return {
        id: "job-1",
        provider: "discord",
        kind: "webhook",
        payload: { location: "main", embeds: [] },
        attempts: 1,
        maxAttempts: 3,
        meta: undefined,
        ...overrides,
    } as INotificationJob;
}

function givenJobs(...jobs: INotificationJob[]) {
    vi.mocked(NotificationDispatchService.claimNextJobs).mockResolvedValue(jobs);
}

describe("NotificationDispatchJob", () => {
    let job: TestableJob;

    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
        delete process.env.NOTIFICATION_CLAIM_LIMIT;
        vi.spyOn(console, "log").mockImplementation(() => {});
        vi.mocked(NotificationDispatchService.requeueStaleProcessingJobs).mockResolvedValue(0);
        vi.mocked(NotificationDispatchService.shouldRetry).mockImplementation((result) => result.retryable === true);
        givenJobs();
        job = new TestableJob();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("reports when there is nothing to send", async () => {
        await job.run();
        expect(job.message).toBe("No pending notification jobs");
    });

    describe("claim limit", () => {
        it.each([
            [undefined, 1],
            ["5", 5],
            ["0", 1],
            ["-3", 1],
            ["abc", 1],
        ])("claims %s -> %i job(s) per tick", async (raw, expected) => {
            if (raw !== undefined) process.env.NOTIFICATION_CLAIM_LIMIT = raw;

            await job.run();

            expect(NotificationDispatchService.claimNextJobs).toHaveBeenCalledWith(expected, expect.any(String));
        });
    });

    describe("stale job sweep", () => {
        it("sweeps on the first tick, then at most once a minute", async () => {
            await job.run();
            await job.run();
            expect(NotificationDispatchService.requeueStaleProcessingJobs).toHaveBeenCalledTimes(1);
            expect(NotificationDispatchService.requeueStaleProcessingJobs).toHaveBeenCalledWith(5 * 60_000);

            vi.setSystemTime(new Date(NOW.getTime() + 60_000));
            await job.run();
            expect(NotificationDispatchService.requeueStaleProcessingJobs).toHaveBeenCalledTimes(2);
        });
    });

    describe("sending", () => {
        it("marks a delivered Discord notification as sent", async () => {
            const delivered = notificationJob();
            givenJobs(delivered);
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: true, retryable: false, statusCode: 204 });

            await job.run();

            expect(DiscordSender.send).toHaveBeenCalledWith(delivered);
            expect(OsuSender.send).not.toHaveBeenCalled();
            expect(NotificationDispatchService.markSent).toHaveBeenCalledWith("job-1", 204, delivered.payload);
            expect(Article.findByIdAndUpdate).not.toHaveBeenCalled();
            expect(job.message).toBe("Processed 1 notification job(s): sent=1, retried=0, failed=0");
        });

        it("routes osu! notifications to the osu! sender", async () => {
            givenJobs(notificationJob({ provider: "osu" }));
            vi.mocked(OsuSender.send).mockResolvedValue({ ok: true, retryable: false });

            await job.run();

            expect(OsuSender.send).toHaveBeenCalledTimes(1);
            expect(DiscordSender.send).not.toHaveBeenCalled();
        });

        it("stores the Discord message id on the article it announced", async () => {
            givenJobs(notificationJob({ meta: { articleId: "article-1" } }));
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: true, retryable: false, messageId: "msg-1" });

            await job.run();

            expect(Article.findByIdAndUpdate).toHaveBeenCalledWith("article-1", {
                $set: { discordMessageId: "msg-1" },
            });
        });

        it("does not touch the article when Discord returned no message id", async () => {
            givenJobs(notificationJob({ meta: { articleId: "article-1" } }));
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: true, retryable: false });

            await job.run();

            expect(Article.findByIdAndUpdate).not.toHaveBeenCalled();
        });

        it("still marks the job sent when storing the message id fails", async () => {
            givenJobs(notificationJob({ meta: { articleId: "article-1" } }));
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: true, retryable: false, messageId: "msg-1" });
            vi.mocked(Article.findByIdAndUpdate).mockRejectedValue(new Error("db down"));

            await job.run();

            expect(NotificationDispatchService.markSent).toHaveBeenCalledTimes(1);
        });
    });

    describe("failures", () => {
        it("schedules a retry for retryable failures with attempts left", async () => {
            const failing = notificationJob({ attempts: 2, maxAttempts: 3 });
            givenJobs(failing);
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: false, retryable: true, statusCode: 429 });

            await job.run();

            expect(NotificationDispatchService.scheduleRetry).toHaveBeenCalledWith(
                failing,
                "Provider request failed",
                429,
            );
            expect(NotificationDispatchService.markFailed).not.toHaveBeenCalled();
            expect(DiscordUtils.sendErrorWebhook).not.toHaveBeenCalled();
            expect(job.message).toBe("Processed 1 notification job(s): sent=0, retried=1, failed=0");
        });

        it("fails permanently once attempts are exhausted", async () => {
            givenJobs(notificationJob({ attempts: 3, maxAttempts: 3 }));
            vi.mocked(DiscordSender.send).mockResolvedValue({
                ok: false,
                retryable: true,
                statusCode: 500,
                error: "boom",
            });

            await job.run();

            expect(NotificationDispatchService.scheduleRetry).not.toHaveBeenCalled();
            expect(NotificationDispatchService.markFailed).toHaveBeenCalledWith("job-1", "boom", 500);
            expect(DiscordUtils.sendErrorWebhook).toHaveBeenCalledTimes(1);
            expect(job.message).toBe("Processed 1 notification job(s): sent=0, retried=0, failed=1");
        });

        it("fails permanently on non-retryable errors", async () => {
            givenJobs(notificationJob({ attempts: 1 }));
            vi.mocked(DiscordSender.send).mockResolvedValue({ ok: false, retryable: false, statusCode: 400 });

            await job.run();

            expect(NotificationDispatchService.markFailed).toHaveBeenCalledWith(
                "job-1",
                "Provider request failed",
                400,
            );
            const [, context, provider] = vi.mocked(DiscordUtils.sendErrorWebhook).mock.calls[0];
            expect(context).toEqual({ message: "Notification job failed: discord.webhook", embeds: [] });
            expect(provider).toBe("discord");
        });

        it("fails jobs for unknown providers without calling any sender", async () => {
            // SAFETY: simulates a stored job whose provider is no longer supported.
            givenJobs(notificationJob({ provider: "pigeon" as INotificationJob["provider"] }));

            await job.run();

            expect(DiscordSender.send).not.toHaveBeenCalled();
            expect(OsuSender.send).not.toHaveBeenCalled();
            expect(NotificationDispatchService.markFailed).toHaveBeenCalledWith(
                "job-1",
                'Unsupported provider "pigeon"',
                undefined,
            );
        });
    });

    it("counts a mixed batch", async () => {
        process.env.NOTIFICATION_CLAIM_LIMIT = "3";
        givenJobs(notificationJob({ id: "a" }), notificationJob({ id: "b" }), notificationJob({ id: "c" }));
        vi.mocked(DiscordSender.send)
            .mockResolvedValueOnce({ ok: true, retryable: false })
            .mockResolvedValueOnce({ ok: false, retryable: true })
            .mockResolvedValueOnce({ ok: false, retryable: false });

        await job.run();

        expect(job.message).toBe("Processed 3 notification job(s): sent=1, retried=1, failed=1");
    });

    describe("overlapping ticks", () => {
        it("skips a tick while the previous batch is still running", async () => {
            let release!: (jobs: INotificationJob[]) => void;
            vi.mocked(NotificationDispatchService.claimNextJobs).mockReturnValueOnce(
                new Promise((resolve) => {
                    release = resolve;
                }),
            );

            const first = job.run();
            await job.run();
            expect(NotificationDispatchService.claimNextJobs).toHaveBeenCalledTimes(1);

            release([]);
            await first;
            await job.run();
            expect(NotificationDispatchService.claimNextJobs).toHaveBeenCalledTimes(2);
        });

        it("recovers after a tick throws", async () => {
            vi.mocked(NotificationDispatchService.claimNextJobs).mockRejectedValueOnce(new Error("db down"));

            await expect(job.run()).rejects.toThrow("db down");
            await job.run();

            expect(NotificationDispatchService.claimNextJobs).toHaveBeenCalledTimes(2);
        });
    });
});
