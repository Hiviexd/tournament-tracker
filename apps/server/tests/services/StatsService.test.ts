import { describe, it, expect } from "vitest";
import { Types } from "mongoose";
import {
    computeReviewStats,
    computeTournamentStats,
    computeUserReviewStats,
    isImportedTournament,
    parseStatusChanges,
    pipelineTiming,
    rangeStart,
    resolveWindow,
    reviewCreatedAt,
    StatReview,
    StatTournament,
    StatUser,
    summarizeDurations,
} from "../../services/StatsService";

const NOW = new Date("2026-06-15T12:00:00Z");

/** ObjectId whose embedded timestamp is `date` */
function idAt(date: string): Types.ObjectId {
    return Types.ObjectId.createFromTime(Math.floor(new Date(date).getTime() / 1000));
}

const day = (date: string) => new Date(`${date}T12:00:00Z`);

function makeUser(username: string, overrides: Partial<StatUser> = {}): StatUser {
    return {
        _id: new Types.ObjectId(),
        username,
        osuId: Math.floor(Math.random() * 1e6),
        groups: ["tc"],
        ...overrides,
    };
}

function makeTournament(created: string, overrides: Partial<StatTournament> = {}): StatTournament {
    return {
        _id: idAt(`${created}T12:00:00Z`),
        name: `Tournament ${created}`,
        type: "tournament",
        status: "supportRequestReceived",
        isActive: true,
        createdAt: day(created),
        logs: [],
        reviewHistory: [],
        reviews: [],
        ...overrides,
    };
}

function makeReview(author: StatUser, created: string, overrides: Partial<StatReview> = {}): StatReview {
    return {
        _id: idAt(`${created}T12:00:00Z`),
        author: author._id,
        vote: "approve",
        checklist: [],
        createdAt: day(created),
        ...overrides,
    };
}

const statusLog = (label: string, date: string) => ({ action: `Updated status to **${label}**`, createdAt: day(date) });

const userMap = (...users: StatUser[]) => new Map(users.map((u) => [String(u._id), u]));

