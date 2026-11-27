import BaseJob from "./BaseJob";
import Tournament from "../models/tournamentModel";
import config from "@tc/config";
import TournamentService from "../services/TournamentService";
import LogService from "../services/LogService";

/**
 * Pings the contest committee daily in each active contest that has reviewers assigned but no main reviewer
 * (e.g. the main reviewer went inactive), until a new main reviewer is assigned.
 */
export default class MissingMainReviewerJob extends BaseJob {
    name = "MissingMainReviewer";
    schedule = "0 16 * * *"; // Run at 16:00 UTC every day

    protected async execute(): Promise<void> {
        const contests = await Tournament.find({
            type: "contest",
            isActive: true,
            mainReviewer: null,
            "assignedReviewers.0": { $exists: true },
        });

        for (const contest of contests) {
            await TournamentService.notifyMissingMainReviewer(
                contest,
                `Contest [**${contest.name}**](${config.baseUrl}/tournaments/${contest._id}) still has no main reviewer! Please assign one.`,
            );
        }

        if (contests.length > 0) {
            await LogService.generateSystem(
                `Sent missing main reviewer reminders: ${contests
                    .map((contest) => `[**${contest.name}**](${config.baseUrl}/tournaments/${contest._id})`)
                    .join(", ")}`,
                "tournament",
            );
        }

        this.setSuccessMessage(`Sent missing main reviewer reminders for ${contests.length} contests`);
    }
}
