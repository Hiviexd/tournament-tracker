import { afterEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import type { Request, Response } from "express";
import type { IUser } from "@tc/types/User";
import TemplatesController from "../../controllers/TemplatesController";
import Template from "../../models/templateModel";
import { stubCollectionReads } from "../utils/stubCollection";

vi.mock("../../services/LogService", () => ({ default: { generate: vi.fn() } }));

afterEach(() => {
    vi.restoreAllMocks();
});

/** Creates a template and returns the category it was saved with */
async function createWithCategory(category: string, existing: string[] = []) {
    stubCollectionReads(
        Template,
        existing.map((name) => ({ _id: new Types.ObjectId(), category: name })),
    );
    const findOne = vi.spyOn(Template, "findOne");
    vi.spyOn(Template.prototype, "save").mockResolvedValue(undefined);

    const json = vi.fn();
    const req: Partial<Request> = { body: { name: "Example", content: "Example content", category } };
    // SAFETY: create only reads id from the current user.
    const res: Partial<Response> = { locals: { user: { id: "admin-id" } as IUser }, json };

    // SAFETY: create only uses the body, locals and json provided here.
    await TemplatesController.create(req as Request, res as Response);
    return { category: json.mock.calls[0][0].template.category, filter: findOne.mock.calls[0][0]?.category };
}

describe("template categories", () => {
    it.each(["FAQ", "Don'ts", "TC/CC", "Café"])("keeps %j as typed", async (category) => {
        expect((await createWithCategory(category)).category).toBe(category);
    });

    it("cleans up extra whitespace", async () => {
        expect((await createWithCategory("  Report   Responses ")).category).toBe("Report Responses");
    });

    it("reuses the capitalization of an existing category", async () => {
        expect((await createWithCategory("faq", ["FAQ"])).category).toBe("FAQ");
    });

    it("looks for the whole category, ignoring case and treating symbols literally", async () => {
        const { filter } = await createWithCategory("Q&A (old)");

        expect(filter).toEqual(/^Q&A \(old\)$/i);
    });
});
