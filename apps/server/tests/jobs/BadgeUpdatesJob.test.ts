import { describe, it, expect, beforeEach, vi } from "vitest";
import BadgeUpdatesJob from "../../jobs/BadgeUpdatesJob";
import User from "../../models/userModel";
import LogService from "../../services/LogService";
import DiscordUtils from "../../services/discord/DiscordUtils";
import { createMockUser } from "../utils/users";
import { IUser, UserGroup } from "@tc/types/User";
import { embedField, sentWebhooks } from "./jobTestUtils";

vi.mock("@tc/config", () => ({ default: { baseUrl: "https://example.test" } }));
vi.mock("../../models/userModel", () => ({ default: { find: vi.fn() } }));
vi.mock("../../services/LogService", () => ({ default: { generateSystem: vi.fn() } }));
vi.mock("../../services/NotificationDispatchService", () => ({ default: { enqueueDiscordWebhook: vi.fn() } }));

class TestableJob extends BadgeUpdatesJob {
    public run() {
        return this.execute();
    }
    public get message() {
        return this.successMessage;
    }
}

const YEAR = 365;
const BADGE_ADMINS = ["341321481390784512", "140893290647126017", "181817053596876800"];

function member(groups: UserGroup[], badgeValue: number, durations: Partial<Pick<IUser, "tcDuration" | "ccDuration">>) {
    return createMockUser({ groups, badgeValue, osuId: 4242, username: "member", ...durations });
}

function given(...users: IUser[]) {
    vi.mocked(User.find).mockResolvedValue(users);
}

async function run() {
    const job = new TestableJob();
    await job.run();
    return job;
}

describe("BadgeUpdatesJob", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("checks every TC and CC member", async () => {
        given();

        const job = await run();

        expect(User.find).toHaveBeenCalledWith({ groups: { $in: ["tc", "cc"] } });
        expect(sentWebhooks()).toHaveLength(0);
        expect(LogService.generateSystem).not.toHaveBeenCalled();
        expect(job.message).toBe("Sent badge update requests for 0 users");
    });

    it.each([
        ["TC", ["tc"], { tcDuration: 2 * YEAR + 100 }],
        ["CC", ["cc"], { ccDuration: 2 * YEAR }],
    ] as const)("skips %s members whose badge is up to date", async (_label, groups, durations) => {
        given(member([...groups], 2, durations));
        await run();
        expect(sentWebhooks()).toHaveLength(0);
    });

    it("requests a TC badge update with the add-badge command", async () => {
        given(member(["tc"], 1, { tcDuration: 3 * YEAR + 10 }));

        const job = await run();

        const [payload] = sentWebhooks();
        expect(payload.users).toEqual(BADGE_ADMINS);
        expect(payload.embeds[0].color).toBe(DiscordUtils.webhookColors.orange);
        expect(payload.embeds[0].description).toBe(
            "[**member**](https://example.test/users?id=4242) needs a badge update!",
        );
        expect(embedField(payload, "Current Badge")).toBe("1");
        expect(embedField(payload, "Eligible Years")).toBe("3");
        expect(embedField(payload, "Team")).toBe("TC");
        expect(embedField(payload, "Command")).toContain(".add-badge 4242 tcomm-3y.png");
        expect(embedField(payload, "Command")).toContain("--replace tcomm-1y.png");
        expect(LogService.generateSystem).toHaveBeenCalledWith(expect.stringContaining("member"), "user");
        expect(job.message).toBe("Sent badge update requests for 1 users");
    });

    it("requests a CC badge for a first-time badge without a replace option", async () => {
        given(member(["cc"], 0, { ccDuration: YEAR }));

        await run();

        const [payload] = sentWebhooks();
        expect(embedField(payload, "Team")).toBe("CC");
        expect(embedField(payload, "Command")).toContain("Contest Committee - 1 year");
        expect(embedField(payload, "Command")).not.toContain("--replace");
    });

    it("prefers TC for members of both committees", async () => {
        given(member(["tc", "cc"], 1, { tcDuration: 4 * YEAR, ccDuration: 2 * YEAR }));

        await run();

        const [payload] = sentWebhooks();
        expect(embedField(payload, "Team")).toBe("TC");
        expect(embedField(payload, "Eligible Years")).toBe("4");
    });

    it("skips members of both committees whose badge matches their CC years (current behavior)", async () => {
        // TC years say 4, but the badge matches CC's 2 years, so no update is requested
        given(member(["tc", "cc"], 2, { tcDuration: 4 * YEAR, ccDuration: 2 * YEAR }));

        await run();

        expect(sentWebhooks()).toHaveLength(0);
    });

    it("also flags a badge that is ahead of the committee duration", async () => {
        given(member(["tc"], 5, { tcDuration: 2 * YEAR }));

        await run();

        expect(embedField(sentWebhooks()[0], "Eligible Years")).toBe("2");
    });
});
