import dayjs from "dayjs";
import { GameMode } from "@tc/types/Tournament";

export const MODE_NAMES = {
    osu: "osu!",
    taiko: "osu!taiko",
    catch: "osu!catch",
    mania: "osu!mania",
} as const satisfies Record<GameMode, string>;

/** "2026-03" -> "Mar '26" */
export function formatMonth(month: string): string {
    return dayjs(`${month}-01`).format("MMM 'YY");
}

export function formatDays(days: number | null): string {
    if (days === null) return "—";
    if (days < 1) return "< 1 day";
    const rounded = Math.round(days * 10) / 10;
    return `${rounded} day${rounded === 1 ? "" : "s"}`;
}

export function formatPercent(rate: number | null): string {
    return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}

export const VERDICT_META = {
    approve: { label: "Approve", color: "success.6" },
    changesRequested: { label: "Changes Requested", color: "warning.6" },
    deny: { label: "Deny", color: "danger.6" },
} as const;
