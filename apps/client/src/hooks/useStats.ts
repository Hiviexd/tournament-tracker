import { useQuery } from "@tanstack/react-query";
import utils from "@tc/utils/client";
import { TournamentType } from "@tc/types/Tournament";
import {
    IReviewStatsResponse,
    ITicketStatsResponse,
    ITournamentStatsResponse,
    IUserReviewStatsResponse,
    IStatsPeriod,
} from "@tc/types/Stats";

function statsQuery(type: TournamentType, period: IStatsPeriod): string {
    const params = new URLSearchParams({ type, range: period.range });
    if (period.range === "custom" && period.from && period.to) {
        params.set("from", period.from);
        params.set("to", period.to);
    }
    return params.toString();
}

export function useTournamentStats(type: TournamentType, period: IStatsPeriod) {
    return useQuery({
        queryKey: ["stats", "tournaments", type, period.range, period.from, period.to],
        queryFn: () =>
            utils.apiQuery<ITournamentStatsResponse>({
                method: "get",
                url: `/api/stats/tournaments?${statsQuery(type, period)}`,
            }),
    });
}

export function useReviewStatsOverview(type: TournamentType, period: IStatsPeriod) {
    return useQuery({
        queryKey: ["stats", "reviews", type, period.range, period.from, period.to],
        queryFn: () =>
            utils.apiQuery<IReviewStatsResponse>({
                method: "get",
                url: `/api/stats/reviews?${statsQuery(type, period)}`,
            }),
    });
}

export function useUserReviewStats(userId: string | null, type: TournamentType, period: IStatsPeriod) {
    return useQuery({
        queryKey: ["stats", "reviews", "user", userId, type, period.range, period.from, period.to],
        queryFn: () =>
            utils.apiQuery<IUserReviewStatsResponse>({
                method: "get",
                url: `/api/stats/reviews/users/${userId}?${statsQuery(type, period)}`,
            }),
        enabled: !!userId,
    });
}

export function useTicketStats(type: TournamentType, period: IStatsPeriod) {
    return useQuery({
        queryKey: ["stats", "tickets", type, period.range, period.from, period.to],
        queryFn: () =>
            utils.apiQuery<ITicketStatsResponse>({
                method: "get",
                url: `/api/stats/tickets?${statsQuery(type, period)}`,
            }),
    });
}
