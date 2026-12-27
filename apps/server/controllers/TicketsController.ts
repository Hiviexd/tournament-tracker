import { PAGE_SIZES } from "@tc/types/Pagination";
import { Request, Response } from "express";
import Ticket from "../models/ticketModel";
import { getUploadedFiles } from "../middlewares/upload";
import Message from "../models/messageModel";
import User from "../models/userModel";
import { IUser } from "@tc/types/User";
import { DiscordRoleName } from "@tc/types/NotificationJob";
import LogService from "../services/LogService";
import { EmbedBuilder } from "../services/discord/EmbedBuilder";
import { WebhookBuilder } from "../services/discord/WebhookBuilder";
import DiscordUtils from "../services/discord/DiscordUtils";
import config from "@tc/config";
import utils from "@tc/utils/server";
import TicketService from "../services/TicketService";
import { capitalize } from "@tc/utils/text";
import TournamentLinkService, { LINKED_TOURNAMENT_POPULATE } from "../services/TournamentLinkService";
import UploadService from "../services/UploadService";
import OsuBotService from "../services/OsuBotService";
import { MAX_AUTO_CLOSE_DAYS } from "@tc/types/Ticket";
import { WITH_DELETED, restoreDeleted, softDelete } from "../plugins/softDeletePlugin";

const DEFAULT_POPULATE = [
    { path: "author", select: "username osuId groups coverUrl country" },
    {
        path: "messages",
        options: WITH_DELETED,
        populate: [
            {
                path: "author",
                select: "username osuId groups discordId coverUrl country",
            },
            { path: "attachments", select: "originalName url size type" },
        ],
    },
    { path: "targetUser", select: "username osuId groups coverUrl country" },
    LINKED_TOURNAMENT_POPULATE,
];
const DEFAULT_LIMIT = PAGE_SIZES.tickets;

const FILE_UPLOAD_CATEGORY = "tickets";

const PIF_REPORT_COUNT_OFFSET = 17; // DO NOT CHANGE THIS

function ticketHasMessage(ticket: { messages: { _id?: { toString(): string } }[] }, messageId: string) {
    return ticket.messages.some((message) => String(message._id ?? message) === messageId);
}

async function generateReportTitle(isUserReport: boolean, assignedGroup: string) {
    const count = await Ticket.countDocuments({ type: "report" });
    const reportType = isUserReport ? "User" : assignedGroup === "cc" ? "Contest" : "Tournament";
    return `${reportType} Report #${PIF_REPORT_COUNT_OFFSET + count + 1}`;
}

