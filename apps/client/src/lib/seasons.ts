export type Season =
    | "birthday"
    | "newYear"
    | "lunarNewYear"
    | "valentines"
    | "stPatricks"
    | "easter"
    | "spring"
    | "summer"
    | "autumn"
    | "halloween"
    | "christmas";

// Hardcoded: Intl's `ca-chinese` calendar is a day off when the new moon is near midnight in Beijing (2027, 2030)
const LUNAR_NEW_YEAR = new Map<number, [month: number, day: number]>([
    [2026, [2, 17]],
    [2027, [2, 6]],
    [2028, [1, 26]],
    [2029, [2, 13]],
    [2030, [2, 3]],
    [2031, [1, 23]],
    [2032, [2, 11]],
    [2033, [1, 31]],
    [2034, [2, 19]],
    [2035, [2, 8]],
    [2036, [1, 28]],
    [2037, [2, 15]],
    [2038, [2, 4]],
    [2039, [1, 24]],
    [2040, [2, 12]],
    [2041, [2, 1]],
    [2042, [1, 22]],
    [2043, [2, 10]],
    [2044, [1, 30]],
    [2045, [2, 17]],
]);

/** Gregorian Easter Sunday (Meeus/Jones/Butcher) */
export function getEasterSunday(year: number): [month: number, day: number] {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return [month, day];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function daysFrom(date: Date, month: number, day: number) {
    const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const anchor = Date.UTC(date.getFullYear(), month - 1, day);
    return Math.round((today - anchor) / DAY_MS);
}

/** Checks if a date is within a certain number of days before and after an anchor date. 
 * @param date - The date to check
 * @param anchor - The anchor date `[month, day]`
 * @param before - The number of days before the anchor date
 * @param after - The number of days after the anchor date
 * @returns True if the date is within the range, false otherwise
*/
function within(date: Date, anchor: [number, number] | undefined, before: number, after: number) {
    if (!anchor) return false;
    const offset = daysFrom(date, anchor[0], anchor[1]);
    return offset >= -before && offset <= after;
}

// First match wins, so short windows come before the longer ones they overlap.
export function getActiveSeason(date: Date = new Date()): Season | null {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    if (within(date, [2, 25], 0, 0)) return "birthday"; // first internal release
    if (within(date, [2, 14], 1, 0)) return "valentines";
    if (within(date, LUNAR_NEW_YEAR.get(year), 2, 7)) return "lunarNewYear";
    if (within(date, [1, 1], 0, 6)) return "newYear";
    if (within(date, [3, 17], 2, 0)) return "stPatricks";
    if (within(date, getEasterSunday(year), 2, 1)) return "easter"; // Good Friday to Easter Monday
    if ((month === 3 && date.getDate() >= 20) || month === 4 || month === 5) return "spring";
    if (month >= 6 && month <= 8) return "summer";
    if (month === 9) return "autumn";
    if (month === 10) return "halloween";
    if (month === 12) return "christmas";
    return null;
}
