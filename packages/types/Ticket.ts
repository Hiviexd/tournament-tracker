import { Types } from "mongoose";
import { UserGroup, IUser } from "./User";
import { IMessage } from "./Message";

export type TicketType = "ticket" | "report";

/** How long to wait before auto-closing, in milliseconds */
export const AUTO_CLOSE_DELAYS = {
    hour: 60 * 60 * 1000,
    day: 24 * 60 * 60 * 1000,
    week: 7 * 24 * 60 * 60 * 1000,
} as const;

export type AutoCloseDelay = keyof typeof AUTO_CLOSE_DELAYS;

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
    targetTournamentName?: string;
    targetTournamentLink?: string;
    threadId?: string;
    createdAt: Date;
    updatedAt: Date;
    snoozedUntil?: Date;
    autoCloseAt?: Date;
    /** Who scheduled the auto-close. Not selected by default, since tickets are public */
    autoCloseBy?: IUser;

    // virtuals
    isReport: boolean;
    isTicket: boolean;
    lastResponseAt: Date;
    isSnoozed: boolean;
}
