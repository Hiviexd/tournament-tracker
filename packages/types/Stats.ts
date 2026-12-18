import { GameMode, TournamentStatus, TournamentType } from "./Tournament";
import { IUser } from "./User";
import { ReviewVoteType } from "./Review";
import { TicketType } from "./Ticket";

export const STATS_RANGES = ["3m", "6m", "1y", "all", "custom"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

export const STATS_RANGE_LABELS = {
    "3m": "3 months",
    "6m": "6 months",
    "1y": "1 year",
    all: "All time",
    custom: "Custom",
} as const satisfies Record<StatsRange, string>;

/** The range picked on the stats page; `from` and `to` (YYYY-MM-DD, UTC, inclusive) are only used by "custom" */
export interface IStatsPeriod {
    range: StatsRange;
    from?: string;
    to?: string;
}

/** A median and mean over a set of durations, in days. `count` is how many durations went into it. */
export interface IDurationSummary {
    count: number;
    medianDays: number | null;
    averageDays: number | null;
}

export interface ITournamentStatsResponse {
    type: TournamentType;
    range: StatsRange;
    /** Start of the range (ISO), or null for all time */
    since: string | null;
    /** End of the range (ISO): now, or the end of a custom range's last day */
    until: string;
    /** Snapshot of the current state; ignores the range */
    now: {
        inReview: number;
        changesRequested: number;
        onHold: number;
        overdue: number;
    };
    /** Tournaments requested (created) within the range */
    requested: {
        total: number;
        approved: number;
        rejected: number;
        noBadgeRequested: number;
        /** approved / (approved + rejected), or null when nothing was decided */
        approvalRate: number | null;
        /** How many of them were imported from the legacy sheet */
        imported: number;
    };
    statusBreakdown: { status: TournamentStatus; count: number }[];
    requestsPerMonth: { month: string; count: number }[];
    /** Badge decisions made within the range, by month. App-created tournaments only. */
    decisionsPerMonth: { month: string; approved: number; rejected: number }[];
    /** Durations for app-created tournaments whose decision fell within the range */
    pipeline: {
        requestToReview: IDurationSummary;
        reviewToDecision: IDurationSummary;
        requestToDecision: IDurationSummary;
        inChangesRequested: IDurationSummary;
        onHold: IDurationSummary;
    };
    modes: { mode: GameMode; count: number }[];
    topHosts: { userId: string; username: string; osuId: number; count: number }[];
    hostCountries: { code: string; name: string; count: number }[];
    /** Winners of tournaments whose end date falls within the range */
    topWinners: { userId: string; username: string; osuId: number; count: number }[];
}

export interface IReviewerSummary {
    userId: string;
    /** For display (avatar, groups); null if the user can't be loaded */
    user: IUser | null;
    username: string;
    osuId: number;
    isActiveReviewer: boolean;
    /** Currently in the committee group matching the selected type */
    isMember: boolean;
    reviews: number;
    /** Distinct tournaments the user was assigned to within the range */
    assigned: number;
    /** Share of those assignments the user reviewed (at any time), or null when none */
    completionRate: number | null;
    turnaround: IDurationSummary;
    removals: number;
    lastReviewAt: string | null;
}

export interface IReviewStatsResponse {
    type: TournamentType;
    range: StatsRange;
    since: string | null;
    /** End of the range (ISO): now, or the end of a custom range's last day */
    until: string;
    totals: {
        reviews: number;
        reviewers: number;
        tournamentsReviewed: number;
        turnaround: IDurationSummary;
        /** Share of reviews submitted within 7 days of assignment, or null when none */
        withinWeekRate: number | null;
    };
    verdicts: { vote: ReviewVoteType; count: number }[];
    reviewsPerMonth: { month: string; approve: number; changesRequested: number; deny: number }[];
    turnaroundBuckets: { label: string; count: number }[];
    reviewers: IReviewerSummary[];
    /** Checklist items most often left unchecked, from each review's final checklist */
    checklistMisses: { item: string; count: number; rate: number }[];
    /** Everyone who ever reviewed or was assigned for this type, for the per-user picker */
    reviewerOptions: { userId: string; username: string; osuId: number }[];
}

export interface IUserReviewAssignmentRow {
    tournament: { id: string; name: string; isActive: boolean };
    dateAssigned: string;
    dateReviewed: string | null;
    timespan: string | null;
    actionIcon: "add" | "remove";
}

export interface IUserReviewStatsResponse {
    type: TournamentType;
    range: StatsRange;
    since: string | null;
    /** End of the range (ISO): now, or the end of a custom range's last day */
    until: string;
    user: { userId: string; username: string; osuId: number; isActiveReviewer: boolean };
    /** Full user for display (cover, avatar, groups, country); null until attached or if it can't be loaded */
    profile: IUser | null;
    summary: {
        reviews: number;
        assigned: number;
        completionRate: number | null;
        turnaround: IDurationSummary;
        removals: number;
        /** Assigned on an active tournament and not reviewed yet; ignores the range */
        pendingNow: number;
        verdicts: { vote: ReviewVoteType; count: number }[];
    };
    assignments: IUserReviewAssignmentRow[];
}

export interface ITicketTimingSummary {
    ticket: IDurationSummary;
    report: IDurationSummary;
    all: IDurationSummary;
}

export interface ITicketStatsResponse {
    type: TournamentType;
    range: StatsRange;
    since: string | null;
    /** End of the range (ISO): now, or the end of a custom range's last day */
    until: string;
    /** Snapshot of the current state; ignores the range */
    now: {
        openTickets: number;
        openReports: number;
        /** Open with no committee reply yet */
        awaitingFirstReply: { tickets: number; reports: number };
        snoozed: number;
        /** The oldest open ticket or report, or null when nothing is open */
        oldestOpen: { id: string; type: TicketType; title: string; days: number } | null;
    };
    /** Opened (created) within the range */
    opened: {
        tickets: number;
        reports: number;
        /** How many of the reports were imported from before the website handled them */
        importedReports: number;
    };
    openedPerMonth: { month: string; ticket: number; report: number }[];
    /** From opening to the first committee reply, for website-created ones opened within the range */
    firstResponse: ITicketTimingSummary;
    /** Share of those first replies sent within a day of opening, or null when none */
    respondedWithinDayRate: number | null;
    /** From opening to the final close, for website-created ones closed within the range */
    conclusion: ITicketTimingSummary;
    conversation: {
        /** Messages per website-created ticket opened within the range, notes and close/reopen events excluded */
        medianMessages: number | null;
    };
    reportTargets: { user: number; tournament: number };
    mostReportedUsers: { userId: string; username: string; osuId: number; count: number }[];
    /** Tournament reports grouped by forum topic (or by name when the link has no topic ID) */
    mostReportedTournaments: {
        key: string;
        /** Name from the matching tournament on the website, else from the latest report */
        name: string;
        forumUrl: string | null;
        /** The website's tournament with the same forum topic, if any */
        tournamentId: string | null;
        count: number;
    }[];
}
