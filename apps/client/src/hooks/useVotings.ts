import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import utils from "@tc/utils/client";
import { IVoting, IVotingCreateResponse, type VotingFormData, VotingQueryParams } from "@tc/types/Voting";
import { type VoteType } from "@tc/types/Vote";

export function useVotings(params?: VotingQueryParams) {
    return useQuery({
        queryKey: ["votings", params],
        queryFn: () =>
            utils.apiQuery<{
                votings: IVoting[];
                total: number;
                page: number;
                pages: number;
            }>({
                method: "get",
                url: "/api/votes",
                params,
            }),
    });
}

export function useVoting(votingId: string) {
    return useQuery({
        queryKey: ["voting", votingId],
        queryFn: () =>
            utils.apiQuery<IVoting>({
                method: "get",
                url: `/api/votes/${votingId}`,
            }),
    });
}

export function useCreateVoting() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (votingData: VotingFormData) => {
            const response = await utils.apiCall<IVotingCreateResponse>({
                method: "post",
                url: "/api/votes/create",
                data: votingData,
            });
            return utils.handleMutationResponse<IVotingCreateResponse>(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}

export function useSubmitVote(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (voteData: { data: VoteType; comment?: string }) => {
            const response = await utils.apiCall({
                method: "post",
                url: `/api/votes/${votingId}/submitVote`,
                data: voteData,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
        },
    });
}

export function useToggleVotingStatus(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/votes/${votingId}/toggleStatus`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
        },
    });
}

export function useUpdateVoting(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (votingData: Partial<IVoting>) => {
            const response = await utils.apiCall({
                method: "put",
                url: `/api/votes/${votingId}/update`,
                data: votingData,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}

export function useDeleteVoting(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "delete",
                url: `/api/votes/${votingId}/delete`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["votings"] });
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        },
    });
}

export function useRestoreVoting(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "post",
                url: `/api/votes/${votingId}/restore`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["votings"] });
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        },
    });
}

export function useToggleVotingPublic(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/votes/${votingId}/togglePublic`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}

export function useClearVotes(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "delete",
                url: `/api/votes/${votingId}/clearVotes`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}

export function useToggleAbstention(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall({
                method: "patch",
                url: `/api/votes/${votingId}/toggleAbstention`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
        },
    });
}

export function useUndoSanction(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall<{ message: string; voting: IVoting }>({
                method: "post",
                url: `/api/votes/${votingId}/undo-sanction`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
            queryClient.invalidateQueries({ queryKey: ["watchlist"] });
            queryClient.invalidateQueries({ queryKey: ["deletedInfringements"] });
        },
    });
}

export function useConvertToNormalVote(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall<{ message: string; voting: IVoting }>({
                method: "post",
                url: `/api/votes/${votingId}/convert-to-normal`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}

export function useApplySanction(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall<{ message: string; voting: IVoting }>({
                method: "post",
                url: `/api/votes/${votingId}/apply-sanction`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
            queryClient.invalidateQueries({ queryKey: ["watchlist"] });
        },
    });
}

export function useRecalibrateRequiredVotes(votingId: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async () => {
            const response = await utils.apiCall<{ message: string; voting: IVoting }>({
                method: "patch",
                url: `/api/votes/${votingId}/recalibrateRequiredVotes`,
            });
            return utils.handleMutationResponse(response);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["voting", votingId] });
            queryClient.invalidateQueries({ queryKey: ["votings"] });
        },
    });
}
