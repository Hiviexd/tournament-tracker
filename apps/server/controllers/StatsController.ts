import { Request, Response } from "express";
import { Types } from "mongoose";
import { TOURNAMENT_TYPES, TournamentType } from "@tc/types/Tournament";
import { STATS_RANGES, StatsRange } from "@tc/types/Stats";
import StatsService from "../services/StatsService";
import TicketStatsService from "../services/TicketStatsService";

const isOneOf = <T extends string>(value: string, allowed: readonly T[]): value is T =>
    allowed.some((option) => option === value);

/** Read `type` and `range` from the query, or null when either is invalid */
function parseQuery(req: Request): { type: TournamentType; range: StatsRange } | null {
    const type = String(req.query.type ?? "tournament");
    const range = String(req.query.range ?? "6m");
    if (!isOneOf(type, TOURNAMENT_TYPES) || !isOneOf(range, STATS_RANGES)) return null;
    return { type, range };
}

class StatsController {
    /** GET tournament stats */
    public async tournaments(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await StatsService.getTournamentStats(query.type, query.range));
    }

    /** GET review stats */
    public async reviews(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await StatsService.getReviewStats(query.type, query.range));
    }

    /** GET review stats for one user */
    public async userReviews(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        const { userId } = req.params;
        if (!Types.ObjectId.isValid(userId)) return res.status(400).json({ error: "Invalid user ID" });

        const stats = await StatsService.getUserReviewStats(userId, query.type, query.range);
        if (!stats) return res.status(404).json({ error: "User not found" });

        res.json(stats);
    }

    /** GET ticket and report stats */
    public async tickets(req: Request, res: Response) {
        const query = parseQuery(req);
        if (!query) return res.status(400).json({ error: "Invalid type or range" });

        res.json(await TicketStatsService.getTicketStats(query.type, query.range));
    }
}

export default new StatsController();
