import express, { type RequestHandler } from "express";
import type { Server } from "http";
import type { AddressInfo } from "net";
import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ticketsRouter from "../../routers/ticketsRouter";
import AutoCloseTicketsJob from "../../jobs/AutoCloseTicketsJob";
import LogService from "../../services/LogService";
import Message from "../../models/messageModel";
import Ticket from "../../models/ticketModel";
import User from "../../models/userModel";
import "../../models/attachmentModel";
import { DAY_MS, embedField, HOUR_MS, sentWebhooks } from "../jobs/jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../services/UploadService", () => ({ default: { handleFileUploads: () => Promise.resolve([]) } }));
vi.mock("../../services/OsuBotService", () => ({ default: { sendAnnouncement: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generate: vi.fn(), generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));
vi.mock("../../middlewares/upload", () => {
    const handleUpload: RequestHandler = (_req, _res, next) => next();
    return { handleUpload, getUploadedFiles: () => [] };
});

class TestableJob extends AutoCloseTicketsJob {
    public run() {
        return this.execute();
    }
}

let mongo: MongoMemoryServer;
let server: Server;
let baseUrl: string;
let sessionUserId: string | undefined;
let committeeId: string;
let hostId: string;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        Object.assign(req, { session: { mongoId: sessionUserId, expireDate: Date.now() + 365 * DAY_MS } });
        res.locals.authMethod = "session";
        next();
    });
    app.use("/api/tickets", ticketsRouter);

    await new Promise<void>((resolve) => {
        server = app.listen(0, resolve);
    });
    // SAFETY: a server listening on a TCP port always reports an AddressInfo.
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api/tickets`;
}, 60_000);

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
});

beforeEach(async () => {
    const [committee, host] = await User.create([
        { osuId: 1, username: "committee", groups: ["user", "tc"], country: { code: "TN", name: "Tunisia" } },
        { osuId: 2, username: "host", groups: ["user"], country: { code: "TN", name: "Tunisia" } },
    ]);
    committeeId = committee.id;
    hostId = host.id;
    sessionUserId = committeeId;
});

afterEach(async () => {
    vi.clearAllMocks();
    await Promise.all([Ticket.deleteMany({}), Message.deleteMany({}), User.deleteMany({})]);
});

interface TicketFields {
    type?: "ticket" | "report";
    isActive?: boolean;
    threadId?: string;
    autoCloseAt?: Date;
    autoCloseBy?: string;
}

interface PatchBody {
    hours?: number | string | null;
    isActive?: boolean;
    content?: string;
    isNote?: string;
}

function createTicket(fields: TicketFields = {}) {
    return Ticket.create({ author: hostId, type: "ticket", assignedGroup: "tc", title: "Help", ...fields });
}

function scheduled(offsetMs: number) {
    return { autoCloseAt: new Date(Date.now() + offsetMs), autoCloseBy: committeeId };
}

function reload(id: Types.ObjectId) {
    return Ticket.findById(id).select("+autoCloseBy").orFail();
}

function patch(path: string, body: PatchBody) {
    return fetch(`${baseUrl}/${path}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

describe("scheduling an auto-close", () => {
    it.each([1, 24, 3 * 24, 90 * 24])("schedules in %i hours", async (hours) => {
        const ticket = await createTicket();

        const response = await patch(`${ticket.id}/autoClose`, { hours });

        expect(response.status).toBe(200);
        const saved = await reload(ticket._id);
        expect(saved.isActive).toBe(true);
        expect(Math.abs(saved.autoCloseAt!.getTime() - Date.now() - hours * HOUR_MS)).toBeLessThan(5000);
        expect(String(saved.autoCloseBy)).toBe(committeeId);
    });

    it("cancels with null hours", async () => {
        const ticket = await createTicket(scheduled(HOUR_MS));

        expect((await patch(`${ticket.id}/autoClose`, { hours: null })).status).toBe(200);

        const saved = await reload(ticket._id);
        expect(saved.autoCloseAt).toBeUndefined();
        expect(saved.autoCloseBy).toBeUndefined();
    });

    it.each([{ hours: 0 }, { hours: -1 }, { hours: 1.5 }, { hours: 90 * 24 + 1 }, { hours: "24" }, {}])(
        "rejects %j",
        async (body) => {
            const ticket = await createTicket();
            expect((await patch(`${ticket.id}/autoClose`, body)).status).toBe(400);
        },
    );

    it("rejects closed tickets", async () => {
        const ticket = await createTicket({ isActive: false });
        expect((await patch(`${ticket.id}/autoClose`, { hours: 24 })).status).toBe(400);
    });

    it("is committee-only", async () => {
        sessionUserId = hostId;
        const ticket = await createTicket();

        expect((await patch(`${ticket.id}/autoClose`, { hours: 24 })).ok).toBe(false);
        expect((await reload(ticket._id)).autoCloseAt).toBeUndefined();
    });

    it("doesn't expose who scheduled it", async () => {
        const ticket = await createTicket(scheduled(HOUR_MS));

        const body = await (await fetch(`${baseUrl}/${ticket.id}`)).json();

        expect(body.autoCloseAt).toBeDefined();
        expect(body).not.toHaveProperty("autoCloseBy");
    });
});