class TicketsController {
    /** GET ticket listing */
    public async index(req: Request, res: Response) {
        const type = utils.isString(req.query.type) ? req.query.type : undefined;
        const title = utils.isString(req.query.title) ? req.query.title : undefined;
        const content = utils.isString(req.query.content) ? req.query.content : undefined;
        const targetUser = utils.isString(req.query.targetUser) ? req.query.targetUser : undefined;
        const targetTournament = utils.isString(req.query.targetTournament) ? req.query.targetTournament : undefined;
        const assignedGroup = req.query.assignedGroup;
        const isActive = req.query.isActive;
        const showOwn = req.query.showOwn;
        const page = req.query.page ?? 1;

        const user = res.locals!.user;
        const skip = (Number(page) - 1) * DEFAULT_LIMIT;

        // Check if we need content search
        const needsContentSearch = content && content.trim().length >= 3;
        const needsUnifiedSearch = type === "ticket" && title && title.trim().length >= 3;

        let ticketIdsFromContent: any[] = [];

        // Handle content search with simple post-query processing
        if (needsContentSearch || needsUnifiedSearch) {
            const searchTerm = (needsContentSearch ? content : title)?.trim() ?? "";

            // Find messages that match the content search
            const matchingMessages = await TicketService.searchMessageContent(searchTerm);

            // Find tickets that contain these messages
            if (needsUnifiedSearch) {
                // For tickets: title OR content search
                const titleMatchingTickets = await Ticket.find({
                    title: new RegExp(utils.escapeRegexPattern(searchTerm), "i"),
                }).distinct("_id");

                const contentMatchingTickets = await Ticket.find({
                    messages: { $in: matchingMessages },
                }).distinct("_id");

                // Combine both searches
                ticketIdsFromContent = [...new Set([...titleMatchingTickets, ...contentMatchingTickets])];
            } else {
                // For reports: content search only
                ticketIdsFromContent = await Ticket.find({
                    messages: { $in: matchingMessages },
                }).distinct("_id");
            }

            // If no matching tickets found, return empty result
            if (ticketIdsFromContent.length === 0) {
                return res.json({
                    tickets: [],
                    total: 0,
                    page: Number(page),
                    pages: 0,
                });
            }
        }

        // Build regular query (with potential content search constraint)
        const query: any = {};

        if (type) query.type = user ? type : "ticket";

        // Add content search constraint if applicable
        if (ticketIdsFromContent.length > 0) {
            query._id = { $in: ticketIdsFromContent };
        } else {
            // Apply title search only if not doing content search
            if (type === "ticket" && title && title.trim().length >= 3) {
                query.title = new RegExp(utils.escapeRegexPattern(title), "i");
            }
        }

        if (type === "report") {
            if (targetUser) {
                const targetUserDoc = await User.findByUsernameOrOsuId(targetUser);
                if (targetUserDoc) query.targetUser = targetUserDoc._id;
            }
            if (targetTournament) {
                query.$and = [await TournamentLinkService.targetFilter(targetTournament)];
            }
        }
        if (assignedGroup) query.assignedGroup = assignedGroup;
        if (showOwn === "true") query.author = user?._id;
        if (isActive !== undefined) query.isActive = isActive === "true";

        if (!user?.isCommitteeOrAdmin) {
            query.$or = [{ author: user?._id }, { type: "ticket" }];
        }

        const [tickets, total] = await Promise.all([
            Ticket.find(query)
                .sort({ isActive: -1, createdAt: -1 })
                .skip(skip)
                .limit(DEFAULT_LIMIT)
                .populate(DEFAULT_POPULATE),
            Ticket.countDocuments(query),
        ]);

        tickets.forEach((ticket) => TicketService.sanitizeTicket(ticket, user));

        res.json({
            tickets,
            total,
            page: Number(page),
            pages: Math.ceil(total / DEFAULT_LIMIT),
        });
    }

    /** GET ticket */
    public async getTicket(req: Request, res: Response) {
        const user = res.locals!.user;
        const ticket = await Ticket.findById(req.params.ticketId).populate(DEFAULT_POPULATE).orFail();

        // Case 1: If it's a report and user is not logged in, deny access
        if (!ticket.isTicket && !user) {
            return res.status(403).json({ error: "Not authorized to view this ticket" });
        }

        // Case 2: If it's a report, only allow access to admins, committee members, or the author
        if (!ticket.isTicket && user && !(user.isCommitteeOrAdmin || ticket.author._id.equals(user._id))) {
            return res.status(403).json({ error: "Not authorized to view this ticket" });
        }

        const sanitizedTicket = TicketService.sanitizeTicket(ticket, user);
        res.json(sanitizedTicket);
    }

