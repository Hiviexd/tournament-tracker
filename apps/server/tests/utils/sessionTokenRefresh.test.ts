import { describe, it, expect, afterEach, vi } from "vitest";
import type { TokenSession } from "../../utils/sessionTokenRefresh";
import OsuApiService from "../../services/OsuApiService";
import { refreshSessionTokens, resetSessionTokenRefreshes } from "../../utils/sessionTokenRefresh";

function expiringSession(refreshToken = "old-refresh"): TokenSession {
    return {
        expireDate: Date.now() + 60 * 1000,
        accessToken: "old-access",
        refreshToken,
        cookie: {},
    };
}

const newTokens = { access_token: "new-access", refresh_token: "new-refresh", expires_in: 86400, token_type: "Bearer" };

describe("refreshSessionTokens", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        resetSessionTokenRefreshes();
    });

    it("does nothing while the token has plenty of time left", async () => {
        const refresh = vi.spyOn(OsuApiService, "refreshToken");
        const session = expiringSession();
        session.expireDate = Date.now() + 24 * 3600 * 1000;

        expect(await refreshSessionTokens(session)).toBe("fresh");
        expect(refresh).not.toHaveBeenCalled();
    });

    it("shares one refresh between concurrent requests on the same session", async () => {
        const refresh = vi.spyOn(OsuApiService, "refreshToken").mockResolvedValue(newTokens);
        const sessions = [expiringSession(), expiringSession(), expiringSession()];

        const results = await Promise.all(sessions.map((session) => refreshSessionTokens(session)));

        expect(refresh).toHaveBeenCalledTimes(1);
        expect(results).toEqual(["refreshed", "refreshed", "refreshed"]);
        for (const session of sessions) {
            expect(session.accessToken).toBe("new-access");
            expect(session.refreshToken).toBe("new-refresh");
        }
    });

    it("reuses a finished refresh for a request still holding the old refresh token", async () => {
        const refresh = vi.spyOn(OsuApiService, "refreshToken").mockResolvedValue(newTokens);

        await refreshSessionTokens(expiringSession());
        const late = expiringSession();
        expect(await refreshSessionTokens(late)).toBe("refreshed");

        expect(refresh).toHaveBeenCalledTimes(1);
        expect(late.refreshToken).toBe("new-refresh");
    });

    it("reports a rejected refresh token so the session can be ended", async () => {
        vi.spyOn(OsuApiService, "refreshToken").mockResolvedValue({ error: "invalid_grant", statusCode: 401 });
        const session = expiringSession();

        expect(await refreshSessionTokens(session)).toBe("rejected");
        expect(session.refreshToken).toBe("old-refresh");
    });

    it("keeps the session on a transient osu! failure and retries on the next request", async () => {
        const refresh = vi
            .spyOn(OsuApiService, "refreshToken")
            .mockResolvedValueOnce({ error: "Bad Gateway", statusCode: 502 })
            .mockResolvedValueOnce(newTokens);

        const session = expiringSession();
        expect(await refreshSessionTokens(session)).toBe("failed");
        expect(session.refreshToken).toBe("old-refresh");

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await refreshSessionTokens(session)).toBe("refreshed");
        expect(refresh).toHaveBeenCalledTimes(2);
    });
});
