import React from "react";
import { IUser } from "@tc/types/User";
import { IVote, VoteType } from "@tc/types/Vote";
import { IVoting } from "@tc/types/Voting";
import { ITournament, TournamentStatus } from "@tc/types/Tournament";
import { IconProp } from "@fortawesome/fontawesome-svg-core";
import { notifications } from "@mantine/notifications";
import axios from "axios";
import { isPlainObject, isString, PAYLOAD_TOO_LARGE_ERROR } from "./common";
export interface ApiResponse<T = any> {
    data?: T;
    message?: string;
    error?: string;
    status?: number;
}

/**
 * Handle a mutation response and emit a notification
 * @param response The response from the mutation
 * @returns The data from the response
 */
export const handleMutationResponse = <T>(response: ApiResponse<T>): T => {
    const successMessage = response.message || "Action successful!";
    if (response.error) {
        notifications.show({
            title: response.status ? `Error (${response.status})` : "Error",
            message: response.error,
            color: "red",
        });
        throw new Error(response.error);
    }

    notifications.show({
        title: "Success",
        message: successMessage,
        color: "green",
    });

    if (response.data !== undefined) return response.data;
    // SAFETY: mutation endpoints that omit `data` return the entity as the top-level JSON body.
    return response as T;
};

/**
 * Copy text to clipboard and emit a notification
 * @param text The text to copy
 * @warning Use `CopyActionIcon` or `CopyButton` components instead of this whenever possible
 */
export const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    notifications.show({
        title: "Success",
        message: "Copied to clipboard!",
        color: "green",
    });
};

type TournamentStatusStyle = { color: string; icon: IconProp };

/**
 * Get tournament status styles (color and icon)
 * @param status The tournament status
 * @returns Object containing color and icon for the status
 */
export const getTournamentStatusStyles = (status: TournamentStatus): TournamentStatusStyle => {
    switch (status) {
        case "supportRequestReceived":
            return { color: "violet", icon: "inbox" };
        case "screeningConcluded":
            return { color: "info", icon: "search" };
        case "reviewOngoing":
            return { color: "yellow", icon: "clock" };
        case "onHold":
            return { color: "pink", icon: "pause" };
        case "changesRequested":
            return { color: "orange", icon: "edit" };
        case "badgeApproved":
            return { color: "success", icon: "check-circle" };
        case "badgeRejected":
            return { color: "danger", icon: "times-circle" };
        case "noBadgeRequested":
            return { color: "gray", icon: "question-circle" };
        default:
            return { color: "gray", icon: "circle" };
    }
};

/**
 * Build Select options for choosing a reviewer: committee users in the correct group (tc/cc),
 * excluding those already in currentReviewerIds, and including only isActiveReviewer or the current user.
 */
