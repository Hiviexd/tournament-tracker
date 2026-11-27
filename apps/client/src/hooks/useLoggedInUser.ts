import { useQuery } from "@tanstack/react-query";
import utils, { isApiError, shouldRetryQuery } from "@tc/utils/client";
import { IUser } from "@tc/types/User";

const UNAUTHORIZED_ATTEMPTS = 2;

export function isUnauthorized(error: Error | null): boolean {
    return isApiError(error) && error.status === 401;
}

export default function useLoggedInUser() {
    return useQuery({
        queryKey: ["loggedInUser"],
        queryFn: (): Promise<IUser> => utils.apiQuery<IUser>({ method: "get", url: "/api/users/me" }),
        retry: (failureCount, error) =>
            isUnauthorized(error) ? failureCount < UNAUTHORIZED_ATTEMPTS - 1 : shouldRetryQuery(failureCount, error),
        retryDelay: (failureCount, error) => (isUnauthorized(error) ? 0 : Math.min(1000 * 2 ** failureCount, 30_000)),
        retryOnMount: false,
        refetchOnMount: (query) => !isUnauthorized(query.state.error),
        refetchOnWindowFocus: (query) => !isUnauthorized(query.state.error),
        refetchOnReconnect: (query) => !isUnauthorized(query.state.error),
    });
}
