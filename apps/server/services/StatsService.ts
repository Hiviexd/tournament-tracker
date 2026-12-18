import { Types } from "mongoose";
import startCase from "lodash/startCase.js";
import Tournament from "../models/tournamentModel";
import User from "../models/userModel";
import Review from "../models/reviewModel";
import { GAME_MODES, GameMode, TOURNAMENT_STATUSES, TournamentStatus, TournamentType } from "@tc/types/Tournament";
import { IUser } from "@tc/types/User";
import { REVIEW_VOTE_TYPES, ReviewVoteType } from "@tc/types/Review";
import {
    IDurationSummary,
    IReviewerSummary,
    IReviewStatsResponse,
    ITournamentStatsResponse,
    IUserReviewAssignmentRow,
    IUserReviewStatsResponse,
    StatsRange,
} from "@tc/types/Stats";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Imported tournaments were all inserted on this day (UTC), with `createdAt` set to the sheet's received date */
const IMPORT_DAY = "2025-04-01";
const IMPORT_MIN_GAP_MS = 2 * DAY_MS;

/** Same threshold as OverdueReviewsJob */
const OVERDUE_DAYS = 7;

const TURNAROUND_BUCKETS: { label: string; max: number }[] = [
    { label: "Same day", max: 0 },
    { label: "1–7 days", max: 7 },
    { label: "8–12 days", max: 12 },
    { label: "13+ days", max: Infinity },
];

const STATUS_BY_LABEL = new Map<string, TournamentStatus>(TOURNAMENT_STATUSES.map((s) => [startCase(s), s]));
const STATUS_LOG_REGEX = /^Updated status to \*\*(.+)\*\*$/;

export interface StatReview {
    _id: Types.ObjectId;
    author?: Types.ObjectId | null;
    vote: ReviewVoteType;
    checklist?: { item: string; checked: boolean }[];
    createdAt?: Date | null;
}

export interface StatTournament {
    _id: Types.ObjectId;
    name: string;
    type: TournamentType;
    status: TournamentStatus;
    isActive: boolean;
    createdAt: Date;
    startedReviewAt?: Date | null;
    endDate?: Date | null;
    modes?: string[];
    hosts?: Types.ObjectId[];
    winners?: Types.ObjectId[];
    assignedReviewers?: Types.ObjectId[];
    reviewHistory?: { user: Types.ObjectId; action: "assign" | "remove" | "initial"; createdAt: Date }[];
    logs?: { action: string; createdAt: Date }[];
    reviews?: (StatReview | null)[];
}

export interface StatUser {
    _id: Types.ObjectId;
    username: string;
    osuId: number;
    groups?: string[];
    isActiveReviewer?: boolean;
    country?: { code?: string; name?: string };
}

const idOf = (value: Types.ObjectId | string): string => String(value);

const isGameMode = (value: string): value is GameMode => GAME_MODES.some((mode) => mode === value);

export function objectIdTime(id: Types.ObjectId | string): Date {
    return new Date(parseInt(idOf(id).slice(0, 8), 16) * 1000);
}

/** Sheet-imported tournaments: inserted on the import day with a `createdAt` far from their insertion time */
export function isImportedTournament(tournament: Pick<StatTournament, "_id" | "createdAt">): boolean {
    const insertedAt = objectIdTime(tournament._id);
    return (
        insertedAt.toISOString().slice(0, 10) === IMPORT_DAY &&
        Math.abs(insertedAt.getTime() - new Date(tournament.createdAt).getTime()) > IMPORT_MIN_GAP_MS
    );
}

/** Reviews written before timestamps were stored have no `createdAt`; their ObjectId time is exact */
export function reviewCreatedAt(review: StatReview): Date {
    return review.createdAt ? new Date(review.createdAt) : objectIdTime(review._id);
}

export type PresetRange = Exclude<StatsRange, "custom">;

