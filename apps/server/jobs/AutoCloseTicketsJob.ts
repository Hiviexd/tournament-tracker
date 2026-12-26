import BaseJob from "./BaseJob";
import Ticket from "../models/ticketModel";
import Message from "../models/messageModel";
import config from "@tc/config";
import { EmbedBuilder } from "../services/discord/EmbedBuilder";
import { WebhookBuilder } from "../services/discord/WebhookBuilder";
import DiscordUtils from "../services/discord/DiscordUtils";
import LogService from "../services/LogService";

export default class AutoCloseTicketsJob extends BaseJob {
    name = "AutoCloseTickets";
    schedule = "* * * * *"; // Run every minute

    protected async execute(): Promise<void> {
        const now = new Date();
        const dueTickets = await Ticket.find({ isActive: true, autoCloseAt: { $lte: now } })
            .select("+autoCloseBy")
            .populate("autoCloseBy", "username osuId");

        let closedCount = 0;

        for (const ticket of dueTickets) {
            const scheduler = ticket.autoCloseBy!;

            const eventMessage = new Message({
                author: scheduler._id,
                content: "Ticket closed",
                isCommittee: true,
                event: "close",
            });

            // Re-check the conditions while closing, in case it was cancelled, rescheduled or closed in the meantime
            const closedTicket = await Ticket.findOneAndUpdate(
                { _id: ticket._id, isActive: true, autoCloseAt: { $lte: now } },
                {
                    $set: { isActive: false },
                    $unset: { autoCloseAt: 1, autoCloseBy: 1 },
                    $push: { messages: eventMessage._id },
                },
            );
            if (!closedTicket) continue;

            await eventMessage.save();
            closedCount++;

            const action = `Auto-closed ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`;

            await LogService.generateSystem(action, "ticket");

            const embed = new EmbedBuilder()
                .setColor(DiscordUtils.webhookColors.black)
                .setDescription(action)
                .addField("Scheduled by", `[**${scheduler.username}**](https://osu.ppy.sh/users/${scheduler.osuId})`);

            const webhookBuilder = new WebhookBuilder().addEmbed(embed);
            if (ticket.threadId) {
                webhookBuilder.setThreadId(ticket.threadId);
            }
            await webhookBuilder.send();
        }

        this.setSuccessMessage(`Auto-closed ${closedCount} tickets`);
    }
}
