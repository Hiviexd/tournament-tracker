import { Types } from "mongoose";
import utils from "@tc/utils/server";
import Ticket from "../models/ticketModel";
import Tournament from "../models/tournamentModel";
import Message from "../models/messageModel";
import User from "../models/userModel";
import { TournamentType } from "@tc/types/Tournament";
import { TicketType } from "@tc/types/Ticket";
import { ITicketStatsResponse, ITicketTimingSummary } from "@tc/types/Stats";
import {
    countBy,
    daysBetween,
    inRange,
    monthKey,
    monthKeys,
    objectIdTime,
    resolveWindow,
    ratio,
    StatsPeriod,
    summarizeDurations,
    windowFields,
} from "./StatsService";

/** Imported tickets were all inserted on this day (UTC), with `createdAt` set to their original date */
const IMPORT_DAY = "2025-03-01";
const IMPORT_MIN_GAP_MS = 2 * 24 * 60 * 60 * 1000;

const MOST_REPORTED_LIMIT = 10;

const TICKET_FIELDS =
    "type title isActive createdAt snoozedUntil targetUser targetTournamentName targetTournamentLink messages";

const GROUP_BY_TYPE = { tournament: "tc", contest: "cc" } as const satisfies Record<TournamentType, string>;

export interface StatMessage {
    isCommittee: boolean;
    isNote?: boolean;
    event?: "close" | "reopen" | null;
    createdAt: Date;
}

export interface StatTicket {
    _id: Types.ObjectId;
    type: TicketType;
    title: string;
    isActive: boolean;
    createdAt: Date;
    snoozedUntil?: Date | null;
    targetUser?: Types.ObjectId | null;
    targetTournamentName?: string | null;
    targetTournamentLink?: string | null;
    messages?: (StatMessage | null)[];
}

/** Tickets imported from before the website handled them: inserted on the import day, far from their `createdAt` */
export function isImportedTicket(ticket: Pick<StatTicket, "_id" | "createdAt">): boolean {
    const insertedAt = objectIdTime(ticket._id);
    return (
        insertedAt.toISOString().slice(0, 10) === IMPORT_DAY &&
        Math.abs(insertedAt.getTime() - new Date(ticket.createdAt).getTime()) > IMPORT_MIN_GAP_MS
    );
}

interface TicketTiming {
    ticket: StatTicket;
    openedAt: Date;
    firstReplyAt: Date | null;
    /** The close that concluded it, if it's closed now */
    closedAt: Date | null;
    messages: number;
}

