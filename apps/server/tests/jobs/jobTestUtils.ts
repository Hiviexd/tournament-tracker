import { vi } from "vitest";
import NotificationDispatchService from "../../services/NotificationDispatchService";
import type { IDiscordNotificationPayload } from "@tc/types/NotificationJob";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;

type MockQuery<T> = Promise<T> & {
    populate: () => MockQuery<T>;
    select: () => MockQuery<T>;
};

/**
 * A stand-in for a mongoose query: awaitable, with chainable `populate`/`select` that keep the same result.
 */
export function mockQuery<T>(result: T): MockQuery<T> {
    const query: MockQuery<T> = Object.assign(Promise.resolve(result), {
        populate: () => query,
        select: () => query,
    });
    return query;
}

/**
 * Make a mocked model method (e.g. `Tournament.find`) return a query resolving to `result`.
 * Typed loosely on purpose: jobs only await the query and chain `populate`/`select`.
 */
export function returnQuery<T>(method: (...args: never[]) => void, result: T): void {
    vi.mocked(method).mockImplementation(() => mockQuery(result));
}

/**
 * Payloads of every Discord webhook sent so far. Test files must mock NotificationDispatchService,
 * which the real WebhookBuilder enqueues into.
 */
export function sentWebhooks(): IDiscordNotificationPayload[] {
    return vi.mocked(NotificationDispatchService.enqueueDiscordWebhook).mock.calls.map(([payload]) => payload);
}

/** Freeze `Date` (and so dayjs) at a fixed instant, leaving timers and promises untouched */
export function freezeTime(now: Date): void {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
}

export function daysBefore(now: Date, days: number): Date {
    return new Date(now.getTime() - days * DAY_MS);
}

/** Field value of the first embed of a webhook payload */
export function embedField(payload: IDiscordNotificationPayload, name: string): string | undefined {
    return payload.embeds[0]?.fields?.find((field) => field.name === name)?.value;
}
