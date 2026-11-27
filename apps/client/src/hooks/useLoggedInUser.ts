import { useQuery } from "@tanstack/react-query";
import utils, { isNumber, isPlainObject } from "@tc/utils/client";
import { IUser } from "@tc/types/User";

const UNAUTHORIZED_ATTEMPTS = 2;

/** Shape returned by `apiCall` when the request fails (see `handleApiError`). */
type ApiCallError = { error: string; status: number; message?: string };

export type LoggedInUserResult = IUser | ApiCallError;

// Plain boolean rather than a type guard: a guard would also narrow away non-401 errors
// (which share the same shape) from the query result.
function isUnauthorized(value: LoggedInUserResult | Error | null): boolean {
    return isPlainObject(value) && "status" in value && isNumber(value.status) && value.status === 401;
}

export default function useLoggedInUser() {
    return useQuery({
        queryKey: ["loggedInUser"],
        queryFn: async (): Promise<LoggedInUserResult> => {
            const result: LoggedInUserResult = await utils.apiCall({
                method: "get",
                url: "/api/users/me",
            });

            if (isUnauthorized(result)) {
                throw result;
            }

            return result;
        },
        retry: (failureCount, error) =>
            isUnauthorized(error) ? failureCount < UNAUTHORIZED_ATTEMPTS - 1 : failureCount < 3,
        retryDelay: (failureCount, error) => (isUnauthorized(error) ? 0 : Math.min(1000 * 2 ** failureCount, 30_000)),
        retryOnMount: false,
        refetchOnMount: (query) => !isUnauthorized(query.state.error),
        refetchOnWindowFocus: (query) => !isUnauthorized(query.state.error),
        refetchOnReconnect: (query) => !isUnauthorized(query.state.error),
    });
}
