import { isValidObjectId, Types } from "mongoose";
import { ILinkedTournament } from "@tc/types/Tournament";
import utils from "@tc/utils/server";
import Tournament from "../models/tournamentModel";
import Ticket from "../models/ticketModel";
import Voting from "../models/votingModel";

/** Fields of a linked tournament that are safe to expose wherever its report or vote is visible */
export const LINKED_TOURNAMENT_FIELDS = "name type modes forumUrl startDate isActive bannerUrl";
export const LINKED_TOURNAMENT_POPULATE = { path: "targetTournament", select: LINKED_TOURNAMENT_FIELDS };

const SEARCH_LIMIT = 8;
const PROGRESS_INTERVAL = 50;
const NAME_MIN_LENGTH = 5;
const NAME_MAX_LENGTH = 120;

type TargetInput = {
    targetTournamentId?: unknown;
    targetTournamentName?: unknown;
    targetTournamentLink?: unknown;
};

/** The name and link are kept next to the reference, so the target stays readable if the tournament is deleted */
type TournamentTarget = {
    targetTournament?: ILinkedTournament;
    targetTournamentName: string;
    targetTournamentLink?: string;
};

type LinkableItem = {
    _id: Types.ObjectId;
    title: string;
    targetTournamentName?: string;
    targetTournamentLink?: string;
};

export type NewLink = { kind: "report" | "vote"; id: string; title: string; tournament: { id: string; name: string } };

const normalizeName = (name: string | undefined) => name?.trim().toLowerCase() ?? "";

const topicRegex = (topicId: number) => new RegExp(`/topics/${topicId}(\\D|$)`);
const topicFilter = (topicId: number) => ({ forumUrl: topicRegex(topicId) });

const termRegexes = (search: string) =>
    utils.splitSearchTerms(search).map((term) => new RegExp(utils.escapeRegexPattern(term), "i"));

/** Matches tournaments by forum post when given its link, otherwise by every word being in the name or tags */
function searchFilter(search: string) {
    const topicId = utils.extractOsuForumId(search.trim());
    if (topicId) return topicFilter(topicId);

    const terms = termRegexes(search);
    return terms.length ? { $and: terms.map((term) => ({ $or: [{ name: term }, { tags: term }] })) } : null;
}

/**
 * Picks the tournament a forum topic refers to. Divisions can share a topic, in which case only an exact name decides.
 */
export function pickTournament<T extends { name: string }>(sameTopic: T[], name: string | undefined): T | null {
    if (sameTopic.length <= 1) return sameTopic[0] ?? null;
    const sameName = sameTopic.filter((tournament) => normalizeName(tournament.name) === normalizeName(name));
    return sameName.length === 1 ? sameName[0] : null;
}

class TournamentLinkService {
    /** Search for tournaments to link to, by name, tag or forum post */
    public async search(search: string): Promise<ILinkedTournament[]> {
        const query = searchFilter(search);
        if (!query) return [];

        return await Tournament.find(query)
            .select(LINKED_TOURNAMENT_FIELDS)
            .sort({ startDate: -1 })
            .limit(SEARCH_LIMIT);
    }

    /**
     * Filter for reports or votes whose tournament matches a search, as in `search`. What was submitted counts as well,
     * for tournaments that aren't on the website or have been renamed since.
     */
    public async targetFilter(search: string) {
        const query = searchFilter(search);
        if (!query) return {};

        const topicId = utils.extractOsuForumId(search.trim());
        const submitted = topicId
            ? { targetTournamentLink: topicRegex(topicId) }
            : { $and: termRegexes(search).map((term) => ({ targetTournamentName: term })) };
        const tournamentIds = await Tournament.find(query).distinct("_id");

        return { $or: [submitted, { targetTournament: { $in: tournamentIds } }] };
    }

