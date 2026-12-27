import express, { type RequestHandler } from "express";
import type { Server } from "http";
import type { AddressInfo } from "net";
import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ticketsRouter from "../../routers/ticketsRouter";
import votingsRouter from "../../routers/votingsRouter";
import LinkTournamentsJob from "../../jobs/LinkTournamentsJob";
import LogService from "../../services/LogService";
import TournamentLinkService from "../../services/TournamentLinkService";
import TournamentService from "../../services/TournamentService";
import Message from "../../models/messageModel";
import Ticket from "../../models/ticketModel";
import Tournament from "../../models/tournamentModel";
import User from "../../models/userModel";
import Voting from "../../models/votingModel";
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

class TestableJob extends LinkTournamentsJob {
    public run() {
        return this.execute();
    }
}

type Fields = Record<string, string | number | boolean | string[] | Types.ObjectId>;

const topic = (id: number) => `https://osu.ppy.sh/community/forums/topics/${id}`;

let mongo: MongoMemoryServer;
let server: Server;
let baseUrl: string;
let userId: string;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        Object.assign(req, { session: { mongoId: userId, expireDate: Date.now() + 365 * DAY_MS } });
        res.locals.authMethod = "session";
        next();
    });
    app.use("/tickets", ticketsRouter);
    app.use("/votes", votingsRouter);

    await new Promise<void>((resolve) => {
        server = app.listen(0, resolve);
    });
    // SAFETY: a server listening on a TCP port always reports an AddressInfo.
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
}, 60_000);

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
});

beforeEach(async () => {
    const user = await User.create({
        osuId: 1,
        username: "committee",
        groups: ["user", "tc"],
        country: { code: "TN", name: "Tunisia" },
    });
    userId = user.id;
});

afterEach(async () => {
    vi.clearAllMocks();
    await Promise.all([Ticket, Voting, Tournament, Message, User].map((model) => model.collection.deleteMany({})));
});

function makeTournament(name: string, forumUrl = "") {
    return Tournament.create({
        name,
        forumUrl,
        modes: ["osu"],
        startDate: new Date(),
        endDate: new Date(),
        hosts: [userId],
        type: "tournament",
        status: "supportRequestReceived",
    });
}

function makeReport(name: string, link: string, fields: Fields = {}) {
    return Ticket.create({
        author: userId,
        type: "report",
        assignedGroup: "tc",
        title: `Tournament Report ${name}`,
        targetTournamentName: name,
        targetTournamentLink: link,
        ...fields,
    });
}

function makeVote(fields: Fields) {
    return Voting.create({
        author: userId,
        category: "tournament",
        assignedGroups: ["tc"],
        title: "Some vote",
        description: "Description",
        duration: 3,
        options: ["Support", "Oppose"],
        ...fields,
    });
}

async function send(method: string, path: string, body: Fields) {
    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
}

const linkOf = async (id: Types.ObjectId) => {
    const report = await Ticket.findById(id).lean<{ targetTournament?: Types.ObjectId }>();
    return report?.targetTournament ? String(report.targetTournament) : null;
};

const voteTarget = async (id: Types.ObjectId) => {
    const vote = await Voting.findById(id).lean<{
        targetTournament?: Types.ObjectId;
        targetTournamentName?: string;
    }>();
    return { id: vote?.targetTournament && String(vote.targetTournament), name: vote?.targetTournamentName };
};

