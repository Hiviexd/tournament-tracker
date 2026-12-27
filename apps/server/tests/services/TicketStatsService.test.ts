import { describe, it, expect } from "vitest";
import { Types } from "mongoose";
import {
    computeTicketStats,
    isImportedTicket,
    reportedTournamentKey,
    StatMessage,
    StatTicket,
    ticketTiming,
} from "../../services/TicketStatsService";

const NOW = new Date("2026-06-15T12:00:00Z");

/** ObjectId whose embedded timestamp is `date` */
function idAt(date: string): Types.ObjectId {
    return Types.ObjectId.createFromTime(Math.floor(new Date(date).getTime() / 1000));
}

const at = (date: string) => new Date(`${date}T12:00:00Z`);

const msg = (date: string, overrides: Partial<StatMessage> = {}): StatMessage => ({
    isCommittee: false,
    createdAt: at(date),
    ...overrides,
});

function makeTicket(created: string, overrides: Partial<StatTicket> = {}): StatTicket {
    return {
        _id: idAt(`${created}T12:00:00Z`),
        type: "ticket",
        title: `Ticket ${created}`,
        isActive: true,
        createdAt: at(created),
        messages: [msg(created)],
        ...overrides,
    };
}

describe("isImportedTicket", () => {
    it("flags tickets inserted on the import day with an older createdAt", () => {
        expect(isImportedTicket({ _id: idAt("2025-03-01T10:00:00Z"), createdAt: at("2023-05-01") })).toBe(true);
    });

    it("keeps tickets created around the import day", () => {
        expect(isImportedTicket({ _id: idAt("2025-03-01T10:00:00Z"), createdAt: at("2025-02-28") })).toBe(false);
        expect(isImportedTicket(makeTicket("2026-01-01"))).toBe(false);
    });
});

describe("ticketTiming", () => {
    it("uses the first committee reply, skipping notes and events, and the last close", () => {
        const timing = ticketTiming(
            makeTicket("2026-01-01", {
                isActive: false,
                messages: [
                    msg("2026-01-01"),
                    msg("2026-01-02", { isCommittee: true, isNote: true }),
                    msg("2026-01-03", { isCommittee: true, event: "close" }),
                    msg("2026-01-04", { isCommittee: true, event: "reopen" }),
                    msg("2026-01-05", { isCommittee: true }),
                    msg("2026-01-06", { isCommittee: true, event: "close" }),
                ],
            }),
        );

        expect(timing.firstReplyAt).toEqual(at("2026-01-05"));
        expect(timing.closedAt).toEqual(at("2026-01-06"));
        expect(timing.messages).toBe(2);
    });

    it("has no close time while the ticket is open", () => {
        const timing = ticketTiming(
            makeTicket("2026-01-01", {
                messages: [msg("2026-01-01"), msg("2026-01-02", { isCommittee: true, event: "close" })],
            }),
        );
        expect(timing.closedAt).toBeNull();
    });
});

describe("computeTicketStats", () => {
    const tickets: StatTicket[] = [
        makeTicket("2026-05-01", {
            isActive: false,
            messages: [
                msg("2026-05-01"),
                msg("2026-05-01", { isCommittee: true }),
                msg("2026-05-03", { isCommittee: true, event: "close" }),
            ],
        }),
        makeTicket("2026-05-10", {
            type: "report",
            targetUser: new Types.ObjectId("0000000000000000000000aa"),
            isActive: false,
            messages: [msg("2026-05-10"), msg("2026-05-12", { isCommittee: true, event: "close" })],
        }),
        makeTicket("2026-06-01", {
            type: "report",
            snoozedUntil: at("2026-06-20"),
            targetTournamentName: "Some Cup",
            targetTournamentLink: "https://osu.ppy.sh/community/forums/topics/123?n=1",
        }),
        // imported: counted, but never timed
        {
            ...makeTicket("2024-01-01", {
                type: "report",
                isActive: false,
                targetTournamentName: "Some Cup (old name)",
                targetTournamentLink: "https://osu.ppy.sh/community/forums/topics/123",
            }),
            _id: idAt("2025-03-01T10:00:00Z"),
        },
    ];

    it("counts opened and open ones, timing only website-created", () => {
        const stats = computeTicketStats(tickets, "tournament", { range: "all" }, NOW);

        expect(stats.opened).toEqual({ tickets: 1, reports: 3, importedReports: 1 });
        expect(stats.now).toEqual({
            openTickets: 0,
            openReports: 1,
            awaitingFirstReply: { tickets: 0, reports: 1 },
            snoozed: 1,
            oldestOpen: { id: String(tickets[2]._id), type: "report", title: "Ticket 2026-06-01", days: 14 },
        });
        expect(stats.firstResponse.all.count).toBe(1);
        expect(stats.respondedWithinDayRate).toBe(1);
        expect(stats.conclusion.ticket.medianDays).toBe(2);
        expect(stats.conclusion.report.medianDays).toBe(2);
        expect(stats.reportTargets).toEqual({ user: 1, tournament: 2 });
        expect(stats.mostReportedUsers).toEqual([{ userId: "0000000000000000000000aa", count: 1 }]);
        expect(stats.mostReportedTournaments).toEqual([
            {
                key: "topic:123",
                tournamentId: null,
                name: "Some Cup",
                forumUrl: "https://osu.ppy.sh/community/forums/topics/123?n=1",
                count: 2,
            },
        ]);
    });

    it("limits opened counts to the range and fills every month", () => {
        const stats = computeTicketStats(tickets, "tournament", { range: "3m" }, NOW);

        expect(stats.opened).toEqual({ tickets: 1, reports: 2, importedReports: 0 });
        expect(stats.openedPerMonth.map((m) => m.month)).toEqual(["2026-03", "2026-04", "2026-05", "2026-06"]);
        expect(stats.openedPerMonth[2]).toEqual({ month: "2026-05", ticket: 1, report: 1 });
    });
});

describe("reportedTournamentKey", () => {
    it("groups by linked tournament, then forum topic, then name", () => {
        const report = (overrides: Partial<StatTicket>) => makeTicket("2026-01-01", { type: "report", ...overrides });

        const tournamentId = new Types.ObjectId();
        expect(
            reportedTournamentKey(
                report({
                    targetTournament: tournamentId,
                    targetTournamentLink: "https://osu.ppy.sh/community/forums/topics/55",
                }),
            ),
        ).toBe(`tournament:${tournamentId}`);
        expect(
            reportedTournamentKey(report({ targetTournamentLink: "https://osu.ppy.sh/community/forums/topics/55" })),
        ).toBe("topic:55");
        expect(
            reportedTournamentKey(
                report({ targetTournamentName: " Some Cup ", targetTournamentLink: "https://example.com" }),
            ),
        ).toBe("name:some cup");
        expect(reportedTournamentKey(report({ targetUser: new Types.ObjectId() }))).toBeNull();
    });
});
