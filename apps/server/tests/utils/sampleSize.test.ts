import { describe, expect, it } from "vitest";
import { sampleSize } from "../../utils/sampleSize";

describe("sampleSize", () => {
    it("picks the requested number of distinct items without changing the input", () => {
        const items = [1, 2, 3, 4, 5];
        const picked = sampleSize(items, 3);

        expect(new Set(picked).size).toBe(3);
        expect(picked.every((item) => items.includes(item))).toBe(true);
        expect(items).toEqual([1, 2, 3, 4, 5]);
    });

    it("returns everything when asked for more than there is", () => {
        expect(sampleSize([1, 2], 5).sort()).toEqual([1, 2]);
    });

    it("returns nothing for a zero or negative size", () => {
        expect(sampleSize([1, 2], 0)).toEqual([]);
        expect(sampleSize([1, 2], -1)).toEqual([]);
    });
});