export function getReviewerCommitteeOptions(
    tournament: ITournament,
    committeeUsers: IUser[] | undefined,
    currentReviewerIds: string[],
    currentUserId?: string,
): { value: string; label: string }[] {
    if (!committeeUsers) return [];

    const reviewerGroup = tournament.type === "tournament" ? "tc" : "cc";

    return committeeUsers
        .filter(
            (committeeUser) =>
                committeeUser.groups.includes(reviewerGroup) &&
                !currentReviewerIds.includes(committeeUser.id) &&
                (committeeUser.isActiveReviewer || committeeUser.id === currentUserId),
        )
        .map((committeeUser) => ({
            value: committeeUser.id,
            label: committeeUser.username,
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Check if the user has the required permissions to view a component
 * Hierarchy: dev (full override) -> admin (bypasses all except "dev") -> everyone else
 * @param user The user object
 * @param permissions Array of permissions required to view the component
 */
export function hasRequiredPermissions(user: IUser | null, permissions: string[]): boolean {
    // No permissions required
    if (!permissions.length) return true;

    // No user, only allow if no permissions are required
    if (!user) return !permissions.length;

    // Dev is the true full override
    if (user.isDev) return true;

    // Admin bypasses all non-dev requirements (committee, admin, etc.)
    if (user.isAdmin && !permissions.includes("dev")) return true;

    // Check if user has the required permissions
    if (
        (permissions.includes("admin") && !user.isAdmin) ||
        (permissions.includes("committee") && !user.isCommittee) ||
        (permissions.includes("dev") && !user.isDev)
    )
        return false;

    return true;
}

/**
 * Convert a hex color to HSL
 */
export function hexToHsl(hex: string): [number, number, number] {
    // Remove # if present
    hex = hex.replace("#", "");

    // Convert hex to RGB
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;

    // Find greatest and smallest channel values
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);

    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

        switch (max) {
            case r:
                h = (g - b) / d + (g < b ? 6 : 0);
                break;
            case g:
                h = (b - r) / d + 2;
                break;
            case b:
                h = (r - g) / d + 4;
                break;
        }

        h /= 6;
    }

    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Convert HSL to a hex color
 * @param h Hue
 * @param s Saturation (between 0 and 1)
 * @param l Lightness (between 0 and 1)
 */
export function hslToHex(h: number, s: number, l: number): string {
    h /= 360;

    let r, g, b;

    if (s === 0) {
        r = g = b = l;
    } else {
        const hue2rgb = (p: number, q: number, t: number) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };

        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;

        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
    }

    const toHex = (x: number) => {
        const hex = Math.round(x * 255).toString(16);
        return hex.length === 1 ? "0" + hex : hex;
    };

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function getInitialVoteData(voting: IVoting, userVote?: IVote): VoteType {
    if (userVote) {
        return userVote.data;
    }

    switch (voting.type) {
        case "classic":
            return { type: "classic", option: 0 };
        case "binary":
            return { type: "binary", score: 0 };
        case "binary-strict":
            return { type: "binary-strict", score: voting.allowNeutralVotes ? 0 : 1 };
        case "variable":
            return {
                type: "variable",
                scores: voting.options.map((_, index) => ({
                    optionIndex: index,
                    score: 0,
                })),
            };
        case "ranked-choice":
            return {
                type: "ranked-choice",
                scores: voting.options.map((_, index) => ({
                    optionIndex: index,
                    score: 0,
                })),
            };
    }
}

/**
 * OutBounce easing function - replicates osu!stable's OutBounce easing
 * @param t Progress (0-1)
 * @returns Eased value
 * @see https://easings.net/#easeOutBounce
 */
export function easingOutBounce(t: number): number {
    const n1 = 7.5625;
    const d1 = 2.75;

    if (t < 1 / d1) {
        return n1 * t * t;
    } else if (t < 2 / d1) {
        return n1 * (t -= 1.5 / d1) * t + 0.75;
    } else if (t < 2.5 / d1) {
        return n1 * (t -= 2.25 / d1) * t + 0.9375;
    } else {
        return n1 * (t -= 2.625 / d1) * t + 0.984375;
    }
}

/**
 * OutCubic easing function - replicates osu!stable's OutCubic easing
 * @param t Progress (0-1)
 * @returns Eased value
 * @see https://easings.net/#easeOutCubic
 */
export function easingOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

/**
 * Handle an API error
 * @param error The error object
 * @returns The error object
 */
export const handleApiError = (error: any) => {
    const status = error.response?.status || 500;
    const data = error.response?.data;
    const body = isPlainObject(data) ? data : undefined;
    const bodyError = body && "error" in body && isString(body.error) ? body.error : undefined;
    const bodyMessage = body && "message" in body && isString(body.message) ? body.message : undefined;

    return {
        error: bodyError || bodyMessage || (status === 413 ? PAYLOAD_TOO_LARGE_ERROR : error.message) || "Unknown error",
        status,
        message: bodyMessage,
    };
};

export type ApiCallParams = {
    method: "get" | "post" | "put" | "patch" | "delete";
    url: string;
    data?: any;
    params?: any;
    headers?: any;
    responseType?: string;
};

async function request({ method, url, data, params, headers, responseType }: ApiCallParams): Promise<any> {
    const config: any = { headers };

    if (params) config.params = params;
    if (responseType) config.responseType = responseType;

    let response: any;

    if (method === "get" || method === "delete") {
        response = await axios[method](url, config);
    } else {
        response = await axios[method](url, data, config);
    }

    return responseType ? response : response.data;
}

/**
 * API call handler. Never throws: failures are returned as `{ error, status, message }` (use `apiQuery` in queryFns).
 * @example
 *   const result = await apiCall<IVoting[]>({ method: "get", url: "/api/votes" });
 *   // result is IVoting[] | ApiResponse<IVoting[]>
 */
export const apiCall = async <T = any>(params: ApiCallParams): Promise<T | ApiResponse<T> | any> => {
    try {
        return await request(params);
    } catch (error: any) {
        return handleApiError(error);
    }
};

export class ApiError extends Error {
    readonly status: number;
    readonly details?: string;

    constructor({ error, status, message }: { error: string; status: number; message?: string }) {
        super(error);
        this.name = "ApiError";
        this.status = status;
        this.details = message;
    }
}

export function isApiError(error: Error | null): error is ApiError {
    return error instanceof ApiError;
}

/** Like `apiCall`, but throws an `ApiError` so React Query keeps the last good data and retries */
export const apiQuery = async <T = any>(params: ApiCallParams): Promise<T | any> => {
    try {
        return await request(params);
    } catch (error: any) {
        throw new ApiError(handleApiError(error));
    }
};

const MAX_QUERY_RETRIES = 3;

/** Retry transient failures (network, 5xx, 408, 429), not other 4xx */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
    if (failureCount >= MAX_QUERY_RETRIES) return false;
    if (!isApiError(error)) return true;
    return error.status >= 500 || error.status === 408 || error.status === 429;
}

/**
 * Check if a link is an external link
 * @param link Link to check
 */
export function isExternalLink(link: string): boolean {
    return link.startsWith("http") || link.startsWith("//") || link.startsWith("mailto:") || link.startsWith("tel:");
}

/**
 * Formats a list of React elements using Intl.ListFormat logic
 * @param elements Array of React elements to format
 * @param options Optional formatting options
 * @returns Array of React elements with proper separators
 */
export function formatElementsList(
    elements: React.ReactNode[],
    options: { style?: "long" | "short" | "narrow"; type?: "conjunction" | "disjunction" | "unit" } = {},
): React.ReactNode[] {
    if (!elements || elements.length === 0) return [];
    if (elements.length === 1) return elements;

    const { style = "long", type = "conjunction" } = options;
    const formatter = new Intl.ListFormat("en", { style, type });

    const result: React.ReactNode[] = [];

    if (elements.length === 2) {
        // For 2 items: "A and B" or "A or B"
        const sampleFormatted = formatter.format(["A", "B"]);
        const separator = sampleFormatted.replace("A", "").replace("B", "").trim();

        result.push(elements[0]);
        result.push(` ${separator} `);
        result.push(elements[1]);
    } else {
        // For 3+ items: "A, B, and C"
        const sampleFormatted = formatter.format(["A", "B", "C"]);
        // Extract the pattern between B and C
        const bToCPattern = sampleFormatted.substring(sampleFormatted.indexOf("B") + 1, sampleFormatted.indexOf("C"));

        for (let i = 0; i < elements.length; i++) {
            result.push(elements[i]);

            if (i < elements.length - 2) {
                // Regular separator (comma)
                result.push(", ");
            } else if (i === elements.length - 2) {
                // Last separator (", and" or similar)
                result.push(bToCPattern);
            }
        }
    }

    return result;
}
