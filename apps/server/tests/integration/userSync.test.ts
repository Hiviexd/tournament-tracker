import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { IOsuUser } from "@tc/types/OsuApi";
import User from "../../models/userModel";
import LogService from "../../services/LogService";
import UserService from "../../services/UserService";

vi.mock("../../services/LogService", () => ({ default: { generate: vi.fn() } }));
vi.mock("../../services/OsuApiService", () => ({ default: {} }));

// SAFETY: the sync only reads the cover's url.
const COVER = { url: "https://example.test/cover.png" } as IOsuUser["cover"];

const OSU_USER: IOsuUser = {
    id: 1,
    username: "player",
    country: { code: "TN", name: "Tunisia" },
    cover: COVER,
    avatar_url: "",
};

let mongo: MongoMemoryServer;
let commands: string[] = [];

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { monitorCommands: true });
    await User.init();
    mongoose.connection.getClient().on("commandStarted", ({ commandName }) => commands.push(commandName));
}, 60_000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

beforeEach(async () => {
    await UserService.createOrUpdateUser(OSU_USER);
    vi.clearAllMocks();
});

afterEach(async () => {
    await User.deleteMany({});
});

/** Syncs the stored user with an osu! response, recording only the database commands the sync itself sends */
async function sync(changes: Partial<IOsuUser> = {}) {
    const user = await User.findOne({ osuId: OSU_USER.id }).orFail();
    const save = vi.spyOn(user, "save");
    commands = [];

    await UserService.createOrUpdateUser({ ...OSU_USER, ...changes }, user);

    return { sent: commands, saves: save.mock.calls.length };
}

describe("syncing an existing user", () => {
    it("neither saves nor touches the database when nothing changed", async () => {
        const before = await User.findOne({ osuId: OSU_USER.id }).lean();

        expect(await sync()).toEqual({ sent: [], saves: 0 });
        expect(await User.findOne({ osuId: OSU_USER.id }).lean()).toEqual(before);
    });

    it.each<[string, Partial<IOsuUser>, object]>([
        ["username", { username: "renamed" }, { username: "renamed" }],
        [
            "cover",
            { cover: { ...COVER, url: "https://example.test/new.png" } },
            { coverUrl: "https://example.test/new.png" },
        ],
        ["country", { country: { code: "FR", name: "France" } }, { country: { code: "FR", name: "France" } }],
        ["country name", { country: { code: "TN", name: "Tunis" } }, { country: { code: "TN", name: "Tunis" } }],
    ])("saves once when the %s changed", async (_field, changes, stored) => {
        expect(await sync(changes)).toEqual({ sent: ["update"], saves: 1 });
        expect(await User.findOne({ osuId: OSU_USER.id }).lean()).toMatchObject(stored);
    });

    it("logs a username change", async () => {
        await sync({ username: "renamed" });

        expect(LogService.generate).toHaveBeenCalledWith(
            expect.any(String),
            'Username changed from "player" to "renamed"',
            "account",
        );
    });
});
