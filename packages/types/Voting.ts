import { Types } from "mongoose";
import { ISoftDeletable } from "./SoftDelete";
import { UserGroup, IUser } from "./User";
import { IVote } from "./Vote";
import { IAttachment } from "./Attachment";
import { ILinkedTournament } from "./Tournament";
import { InfringementType } from "./Infringement";

export const SANCTION_BAN_TYPES = [
    InfringementType.TOURNAMENT_BAN,
    InfringementType.HOSTING_BAN,
    InfringementType.STAFFING_BAN,
] as const;
export type SanctionBanType = (typeof SANCTION_BAN_TYPES)[number];

export const TOURNAMENT_OPTIONS = [
    "No action required",
    "Warning",
    "1 month",
    "3 months",
    "6 months",
    "1 year",
    "2 years",
    "Indefinite",
] as const;
export type TournamentOption = (typeof TOURNAMENT_OPTIONS)[number];

export const VOTING_CATEGORIES = ["tournament", "user", "discussion"] as const;
export type VotingCategory = (typeof VOTING_CATEGORIES)[number];

/**
 * Voting types:
 * * **variable**: multiple options, vote on each option, giving it a score from -5 to 5
 * * **binary**: two options, set a score between -5 and 5 to express how close you are to each option
 * * **classic**: multiple options, select one option
 */
export const VOTING_TYPES = ["variable", "binary", "classic", "binary-strict", "ranked-choice"] as const;
export type VotingType = (typeof VOTING_TYPES)[number];

export interface VotingQueryParams {
    isPublic?: boolean;
    title?: string | RegExp;
    category?: VotingCategory;
    assignedGroup?: UserGroup;
    status?: string;
    showNeedsAttention?: boolean;
    page?: number;
    visibility?: string;

    // backend only
    assignedGroups?: { $in: UserGroup[] };
    isActive?: boolean;
    $and?: any[]; // For complex MongoDB queries
    $or?: any[]; // For complex MongoDB queries
}

export interface VotingListQuery {
    title?: string;
    category?: VotingCategory;
    assignedGroup?: UserGroup;
    status?: string;
    showNeedsAttention?: string;
    page?: number;
    visibility?: string;
}

export interface IVotingFormData extends FormData {
    forceFullParticipation?: boolean;
    files?: File[];
}

export type VotingFormData = Partial<IVoting> & IVotingFormData;

export interface IVotingCreateResponse {
    message: string;
    voting: IVoting;
}

export interface IVoting extends ISoftDeletable {
    _id: Types.ObjectId;
    id: string;
    author: IUser;
    category: VotingCategory;
    assignedGroups: UserGroup[];
    title: string;
    description: string;
    isActive: boolean;
    duration: number;
    type: VotingType;
    options: string[];
    votes: IVote[];
    targetUsers?: IUser[];
    /** Unset while the tournament isn't on the website, null when it was deleted */
    targetTournament?: ILinkedTournament | null;
    targetTournamentName?: string;
    targetTournamentLink?: string;
    requiredVotes: number;
    forceFullParticipation: boolean;
    attachments: IAttachment[];
    createdAt: Date;
    updatedAt: Date;
    concludedAt?: Date;
    isPublic: boolean;
    publicDescription?: string;
    allowNeutralVotes: boolean;
    abstainedUsers?: IUser[];
    binaryStrictPassThreshold?: number;
    isSanctionVote?: boolean;
    sanctionType?: SanctionBanType;
    sanctionPost?: string;
    sanctionInfringementIds?: Types.ObjectId[];
    sanctionAppliedAt?: Date;
    sanctionAnnouncementChannelId?: number;
    sanctionAnnouncementSentCount?: number;
    sanctionFollowUpSentAt?: Date;

    // virtuals
    deadline: Date;
    isOverdue: boolean;
    isTournamentVote: boolean;
    isUserVote: boolean;
    isDiscussionVote: boolean;
    isTournamentCommitteeVote: boolean;
    isContestCommitteeVote: boolean;
}
