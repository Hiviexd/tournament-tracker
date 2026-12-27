import BaseJob from "./BaseJob";
import config from "@tc/config";
import utils from "@tc/utils/server";
import { EmbedBuilder } from "../services/discord/EmbedBuilder";
import { WebhookBuilder } from "../services/discord/WebhookBuilder";
import DiscordUtils from "../services/discord/DiscordUtils";
import LogService from "../services/LogService";
import TournamentLinkService, { NewLink } from "../services/TournamentLinkService";

const LISTED_LINKS = 10;

export default class LinkTournamentsJob extends BaseJob {
    name = "LinkTournaments";
    schedule = "0 11 * * *"; // Run at 11:00 UTC every day

    protected async execute(): Promise<void> {
        const startedAt = Date.now();
        const links = await TournamentLinkService.linkMissing((message) => this.log(message));
        this.log(`Finished in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);

        const reports = links.filter((link) => link.kind === "report").length;
        const summary = `Linked ${utils.formatCount(reports, "report")} and ${utils.formatCount(links.length - reports, "vote")} to their tournaments`;
        this.setSuccessMessage(summary);

        if (!links.length) return;

        await LogService.generateSystem(summary, "tournament");

        const lines = links.slice(0, LISTED_LINKS).map(formatLink);
        if (links.length > LISTED_LINKS) lines.push(`- ...and ${links.length - LISTED_LINKS} more`);

        await new WebhookBuilder()
            .addEmbed(
                new EmbedBuilder()
                    .setColor(DiscordUtils.webhookColors.blue)
                    .setTitle("Tournament sync")
                    .setDescription(`${summary}\n\n${lines.join("\n")}`),
            )
            .setLocation("dev")
            .setNotification("silent")
            .send();
    }
}

function formatLink({ kind, id, title, tournament }: NewLink): string {
    return `- [**${title}**](${config.baseUrl}/${kind}s/${id}) → [**${tournament.name}**](${config.baseUrl}/tournaments/${tournament.id})`;
}
