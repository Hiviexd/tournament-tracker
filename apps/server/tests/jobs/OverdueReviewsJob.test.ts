import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import OverdueReviewsJob from "../../jobs/OverdueReviewsJob";
import Tournament from "../../models/tournamentModel";
import User from "../../models/userModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { createMockUser } from "../utils/users";
import { IUser, UserGroup } from "@tc/types/User";
import { TournamentType } from "@tc/types/Tournament";
import { daysBefore, embedField, freezeTime, returnQuery, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/tournamentModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../models/userModel", () => ({ default: { aggregate: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends OverdueReviewsJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const NOW = new Date("2026-11-27T16:00:00Z");

function reviewer(username: string, group: UserGroup, overrides: Partial<IUser> = {}): IUser {
    return createMockUser({
        username,
        groups: [group],
        isActiveReviewer: true,
        discordId: `discord-${username}`,
        ...overrides,
    });
}

interface FixtureOptions {
    type?: TournamentType;
    days?: number;
    assigned?: IUser[];
    reviewedBy?: IUser[];
    mainReviewer?: IUser | null;
    threadId?: string;
    withoutStartDate?: boolean;
}

function fixture(options: FixtureOptions = {}) {
    const days = options.days ?? 7;
    return {
        _id: new Types.ObjectId(),
        name: `${options.type ?? "contest"} ${days}d`,
        type: options.type ?? "contest",
        startedReviewAt: options.withoutStartDate ? undefined : daysBefore(NOW, days),
        assignedReviewers: options.assigned ?? [],
        reviews: (options.reviewedBy ?? []).map((author) => ({ author })),
        mainReviewer: options.mainReviewer ?? null,
        threadId: options.threadId,
    };
}

function givenTournaments(...tournaments: ReturnType<typeof fixture>[]) {
    returnQuery(Tournament.find, tournaments);
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("OverdueReviewsJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        freezeTime(NOW);
        vi.mocked(User.aggregate).mockResolvedValue([]);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("only looks at active tournaments under review", async () => {
        givenTournaments();

        const job = await run();

        expect(Tournament.find).toHaveBeenCalledWith({
            isActive: true,
            status: "reviewOngoing",
            startedReviewAt: { $exists: true },
        });
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent reminders for 0 overdue reviews");
    });

    describe("reminder schedule", () => {
        const a = reviewer("a", "cc");

        it.each([0, 6])("does nothing %i days into the review", async (days) => {
            givenTournaments(fixture({ days, assigned: [a] }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });

        it.each([8, 9, 10, 11, 13, 14, 16])("skips day %i (not a reminder day)", async (days) => {
            givenTournaments(fixture({ days, assigned: [a] }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });

        it.each([
            [7, "lightOrange"],
            [12, "lightRed"],
            [15, "red"],
            [17, "red"],
            [18, "darkRed"],
            [25, "darkRed"],
        ] as const)("sends on day %i with the %s color", async (days, color) => {
            givenTournaments(fixture({ days, assigned: [a] }));
            await run();

            const [payload] = sentWebhooks();
            expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors[color]);
            expect(payload.embeds[0].description).toContain(`ongoing for ${days} days`);
        });

        it("skips tournaments without a review start date", async () => {
            givenTournaments(fixture({ assigned: [a], withoutStartDate: true }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });
    });

    describe("who gets pinged", () => {
        it("skips tournaments with no assigned reviewers", async () => {
            givenTournaments(fixture({ assigned: [] }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });

        it("pings only active missing reviewers and lists inactive ones as such", async () => {
            const active = reviewer("active", "cc");
            const inactive = reviewer("inactive", "cc", { isActiveReviewer: false });
            const done = reviewer("done", "cc");
            givenTournaments(fixture({ assigned: [active, inactive, done], reviewedBy: [done] }));

            await run();

            const [payload] = sentWebhooks();
            expect(payload.users).toEqual(["discord-active"]);
            const missing = embedField(payload, "Missing Reviews");
            expect(missing).toContain("**active**");
            expect(missing).toContain("**inactive**](https://osu.ppy.sh/users/");
            expect(missing).toContain("*(inactive)*");
            expect(missing).not.toContain("**done**");
        });

        it("falls back to the username when a reviewer has no Discord ID", async () => {
            const noDiscord = reviewer("nodiscord", "cc", { discordId: undefined });
            givenTournaments(fixture({ assigned: [noDiscord] }));
            await run();
            expect(sentWebhooks()[0].users).toEqual(["nodiscord"]);
        });

        it("skips when every missing reviewer is inactive", async () => {
            const main = reviewer("main", "cc");
            const inactive = reviewer("inactive", "cc", { isActiveReviewer: false });
            givenTournaments(fixture({ assigned: [main, inactive], reviewedBy: [main], mainReviewer: main }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });

        it("skips when every missing reviewer left the committee", async () => {
            const left = reviewer("left", "alm");
            givenTournaments(fixture({ type: "tournament", assigned: [left] }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });

        it("posts in the tournament thread when there is one", async () => {
            const a = reviewer("a", "cc");
            givenTournaments(fixture({ assigned: [a], threadId: "thread-1" }), fixture({ assigned: [a] }));
            await run();
            expect(sentWebhooks().map((payload) => payload.threadId)).toEqual(["thread-1", undefined]);
        });
    });

    describe("tournaments", () => {
        it("adds a random active TC member who is not assigned for visibility", async () => {
            const a = reviewer("a", "tc");
            const b = reviewer("b", "tc");
            const third = reviewer("third", "tc");
            vi.mocked(User.aggregate).mockResolvedValue([third]);
            givenTournaments(fixture({ type: "tournament", assigned: [a, b] }));

            await run();

            expect(User.aggregate).toHaveBeenCalledWith([
                { $match: { groups: "tc", isActiveReviewer: true, _id: { $nin: [a._id, b._id] } } },
                { $sample: { size: 1 } },
            ]);
            const [payload] = sentWebhooks();
            expect(payload.users).toEqual(["discord-a", "discord-b", "discord-third"]);
            expect(embedField(payload, "Note")).toContain("discord-third");
            expect(payload.message).toBe("Overdue Tournament Review");
        });

        it("never picks removed reviewers, hosts or winners as the random member", async () => {
            const a = reviewer("a", "tc");
            const [removed, host, winner] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
            const tournament = {
                ...fixture({ type: "tournament", assigned: [a] }),
                reviewHistory: [
                    { user: removed, action: "initial" },
                    { user: removed, action: "remove" },
                ],
                hosts: [host],
                winners: [winner],
            };
            givenTournaments(tournament);

            await run();

            expect(User.aggregate).toHaveBeenCalledWith([
                {
                    $match: {
                        groups: "tc",
                        isActiveReviewer: true,
                        _id: { $nin: [a._id, removed, removed, host, winner] },
                    },
                },
                { $sample: { size: 1 } },
            ]);
        });

        it("sends without a third user when nobody else is available", async () => {
            givenTournaments(fixture({ type: "tournament", assigned: [reviewer("a", "tc")] }));
            await run();
            const [payload] = sentWebhooks();
            expect(payload.users).toEqual(["discord-a"]);
            expect(embedField(payload, "Note")).toBeUndefined();
        });

        it("has no main reviewer field", async () => {
            givenTournaments(fixture({ type: "tournament", assigned: [reviewer("a", "tc")] }));
            await run();
            expect(embedField(sentWebhooks()[0], "Main Reviewer")).toBeUndefined();
        });

        it("stays quiet once every review is in, even with a main reviewer set", async () => {
            // tournaments never get the conclude reminder, whatever data a main reviewer field holds
            const a = reviewer("a", "tc");
            givenTournaments(fixture({ type: "tournament", assigned: [a], reviewedBy: [a], mainReviewer: a }));
            await run();
            expect(sentWebhooks()).toHaveLength(0);
        });
    });

    describe("contests", () => {
        it("never pings a random extra committee member", async () => {
            givenTournaments(fixture({ assigned: [reviewer("a", "cc")] }));
            await run();
            expect(User.aggregate).not.toHaveBeenCalled();
        });

        it("always pings the main reviewer, even after they reviewed", async () => {
            const main = reviewer("main", "cc");
            const other = reviewer("other", "cc");
            givenTournaments(fixture({ assigned: [main, other], reviewedBy: [main], mainReviewer: main }));

            await run();

            const [payload] = sentWebhooks();
            expect(payload.users).toEqual(["discord-other", "discord-main"]);
            expect(embedField(payload, "Missing Reviews")).not.toContain("**main**");
            expect(embedField(payload, "Main Reviewer")).toContain("**main**");
        });

        it("pings the main reviewer once when they are also missing", async () => {
            const main = reviewer("main", "cc");
            givenTournaments(fixture({ assigned: [main], mainReviewer: main }));
            await run();
            expect(sentWebhooks()[0].users).toEqual(["discord-main"]);
        });

        it("does not ping an inactive main reviewer", async () => {
            const main = reviewer("main", "cc", { isActiveReviewer: false });
            const other = reviewer("other", "cc");
            givenTournaments(fixture({ assigned: [main, other], reviewedBy: [main], mainReviewer: main }));
            await run();
            expect(sentWebhooks()[0].users).toEqual(["discord-other"]);
        });

        it("flags a missing main reviewer in the embed", async () => {
            givenTournaments(fixture({ assigned: [reviewer("a", "cc")] }));
            await run();
            expect(embedField(sentWebhooks()[0], "Main Reviewer")).toBe("*None, needs to be assigned*");
        });

        describe("when every review is in", () => {
            it("pings only the main reviewer to conclude it", async () => {
                const main = reviewer("main", "cc");
                const other = reviewer("other", "cc");
                givenTournaments(
                    fixture({
                        days: 12,
                        assigned: [main, other],
                        reviewedBy: [main, other],
                        mainReviewer: main,
                        threadId: "thread-1",
                    }),
                );

                await run();

                const [payload] = sentWebhooks();
                expect(sentWebhooks()).toHaveLength(1);
                expect(payload.users).toEqual(["discord-main"]);
                expect(payload.message).toBe("Overdue Contest Review");
                expect(payload.threadId).toBe("thread-1");
                expect(payload.embeds[0].description).toContain("all reviews are in");
                expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.lightRed);
                expect(embedField(payload, "Main Reviewer")).toContain("**main**");
            });

            it("follows the same reminder days", async () => {
                const main = reviewer("main", "cc");
                givenTournaments(fixture({ days: 8, assigned: [main], reviewedBy: [main], mainReviewer: main }));
                await run();
                expect(sentWebhooks()).toHaveLength(0);
            });

            it("stays quiet without a main reviewer", async () => {
                const a = reviewer("a", "cc");
                givenTournaments(fixture({ assigned: [a], reviewedBy: [a] }));
                await run();
                expect(sentWebhooks()).toHaveLength(0);
            });

            it("stays quiet when the main reviewer is inactive", async () => {
                const main = reviewer("main", "cc", { isActiveReviewer: false });
                givenTournaments(fixture({ assigned: [main], reviewedBy: [main], mainReviewer: main }));
                await run();
                expect(sentWebhooks()).toHaveLength(0);
            });
        });
    });

    it("logs every tournament it reminded about", async () => {
        const a = reviewer("a", "cc");
        const main = reviewer("main", "cc");
        const missing = fixture({ assigned: [a] });
        const allIn = fixture({ days: 15, assigned: [main], reviewedBy: [main], mainReviewer: main });
        const quiet = fixture({ days: 8, assigned: [a] });
        givenTournaments(missing, allIn, quiet);

        const job = await run();

        expect(LogService.generateSystem).toHaveBeenCalledTimes(1);
        const [action, category] = vi.mocked(LogService.generateSystem).mock.calls[0];
        expect(category).toBe("tournament");
        expect(action).toContain(missing.name);
        expect(action).toContain(allIn.name);
        expect(action).not.toContain(quiet.name);
        expect(job.message).toBe("Sent reminders for 2 overdue reviews");
    });
});