/** Response and close times, from the ticket's messages. Close/reopen are recorded as event messages. */
export function ticketTiming(ticket: StatTicket): TicketTiming {
    const messages = (ticket.messages ?? [])
        .filter((m): m is StatMessage => !!m)
        .toSorted((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const conversation = messages.filter((m) => !m.isNote && !m.event);
    const firstReply = conversation.find((m) => m.isCommittee);
    const lastClose = messages.findLast((m) => m.event === "close");

    return {
        ticket,
        openedAt: new Date(ticket.createdAt),
        firstReplyAt: firstReply ? new Date(firstReply.createdAt) : null,
        closedAt: !ticket.isActive && lastClose ? new Date(lastClose.createdAt) : null,
        messages: conversation.length,
    };
}

function median(values: number[]): number | null {
    if (!values.length) return null;
    const sorted = values.toSorted((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function timingSummary(timings: TicketTiming[], days: (t: TicketTiming) => number): ITicketTimingSummary {
    const of = (type?: TicketType) =>
        summarizeDurations(timings.filter((t) => !type || t.ticket.type === type).map(days));
    return { ticket: of("ticket"), report: of("report"), all: of() };
}

/** Groups reports of the same tournament: by forum topic ID, like TournamentService.getRelatedReports, else by name */
export function reportedTournamentKey(ticket: StatTicket): string | null {
    if (ticket.targetUser) return null;
    const forumId = ticket.targetTournamentLink ? utils.extractOsuForumId(ticket.targetTournamentLink) : null;
    if (forumId) return `topic:${forumId}`;
    const name = ticket.targetTournamentName?.trim().toLowerCase();
    return name ? `name:${name}` : null;
}

type ReportedTournament = { key: string; forumId: number | null; name: string; forumUrl: string | null; count: number };

export type ComputedTicketStats = Omit<ITicketStatsResponse, "mostReportedUsers" | "mostReportedTournaments"> & {
    mostReportedUsers: { userId: string; count: number }[];
    mostReportedTournaments: ReportedTournament[];
};

export function computeTicketStats(
    tickets: StatTicket[],
    type: TournamentType,
    period: StatsPeriod,
    now: Date,
): ComputedTicketStats {
    const window = resolveWindow(period, now);
    const opened = tickets.filter((t) => inRange(new Date(t.createdAt), window));
    const open = tickets.filter((t) => t.isActive);

    const oldestOpen = open.reduce<StatTicket | null>(
        (oldest, t) => (!oldest || new Date(t.createdAt) < new Date(oldest.createdAt) ? t : oldest),
        null,
    );

    const monthCounts = new Map<string, { ticket: number; report: number }>();
    for (const t of opened) {
        const key = monthKey(new Date(t.createdAt));
        const entry = monthCounts.get(key) ?? { ticket: 0, report: 0 };
        entry[t.type]++;
        monthCounts.set(key, entry);
    }
    const earliestOpened = opened.reduce<Date | null>((min, t) => {
        const d = new Date(t.createdAt);
        return !min || d < min ? d : min;
    }, null);
    const openedPerMonth = earliestOpened
        ? monthKeys(window.since ?? earliestOpened, window.until).map((month) => ({
              month,
              ...(monthCounts.get(month) ?? { ticket: 0, report: 0 }),
          }))
        : [];

    // Timing: website-created only (imported ones have just their opening message)
    const timings = tickets.filter((t) => !isImportedTicket(t)).map(ticketTiming);
    const openedTimings = timings.filter((t) => inRange(t.openedAt, window));
    const replied = openedTimings.filter((t) => t.firstReplyAt);
    const closed = timings.filter((t) => t.closedAt && inRange(t.closedAt, window));

    const awaitingFirstReply = timings.filter((t) => t.ticket.isActive && !t.firstReplyAt);
    const firstResponseDays = (t: TicketTiming) => daysBetween(t.openedAt, t.firstReplyAt!);
    const reports = opened.filter((t) => t.type === "report");
    const reportedUsers = countBy(reports, (t) => (t.targetUser ? String(t.targetUser) : null));

    // reports oldest first, so each group ends up with its latest report's name and link
    const reportedTournaments = new Map<string, ReportedTournament>();
    for (const t of reports.toSorted((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())) {
        const key = reportedTournamentKey(t);
        if (!key) continue;
        const forumId = t.targetTournamentLink ? utils.extractOsuForumId(t.targetTournamentLink) : null;
        const count = (reportedTournaments.get(key)?.count ?? 0) + 1;
        reportedTournaments.set(key, {
            key,
            forumId,
            name: t.targetTournamentName?.trim() || "Unknown tournament",
            forumUrl: forumId ? (t.targetTournamentLink ?? null) : null,
            count,
        });
    }

    return {
        type,
        ...windowFields(window),
        now: {
            openTickets: open.filter((t) => t.type === "ticket").length,
            openReports: open.filter((t) => t.type === "report").length,
            awaitingFirstReply: {
                tickets: awaitingFirstReply.filter((t) => t.ticket.type === "ticket").length,
                reports: awaitingFirstReply.filter((t) => t.ticket.type === "report").length,
            },
            snoozed: open.filter((t) => t.snoozedUntil && new Date(t.snoozedUntil) > now).length,
            oldestOpen: oldestOpen
                ? {
                      id: String(oldestOpen._id),
                      type: oldestOpen.type,
                      title: oldestOpen.title,
                      days: Math.round(daysBetween(new Date(oldestOpen.createdAt), now) * 10) / 10,
                  }
                : null,
        },
        opened: {
            tickets: opened.length - reports.length,
            reports: reports.length,
            importedReports: reports.filter(isImportedTicket).length,
        },
        openedPerMonth,
        firstResponse: timingSummary(replied, firstResponseDays),
        respondedWithinDayRate: ratio(replied.filter((t) => firstResponseDays(t) <= 1).length, replied.length),
        conclusion: timingSummary(closed, (t) => daysBetween(t.openedAt, t.closedAt!)),
        conversation: {
            medianMessages: median(openedTimings.map((t) => t.messages)),
        },
        reportTargets: {
            user: reports.filter((t) => t.targetUser).length,
            tournament: reports.filter((t) => !t.targetUser).length,
        },
        mostReportedUsers: [...reportedUsers.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .slice(0, MOST_REPORTED_LIMIT)
            .map(([userId, count]) => ({ userId, count })),
        mostReportedTournaments: [...reportedTournaments.values()]
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
            .slice(0, MOST_REPORTED_LIMIT),
    };
}

class TicketStatsService {
    public async getTicketStats(type: TournamentType, period: StatsPeriod): Promise<ITicketStatsResponse> {
        // lean documents with the selected fields match StatTicket once messages are populated
        const tickets = await Ticket.find({ assignedGroup: GROUP_BY_TYPE[type] })
            .select(TICKET_FIELDS)
            .populate({ path: "messages", model: Message, select: "isCommittee isNote event createdAt" })
            .lean<StatTicket[]>();
        const stats = computeTicketStats(tickets, type, period, new Date());

        const users = await User.find({ _id: { $in: stats.mostReportedUsers.map((u) => u.userId) } })
            .select("username osuId")
            .lean<{ _id: Types.ObjectId; username: string; osuId: number }[]>();
        const byId = new Map(users.map((u) => [String(u._id), u]));

        // the website's tournaments for the reported forum topics, any type since reports can name either
        const forumIds = stats.mostReportedTournaments.flatMap((t) => (t.forumId ? [t.forumId] : []));
        const tournaments = forumIds.length
            ? await Tournament.find({ forumUrl: { $regex: `/topics/(${forumIds.join("|")})(\\D|$)` } })
                  .select("name forumUrl")
                  .lean<{ _id: Types.ObjectId; name: string; forumUrl: string }[]>()
            : [];
        const tournamentByForumId = new Map(tournaments.map((t) => [utils.extractOsuForumId(t.forumUrl), t]));

        return {
            ...stats,
            mostReportedUsers: stats.mostReportedUsers.map((r) => {
                const user = byId.get(r.userId);
                return { ...r, username: user?.username ?? "Unknown user", osuId: user?.osuId ?? 0 };
            }),
            mostReportedTournaments: stats.mostReportedTournaments.map(({ forumId, ...r }) => {
                const tournament = forumId ? tournamentByForumId.get(forumId) : undefined;
                return {
                    ...r,
                    name: tournament?.name ?? r.name,
                    tournamentId: tournament ? String(tournament._id) : null,
                };
            }),
        };
    }
}

export default new TicketStatsService();