    /** POST create ticket */
    public async create(req: Request, res: Response) {
        const author = res.locals!.user!;
        const { title, message, type, assignedGroup, targetUserId } = req.body;
        const files = getUploadedFiles(req);

        // Rate limiting check - prevent creating multiple tickets/reports of the same type within an hour
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
        const recentTicket = await Ticket.findOne({
            author: author._id,
            type,
            createdAt: { $gte: oneHourAgo },
        });

        if (recentTicket && !author.isCommittee) {
            return res.status(429).json({
                error: `You have already created a ${type} within the last hour. Please wait before creating another one.`,
            });
        }

        let targetUser: IUser;

        if (type === "ticket" && (title.length < 5 || title.length > 80))
            return res.status(400).json({ error: "Title must be between 5 and 80 characters" });

        if (message.length < 10 || message.length > 8000)
            return res.status(400).json({ error: "Message must be between 10 and 8000 characters" });

        // construct report title
        let constructedTitle: string = title ? title.trim() : "";

        if (type === "report") {
            constructedTitle = await generateReportTitle(!!targetUserId, assignedGroup);
        }

        const ticket = new Ticket({
            title: constructedTitle,
            type,
            author,
            assignedGroup,
            isActive: true,
        });

        if (type === "report") {
            if (targetUserId) {
                targetUser = await User.findById(targetUserId).orFail();
                ticket.targetUser = targetUser;
            } else {
                const result = await TournamentLinkService.resolveTarget(req.body, { requireForumLink: true });
                if ("error" in result) return res.status(400).json({ error: result.error });
                ticket.set(result.target);
            }
        }

        const initialMessage = new Message({
            author,
            content: message.trim(),
            isCommittee: false,
            attachments: [],
        });

        // Handle file uploads
        initialMessage.attachments = await UploadService.handleFileUploads(
            files ?? [],
            FILE_UPLOAD_CATEGORY,
            ticket.id,
            author.id,
        );

        await initialMessage.save();
        ticket.messages.push(initialMessage.id);
        await ticket.save();

        // Logger
        await LogService.generate(
            author.id,
            `Created a new ${type}: [**${ticket.title}**](${config.baseUrl}/${type}s/${ticket._id})`,
            "ticket",
        );

        // Discord webhook
        const roles: DiscordRoleName[] = [];

        if (ticket.assignedGroup === "tc") roles.push("tournament");
        if (ticket.assignedGroup === "cc") roles.push("contest");

        const embedTitle = type === "report" ? `New ${ticket.title}` : `New Ticket: ${ticket.title}`;

        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(type === "report" ? DiscordUtils.webhookColors.lightRed : DiscordUtils.webhookColors.blue)
            .setTitle(embedTitle)
            .setUrl(`${config.baseUrl}/${type}s/${ticket._id}`)
            .setFooter(`ID: ${ticket._id}`);

        if (type === "report") {
            if (targetUserId) {
                embed.addField(
                    "Target User",
                    `[**${ticket.targetUser?.username}**](https://osu.ppy.sh/users/${ticket.targetUser?.osuId})`,
                );
            } else {
                embed.addField("Target Tournament", DiscordUtils.formatTargetTournament(ticket));
            }
        }

        embed.addField("Message", utils.shorten(message, 512));

        if (initialMessage.attachments?.length) {
            const attachmentsField = utils.getAttachmentsField(initialMessage.attachments)!;
            embed.addField(attachmentsField.name, attachmentsField.value, attachmentsField.inline);
        }

        await new WebhookBuilder()
            .addEmbed(embed)
            .addRoles(roles)
            .setMessage(`New ${capitalize(type)}`)
            .send();

        res.json({ message: `${capitalize(type)} created successfully!`, ticket });
    }

