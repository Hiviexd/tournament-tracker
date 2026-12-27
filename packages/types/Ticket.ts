import { Types } from "mongoose";
import { UserGroup, IUser } from "./User";
import { IMessage } from "./Message";
import { ILinkedTournament } from "./Tournament";

export type TicketType = "ticket" | "report";

/** The furthest ahead an auto-close can be scheduled */
export const MAX_AUTO_CLOSE_DAYS = 90;

export interface TicketQueryParams {
    type?: TicketType;
    title?: string;
    content?: string;
    targetUser?: string;
    targetTournament?: string;
    assignedGroup?: string;
    isActive?: boolean;
    showOwn?: boolean;
    page?: number;
}

export interface ITicketFormData extends FormData {
    files?: File[];
}

export type TicketFormData = Partial<ITicket> & ITicketFormData;

export interface ITicketCreateResponse {
    message: string;
    ticket: ITicket;
}

export interface ITicket {
    _id: Types.ObjectId;
    id: string;
    author: IUser;
    type: TicketType;
    assignedGroup: UserGroup;
    title: string;
    messages: IMessage[];
    isActive: boolean;
    targetUser?: IUser;
    /** Unset while the tournament isn't on the website, null when it was deleted */
    targetTournament?: ILinkedTournament | null;
    targetTournamentName?: string;
    targetTournamentLink?: string;
    threadId?: string;
    createdAt: Date;
    updatedAt: Date;
    snoozedUntil?: Date;
    autoCloseAt?: Date;
    autoCloseBy?: IUser;

    // virtuals
    isReport: boolean;
    isTicket: boolean;
    lastResponseAt: Date;
    isSnoozed: boolean;
}
