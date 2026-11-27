import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import BaseJob from "../../jobs/BaseJob";

class ExampleJob extends BaseJob {
    name = "Example";
    schedule = "0 12 * * *";
    public execute = vi.fn((): Promise<void> => {
        this.setSuccessMessage("did the thing");
        return Promise.resolve();
    });
    public get isScheduled() {
        return this.job?.isActive ?? false;
    }
}

describe("BaseJob", () => {
    let log: ReturnType<typeof vi.spyOn>;
    let error: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        log = vi.spyOn(console, "log").mockImplementation(() => {});
        error = vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("runNow", () => {
        it("runs the job and logs its success message", async () => {
            const job = new ExampleJob();

            await job.runNow();

            expect(job.execute).toHaveBeenCalledTimes(1);
            expect(log.mock.calls.flat().join("\n")).toContain("did the thing");
            expect(error).not.toHaveBeenCalled();
        });

        it("falls back to a generic message when the job sets none", async () => {
            const job = new ExampleJob();
            job.execute.mockResolvedValue(undefined);

            await job.runNow();

            expect(log.mock.calls.flat().join("\n")).toContain('Job "Example" completed successfully');
        });

        it("reports a failing job instead of throwing", async () => {
            const job = new ExampleJob();
            job.execute.mockRejectedValue(new Error("boom"));

            await expect(job.runNow()).resolves.toBeUndefined();

            expect(error.mock.calls.flat().join("\n")).toContain('Job "Example" failed');
        });
    });

    describe("scheduling", () => {
        it("starts and stops the cron schedule", () => {
            const job = new ExampleJob();

            job.start();
            expect(job.isScheduled).toBe(true);

            job.stop();
            expect(job.isScheduled).toBe(false);
        });

        it("reports an invalid schedule without throwing", () => {
            const job = new ExampleJob();
            job.schedule = "not a cron";

            expect(() => job.start()).not.toThrow();

            expect(job.isScheduled).toBe(false);
            expect(error.mock.calls.flat().join("\n")).toContain('Invalid schedule "not a cron"');
        });

        it("ignores stop before start", () => {
            expect(() => new ExampleJob().stop()).not.toThrow();
        });
    });
});
