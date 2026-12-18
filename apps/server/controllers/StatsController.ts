import { Request, Response } from "express";
import { Types } from "mongoose";
import { TOURNAMENT_TYPES, TournamentType } from "@tc/types/Tournament";
import { STATS_RANGES, StatsRange } from "@tc/types/Stats";
import StatsService, { StatsPeriod } from "../services/StatsService";
import TicketStatsService from "../services/TicketStatsService";

const isOneOf = <T extends string>(value: string, allowed: readonly T[]): value is T =>
    allowed.some((option) => option === value);

const DAY_MS = 24 * 60 * 60 * 1000;

/** A YYYY-MM-DD date as the start of that day (UTC), or null when it isn't a real date */
function parseDay(value: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

/** A preset range, or `from`/`to` (inclusive days) for a custom one; null when invalid */
function parsePeriod(range: StatsRange, query: Request["query"]): StatsPeriod | null {
    if (range !== "custom") return { range };
    const from = parseDay(String(query.from ?? ""));
    const to = parseDay(String(query.to ?? ""));
    if (!from || !to || from > to) return null;
    return { range, from, to: new Date(to.getTime() + DAY_MS - 1) };
}

/** Read `type` and the period (`range`, plus `from`/`to` when custom) from the query, or null when invalid */
function parseQuery(req: Request): { type: TournamentType; period: StatsPeriod } | null {
    const type = String(req.query.type ?? "tournament");
    const range = String(req.query.range ?? "6m");
    if (!isOneOf(type, TOURNAMENT_TYPES) || !isOneOf(range, STATS_RANGES)) return null;
    const period = parsePeriod(range, req.query);
    return period ? { type, period } : null;
}

class StatsController {
    /** GET tournament stats */
    public async tournaments(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await StatsService.getTournamentStats(query.type, query.period));
    }

    /** GET review stats */
    public async reviews(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await StatsService.getReviewStats(query.type, query.period));
    }

    /** GET review stats for one user */
    public async userReviews(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        const { userId } = req.params;
        if (!Types.ObjectId.isValid(userId)) return res.status(400).json({ error: "Invalid user ID" });

        const stats = await StatsService.getUserReviewStats(userId, query.type, query.period);
        if (!stats) return res.status(404).json({ error: "User not found" });

        res.json(stats);
    }

    /** GET ticket and report stats */
    public async tickets(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await TicketStatsService.getTicketStats(query.type, query.period));
    }
}

export default new StatsController();
