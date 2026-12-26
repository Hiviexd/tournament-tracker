import BaseJob from "./BaseJob";
import Tournament from "../models/tournamentModel";
import dayjs from "@tc/utils/dayjs";
import config from "@tc/config";
import { EmbedBuilder } from "../services/discord/EmbedBuilder";
import { WebhookBuilder } from "../services/discord/WebhookBuilder";
import DiscordUtils from "../services/discord/DiscordUtils";
import utils from "@tc/utils/server";
import User from "../models/userModel";
import LogService from "../services/LogService";
import { ITournament } from "@tc/types/Tournament";
import { IUser } from "@tc/types/User";

export default class OverdueReviewsJob extends BaseJob {
    name = "OverdueReviews";
    schedule = "0 16 * * *"; // Run at 16:00 UTC every day

    protected async execute(): Promise<void> {
        // Get all active tournaments with reviewOngoing status
        const activeTournaments = await Tournament.find({
            isActive: true,
            status: "reviewOngoing",
            startedReviewAt: { $exists: true },
        }).populate([
            {
                path: "assignedReviewers",
                select: "username osuId discordId isActiveReviewer groups",
            },
            {
                path: "mainReviewer",
                select: "username osuId discordId isActiveReviewer groups",
            },
            {
                path: "reviews",
                select: "author",
                populate: {
                    path: "author",
                    select: "username osuId",
                },
            },
        ]);

        const overdueReviews: Array<{
            tournament: ITournament;
            daysSinceReview: number;
            missingReviewers: IUser[];
        }> = [];

        for (const tournament of activeTournaments) {
            // Skip if no startedReviewAt date
            if (!tournament.startedReviewAt) continue;

            const reviewStartDate = dayjs(tournament.startedReviewAt);
            const now = dayjs();
            const daysSinceReview = now.diff(reviewStartDate, "days");

            // Skip if less than 7 days old
            if (daysSinceReview < 7) continue;

            // Skip if no assigned reviewers
            if (!tournament.assignedReviewers?.length) continue;

            // Get set of user IDs who have already reviewed
            const reviewedUserIds = new Set(tournament.reviews?.map((review) => review.author?._id.toString()) || []);

            // Filter out users who have already reviewed
            const missingReviewers = tournament.assignedReviewers.filter(
                (reviewer) => !reviewedUserIds.has(reviewer._id.toString()),
            );
            if (missingReviewers.length === 0) {
                // Contests: every review is in but the review was never concluded, so nudge the main reviewer only
                if (
                    tournament.type === "contest" &&
                    tournament.mainReviewer?.isActiveReviewer &&
                    isReminderDay(daysSinceReview)
                ) {
                    await sendConcludeReminder(tournament, tournament.mainReviewer, daysSinceReview);
                    overdueReviews.push({ tournament, daysSinceReview, missingReviewers });
                }

                continue;
            }

            // Filter out users who are not in the tournament's committee (tc/cc)
            const reviewerGroup = tournament.type === "tournament" ? "tc" : "cc";
            const missingReviewersInCommittee = missingReviewers.filter((reviewer) =>
                reviewer.groups?.includes(reviewerGroup),
            );

            // Nothing still owed by this tournament line (tc/cc) — nothing to escalate
            if (missingReviewersInCommittee.length === 0) continue;

            // Filter out users who are not active reviewers
            const activeAssignedInCommittee = missingReviewersInCommittee.filter(
                (reviewer) => reviewer.isActiveReviewer,
            );
            if (activeAssignedInCommittee.length === 0) continue;

            // Get Discord IDs for pinging only active reviewers still in this tournament's committee (tc/cc)
            const usersToPing: string[] = activeAssignedInCommittee.map((user) => user.discordId || user.username);

            const color = overdueColor(daysSinceReview);

            // Only send notifications on specific days or if 18+ days old
            if (isReminderDay(daysSinceReview)) {
                overdueReviews.push({ tournament, daysSinceReview, missingReviewers });

                // Contest main reviewers are always pinged, even once they've submitted their own review
                const mainReviewer = tournament.mainReviewer;
                if (mainReviewer?.isActiveReviewer) {
                    const mainPing = mainReviewer.discordId || mainReviewer.username;
                    if (!usersToPing.includes(mainPing)) usersToPing.push(mainPing);
                }

                let thirdUser: IUser | null = null;

                // Tournament committee only: ping a random uninvolved TC member for visibility (not used for contests)
                if (tournament.type === "tournament") {
                    // Skip current reviewers, removed ones (they may have a conflict of interest), hosts and winners
                    const excludedIds = [
                        ...(tournament.assignedReviewers ?? []).map((r) => r._id),
                        ...(tournament.reviewHistory ?? []).map((entry) => entry.user),
                        ...(tournament.hosts ?? []),
                        ...(tournament.winners ?? []),
                    ];

                    const [randomUser]: IUser[] = await User.aggregate([
                        {
                            $match: {
                                groups: "tc",
                                isActiveReviewer: true,
                                _id: { $nin: excludedIds },
                            },
                        },
                        { $sample: { size: 1 } },
                    ]);

                    thirdUser = randomUser ?? null;

                    if (thirdUser) {
                        usersToPing.push(thirdUser.discordId || thirdUser.username);
                    }
                }

                const reviewEmbed = new EmbedBuilder()
                    .setColor(color)
                    .setDescription(
                        `Review for ${tournament.type} [**${tournament.name}**](${config.baseUrl}/tournaments/${
                            tournament._id
                        }) has been ongoing for ${utils.formatCount(daysSinceReview, "day")}!`,
                    )
                    .addField(
                        "Missing Reviews",
                        missingReviewers
                            .map(
                                (reviewer) =>
                                    `[**${reviewer.username}**](${reviewer.osuProfileUrl})${
                                        reviewer.isActiveReviewer ? "" : " *(inactive)*"
                                    }`,
                            )
                            .join(", "),
                    )
                    .addField(
                        "Review Started",
                        `${utils.discordTimestamp(tournament.startedReviewAt)} (${utils.discordTimestamp(
                            tournament.startedReviewAt,
                            "dateTime",
                        )})`,
                    );

                if (tournament.type === "contest") {
                    reviewEmbed.addField(
                        "Main Reviewer",
                        mainReviewer
                            ? `[**${mainReviewer.username}**](${mainReviewer.osuProfileUrl})`
                            : "*None, needs to be assigned*",
                    );
                }

                if (thirdUser) {
                    reviewEmbed.addField(
                        "Note",
                        `A random committee member (<@${thirdUser.discordId || thirdUser.username}>) has been added to the thread for visibility.`,
                    );
                }

                const webhookBuilder = new WebhookBuilder()
                    .addEmbed(reviewEmbed)
                    .addUsers(usersToPing)
                    .setMessage("Overdue Tournament Review");

                if (tournament.threadId && tournament.threadId.length > 0) {
                    webhookBuilder.setThreadId(tournament.threadId);
                }

                await webhookBuilder.send();
            }
        }

        if (overdueReviews.length > 0) {
            await LogService.generateSystem(
                `Sent reminders for overdue reviews: ${overdueReviews
                    .map(
                        ({ tournament }) => `[**${tournament.name}**](${config.baseUrl}/tournaments/${tournament._id})`,
                    )
                    .join(", ")}`,
                "tournament",
            );
        }

        this.setSuccessMessage(`Sent reminders for ${overdueReviews.length} overdue reviews`);
    }
}