describe("messages on a scheduled ticket", () => {
    const content = "A long enough message";

    it.each(["author", "committee"])("cancels the auto-close when the %s replies", async (sender) => {
        if (sender === "author") sessionUserId = hostId;
        const ticket = await createTicket(scheduled(HOUR_MS));

        expect((await patch(`${ticket.id}/sendMessage`, { content, isNote: "false" })).status).toBe(200);

        const saved = await reload(ticket._id);
        expect(saved.autoCloseAt).toBeUndefined();
        expect(saved.autoCloseBy).toBeUndefined();
        expect(sentWebhooks()[0].embeds[0].footer?.text).toBe("🚫 Auto-close cancelled");
    });

    it("keeps the auto-close when a note is added", async () => {
        const ticket = await createTicket(scheduled(HOUR_MS));

        expect((await patch(`${ticket.id}/sendMessage`, { content, isNote: "true" })).status).toBe(200);

        expect((await reload(ticket._id)).autoCloseAt).toBeDefined();
        expect(sentWebhooks()[0].embeds[0].footer).toBeUndefined();
    });
});

describe("closing manually", () => {
    it("clears the schedule", async () => {
        const ticket = await createTicket(scheduled(HOUR_MS));

        expect((await patch(`${ticket.id}/toggleStatus`, { isActive: false })).status).toBe(200);

        const saved = await reload(ticket._id);
        expect(saved.isActive).toBe(false);
        expect(saved.autoCloseAt).toBeUndefined();
    });

    it("doesn't reopen a ticket that was closed in the meantime", async () => {
        const ticket = await createTicket({ isActive: false });

        expect((await patch(`${ticket.id}/toggleStatus`, { isActive: false })).status).toBe(409);

        expect((await reload(ticket._id)).isActive).toBe(false);
    });
});

describe("AutoCloseTicketsJob", () => {
    it("closes due tickets and reports only", async () => {
        const due = await createTicket({ ...scheduled(-1000), threadId: "thread-1" });
        const dueReport = await createTicket({ ...scheduled(-1000), type: "report" });
        const upcoming = await createTicket(scheduled(HOUR_MS));
        const unscheduled = await createTicket();

        await new TestableJob().run();
        await new TestableJob().run(); // nothing left to close

        for (const { _id } of [due, dueReport]) {
            const saved = await reload(_id);
            expect(saved.isActive).toBe(false);
            expect(saved.autoCloseAt).toBeUndefined();
            expect(saved.autoCloseBy).toBeUndefined();
            expect(saved.messages).toHaveLength(1);

            const message = await Message.findById(saved.messages[0]).orFail();
            expect(message.event).toBe("close");
            expect(String(message.author)).toBe(committeeId);
        }
        expect((await reload(upcoming._id)).isActive).toBe(true);
        expect((await reload(unscheduled._id)).isActive).toBe(true);

        expect(LogService.generateSystem).toHaveBeenCalledTimes(2);
        const webhooks = sentWebhooks();
        expect(webhooks.map((payload) => payload.threadId)).toEqual(["thread-1", undefined]);
        expect(webhooks[1].embeds[0].description).toContain(`https://example.test/reports/${dueReport.id}`);
        expect(embedField(webhooks[0], "Scheduled by")).toContain("committee");
    });
});
