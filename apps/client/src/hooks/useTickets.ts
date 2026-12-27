// Base
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import utils from "@tc/utils/client";

// Types
import { ITicketCreateResponse, TicketQueryParams, type TicketFormData } from "@tc/types/Ticket";
import { IMessageFormData } from "@tc/types/Message";

export function useTickets(params?: TicketQueryParams) {
    return useQuery({
        queryKey: ["tickets", params],
        queryFn: () =>
            utils.apiQuery({
                method: "get",
                url: "/api/tickets",
                params,
            }),
    });
}

export function useTicket(ticketId: string) {
    return useQuery({
        queryKey: ["ticket", ticketId],
        queryFn: () =>
            utils.apiQuery({
                method: "get",
                url: `/api/tickets/${ticketId}`,
            }),
    });
}

export function useCreateTicket() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (ticketData: TicketFormData) => {
            const response = await utils.apiCall<ITicketCreateResponse>({
                method: "post",
                url: "/api/tickets/create",
                data: ticketData,
                headers: { "Content-Type": "multipart/form-data" },
            });
            return utils.handleMutationResponse<ITicketCreateResponse>(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
        onError: (error) => {
            console.error("Create ticket error:", error);
        },
    });
}

export function useSendMessage(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (messageData: IMessageFormData) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/sendMessage`,
                data: messageData,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
        },
    });
}

export function useToggleStatus(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (isActive: boolean) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/toggleStatus`,
                data: { isActive },
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
        },
    });
}

export function useScheduleAutoClose(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        /** `null` cancels the scheduled close */
        mutationFn: async (hours: number | null) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/autoClose`,
                data: { hours },
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
    });
}

export function useUpdateThreadId(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (threadId: string) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/updateThreadId`,
                data: { threadId },
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
        },
    });
}

export function useSnoozeTicket(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/snooze`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
        },
    });
}

interface IReportTargetPayload {
    targetUserId?: string;
    targetTournamentId?: string;
    targetTournamentName?: string;
    targetTournamentLink?: string;
}

export function useEditTicket(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (data: IReportTargetPayload) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/edit`,
                data,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
    });
}

export function useConvertToReport(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (data: IReportTargetPayload) => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/tickets/${ticketId}/convertToReport`,
                data,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
    });
}

export function useDeleteTicketMessage(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (messageId: string) => {
            const response = await utils.apiCall({
                method: "delete",
                url: `/api/tickets/${ticketId}/messages/${messageId}/delete`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
    });
}

export function useRestoreTicketMessage(ticketId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (messageId: string) => {
            const response = await utils.apiCall({
                method: "post",
                url: `/api/tickets/${ticketId}/messages/${messageId}/restore`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
            queryClient.invalidateQueries({ queryKey: ["tickets"] });
        },
    });
}
