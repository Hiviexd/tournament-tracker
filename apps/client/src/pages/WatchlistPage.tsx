import { DISCORD_SERVER_ID } from "../constants";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stack, Button } from "@mantine/core";
import PaginatedListing from "../components/common/PaginatedListing";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useQueryStates, parseAsString, parseAsInteger } from "nuqs";
import { useWatchlist } from "../hooks/useInfringements";
import { InfringementType } from "@tc/types/Infringement";
import { IUser } from "@tc/types/User";
import WatchlistFilters from "../components/watchlist/WatchlistFilters";
import UserWatchlistModal from "../components/watchlist/UserWatchlistModal";
import WatchlistTable from "../components/watchlist/WatchlistTable";
import WatchlistTableSkeleton from "../components/watchlist/WatchlistTableSkeleton";
import InfringementCreateModal from "../components/watchlist/InfringementCreateModal";
import EmptyState from "../components/common/EmptyState";
import { useSetAtom } from "jotai";
import { selectedUserAtom } from "../store/atoms";
import { WATCHLIST_PAGE_SIZE } from "../components/watchlist/watchlistUtils";
import { pickStringUnion } from "@tc/utils/client";
import { PageSection, PageSections } from "../components/common/PageSection";

interface FilterValues {
    type: InfringementType | "";
}

export default function WatchlistPage() {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const setSelectedUser = useSetAtom(selectedUserAtom);
    const previousQueryBeforeUserModalRef = useRef<{ type: string; page: number } | null>(null);

    const getDiscordThreadLink = (threadId: string) => `https://discord.com/channels/${DISCORD_SERVER_ID}/${threadId}`;

    const [queryState, setQueryState] = useQueryStates(
        {
            type: parseAsString.withDefault(""),
            page: parseAsInteger.withDefault(1),
            user: parseAsString,
        },
        { clearOnDefault: true },
    );

    const handleUserWatchlistModalClose = () => {
        if (previousQueryBeforeUserModalRef.current) {
            setQueryState({
                ...previousQueryBeforeUserModalRef.current,
                user: null,
            });
            previousQueryBeforeUserModalRef.current = null;
        } else {
            setQueryState({ user: null });
        }
        setSelectedUser(null);
    };

    const handleUserSelect = (user: IUser | null) => {
        if (!user) return;
        setSelectedUser(user);

        if (!queryState.user) {
            previousQueryBeforeUserModalRef.current = {
                type: queryState.type,
                page: queryState.page,
            };
        }

        setQueryState({
            user: user.osuId.toString(),
        });
    };

    const filters: FilterValues = useMemo(
        () => ({ type: pickStringUnion(queryState.type, Object.values(InfringementType)) ?? "" }),
        [queryState.type],
    );

    const handleFilterChange = (newFilters: FilterValues) => {
        const typeChanged = newFilters.type !== filters.type;
        setQueryState({
            type: newFilters.type,
            page: typeChanged ? 1 : queryState.page,
        });
    };

    const apiParams = useMemo(
        () => ({
            infringementType: filters.type || undefined,
            page: queryState.page,
            limit: WATCHLIST_PAGE_SIZE,
        }),
        [filters.type, queryState.page],
    );

    const { data, isLoading, error } = useWatchlist(apiParams);
    const users = data?.users ?? [];

    useEffect(() => {
        if (data && queryState.page > data.pages && data.pages > 0) {
            setQueryState({ page: data.pages });
        }
    }, [data, queryState.page, setQueryState]);

    return (
        <PageSections>
            <PageSection>
                <Stack gap="md">
                    <UserWatchlistModal userId={queryState.user} onClose={handleUserWatchlistModalClose} />

                    <WatchlistFilters values={filters} onChange={handleFilterChange} onUserSelect={handleUserSelect} />

                    <Button
                        onClick={() => setIsCreateModalOpen(true)}
                        leftSection={<FontAwesomeIcon icon="plus" />}
                        variant="filled"
                        color="primary"
                        fullWidth>
                        Add Infringement
                    </Button>
                </Stack>
            </PageSection>

            <PageSection>
                <PaginatedListing
                    page={queryState.page}
                    onPageChange={(page) => setQueryState({ page })}
                    pages={data?.pages}
                    isLoading={isLoading}
                    isEmpty={!users.length}
                    skeleton={<WatchlistTableSkeleton />}
                    empty={
                        <EmptyState
                            icon="user-shield"
                            title="No users found"
                            description={error ? "Try refreshing the page" : "Try adjusting your filters"}
                        />
                    }>
                    <WatchlistTable
                        users={users}
                        onUserSelect={handleUserSelect}
                        getDiscordThreadLink={getDiscordThreadLink}
                    />
                </PaginatedListing>

                <InfringementCreateModal opened={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />
            </PageSection>
        </PageSections>
    );
}