/** Reminders go out on specific days, then daily from day 18 */
function isReminderDay(daysSinceReview: number): boolean {
    return [7, 12, 15, 17].includes(daysSinceReview) || daysSinceReview >= 18;
}

/** Notification color based on days overdue */
function overdueColor(daysSinceReview: number): number {
    if (daysSinceReview >= 18) return DiscordUtils.webhookColors.darkRed;
    if (daysSinceReview >= 15) return DiscordUtils.webhookColors.red;
    if (daysSinceReview >= 12) return DiscordUtils.webhookColors.lightRed;
    return DiscordUtils.webhookColors.lightOrange;
}

/** Ping only the main reviewer of a contest whose reviews are all in but is still under review */
async function sendConcludeReminder(tournament: ITournament, mainReviewer: IUser, daysSinceReview: number) {
    const startedReviewAt = tournament.startedReviewAt;
    if (!startedReviewAt) return;

    const embed = new EmbedBuilder()
        .setColor(overdueColor(daysSinceReview))
        .setDescription(
            `Review for contest [**${tournament.name}**](${config.baseUrl}/tournaments/${
                tournament._id
            }) has been ongoing for ${utils.formatCount(daysSinceReview, "day")} and all reviews are in! Please conclude it.`,
        )
        .addField("Main Reviewer", `[**${mainReviewer.username}**](${mainReviewer.osuProfileUrl})`)
        .addField(
            "Review Started",
            `${utils.discordTimestamp(startedReviewAt)} (${utils.discordTimestamp(startedReviewAt, "dateTime")})`,
        );

    const webhookBuilder = new WebhookBuilder()
        .addEmbed(embed)
        .addUsers([mainReviewer.discordId || mainReviewer.username])
        .setMessage("Overdue Contest Review");

    if (tournament.threadId) {
        webhookBuilder.setThreadId(tournament.threadId);
    }

    await webhookBuilder.send();
}