describe("StatsService", () => {
    describe("isImportedTournament", () => {
        it("flags tournaments inserted on the import day with an older createdAt", () => {
            const imported = { _id: idAt("2025-04-01T21:00:00Z"), createdAt: day("2024-02-10") };
            expect(isImportedTournament(imported)).toBe(true);
        });

        it("does not flag tournaments created through the app", () => {
            expect(
                isImportedTournament({
                    _id: idAt("2025-04-01T21:00:00Z"),
                    createdAt: new Date("2025-04-01T21:00:00Z"),
                }),
            ).toBe(false);
            expect(isImportedTournament({ _id: idAt("2025-06-01T12:00:00Z"), createdAt: day("2025-06-01") })).toBe(
                false,
            );
        });
    });

    describe("reviewCreatedAt", () => {
        it("falls back to the ObjectId time when createdAt is missing", () => {
            const review = { _id: idAt("2025-04-10T08:30:00Z"), vote: "approve" as const, createdAt: undefined };
            expect(reviewCreatedAt(review).toISOString()).toBe("2025-04-10T08:30:00.000Z");
        });
    });

    describe("rangeStart", () => {
        it("returns null for all time and goes back whole months otherwise", () => {
            expect(rangeStart("all", NOW)).toBeNull();
            expect(rangeStart("3m", NOW)!.toISOString()).toBe("2026-03-15T12:00:00.000Z");
            expect(rangeStart("1y", NOW)!.toISOString()).toBe("2025-06-15T12:00:00.000Z");
        });
    });

    describe("resolveWindow", () => {
        it("ends presets now and clamps a custom range's end to now", () => {
            expect(resolveWindow({ range: "3m" }, NOW).until).toBe(NOW);
            const from = new Date("2026-01-01T00:00:00Z");
            const custom = resolveWindow({ range: "custom", from, to: new Date("2026-12-31T23:59:59.999Z") }, NOW);
            expect(custom).toEqual({ range: "custom", since: from, until: NOW });
        });
    });

    describe("summarizeDurations", () => {
        it("computes median and average", () => {
            expect(summarizeDurations([1, 3, 10, 2])).toEqual({ count: 4, medianDays: 2.5, averageDays: 4 });
            expect(summarizeDurations([])).toEqual({ count: 0, medianDays: null, averageDays: null });
        });
    });

    describe("status timeline", () => {
        it("parses status logs and ignores unrelated or unknown ones", () => {
            const changes = parseStatusChanges([
                statusLog("Review Ongoing", "2026-01-05"),
                { action: "Submitted review", createdAt: day("2026-01-06") },
                statusLog("Not A Status", "2026-01-07"),
                statusLog("Badge Approved", "2026-01-10"),
            ]);
            expect(changes.map((c) => c.status)).toEqual(["reviewOngoing", "badgeApproved"]);
        });

        it("uses the first review start and sums time in changes requested and on hold", () => {
            const timing = pipelineTiming(
                makeTournament("2026-01-01", {
                    logs: [
                        statusLog("Screening Concluded", "2026-01-02"),
                        statusLog("Review Ongoing", "2026-01-03"),
                        statusLog("Changes Requested", "2026-01-05"),
                        statusLog("On Hold", "2026-01-08"),
                        statusLog("Review Ongoing", "2026-01-10"),
                        statusLog("Badge Approved", "2026-01-13"),
                    ],
                }),
            )!;
            expect(timing.decision).toBe("badgeApproved");
            expect(timing.requestToReview).toBe(2);
            expect(timing.reviewToDecision).toBe(10);
            expect(timing.requestToDecision).toBe(12);
            expect(timing.inChangesRequested).toBe(3);
            expect(timing.onHold).toBe(2);
        });

        it("returns null when no decision was logged", () => {
            expect(
                pipelineTiming(makeTournament("2026-01-01", { logs: [statusLog("Review Ongoing", "2026-01-03")] })),
            ).toBeNull();
        });
    });

    describe("computeTournamentStats", () => {
        it("limits a custom range on both ends and fills its months", () => {
            const before = makeTournament("2026-01-20");
            const inside = makeTournament("2026-03-10");
            const after = makeTournament("2026-04-05");
            const period = {
                range: "custom" as const,
                from: new Date("2026-02-01T00:00:00Z"),
                to: new Date("2026-03-31T23:59:59.999Z"),
            };

            const stats = computeTournamentStats([before, inside, after], userMap(), "tournament", period, NOW);

            expect(stats.range).toBe("custom");
            expect(stats.until).toBe("2026-03-31T23:59:59.999Z");
            expect(stats.requested.total).toBe(1);
            expect(stats.requestsPerMonth).toEqual([
                { month: "2026-02", count: 0 },
                { month: "2026-03", count: 1 },
            ]);
        });

        it("filters requests by range, counts imported ones and keeps the current snapshot range-free", () => {
            const host = makeUser("host", { country: { code: "TN", name: "Tunisia" } });
            const old = makeTournament("2025-01-10", {
                status: "reviewOngoing",
                startedReviewAt: day("2026-06-01"),
                hosts: [host._id],
            });
            const imported = {
                ...makeTournament("2026-04-01", { status: "badgeApproved", isActive: false }),
                _id: idAt("2025-04-01T21:00:00Z"),
            };
            const recent = makeTournament("2026-05-01", {
                status: "badgeRejected",
                isActive: false,
                hosts: [host._id],
                modes: ["osu", "mania"],
                logs: [statusLog("Review Ongoing", "2026-05-03"), statusLog("Badge Rejected", "2026-05-10")],
            });

            const stats = computeTournamentStats(
                [old, imported, recent],
                userMap(host),
                "tournament",
                { range: "3m" },
                NOW,
            );

            expect(stats.requested).toMatchObject({
                total: 2,
                approved: 1,
                rejected: 1,
                imported: 1,
                approvalRate: 0.5,
            });
            expect(stats.now).toMatchObject({ inReview: 1, overdue: 1 });
            expect(stats.decisionsPerMonth.find((m) => m.month === "2026-05")).toEqual({
                month: "2026-05",
                approved: 0,
                rejected: 1,
            });
            expect(stats.pipeline.requestToDecision).toMatchObject({ count: 1, medianDays: 9 });
            expect(stats.topHosts).toEqual([
                { userId: String(host._id), username: "host", osuId: host.osuId, count: 1 },
            ]);
            expect(stats.hostCountries).toEqual([{ code: "TN", name: "Tunisia", count: 1 }]);
            expect(stats.modes).toEqual([
                { mode: "mania", count: 1 },
                { mode: "osu", count: 1 },
            ]);
            expect(stats.requestsPerMonth[0].month).toBe("2026-03");
            expect(stats.requestsPerMonth.at(-1)!.month).toBe("2026-06");
        });

        it("ranks winners of tournaments that ended in the range, whenever they were requested", () => {
            const alice = makeUser("alice");
            const bob = makeUser("bob");
            const tournaments = [
                // requested long before the range but ended inside it
                makeTournament("2025-01-10", { endDate: day("2026-04-01"), winners: [alice._id, alice._id] }),
                makeTournament("2026-04-01", { endDate: day("2026-05-20"), winners: [alice._id, bob._id] }),
                // ended before the range
                makeTournament("2025-06-01", { endDate: day("2025-08-01"), winners: [bob._id] }),
                // still running
                makeTournament("2026-06-01", { endDate: day("2026-07-01"), winners: [bob._id] }),
            ];

            const stats = computeTournamentStats(tournaments, userMap(alice, bob), "tournament", { range: "3m" }, NOW);

            expect(stats.topWinners).toEqual([
                { userId: String(alice._id), username: "alice", osuId: alice.osuId, count: 2 },
                { userId: String(bob._id), username: "bob", osuId: bob.osuId, count: 1 },
            ]);
        });
    });

    describe("computeReviewStats", () => {
        const alice = makeUser("alice");
        const bob = makeUser("bob", { groups: ["alm"], isActiveReviewer: false });

        const reviewed = makeTournament("2026-04-01", {
            reviewHistory: [
                { user: alice._id, action: "initial", createdAt: day("2026-04-02") },
                { user: bob._id, action: "initial", createdAt: day("2026-04-02") },
            ],
            reviews: [
                makeReview(alice, "2026-04-04", {
                    checklist: [
                        { item: "Rules", checked: false },
                        { item: "Prizes", checked: true },
                    ],
                }),
                makeReview(bob, "2026-04-15", { vote: "changesRequested" }),
            ],
        });
        const pending = makeTournament("2026-05-20", {
            assignedReviewers: [alice._id],
            reviewHistory: [
                { user: alice._id, action: "initial", createdAt: day("2026-05-21") },
                { user: bob._id, action: "initial", createdAt: day("2026-05-21") },
                { user: bob._id, action: "remove", createdAt: day("2026-05-22") },
            ],
        });
        const outOfRange = makeTournament("2025-01-01", {
            reviewHistory: [{ user: alice._id, action: "initial", createdAt: day("2025-01-02") }],
            reviews: [makeReview(alice, "2025-01-03", { vote: "deny" })],
        });

        it("computes totals, verdicts, turnaround and the reviewer table", () => {
            const stats = computeReviewStats(
                [reviewed, pending, outOfRange],
                userMap(alice, bob),
                "tournament",
                { range: "3m" },
                NOW,
            );

            expect(stats.totals).toMatchObject({
                reviews: 2,
                reviewers: 2,
                tournamentsReviewed: 1,
                withinWeekRate: 0.5,
            });
            expect(stats.totals.turnaround).toMatchObject({ count: 2, medianDays: 7.5 });
            expect(stats.verdicts).toEqual([
                { vote: "approve", count: 1 },
                { vote: "changesRequested", count: 1 },
                { vote: "deny", count: 0 },
            ]);
            expect(stats.turnaroundBuckets.map((b) => b.count)).toEqual([0, 1, 0, 1]);
            expect(stats.checklistMisses).toEqual([{ item: "Rules", count: 1, rate: 0.5 }]);

            const aliceRow = stats.reviewers.find((r) => r.username === "alice")!;
            expect(aliceRow).toMatchObject({
                reviews: 1,
                assigned: 2,
                completionRate: 0.5,
                removals: 0,
                isMember: true,
            });
            const bobRow = stats.reviewers.find((r) => r.username === "bob")!;
            expect(bobRow).toMatchObject({
                reviews: 1,
                assigned: 2,
                removals: 1,
                isMember: false,
                isActiveReviewer: false,
            });

            expect(stats.reviewerOptions.map((o) => o.username)).toEqual(["alice", "bob"]);
        });

        it("includes older reviews with the all-time range", () => {
            const stats = computeReviewStats(
                [reviewed, pending, outOfRange],
                userMap(alice, bob),
                "tournament",
                { range: "all" },
                NOW,
            );
            expect(stats.totals.reviews).toBe(3);
            expect(stats.reviewsPerMonth[0].month).toBe("2025-01");
        });

        it("skips reviews without an author", () => {
            const orphaned = makeTournament("2026-05-01", {
                reviews: [{ ...makeReview(alice, "2026-05-02"), author: null }, null],
            });
            expect(
                computeReviewStats([orphaned], userMap(alice), "tournament", { range: "3m" }, NOW).totals.reviews,
            ).toBe(0);
        });

        it("computes per-user stats and the assignment table", () => {
            const stats = computeUserReviewStats(
                [reviewed, pending, outOfRange],
                alice,
                "tournament",
                { range: "3m" },
                NOW,
            );
            expect(stats.summary).toMatchObject({
                reviews: 1,
                assigned: 2,
                completionRate: 0.5,
                pendingNow: 1,
                removals: 0,
            });
            expect(stats.assignments.map((a) => [a.tournament.name, a.timespan])).toEqual([
                ["Tournament 2026-05-20", null],
                ["Tournament 2026-04-01", "2 days"],
            ]);

            const bobStats = computeUserReviewStats([reviewed, pending], bob, "tournament", { range: "3m" }, NOW);
            expect(bobStats.assignments.filter((a) => a.actionIcon === "remove")).toHaveLength(1);
        });
    });
});
