/** Shared so the client can render a full page of skeletons matching the server's page size. */
export const PAGE_SIZES = {
    tournaments: 30,
    logs: 50,
    resources: 20,
    tickets: 12,
    votings: 10,
    notificationJobs: 50,
    watchlist: 30,
} as const;