    /** POST send message in ticket */
    public async sendMessage(req: Request, res: Response) {
        const currentUser = res.locals!.user!;
        const { ticketId } = req.params;
        const { content } = req.body;
        const isNote = req.body.isNote === "true" || req.body.isNote === false;
        const files = getUploadedFiles(req);

        const ticket = await Ticket.findById(ticketId).populate(DEFAULT_POPULATE).orFail();
        const senderIsTicketAuthor = ticket.author._id.equals(currentUser._id);

        // Authorization checks
        if (!currentUser.isCommittee && !senderIsTicketAuthor) {
            return res.status(403).json({ error: "Not authorized to message this ticket" });
        }

        if (isNote && !currentUser.isCommittee) {
            return res.status(403).json({ error: "Not authorized to add notes" });
        }

        if (content.length < 10 || content.length > 8000) {
            return res.status(400).json({ error: "Message must be between 10 and 8000 characters" });
        }

        const newMessage = new Message({
            author: currentUser._id,
            content,
            isCommittee: senderIsTicketAuthor ? false : currentUser.isCommittee,
            isNote,
            attachments: [],
        });

        // Handle file uploads
        newMessage.attachments = await UploadService.handleFileUploads(
            files ?? [],
            FILE_UPLOAD_CATEGORY,
            ticket.id,
            currentUser.id,
        );

        await newMessage.save();
        ticket.messages.push(newMessage.id);

        // unsnooze ticket
        if (ticket.snoozedUntil) {
            ticket.snoozedUntil = undefined;
        }

        // a new message means the conversation is still going, so don't close it
        const cancelsAutoClose = !!ticket.autoCloseAt && !isNote;
        if (cancelsAutoClose) {
            ticket.autoCloseAt = undefined;
            ticket.autoCloseBy = undefined;
        }

        await ticket.save();

        // osu! notification
        if (newMessage.isCommittee && !isNote) {
            /**
            * ? this used to include the committee members who sent messages in the ticket
            const uniqueUsers = new Set<number>();

            uniqueUsers.add(ticket.author.osuId);

            // Include sender if they're a committee member
            if (user.isCommittee) {
                uniqueUsers.add(user.osuId);
            }

            const userIds = Array.from(uniqueUsers);
            */

            await OsuBotService.sendAnnouncement(
                [ticket.author.osuId],
                {
                    channel: {
                        name: `${ticket.type === "report" ? "Report" : "Ticket"} Response`,
                        description: `Response regarding: ${ticket.title}`,
                    },
                    content: `Your ${ticket.type.toLowerCase()} "*${ticket.title}*" has received a response from the ${
                        ticket.assignedGroup === "tc" ? "Tournament" : "Contest"
                    } Committee.\n\n[View it by clicking here](${config.baseUrl}/${ticket.type.toLowerCase()}s/${
                        ticket._id
                    }).`,
                },
                currentUser.osuId,
            );
        }

        // Logger
        await LogService.generate(
            currentUser.id,
            `Sent a message in ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
            "ticket",
        );

        // ping the committee members who sent messages in the ticket when the message is from the ticket author
        const committeeMembers = new Set<string>();

        if (senderIsTicketAuthor) {
            ticket.messages.forEach((msg) => {
                if (msg?.author && !msg.isNote && msg.isCommittee) {
                    committeeMembers.add(msg.author.discordId || msg.author.username);
                }
            });
        }

        // Discord
        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(isNote ? DiscordUtils.webhookColors.lightBlue : DiscordUtils.webhookColors.darkBlue)
            .setDescription(
                `${isNote ? "Added a note" : "Sent a message"} in ${ticket.type}: [**${ticket.title}**](${
                    config.baseUrl
                }/${ticket.type}s/${ticket._id})`,
            );

        embed.addField(isNote ? "Note" : "Message", utils.shorten(content, 512));

        if (cancelsAutoClose) {
            embed.setFooter("🚫 Auto-close cancelled");
        }

        if (newMessage.attachments?.length) {
            const attachmentsField = utils.getAttachmentsField(newMessage.attachments)!;
            embed.addField(attachmentsField.name, attachmentsField.value, attachmentsField.inline);
        }

        const webhookBuilder = new WebhookBuilder().addEmbed(embed).addUsers(Array.from(committeeMembers));

        if (ticket.threadId) {
            webhookBuilder.setThreadId(ticket.threadId);
        }

        await webhookBuilder.send();

        const response = isNote ? "Added a note successfully!" : "Message sent successfully!";

        res.json({ message: response });
    }

    /** POST close or reopen ticket */
    public async toggleStatus(req: Request, res: Response) {
        const user = res.locals!.user!;
        const ticket = await Ticket.findById(req.params.ticketId).orFail();

        // the page may be outdated (e.g. the ticket was auto-closed since), don't toggle it the wrong way
        if (utils.isBoolean(req.body.isActive) && req.body.isActive === ticket.isActive) {
            return res.status(409).json({
                error: `This ${ticket.type} is already ${ticket.isActive ? "open" : "closed"}. Refresh the page to see its current status.`,
            });
        }

        ticket.isActive = !ticket.isActive;
        ticket.autoCloseAt = undefined;
        ticket.autoCloseBy = undefined;

        const eventMessage = new Message({
            author: user._id,
            content: ticket.isActive ? "Ticket reopened" : "Ticket closed",
            isCommittee: true,
            event: ticket.isActive ? "reopen" : "close",
        });

        await eventMessage.save();
        ticket.messages.push(eventMessage.id);

        await ticket.save();

        res.json({
            message: `${capitalize(ticket.type)} ${ticket.isActive ? "reopened" : "closed"} successfully!`,
            ticket,
        });

        // Logger
        await LogService.generate(
            user.id,
            `${ticket.isActive ? "Reopened" : "Closed"} ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${
                ticket.type
            }s/${ticket._id})`,
            "ticket",
        );

        // Discord
        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(ticket.isActive ? DiscordUtils.webhookColors.gray : DiscordUtils.webhookColors.black)
            .setDescription(
                `${ticket.isActive ? "Reopened" : "Closed"} ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${
                    ticket.type
                }s/${ticket._id})`,
            );

        const webhookBuilder = new WebhookBuilder().addEmbed(embed);
        if (ticket.threadId) {
            webhookBuilder.setThreadId(ticket.threadId);
        }
        await webhookBuilder.send();
    }

    /** PATCH schedule, reschedule or cancel (`hours: null`) an automatic close */
    public async scheduleAutoClose(req: Request, res: Response) {
        const user = res.locals!.user!;
        const hours: number | null = req.body.hours;

        if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > MAX_AUTO_CLOSE_DAYS * 24)) {
            return res
                .status(400)
                .json({ error: `Auto-close must be between 1 hour and ${MAX_AUTO_CLOSE_DAYS} days from now` });
        }

        const ticket = await Ticket.findById(req.params.ticketId).orFail();

        if (!ticket.isActive) {
            return res.status(400).json({ error: `This ${ticket.type} is already closed` });
        }

        const autoCloseAt = hours ? new Date(Date.now() + hours * 60 * 60 * 1000) : undefined;
        ticket.autoCloseAt = autoCloseAt;
        ticket.autoCloseBy = autoCloseAt ? user : undefined;
        await ticket.save();

        res.json({
            message: autoCloseAt ? `${capitalize(ticket.type)} scheduled to close!` : "Auto-close cancelled!",
        });

        const action = `${autoCloseAt ? "Scheduled auto-close" : "Cancelled auto-close"} for ${ticket.type}: [**${
            ticket.title
        }**](${config.baseUrl}/${ticket.type}s/${ticket._id})`;

        // Logger
        await LogService.generate(user.id, action, "ticket");

        // Discord
        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(autoCloseAt ? DiscordUtils.webhookColors.purple : DiscordUtils.webhookColors.gray)
            .setDescription(action);

        if (autoCloseAt) {
            embed.addField(
                "Closes at",
                `${utils.discordTimestamp(autoCloseAt, "dateTime")} (${utils.discordTimestamp(autoCloseAt, "relative")})`,
            );
        }

        const webhookBuilder = new WebhookBuilder().addEmbed(embed);
        if (ticket.threadId) {
            webhookBuilder.setThreadId(ticket.threadId);
        }
        await webhookBuilder.send();
    }

    /** POST update thread ID */
    public async updateThreadId(req: Request, res: Response) {
        const user = res.locals!.user!;
        const { ticketId } = req.params;
        let threadId = req.body.threadId;

        const ticket = await Ticket.findById(ticketId).orFail();

        threadId = utils.extractDiscordThreadId(threadId);

        if (threadId !== ticket.threadId) {
            ticket.threadId = threadId;
            await ticket.save();

            res.json({ message: "Thread ID updated successfully!" });

            // Logger
            await LogService.generate(
                user.id,
                `Updated thread ID for ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${
                    ticket._id
                }) to "${threadId ?? "t-committee"}"`,
                "ticket",
            );

            // Discord
            const embed = new EmbedBuilder()
                .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
                .setColor(DiscordUtils.webhookColors.white)
                .setDescription(
                    `Updated webhook location for ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
                )
                .addField(
                    "New Location",
                    `<#${threadId && threadId.length ? threadId : config.discord.webhooks.main.channelId}>`,
                );

            const webhookBuilder = new WebhookBuilder().addEmbed(embed);
            if (ticket.threadId) {
                webhookBuilder.setThreadId(ticket.threadId);
            }
            await webhookBuilder.send();
        } else {
            res.json({ message: "Thread ID is already set!" });
        }
    }

    /** PATCH snooze ticket for 7 days */
    public async snoozeTicket(req: Request, res: Response) {
        const user = res.locals!.user!;
        const { ticketId } = req.params;
        const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const ticket = await Ticket.findById(ticketId).orFail();

        ticket.snoozedUntil = sevenDaysFromNow;
        await ticket.save();

        res.json({ message: "Reminders for this ticket will be shown again in 7 days!" });

        // Logger
        await LogService.generate(
            user.id,
            `Snoozed reminders for ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
            "ticket",
        );

        // Discord
        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(DiscordUtils.webhookColors.purple)
            .setDescription(
                `Snoozed reminders for ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
            )
            .addField("Snoozed until", utils.discordTimestamp(sevenDaysFromNow, "dateTime"));

        const webhookBuilder = new WebhookBuilder().addEmbed(embed);
        if (ticket.threadId) {
            webhookBuilder.setThreadId(ticket.threadId);
        }
        await webhookBuilder.send();
    }

    /** PATCH edit report target */
    public async editReport(req: Request, res: Response) {
        const currentUser = res.locals!.user!;
        const { ticketId } = req.params;
        const { targetUserId, targetTournamentId, targetTournamentName, targetTournamentLink } = req.body;

        const ticket = await Ticket.findById(ticketId).populate(DEFAULT_POPULATE).orFail();

        // Only allow editing reports
        if (ticket.type !== "report") {
            return res.status(400).json({ error: "Only reports can be edited" });
        }

        // Only allow editing if the report is closed
        if (ticket.isActive) {
            return res.status(400).json({ error: "Cannot edit an active report." });
        }

        // Validate that we're editing either user OR tournament, not both
        const isEditingUser = targetUserId !== undefined;
        const isEditingTournament =
            targetTournamentId !== undefined ||
            targetTournamentName !== undefined ||
            targetTournamentLink !== undefined;

        if (isEditingUser && isEditingTournament) {
            return res.status(400).json({ error: "Cannot set both target user and target tournament" });
        }

        if (!isEditingUser && !isEditingTournament) {
            return res.status(400).json({ error: "Must provide either target user or target tournament" });
        }

        // Handle user report
        if (isEditingUser) {
            const targetUser = await User.findById(targetUserId).orFail();

            ticket.targetUser = targetUser;
            ticket.targetTournament = undefined;
            ticket.targetTournamentName = undefined;
            ticket.targetTournamentLink = undefined;

            // update title to change the first word to "User"
            ticket.title = ticket.title.replace(/^[^ ]+/, "User");

            await ticket.save();

            // Logger
            await LogService.generate(
                currentUser.id,
                `Updated target for report: [**${ticket.title}**](${config.baseUrl}/reports/${ticket._id}) to user **${targetUser.username}**`,
                "ticket",
            );

            // Discord
            const embed = new EmbedBuilder()
                .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
                .setColor(DiscordUtils.webhookColors.orange)
                .setDescription(
                    `Updated target for report: [**${ticket.title}**](${config.baseUrl}/reports/${ticket._id})`,
                )
                .addField(
                    "New Target User",
                    `[**${targetUser.username}**](https://osu.ppy.sh/users/${targetUser.osuId})`,
                );

            const webhookBuilder = new WebhookBuilder().addEmbed(embed);
            if (ticket.threadId) {
                webhookBuilder.setThreadId(ticket.threadId);
            }
            await webhookBuilder.send();
        }

        // Handle tournament report
        if (isEditingTournament) {
            const result = await TournamentLinkService.resolveTarget(req.body, { requireForumLink: true });
            if ("error" in result) return res.status(400).json({ error: result.error });

            ticket.targetUser = undefined;
            ticket.set({ targetTournament: undefined, ...result.target });

            // update title to change the first word to "Tournament"
            ticket.title = ticket.title.replace(/^[^ ]+/, ticket.assignedGroup === "cc" ? "Contest" : "Tournament");

            await ticket.save();

            // Logger
            await LogService.generate(
                currentUser.id,
                `Updated target for report: [**${ticket.title}**](${config.baseUrl}/reports/${ticket._id}) to tournament **${ticket.targetTournamentName}**`,
                "ticket",
            );

            // Discord
            const embed = new EmbedBuilder()
                .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
                .setColor(DiscordUtils.webhookColors.orange)
                .setDescription(
                    `Updated target for report: [**${ticket.title}**](${config.baseUrl}/reports/${ticket._id})`,
                )
                .addField("New Target Tournament", DiscordUtils.formatTargetTournament(ticket));

            const webhookBuilder = new WebhookBuilder().addEmbed(embed);
            if (ticket.threadId) {
                webhookBuilder.setThreadId(ticket.threadId);
            }
            await webhookBuilder.send();
        }

        res.json({ message: "Report updated successfully!" });
    }

    /** PATCH convert a ticket to a report, which makes it private */
    public async convertToReport(req: Request, res: Response) {
        const user = res.locals!.user!;
        const { targetUserId } = req.body;

        const ticket = await Ticket.findById(req.params.ticketId).orFail();

        if (ticket.type === "report") {
            return res.status(409).json({ error: "This is already a report. Refresh the page to see it." });
        }

        if (targetUserId) {
            ticket.targetUser = await User.findById(targetUserId).orFail();
        } else {
            const result = await TournamentLinkService.resolveTarget(req.body, { requireForumLink: true });
            if ("error" in result) return res.status(400).json({ error: result.error });
            ticket.set(result.target);
        }

        const ticketTitle = ticket.title;
        ticket.title = await generateReportTitle(!!targetUserId, ticket.assignedGroup);
        ticket.type = "report";
        await ticket.save();

        res.json({ message: "Ticket converted to a report successfully!" });

        const action = `Converted ticket "${ticketTitle}" to a report: [**${ticket.title}**](${config.baseUrl}/reports/${ticket._id})`;

        // Logger
        await LogService.generate(user.id, action, "ticket");

        // Discord
        const embed = new EmbedBuilder()
            .setAuthor(DiscordUtils.defaultWebhookAuthor(req.session))
            .setColor(DiscordUtils.webhookColors.lightRed)
            .setDescription(action);

        if (ticket.targetUser) {
            embed.addField(
                "Target User",
                `[**${ticket.targetUser.username}**](https://osu.ppy.sh/users/${ticket.targetUser.osuId})`,
            );
        } else {
            embed.addField("Target Tournament", DiscordUtils.formatTargetTournament(ticket));
        }

        const webhookBuilder = new WebhookBuilder().addEmbed(embed);
        if (ticket.threadId) {
            webhookBuilder.setThreadId(ticket.threadId);
        }
        await webhookBuilder.send();
    }

    /** DELETE soft-delete a message */
    public async deleteMessage(req: Request, res: Response) {
        const user = res.locals!.user!;
        const { ticketId, messageId } = req.params;

        const ticket = await Ticket.findById(ticketId).orFail();

        if (!ticketHasMessage(ticket, messageId)) {
            return res.status(404).json({ error: "Message not found in this ticket" });
        }

        const message = await Message.findById(messageId).orFail();

        if (message.event) {
            return res.status(400).json({ error: "Event messages cannot be deleted" });
        }

        await softDelete(message, user._id);

        res.json({ message: "Message deleted successfully!" });

        await LogService.generate(
            user.id,
            `Deleted a message in ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
            "ticket",
        );
    }

    /** POST restore a soft-deleted message */
    public async restoreMessage(req: Request, res: Response) {
        const user = res.locals!.user!;
        const { ticketId, messageId } = req.params;

        const ticket = await Ticket.findById(ticketId).orFail();

        if (!ticketHasMessage(ticket, messageId)) {
            return res.status(404).json({ error: "Message not found in this ticket" });
        }

        const message = await Message.findById(messageId).setOptions(WITH_DELETED).orFail();

        if (!message.deletedAt) {
            return res.status(400).json({ error: "Message is not deleted" });
        }

        await restoreDeleted(message);

        res.json({ message: "Message restored successfully!" });

        await LogService.generate(
            user.id,
            `Restored a message in ${ticket.type}: [**${ticket.title}**](${config.baseUrl}/${ticket.type}s/${ticket._id})`,
            "ticket",
        );
    }
}

export default new TicketsController();
