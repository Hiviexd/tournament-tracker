import { useQuery } from "@tanstack/react-query";
import utils from "@tc/utils/client";
import { TournamentType } from "@tc/types/Tournament";
import {
    IReviewStatsResponse,
    ITicketStatsResponse,
    ITournamentStatsResponse,
    IUserReviewStatsResponse,
    StatsRange,
} from "@tc/types/Stats";

export function useTournamentStats(type: TournamentType, range: StatsRange) {
    return useQuery({
        queryKey: ["stats", "tournaments", type, range],
        queryFn: () =>
            utils.apiQuery<ITournamentStatsResponse>({
                method: "get",
                url: `/api/stats/tournaments?type=${type}&range=${range}`,
            }),
    });
}

export function useReviewStatsOverview(type: TournamentType, range: StatsRange) {
    return useQuery({
        queryKey: ["stats", "reviews", type, range],
        queryFn: () =>
            utils.apiQuery<IReviewStatsResponse>({
                method: "get",
                url: `/api/stats/reviews?type=${type}&range=${range}`,
            }),
    });
}

export function useUserReviewStats(userId: string | null, type: TournamentType, range: StatsRange) {
    return useQuery({
        queryKey: ["stats", "reviews", "user", userId, type, range],
        queryFn: () =>
            utils.apiQuery<IUserReviewStatsResponse>({
                method: "get",
                url: `/api/stats/reviews/users/${userId}?type=${type}&range=${range}`,
            }),
        enabled: !!userId,
    });
}

export function useTicketStats(type: TournamentType, range: StatsRange) {
    return useQuery({
        queryKey: ["stats", "tickets", type, range],
        queryFn: () =>
            utils.apiQuery<ITicketStatsResponse>({
                method: "get",
                url: `/api/stats/tickets?type=${type}&range=${range}`,
            }),
    });
}