/** A preset range, or a custom one from `from` to `to`, both inclusive */
export type StatsPeriod = { range: PresetRange } | { range: "custom"; from: Date; to: Date };

/** The resolved time window: `since` is null for all time, `until` is never past now */
export interface StatsWindow {
    range: StatsRange;
    since: Date | null;
    until: Date;
}

export function rangeStart(range: PresetRange, now: Date): Date | null {
    const months = { "3m": 3, "6m": 6, "1y": 12, all: 0 }[range];
    if (!months) return null;
    const since = new Date(now);
    since.setUTCMonth(since.getUTCMonth() - months);
    return since;
}

export function resolveWindow(period: StatsPeriod, now: Date): StatsWindow {
    if (period.range === "custom") {
        return { range: "custom", since: period.from, until: period.to < now ? period.to : now };
    }
    return { range: period.range, since: rangeStart(period.range, now), until: now };
}

export const inRange = (date: Date, window: StatsWindow) =>
    (!window.since || date >= window.since) && date <= window.until;

export const windowFields = (window: StatsWindow) => ({
    range: window.range,
    since: window.since?.toISOString() ?? null,
    until: window.until.toISOString(),
});

export const monthKey = (date: Date) => date.toISOString().slice(0, 7);

/** Every month key from `from` to `to`, inclusive */
export function monthKeys(from: Date, to: Date): string[] {
    const keys: string[] = [];
    const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
    const end = monthKey(to);
    while (monthKey(cursor) <= end) {
        keys.push(monthKey(cursor));
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return keys;
}

export const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY_MS;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function summarizeDurations(days: number[]): IDurationSummary {
    if (!days.length) return { count: 0, medianDays: null, averageDays: null };
    const sorted = [...days].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const average = sorted.reduce((sum, d) => sum + d, 0) / sorted.length;
    return { count: sorted.length, medianDays: round1(median), averageDays: round1(average) };
}

export const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

export function countBy<T>(items: T[], key: (item: T) => string | undefined | null): Map<string, number> {
    const counts = new Map<string, number>();
    for (const item of items) {
        const k = key(item);
        if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
}

const sortedCounts = (counts: Map<string, number>, limit?: number) =>
    [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([label, count]) => ({ label, count }));

function formatTimespan(days: number): string {
    const whole = Math.floor(days);
    return whole === 0 ? "Same day" : `${whole} day${whole !== 1 ? "s" : ""}`;
}

export interface StatusChange {
    status: TournamentStatus;
    at: Date;
}

/** Status changes recorded in a tournament's logs, oldest first. Unknown labels are skipped. */
export function parseStatusChanges(logs: StatTournament["logs"]): StatusChange[] {
    const changes: StatusChange[] = [];
    for (const log of logs ?? []) {
        const label = log.action.match(STATUS_LOG_REGEX)?.[1];
        const status = label ? STATUS_BY_LABEL.get(label) : undefined;
        if (status) changes.push({ status, at: new Date(log.createdAt) });
    }
    return changes.sort((a, b) => a.at.getTime() - b.at.getTime());
}

type DecisionStatus = "badgeApproved" | "badgeRejected";

const isDecision = (status: TournamentStatus): status is DecisionStatus =>
    status === "badgeApproved" || status === "badgeRejected";

interface PipelineTiming {
    decision: DecisionStatus;
    decidedAt: Date;
    requestToReview: number | null;
    reviewToDecision: number | null;
    requestToDecision: number;
    inChangesRequested: number;
    onHold: number;
}

/**
 * Timing for a tournament's path to its badge decision, built from its status logs.
 * Uses the last approve/reject decision; time in a status is summed until that decision.
 */
export function pipelineTiming(tournament: StatTournament): PipelineTiming | null {
    const changes = parseStatusChanges(tournament.logs);
    const decisionIndex = changes.findLastIndex((c) => isDecision(c.status));
    if (decisionIndex === -1) return null;

    const decision = changes[decisionIndex];
    const decisionStatus = decision.status;
    if (!isDecision(decisionStatus)) return null;
    const createdAt = new Date(tournament.createdAt);
    const firstReview = changes.find((c, i) => i < decisionIndex && c.status === "reviewOngoing");

    const timeIn = { changesRequested: 0, onHold: 0 };
    for (let i = 0; i < decisionIndex; i++) {
        const { status, at } = changes[i];
        if (status === "changesRequested" || status === "onHold") {
            timeIn[status] += daysBetween(at, changes[i + 1].at);
        }
    }

    return {
        decision: decisionStatus,
        decidedAt: decision.at,
        requestToReview: firstReview ? daysBetween(createdAt, firstReview.at) : null,
        reviewToDecision: firstReview ? daysBetween(firstReview.at, decision.at) : null,
        requestToDecision: daysBetween(createdAt, decision.at),
        inChangesRequested: timeIn.changesRequested,
        onHold: timeIn.onHold,
    };
}

interface ReviewRow {
    tournament: StatTournament;
    review: StatReview;
    authorId: string;
    createdAt: Date;
    /** Latest assignment of the author to this tournament at or before the review, if any */
    assignedAt: Date | null;
}

function lastAssignmentBefore(tournament: StatTournament, userId: string, before: Date): Date | null {
    let latest: Date | null = null;
    for (const entry of tournament.reviewHistory ?? []) {
        if (idOf(entry.user) !== userId || entry.action === "remove") continue;
        const at = new Date(entry.createdAt);
        if (at <= before && (!latest || at > latest)) latest = at;
    }
    return latest;
}

function reviewRows(tournaments: StatTournament[]): ReviewRow[] {
    const rows: ReviewRow[] = [];
    for (const tournament of tournaments) {
        for (const review of tournament.reviews ?? []) {
            if (!review?.author) continue;
            const authorId = idOf(review.author);
            const createdAt = reviewCreatedAt(review);
            rows.push({
                tournament,
                review,
                authorId,
                createdAt,
                assignedAt: lastAssignmentBefore(tournament, authorId, createdAt),
            });
        }
    }
    return rows;
}

const turnaroundDays = (rows: ReviewRow[]) =>
    rows.filter((r) => r.assignedAt).map((r) => Math.max(0, daysBetween(r.assignedAt!, r.createdAt)));

function verdictCounts(rows: ReviewRow[]) {
    const counts = countBy(rows, (r) => r.review.vote);
    return REVIEW_VOTE_TYPES.map((vote) => ({ vote, count: counts.get(vote) ?? 0 }));
}

interface AssignmentEvent {
    tournament: StatTournament;
    userId: string;
    action: "assign" | "remove" | "initial";
    at: Date;
}

function assignmentEvents(tournaments: StatTournament[]): AssignmentEvent[] {
    return tournaments.flatMap((tournament) =>
        (tournament.reviewHistory ?? []).map((entry) => ({
            tournament,
            userId: idOf(entry.user),
            action: entry.action,
            at: new Date(entry.createdAt),
        })),
    );
}

/** Assignment numbers for one user: distinct tournaments assigned in range, and how many of those they reviewed */
function assignmentSummary(events: AssignmentEvent[], rows: ReviewRow[], userId: string, window: StatsWindow) {
    const assignedTournaments = new Set(
        events
            .filter((e) => e.userId === userId && e.action !== "remove" && inRange(e.at, window))
            .map((e) => idOf(e.tournament._id)),
    );
    const reviewedTournaments = new Set(rows.filter((r) => r.authorId === userId).map((r) => idOf(r.tournament._id)));
    const completed = [...assignedTournaments].filter((id) => reviewedTournaments.has(id)).length;
    const removals = events.filter((e) => e.userId === userId && e.action === "remove" && inRange(e.at, window)).length;

    return {
        assigned: assignedTournaments.size,
        completionRate: ratio(completed, assignedTournaments.size),
        removals,
    };
}

export function computeTournamentStats(
    tournaments: StatTournament[],
    users: Map<string, StatUser>,
    type: TournamentType,
    period: StatsPeriod,
    now: Date,
): ITournamentStatsResponse {
    const window = resolveWindow(period, now);
    const requested = tournaments.filter((t) => inRange(new Date(t.createdAt), window));
    const byStatus = countBy(requested, (t) => t.status);

    const approved = byStatus.get("badgeApproved") ?? 0;
    const rejected = byStatus.get("badgeRejected") ?? 0;

    const active = tournaments.filter((t) => t.isActive);
    const overdue = active.filter(
        (t) =>
            t.status === "reviewOngoing" &&
            t.startedReviewAt &&
            daysBetween(new Date(t.startedReviewAt), now) >= OVERDUE_DAYS,
    ).length;

    const requestMonths = countBy(requested, (t) => monthKey(new Date(t.createdAt)));
    const earliestRequest = requested.reduce<Date | null>((min, t) => {
        const d = new Date(t.createdAt);
        return !min || d < min ? d : min;
    }, null);
    const requestsPerMonth = earliestRequest
        ? monthKeys(window.since ?? earliestRequest, window.until).map((month) => ({
              month,
              count: requestMonths.get(month) ?? 0,
          }))
        : [];

    // Decisions and pipeline timing: app-created tournaments only (imported ones have no status logs)
    const timings = tournaments
        .filter((t) => !isImportedTournament(t))
        .map(pipelineTiming)
        .filter((t): t is PipelineTiming => !!t && inRange(t.decidedAt, window));

    const decisionMonths = new Map<string, { approved: number; rejected: number }>();
    for (const t of timings) {
        const key = monthKey(t.decidedAt);
        const entry = decisionMonths.get(key) ?? { approved: 0, rejected: 0 };
        entry[t.decision === "badgeApproved" ? "approved" : "rejected"]++;
        decisionMonths.set(key, entry);
    }
    const earliestDecision = timings.reduce<Date | null>(
        (min, t) => (!min || t.decidedAt < min ? t.decidedAt : min),
        null,
    );
    const decisionsPerMonth = earliestDecision
        ? monthKeys(window.since ?? earliestDecision, window.until).map((month) => ({
              month,
              ...(decisionMonths.get(month) ?? { approved: 0, rejected: 0 }),
          }))
        : [];

    const durations = (pick: (t: PipelineTiming) => number | null) =>
        summarizeDurations(timings.map(pick).filter((d): d is number => d !== null));

    const hostCounts = countBy(
        requested.flatMap((t) => (t.hosts ?? []).map(idOf)),
        (id) => id,
    );
    const topHosts = sortedCounts(hostCounts, 10).flatMap(({ label, count }) => {
        const user = users.get(label);
        return user ? [{ userId: label, username: user.username, osuId: user.osuId, count }] : [];
    });

    const countryCounts = countBy(
        requested.flatMap((t) => (t.hosts ?? []).map((id) => users.get(idOf(id))?.country)),
        (country) => (country?.code ? `${country.code}|${country.name ?? country.code}` : null),
    );
    const hostCountries = sortedCounts(countryCounts, 10).map(({ label, count }) => {
        const [code, name] = label.split("|");
        return { code, name, count };
    });

    // Winners of tournaments that ended within the range; each tournament counts once per winner
    const ended = tournaments.filter((t) => t.endDate && inRange(new Date(t.endDate), window));
    const winCounts = countBy(
        ended.flatMap((t) => [...new Set((t.winners ?? []).map(idOf))]),
        (id) => id,
    );
    const topWinners = sortedCounts(winCounts, 10).flatMap(({ label, count }) => {
        const user = users.get(label);
        return user ? [{ userId: label, username: user.username, osuId: user.osuId, count }] : [];
    });

    return {
        type,
        ...windowFields(window),
        now: {
            inReview: active.filter((t) => t.status === "reviewOngoing").length,
            changesRequested: active.filter((t) => t.status === "changesRequested").length,
            onHold: active.filter((t) => t.status === "onHold").length,
            overdue,
        },
        requested: {
            total: requested.length,
            approved,
            rejected,
            noBadgeRequested: byStatus.get("noBadgeRequested") ?? 0,
            approvalRate: ratio(approved, approved + rejected),
            imported: requested.filter(isImportedTournament).length,
        },
        statusBreakdown: TOURNAMENT_STATUSES.map((status) => ({ status, count: byStatus.get(status) ?? 0 })),
        requestsPerMonth,
        decisionsPerMonth,
        pipeline: {
            requestToReview: durations((t) => t.requestToReview),
            reviewToDecision: durations((t) => t.reviewToDecision),
            requestToDecision: durations((t) => t.requestToDecision),
            inChangesRequested: durations((t) => (t.inChangesRequested > 0 ? t.inChangesRequested : null)),
            onHold: durations((t) => (t.onHold > 0 ? t.onHold : null)),
        },
        modes: sortedCounts(
            countBy(
                requested.flatMap((t) => t.modes ?? []),
                (m) => m,
            ),
        ).flatMap(({ label, count }) => (isGameMode(label) ? [{ mode: label, count }] : [])),
        topHosts,
        hostCountries,
        topWinners,
    };
}

/** Review stats only cover app-created tournaments; pass them already filtered */
type ReviewerSummaryWithoutUser = Omit<IReviewerSummary, "user">;

/** Review stats before the reviewers' display users are attached */
export type ComputedReviewStats = Omit<IReviewStatsResponse, "reviewers"> & { reviewers: ReviewerSummaryWithoutUser[] };

export function computeReviewStats(
    tournaments: StatTournament[],
    users: Map<string, StatUser>,
    type: TournamentType,
    period: StatsPeriod,
    now: Date,
): ComputedReviewStats {
    const window = resolveWindow(period, now);
    const group = type === "tournament" ? "tc" : "cc";
    const allRows = reviewRows(tournaments);
    const rows = allRows.filter((r) => inRange(r.createdAt, window));
    const events = assignmentEvents(tournaments);
    const days = turnaroundDays(rows);

    const monthly = new Map<string, Record<ReviewVoteType, number>>();
    for (const row of rows) {
        const key = monthKey(row.createdAt);
        const entry = monthly.get(key) ?? { approve: 0, changesRequested: 0, deny: 0 };
        entry[row.review.vote]++;
        monthly.set(key, entry);
    }
    const earliest = rows.reduce<Date | null>((min, r) => (!min || r.createdAt < min ? r.createdAt : min), null);
    const reviewsPerMonth = earliest
        ? monthKeys(window.since ?? earliest, window.until).map((month) => ({
              month,
              ...(monthly.get(month) ?? { approve: 0, changesRequested: 0, deny: 0 }),
          }))
        : [];

    const turnaroundBuckets = TURNAROUND_BUCKETS.map((bucket, i) => ({
        label: bucket.label,
        count: days.filter((d) => {
            const whole = Math.floor(d);
            const min = i === 0 ? 0 : TURNAROUND_BUCKETS[i - 1].max + 1;
            return whole >= min && whole <= bucket.max;
        }).length,
    }));

    // Per-reviewer table: anyone who reviewed or was assigned within the range
    const activeIds = new Set([
        ...rows.map((r) => r.authorId),
        ...events.filter((e) => inRange(e.at, window)).map((e) => e.userId),
    ]);
    const reviewers: ReviewerSummaryWithoutUser[] = [...activeIds].flatMap((userId) => {
        const user = users.get(userId);
        if (!user) return [];
        const userRows = rows.filter((r) => r.authorId === userId);
        const lastReview = userRows.reduce<Date | null>(
            (max, r) => (!max || r.createdAt > max ? r.createdAt : max),
            null,
        );
        return [
            {
                userId,
                username: user.username,
                osuId: user.osuId,
                isActiveReviewer: user.isActiveReviewer ?? true,
                isMember: !!user.groups?.includes(group),
                reviews: userRows.length,
                ...assignmentSummary(events, allRows, userId, window),
                turnaround: summarizeDurations(turnaroundDays(userRows)),
                lastReviewAt: lastReview?.toISOString() ?? null,
            },
        ];
    });
    reviewers.sort((a, b) => b.reviews - a.reviews || b.assigned - a.assigned || a.username.localeCompare(b.username));

    const misses = countBy(
        rows.flatMap((r) => (r.review.checklist ?? []).filter((c) => !c.checked).map((c) => c.item.trim())),
        (item) => item,
    );
    const checklistMisses = sortedCounts(misses, 10).map(({ label, count }) => ({
        item: label,
        count,
        rate: rows.length ? count / rows.length : 0,
    }));

    // Picker: everyone who ever reviewed or was assigned, regardless of range
    const everIds = new Set([...allRows.map((r) => r.authorId), ...events.map((e) => e.userId)]);
    const reviewerOptions = [...everIds]
        .flatMap((userId) => {
            const user = users.get(userId);
            return user ? [{ userId, username: user.username, osuId: user.osuId }] : [];
        })
        .sort((a, b) => a.username.localeCompare(b.username));

    return {
        type,
        ...windowFields(window),
        totals: {
            reviews: rows.length,
            reviewers: new Set(rows.map((r) => r.authorId)).size,
            tournamentsReviewed: new Set(rows.map((r) => idOf(r.tournament._id))).size,
            turnaround: summarizeDurations(days),
            withinWeekRate: ratio(days.filter((d) => Math.floor(d) <= OVERDUE_DAYS).length, days.length),
        },
        verdicts: verdictCounts(rows),
        reviewsPerMonth,
        turnaroundBuckets,
        reviewers,
        checklistMisses,
        reviewerOptions,
    };
}

/** Per-user review stats; pass app-created tournaments only */
export function computeUserReviewStats(
    tournaments: StatTournament[],
    user: StatUser,
    type: TournamentType,
    period: StatsPeriod,
    now: Date,
): IUserReviewStatsResponse {
    const window = resolveWindow(period, now);
    const userId = idOf(user._id);
    const allRows = reviewRows(tournaments);
    const rows = allRows.filter((r) => r.authorId === userId && inRange(r.createdAt, window));
    const events = assignmentEvents(tournaments);

    const pendingNow = tournaments.filter(
        (t) =>
            t.isActive &&
            (t.assignedReviewers ?? []).some((id) => idOf(id) === userId) &&
            !(t.reviews ?? []).some((r) => r?.author && idOf(r.author) === userId),
    ).length;

    // Assignment table, same shape as the user details modal: assign/initial rows plus remove rows
    const reviewedAt = new Map(
        allRows.filter((r) => r.authorId === userId).map((r) => [idOf(r.tournament._id), r.createdAt]),
    );
    const assignments: IUserReviewAssignmentRow[] = events
        .filter((e) => e.userId === userId && inRange(e.at, window))
        .map((e) => {
            const tournament = { id: idOf(e.tournament._id), name: e.tournament.name, isActive: e.tournament.isActive };
            if (e.action === "remove") {
                return {
                    tournament,
                    dateAssigned: e.at.toISOString(),
                    dateReviewed: null,
                    timespan: null,
                    actionIcon: "remove" as const,
                };
            }
            const reviewed = reviewedAt.get(tournament.id) ?? null;
            return {
                tournament,
                dateAssigned: e.at.toISOString(),
                dateReviewed: reviewed?.toISOString() ?? null,
                timespan: reviewed ? formatTimespan(Math.max(0, daysBetween(e.at, reviewed))) : null,
                actionIcon: "add" as const,
            };
        })
        .sort((a, b) => b.dateAssigned.localeCompare(a.dateAssigned));

    return {
        type,
        ...windowFields(window),
        user: { userId, username: user.username, osuId: user.osuId, isActiveReviewer: user.isActiveReviewer ?? true },
        // attached by the service, which loads the full user document
        profile: null,
        summary: {
            reviews: rows.length,
            ...assignmentSummary(events, allRows, userId, window),
            turnaround: summarizeDurations(turnaroundDays(rows)),
            pendingNow,
            verdicts: verdictCounts(rows),
        },
        assignments,
    };
}

const TOURNAMENT_FIELDS =
    "name type status isActive createdAt startedReviewAt endDate modes hosts winners assignedReviewers reviewHistory logs.action logs.createdAt reviews";
const USER_FIELDS = "username osuId groups isActiveReviewer country";
/** Same fields the dashboard uses for user displays */
export const DISPLAY_USER_FIELDS = "username osuId groups coverUrl country isActiveReviewer";

class StatsService {
    private async loadTournaments(type: TournamentType): Promise<StatTournament[]> {
        // Soft-deleted tournaments are filtered out by the soft delete plugin
        // lean documents with the selected fields match StatTournament once reviews are populated
        return await Tournament.find({ type })
            .select(TOURNAMENT_FIELDS)
            .populate({ path: "reviews", model: Review, select: "author vote checklist createdAt" })
            .lean<StatTournament[]>();
    }

    private async loadUsers(ids: Iterable<string>): Promise<Map<string, StatUser>> {
        const users = await User.find({ _id: { $in: [...new Set(ids)] } })
            .select(USER_FIELDS)
            .lean<StatUser[]>();
        return new Map(users.map((u) => [idOf(u._id), u]));
    }

    public async getTournamentStats(type: TournamentType, period: StatsPeriod): Promise<ITournamentStatsResponse> {
        const tournaments = await this.loadTournaments(type);
        const users = await this.loadUsers(
            tournaments.flatMap((t) => [...(t.hosts ?? []), ...(t.winners ?? [])].map(idOf)),
        );
        return computeTournamentStats(tournaments, users, type, period, new Date());
    }

    public async getReviewStats(type: TournamentType, period: StatsPeriod): Promise<IReviewStatsResponse> {
        const tournaments = (await this.loadTournaments(type)).filter((t) => !isImportedTournament(t));
        const userIds = tournaments.flatMap((t) => [
            ...(t.reviews ?? []).flatMap((r) => (r?.author ? [idOf(r.author)] : [])),
            ...(t.reviewHistory ?? []).map((e) => idOf(e.user)),
        ]);
        const users = await this.loadUsers(userIds);
        const stats = computeReviewStats(tournaments, users, type, period, new Date());

        // full user documents (with virtuals like avatarUrl) for the reviewers table
        const displayUsers = await User.find({ _id: { $in: stats.reviewers.map((r) => r.userId) } }).select(
            DISPLAY_USER_FIELDS,
        );
        const displayById = new Map<string, IUser>(displayUsers.map((u) => [idOf(u._id), u]));

        return {
            ...stats,
            reviewers: stats.reviewers.map((r) => ({ ...r, user: displayById.get(r.userId) ?? null })),
        };
    }

    public async getUserReviewStats(
        userId: string,
        type: TournamentType,
        period: StatsPeriod,
    ): Promise<IUserReviewStatsResponse | null> {
        const users = await this.loadUsers([userId]);
        const user = users.get(userId);
        if (!user) return null;
        const tournaments = (await this.loadTournaments(type)).filter((t) => !isImportedTournament(t));
        const stats = computeUserReviewStats(tournaments, user, type, period, new Date());

        // full user document (with virtuals like avatarUrl) for the user card
        const profile = await User.findById(userId).select(DISPLAY_USER_FIELDS);
        return { ...stats, profile };
    }
}

export default new StatsService();
