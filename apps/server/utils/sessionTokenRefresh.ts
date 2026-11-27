import type { Session } from "express-session";
import utils from "@tc/utils/server";
import OsuApiService from "../services/OsuApiService";
import { IOsuAuthResponse } from "@tc/types/OsuApi";
import { ErrorResponse } from "@tc/types/Responses";

const REFRESH_WINDOW_MS = 2 * 3600 * 1000;
const RESULT_TTL_MS = 60 * 1000;

export type TokenSession = Pick<Session, "expireDate" | "accessToken" | "refreshToken"> & {
    cookie: { maxAge?: number };
};

type RefreshOutcome = { ok: true; tokens: IOsuAuthResponse } | { ok: false; rejected: boolean };

const refreshes = new Map<string, Promise<RefreshOutcome>>();

function isRejection(error: ErrorResponse): boolean {
    const status = error.statusCode;
    return status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function startRefresh(refreshToken: string): Promise<RefreshOutcome> {
    const pending = OsuApiService.refreshToken(refreshToken).then(
        (response): RefreshOutcome => {
            if (!response) return { ok: false, rejected: false };
            if (OsuApiService.isOsuResponseError(response)) return { ok: false, rejected: isRejection(response) };
            return { ok: true, tokens: response };
        },
        (): RefreshOutcome => ({ ok: false, rejected: false }),
    );

    refreshes.set(refreshToken, pending);
    void pending.then((outcome) => {
        // Forget transient failures right away so the next request retries
        const ttl = outcome.ok || outcome.rejected ? RESULT_TTL_MS : 0;
        setTimeout(() => refreshes.delete(refreshToken), ttl).unref?.();
    });

    return pending;
}

export type SessionRefreshResult = "fresh" | "refreshed" | "failed" | "rejected";

/**
 * Refresh the session's osu! tokens if close to expiry. Concurrent requests share one refresh, since
 * osu! rotates refresh tokens and every refresh after the first would fail.
 * `failed` is transient (session kept); `rejected` means the caller should end the session.
 */
export async function refreshSessionTokens(session: TokenSession): Promise<SessionRefreshResult> {
    if (!session.expireDate || Date.now() < session.expireDate - REFRESH_WINDOW_MS) return "fresh";
    if (!session.refreshToken) return "rejected";

    const outcome = await (refreshes.get(session.refreshToken) ?? startRefresh(session.refreshToken));

    if (outcome.ok) {
        utils.setSession(session, outcome.tokens);
        return "refreshed";
    }

    return outcome.rejected ? "rejected" : "failed";
}

export function resetSessionTokenRefreshes() {
    refreshes.clear();
}