describe("LinkTournamentsJob", () => {
    it("links reports and votes by exact forum topic, without marking them as updated", async () => {
        const tournament = await makeTournament("Some Cup", topic(1234));
        await makeTournament("Shorter topic", topic(123));
        const report = await makeReport("Old name", `${topic(1234)}?n=1`);
        const vote = await makeVote({ targetTournamentName: "Some Cup", targetTournamentLink: topic(1234) });

        await new TestableJob().run();

        expect(await linkOf(report._id)).toBe(tournament.id);
        expect((await Voting.findById(vote._id))?.targetTournament).toEqual(tournament._id);
        expect((await Ticket.findById(report._id))?.updatedAt).toEqual(report.updatedAt);
        expect(sentWebhooks()).toHaveLength(1);
        expect(sentWebhooks()[0].location).toBe("dev");
        expect(sentWebhooks()[0].embeds[0].description).toContain("Linked 1 report and 1 vote");
        expect(LogService.generateSystem).toHaveBeenCalledTimes(1);
    });

    it("never links by name alone, and stays quiet when nothing matches", async () => {
        await makeTournament("Some Cup", topic(1));
        const report = await makeReport("Some Cup", topic(2));

        await new TestableJob().run();

        expect(await linkOf(report._id)).toBeNull();
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
    });

    it("only links to a topic shared by divisions when the name settles it", async () => {
        await makeTournament("Cup Division 1", topic(1));
        const second = await makeTournament("Cup Division 2", topic(1));
        const vague = await makeReport("Cup Division", topic(1));
        const exact = await makeReport("cup division 2", topic(1));

        await new TestableJob().run();

        expect(await linkOf(vague._id)).toBeNull();
        expect(await linkOf(exact._id)).toBe(second.id);
    });

    it("skips user reports, regular tickets and deleted tournaments", async () => {
        const tournament = await makeTournament("Some Cup", topic(1));
        const ticket = await makeReport("Some Cup", topic(1), { type: "ticket" });
        await Tournament.updateOne({ _id: tournament._id }, { deletedAt: new Date() });
        const report = await makeReport("Some Cup", topic(1));

        await new TestableJob().run();

        expect(await linkOf(ticket._id)).toBeNull();
        expect(await linkOf(report._id)).toBeNull();
    });

    it("keeps a link when the tournament changes, even if another one takes over its topic", async () => {
        const tournament = await makeTournament("Some Cup", topic(1));
        const report = await makeReport("Some Cup", topic(1));
        await new TestableJob().run();

        tournament.set({ name: "Renamed", forumUrl: topic(2) });
        await tournament.save();
        await makeTournament("Other Cup", topic(1));
        await new TestableJob().run();

        expect(await linkOf(report._id)).toBe(tournament.id);
        expect((await TournamentService.getRelatedReports(tournament)).map((r) => r.id)).toEqual([report.id]);
    });
});

describe("tournament search", () => {
    it("finds by name or forum URL, treating special characters literally", async () => {
        await makeTournament("Cup (2026)", topic(12));
        await makeTournament("Other", topic(123));

        expect((await TournamentLinkService.search("(2026")).map((t) => t.name)).toEqual(["Cup (2026)"]);
        expect((await TournamentLinkService.search(topic(12))).map((t) => t.name)).toEqual(["Cup (2026)"]);
        expect(await TournamentLinkService.search(" ")).toEqual([]);
    });
});

