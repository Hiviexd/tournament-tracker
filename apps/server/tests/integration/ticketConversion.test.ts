import express, { type RequestHandler } from "express";
import type { Server } from "http";
import type { AddressInfo } from "net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ticketsRouter from "../../routers/ticketsRouter";
import Message from "../../models/messageModel";
import Ticket from "../../models/ticketModel";
import User from "../../models/userModel";
import "../../models/attachmentModel";
import { DAY_MS, embedField, sentWebhooks } from "../jobs/jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../services/UploadService", () => ({ default: { handleFileUploads: () => Promise.resolve([]) } }));
vi.mock("../../services/OsuBotService", () => ({ default: { sendAnnouncement: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generate: vi.fn(), generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));
vi.mock("../../middlewares/upload", () => {
    const handleUpload: RequestHandler = (_req, _res, next) => next();
    return { handleUpload, getUploadedFiles: () => [] };
});

const TOURNAMENT_TARGET = {
    targetTournamentName: "Some Tournament",
    targetTournamentLink: "https://osu.ppy.sh/community/forums/topics/123",
};

let mongo: MongoMemoryServer;
let server: Server;
let baseUrl: string;
let sessionUserId: string | undefined;
let adminId: string;
let committeeId: string;
let hostId: string;
let targetId: string;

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
    const country = { code: "TN", name: "Tunisia" };
    const [admin, committee, host, target] = await User.create([
        { osuId: 1, username: "admin", groups: ["user", "admin"], country },
        { osuId: 2, username: "committee", groups: ["user", "tc"], country },
        { osuId: 3, username: "host", groups: ["user"], country },
        { osuId: 4, username: "target", groups: ["user"], country },
    ]);
    adminId = admin.id;
    committeeId = committee.id;
    hostId = host.id;
    targetId = target.id;
    sessionUserId = adminId;
});

afterEach(async () => {
    vi.clearAllMocks();
    await Promise.all([Ticket.deleteMany({}), Message.deleteMany({}), User.deleteMany({})]);
});

async function createTicket(fields: { assignedGroup?: string; threadId?: string } = {}) {
    const message = await Message.create({ author: hostId, content: "This player is misbehaving" });
    return Ticket.create({
        author: hostId,
        type: "ticket",
        assignedGroup: "tc",
        title: "Help",
        messages: [message.id],
        ...fields,
    });
}

function convert(ticketId: string, body: Record<string, string>) {
    return fetch(`${baseUrl}/${ticketId}/convertToReport`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

describe("converting a ticket to a report", () => {
    it("targets a user", async () => {
        const ticket = await createTicket({ threadId: "thread-1" });

        expect((await convert(ticket.id, { targetUserId: targetId })).status).toBe(200);

        const saved = await Ticket.findById(ticket._id).orFail();
        expect(saved.type).toBe("report");
        expect(saved.title).toBe("User Report #18");
        expect(String(saved.targetUser)).toBe(targetId);
        expect(saved.messages).toEqual(ticket.messages);

        await vi.waitFor(() => expect(sentWebhooks()).toHaveLength(1));
        const [webhook] = sentWebhooks();
        expect(webhook.threadId).toBe("thread-1");
        expect(webhook.embeds[0].description).toContain(`https://example.test/reports/${ticket.id}`);
        expect(embedField(webhook, "Target User")).toContain("target");
    });

    it.each([
        ["tc", "Tournament Report #18"],
        ["cc", "Contest Report #18"],
    ])("targets a tournament or contest (%s)", async (assignedGroup, title) => {
        const ticket = await createTicket({ assignedGroup });

        expect((await convert(ticket.id, TOURNAMENT_TARGET)).status).toBe(200);

        const saved = await Ticket.findById(ticket._id).orFail();
        expect(saved.title).toBe(title);
        expect(saved).toMatchObject(TOURNAMENT_TARGET);
    });

    it("keeps report numbers sequential", async () => {
        sessionUserId = committeeId; // not rate limited
        const createReport = async () => {
            const response = await fetch(`${baseUrl}/create`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: "report",
                    assignedGroup: "tc",
                    message: "A long enough message",
                    targetUserId: targetId,
                }),
            });
            expect(response.status).toBe(200);
        };
        const convertTicket = async () => {
            const ticket = await createTicket();
            sessionUserId = adminId;
            expect((await convert(ticket.id, TOURNAMENT_TARGET)).status).toBe(200);
            sessionUserId = committeeId;
        };

        const olderTicket = await createTicket(); // tickets don't take up a number until converted
        await createReport();
        await convertTicket();
        await createReport();
        sessionUserId = adminId;
        expect((await convert(olderTicket.id, { targetUserId: targetId })).status).toBe(200);
        sessionUserId = committeeId;
        await createReport();

        const titles = await Ticket.find({ type: "report" }).distinct("title");
        expect(titles.toSorted()).toEqual([
            "Tournament Report #19",
            "User Report #18",
            "User Report #20",
            "User Report #21",
            "User Report #22",
        ]);
    });

    it("hides it from everyone but the author and committee", async () => {
        const ticket = await createTicket();
        await convert(ticket.id, { targetUserId: targetId });

        const statuses: number[] = [];
        for (const viewer of [undefined, targetId, hostId, committeeId]) {
            sessionUserId = viewer;
            statuses.push((await fetch(`${baseUrl}/${ticket.id}`)).status);
        }
        expect(statuses).toEqual([403, 403, 200, 200]);
    });

    it("requires a valid target", async () => {
        const ticket = await createTicket();

        expect((await convert(ticket.id, {})).status).toBe(400);

        expect((await Ticket.findById(ticket._id).orFail()).type).toBe("ticket");
    });

    it("rejects reports", async () => {
        const ticket = await createTicket();
        await convert(ticket.id, { targetUserId: targetId });

        expect((await convert(ticket.id, TOURNAMENT_TARGET)).status).toBe(409);
    });

    it("is admin-only", async () => {
        const ticket = await createTicket();

        for (const viewer of [hostId, committeeId]) {
            sessionUserId = viewer;
            expect((await convert(ticket.id, { targetUserId: targetId })).ok).toBe(false);
        }
        expect((await Ticket.findById(ticket._id).orFail()).type).toBe("ticket");
    });
});
