import { describe, expect, it } from "vitest";
import { capitalize, startCase } from "@tc/utils/text";

describe("startCase", () => {
    it.each([
        ["reviewOngoing", "Review Ongoing"],
        ["noBadgeRequested", "No Badge Requested"],
        ["hosting_ban", "Hosting Ban"],
        ["1 month tournament ban", "1 Month Tournament Ban"],
        ["FAQ", "FAQ"],
        ["HTMLParser", "HTML Parser"],
        ["3months", "3 Months"],
        ["1st place", "1st Place"],
        ["tc/cc", "Tc Cc"],
        ["don't", "Dont"],
        ["user’s café", "Users Cafe"],
        ["straße æon", "Strasse Aeon"],
        ["правила игры", "Правила Игры"],
        ["launch🎉party", "Launch 🎉 Party"],
        ["  --  ", ""],
    ])("formats %j as %j", (input, expected) => {
        expect(startCase(input)).toBe(expected);
    });

    it("returns an empty string for missing values", () => {
        expect(startCase(null)).toBe("");
        expect(startCase(undefined)).toBe("");
    });
});

describe("capitalize", () => {
    it("uppercases the first letter and lowercases the rest", () => {
        expect(capitalize("tournament")).toBe("Tournament");
        expect(capitalize("fooBAR")).toBe("Foobar");
        expect(capitalize("")).toBe("");
    });
});