describe("report targets", () => {
    const report = { type: "report", assignedGroup: "tc", message: "A long enough message" };

    it("links a picked tournament without exposing its private fields", async () => {
        const tournament = await makeTournament("Cup");
        const { status, body } = await send("POST", "/tickets/create", {
            ...report,
            targetTournamentId: tournament.id,
        });

        expect(status).toBe(200);
        expect(body.ticket.targetTournament.name).toBe("Cup");
        expect(body.ticket.targetTournament).not.toHaveProperty("status");
        expect(body.ticket.targetTournament).not.toHaveProperty("logs");
        expect(embedField(sentWebhooks()[0], "Target Tournament")).toBe(
            `[**Cup**](https://example.test/tournaments/${tournament.id})`,
        );
    });

    it("links a typed one when its topic is on the website, and accepts it when it isn't", async () => {
        const tournament = await makeTournament("Some Cup", topic(1));
        const typed = (link: string) =>
            send("POST", "/tickets/create", { ...report, targetTournamentName: "Typed", targetTournamentLink: link });

        expect((await typed(topic(1))).body.ticket.targetTournament._id).toBe(tournament.id);
        const unlisted = await typed(topic(2));
        expect(unlisted.status).toBe(200);
        expect(unlisted.body.ticket.targetTournament).toBeUndefined();
        expect((await typed("https://example.com")).status).toBe(400);
        expect((await send("POST", "/tickets/create", { ...report, targetTournamentId: "nope" })).status).toBe(400);
    });

    it("lets committee correct a link", async () => {
        const wrong = await makeTournament("Wrong Cup", topic(1));
        const right = await makeTournament("Right Cup", topic(2));
        const existing = await makeReport("Wrong Cup", topic(1), { isActive: false, targetTournament: wrong._id });

        const { status } = await send("PATCH", `/tickets/${existing.id}/edit`, { targetTournamentId: right.id });

        expect(status).toBe(200);
        expect(await linkOf(existing._id)).toBe(right.id);
    });

    it("filters reports by tournament name, tags or forum post, linked or not", async () => {
        const tournament = await makeTournament("New name", topic(1));
        await tournament.updateOne({ tags: ["lan"] });
        await makeReport("Old name", topic(12), { title: "Linked", targetTournament: tournament._id });
        await makeReport("Unlisted Cup", topic(123), { title: "Unlisted" });

        const found = async (search: string) => {
            const params = new URLSearchParams({ type: "report", targetTournament: search });
            const { tickets } = await (await fetch(`${baseUrl}/tickets?${params}`)).json();
            return tickets.map((ticket: { title: string }) => ticket.title);
        };

        expect(await found("name new")).toEqual(["Linked"]);
        expect(await found("old")).toEqual(["Linked"]);
        expect(await found("new LAN")).toEqual(["Linked"]);
        expect(await found("cup unlisted")).toEqual(["Unlisted"]);
        expect(await found(topic(1))).toEqual(["Linked"]);
        expect(await found(topic(12))).toEqual(["Linked"]);
        expect(await found(topic(123))).toEqual(["Unlisted"]);
        expect(await found("cup lan")).toEqual([]);
        expect(await found(" ")).toHaveLength(2);
    });
});

describe("vote targets", () => {
    const fields = { title: "Some vote", description: "Description", duration: 3, options: ["Support", "Oppose"] };

    it("allows an optional tournament on other categories, hidden from the public", async () => {
        const tournament = await makeTournament("Some Cup", topic(1));
        const create = { ...fields, category: "discussion", assignedGroups: ["tc"], type: "classic" };

        expect((await send("POST", "/votes/create", create)).status).toBe(200);
        const { status, body } = await send("POST", "/votes/create", { ...create, targetTournamentId: tournament.id });
        expect(status).toBe(200);
        expect((await voteTarget(body.voting._id)).id).toBe(tournament.id);

        await Voting.updateOne({ _id: body.voting._id }, { isActive: false, isPublic: true, targetUsers: [userId] });
        await User.updateOne({ _id: userId }, { groups: ["user"] });
        const publicVote = await (await fetch(`${baseUrl}/votes/${body.voting._id}`)).json();
        expect(publicVote.title).toBe("Some vote");
        expect(publicVote).not.toHaveProperty("targetTournament");
        expect(publicVote).not.toHaveProperty("targetTournamentName");
        expect(publicVote).not.toHaveProperty("targetUsers");
    });

    it("keeps the link on unrelated edits, and replaces or clears it when submitted", async () => {
        const first = await makeTournament("First Cup", topic(1));
        const second = await makeTournament("Second Cup", topic(2));
        const vote = await makeVote({
            isActive: false,
            targetTournament: first._id,
            targetTournamentName: "First Cup",
        });
        const update = (body: Fields) => send("PUT", `/votes/${vote.id}/update`, { ...fields, ...body });

        expect((await update({ category: "tournament" })).status).toBe(200);
        expect((await voteTarget(vote._id)).id).toBe(first.id);

        await update({ category: "tournament", targetTournamentId: second.id });
        expect(await voteTarget(vote._id)).toEqual({ id: second.id, name: "Second Cup" });

        expect((await update({ category: "tournament", targetTournamentId: "" })).status).toBe(400);
        await update({ category: "discussion", targetTournamentId: "" });
        expect(await voteTarget(vote._id)).toEqual({ id: undefined, name: undefined });
    });
});