    /**
     * Validates a submitted tournament target: either a tournament on the website, or the name and link of one that
     * isn't. The latter is still linked when its forum post turns out to belong to a tournament on the website.
     */
    public async resolveTarget(
        input: TargetInput,
        { requireForumLink }: { requireForumLink: boolean },
    ): Promise<{ error: string } | { target: TournamentTarget }> {
        if (input.targetTournamentId) {
            const tournament = isValidObjectId(input.targetTournamentId)
                ? await Tournament.findById(input.targetTournamentId).select(LINKED_TOURNAMENT_FIELDS)
                : null;
            if (!tournament) return { error: "Tournament not found" };

            return {
                target: {
                    targetTournament: tournament,
                    targetTournamentName: tournament.name,
                    targetTournamentLink: tournament.forumUrl || undefined,
                },
            };
        }

        const name = utils.isString(input.targetTournamentName) ? input.targetTournamentName.trim() : "";
        const link = utils.isString(input.targetTournamentLink) ? input.targetTournamentLink.trim() : "";

        if (!name) return { error: "Missing target tournament name" };
        if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
            return { error: `Tournament name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters` };
        }
        if (requireForumLink && !utils.isOsuForumLink(link)) return { error: "Invalid tournament forum link" };
        if (link && !utils.isValidUrl(link)) return { error: "Invalid tournament link" };

        const topicId = utils.extractOsuForumId(link);
        const sameTopic = topicId ? await Tournament.find(topicFilter(topicId)).select(LINKED_TOURNAMENT_FIELDS) : [];

        return {
            target: {
                targetTournament: pickTournament(sameTopic, name) ?? undefined,
                targetTournamentName: name,
                targetTournamentLink: link || undefined,
            },
        };
    }

    /**
     * Links reports and votes that only have a tournament's forum post to that tournament, if it's on the website.
     * Existing links are never touched, whatever happens to the tournament afterwards.
     */
    public async linkMissing(log: (message: string) => void = () => {}): Promise<NewLink[]> {
        const unlinked = { targetTournament: null, targetTournamentLink: { $regex: "/topics/\\d" } };
        const fields = "title targetTournamentName targetTournamentLink";
        const [reports, votes] = await Promise.all([
            Ticket.find({ ...unlinked, type: "report" }).select(fields),
            Voting.find(unlinked).select(fields),
        ]);
        if (!reports.length && !votes.length) {
            log("Nothing to link");
            return [];
        }

        const tournaments = await Tournament.find({ forumUrl: { $regex: "/topics/\\d" } }).select("name forumUrl");
        const byTopic = new Map<number, typeof tournaments>();
        for (const tournament of tournaments) {
            const topicId = utils.extractOsuForumId(tournament.forumUrl);
            if (topicId) byTopic.set(topicId, [...(byTopic.get(topicId) ?? []), tournament]);
        }

        log(
            `Checking ${utils.formatCount(reports.length, "report")} and ${utils.formatCount(votes.length, "vote")} against ${utils.formatCount(tournaments.length, "tournament")}`,
        );

        const links: NewLink[] = [];
        const linkAll = async (
            kind: NewLink["kind"],
            items: LinkableItem[],
            save: (item: LinkableItem, tournamentId: Types.ObjectId) => Promise<{ modifiedCount: number }>,
        ) => {
            const linkedBefore = links.length;
            for (const [index, item] of items.entries()) {
                if (index > 0 && index % PROGRESS_INTERVAL === 0) {
                    log(`${kind}s: ${index}/${items.length} checked, ${links.length - linkedBefore} linked`);
                }

                const topicId = utils.extractOsuForumId(item.targetTournamentLink ?? "");
                if (!topicId) continue;
                const tournament = pickTournament(byTopic.get(topicId) ?? [], item.targetTournamentName);
                if (!tournament) continue;

                const { modifiedCount } = await save(item, tournament._id);
                if (!modifiedCount) continue;
                links.push({
                    kind,
                    id: String(item._id),
                    title: item.title,
                    tournament: { id: String(tournament._id), name: tournament.name },
                });
            }
            log(`${kind}s: ${items.length}/${items.length} checked, ${links.length - linkedBefore} linked`);
        };

        // The filter repeats what was matched, in case the target was edited in the meantime.
        // `updatedAt` is left alone since linking isn't activity on the report or vote.
        const filter = (item: LinkableItem) => ({
            _id: item._id,
            targetTournament: null,
            targetTournamentLink: item.targetTournamentLink,
        });
        await linkAll("report", reports, (item, targetTournament) =>
            Ticket.updateOne(filter(item), { $set: { targetTournament } }, { timestamps: false }),
        );
        await linkAll("vote", votes, (item, targetTournament) =>
            Voting.updateOne(filter(item), { $set: { targetTournament } }, { timestamps: false }),
        );

        return links;
    }
}

export default new TournamentLinkService();
