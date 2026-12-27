import { ILinkedTournament } from "@tc/types/Tournament";
import utils from "@tc/utils/client";

/** Form value of a report or vote's target tournament: one from the website, or the name and link of one that isn't */
export interface TournamentTarget {
    tournament: ILinkedTournament | null;
    isUnlisted: boolean;
    name: string;
    link: string;
}

interface TournamentTargetErrors {
    tournament?: string;
    name?: string;
    link?: string;
}

export interface TournamentTargetRules {
    required: boolean;
    requireForumLink: boolean;
}

export const EMPTY_TOURNAMENT_TARGET: TournamentTarget = { tournament: null, isUnlisted: false, name: "", link: "" };

export function getTournamentTarget(item: {
    targetTournament?: ILinkedTournament | null;
    targetTournamentName?: string;
    targetTournamentLink?: string;
}): TournamentTarget {
    return {
        tournament: item.targetTournament ?? null,
        isUnlisted: !item.targetTournament && !!item.targetTournamentName,
        name: item.targetTournamentName ?? "",
        link: item.targetTournamentLink ?? "",
    };
}

export function validateTournamentTarget(
    { tournament, isUnlisted, name, link }: TournamentTarget,
    { required, requireForumLink }: TournamentTargetRules,
) {
    const errors: TournamentTargetErrors = {};
    if (!isUnlisted) {
        if (required && !tournament) errors.tournament = "Tournament is required";
        return errors;
    }

    const trimmedName = name.trim();
    const trimmedLink = link.trim();
    if (!trimmedName) errors.name = "Name is required";
    else if (trimmedName.length < 5) errors.name = "Name must be at least 5 characters";
    else if (trimmedName.length > 120) errors.name = "Name cannot exceed 120 characters";

    if (requireForumLink) {
        if (!trimmedLink) errors.link = "Forum URL is required";
        else if (!utils.isOsuForumLink(trimmedLink)) errors.link = "Invalid osu! forum URL format";
    } else if (trimmedLink && !utils.isValidUrl(trimmedLink)) {
        errors.link = "Invalid URL";
    }
    return errors;
}

/** Validator for a form field holding a `TournamentTarget`. `TournamentTargetInput` shows the individual errors. */
export function tournamentTargetError(value: TournamentTarget, rules: TournamentTargetRules): string | null {
    return Object.values(validateTournamentTarget(value, rules))[0] ?? null;
}

export function toTournamentTargetPayload({ tournament, isUnlisted, name, link }: TournamentTarget) {
    return isUnlisted
        ? { targetTournamentName: name.trim(), targetTournamentLink: link.trim() }
        : { targetTournamentId: tournament ? String(tournament._id) : "" };
}

/** CSS image layers for a tournament's banner. The default one also shows through when its own fails to load */
export function bannerBackground(bannerUrl: string | undefined): string {
    return [bannerUrl, "/assets/default-banner.jpg"]
        .filter(Boolean)
        .map((url) => `url(${JSON.stringify(url)})`)
        .join(", ");
}
