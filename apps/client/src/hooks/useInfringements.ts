import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import utils from "@tc/utils/client";
import { useAtom } from "jotai";
import { selectedUserAtom } from "../store/atoms";
import { IUser } from "@tc/types/User";
import { IInfringement } from "@tc/types/Infringement";

export interface WatchlistResponse {
    users: IUser[];
    total: number;
    page: number;
    pages: number;
}

export function useWatchlist(params?: { infringementType?: string; page?: number; limit?: number }) {
    return useQuery({
        queryKey: ["watchlist", params],
        queryFn: () =>
            utils.apiQuery<WatchlistResponse>({
                method: "get",
                url: "/api/infringements/watchlist",
                params: params
                    ? {
                          infringementType: params.infringementType,
                          page: params.page,
                          limit: params.limit,
                      }
                    : undefined,
            }),
    });
}

export function useAddInfringement() {
    const queryClient = useQueryClient();
    const [, setSelectedUser] = useAtom(selectedUserAtom);

    return useMutation({
        mutationFn: async (data: {
            userIds: string[];
            type: string;
            startDate: Date;
            endDate: Date;
            reason: string;
            threadId?: string;
            enchantUrl?: string;
        }) => {
            const response = await utils.apiCall<{ message: string; user?: IUser; users?: IUser[] }>({
                method: "post",
                url: "/api/infringements/add",
                data: {
                    userIds: data.userIds,
                    type: data.type,
                    startDate: data.startDate,
                    endDate: data.endDate,
                    reason: data.reason,
                    threadId: data.threadId,
                    enchantUrl: data.enchantUrl,
                },
            });
            return utils.handleMutationResponse<{ message: string; user?: IUser; users?: IUser[] }>(response);
        },
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ["watchlist"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            queryClient.invalidateQueries({ queryKey: ["committeeUsers"] });
            queryClient.invalidateQueries({ queryKey: ["user"] });

            if (res.user) {
                setSelectedUser(res.user);
            } else if (res.users && res.users.length > 0) {
                setSelectedUser(res.users[0]);
            }

            const usersToUpdate = res.user ? [res.user] : (res.users ?? []);
            usersToUpdate.forEach((user) => {
                // Update modal's useUser cache (URL uses osuId; key may be id or osuId)
                queryClient.setQueryData(["user", user.osuId.toString()], user);
                if (user.id) queryClient.setQueryData(["user", user.id], user);
            });
        },
    });
}

export function useUpdateInfringement() {
    const queryClient = useQueryClient();
    const [, setSelectedUser] = useAtom(selectedUserAtom);

    return useMutation({
        mutationFn: async (data: {
            userId: string;
            infringementId: string;
            startDate: Date;
            endDate: Date;
            reason: string;
            threadId?: string;
            enchantUrl?: string;
        }) => {
            const response = await utils.apiCall<{ message: string; user: IUser }>({
                method: "patch",
                url: `/api/infringements/${data.infringementId}/edit`,
                data: {
                    userId: data.userId,
                    startDate: data.startDate,
                    endDate: data.endDate,
                    reason: data.reason,
                    threadId: data.threadId,
                    enchantUrl: data.enchantUrl,
                },
            });
            return utils.handleMutationResponse<{ message: string; user: IUser }>(response);
        },
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ["watchlist"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            queryClient.invalidateQueries({ queryKey: ["committeeUsers"] });
            queryClient.invalidateQueries({ queryKey: ["user"] });

            if (res.user) {
                setSelectedUser(res.user);
                // Update modal's useUser cache (URL uses osuId; key may be id or osuId)
                queryClient.setQueryData(["user", res.user.osuId.toString()], res.user);
                if (res.user.id) queryClient.setQueryData(["user", res.user.id], res.user);
            }
        },
    });
}

export function useDeletedInfringements(userId: string, enabled: boolean) {
    return useQuery({
        queryKey: ["deletedInfringements", userId],
        queryFn: () =>
            utils.apiQuery<{ infringements: IInfringement[] }>({
                method: "get",
                url: `/api/infringements/user/${userId}/deleted`,
            }),
        enabled,
    });
}

export function useDeleteInfringement() {
    const queryClient = useQueryClient();
    const [, setSelectedUser] = useAtom(selectedUserAtom);

    return useMutation({
        mutationFn: async (infringementId: string) => {
            const response = await utils.apiCall<{ message: string; user: IUser }>({
                method: "delete",
                url: `/api/infringements/${infringementId}/delete`,
            });
            return utils.handleMutationResponse<{ message: string; user: IUser }>(response);
        },
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ["deletedInfringements"] });
            queryClient.invalidateQueries({ queryKey: ["watchlist"] });
            queryClient.invalidateQueries({ queryKey: ["users"] });
            queryClient.invalidateQueries({ queryKey: ["committeeUsers"] });
            queryClient.invalidateQueries({ queryKey: ["user"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });

            if (res.user) {
                setSelectedUser(res.user);
                // Update modal's useUser cache (URL uses osuId; key may be id or osuId)
                queryClient.setQueryData(["user", res.user.osuId.toString()], res.user);
                if (res.user.id) queryClient.setQueryData(["user", res.user.id], res.user);
            }
        },
    });
}
