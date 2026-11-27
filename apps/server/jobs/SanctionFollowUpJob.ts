import BaseJob from "./BaseJob";
import Voting from "../models/votingModel";
import dayjs from "@tc/utils/dayjs";
import config from "@tc/config";
import { EmbedBuilder } from "../services/discord/EmbedBuilder";
import { WebhookBuilder } from "../services/discord/WebhookBuilder";
import DiscordUtils from "../services/discord/DiscordUtils";
import utils from "@tc/utils/server";
import LogService from "../services/LogService";
import { IVoting } from "@tc/types/Voting";

export const SANCTION_FOLLOW_UP_DAYS = 3;
// Sanctions applied longer ago than this are never followed up, so old sanctions are not pinged in bulk
export const SANCTION_FOLLOW_UP_MAX_DAYS = 7;

export default class SanctionFollowUpJob extends BaseJob {
    name = "SanctionFollowUp";
    schedule = "15 * * * *"; // Run at minute 15 of every hour

    protected async execute(): Promise<void> {
        const now = dayjs();
        const votings = await Voting.find({
            isSanctionVote: true,
            sanctionAppliedAt: {
                $lte: now.subtract(SANCTION_FOLLOW_UP_DAYS, "days").toDate(),
                $gte: now.subtract(SANCTION_FOLLOW_UP_MAX_DAYS, "days").toDate(),
            },
            sanctionFollowUpSentAt: { $exists: false },
        }).populate([{ path: "targetUsers", select: "username osuId" }]);

        const usersToPing = [
            "341321481390784512", // Hivie
            "140893290647126017", // ChillierPear
            "181817053596876800", // Albionthegreat
        ];

        const followedUp: IVoting[] = [];

        for (const voting of votings) {
            const appliedAt = voting.sanctionAppliedAt!;

            const embed = new EmbedBuilder()
                .setColor(DiscordUtils.webhookColors.orange)
                .setDescription(
                    `[**${voting.title}**](${config.baseUrl}/votes/${voting._id}) sanction was applied at least 3 days ago. See if it needs a follow-up (appeal, ban, etc.)`,
                );

            if (voting.targetUsers?.length) {
                embed.addField(
                    voting.targetUsers.length === 1 ? "Target User" : "Target Users",
                    utils.formatHostsList(voting.targetUsers, { mdLinks: true }),
                );
            }

            embed.addField(
                "Applied",
                `${utils.discordTimestamp(appliedAt)} (${utils.discordTimestamp(appliedAt, "dateTime")})`,
            );

            await new WebhookBuilder().addEmbed(embed).addUsers(usersToPing).send();
            await Voting.updateOne({ _id: voting._id }, { $set: { sanctionFollowUpSentAt: new Date() } });

            followedUp.push(voting);
        }

        if (followedUp.length > 0) {
            await LogService.generateSystem(
                `Sent follow-up pings for applied sanctions: ${followedUp
                    .map((v) => `[**${v.title}**](${config.baseUrl}/votes/${v._id})`)
                    .join(", ")}`,
                "voting",
            );
        }

        this.setSuccessMessage(`Sent follow-up pings for ${followedUp.length} applied sanctions`);
    }
}
