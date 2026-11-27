// Base
import { useEffect } from "react";
import { useVotings } from "../hooks/useVotings";
import { IVoting, VOTING_CATEGORIES } from "@tc/types/Voting";
import { USER_GROUPS } from "@tc/types/User";
import { getSavedPreference } from "../hooks/useLocalPreferences";
import { useQueryStates, parseAsString, parseAsInteger, parseAsBoolean } from "nuqs";

// Mantine
import { useDisclosure } from "@mantine/hooks";
import { Card, Stack, Group, Text, Button, Skeleton } from "@mantine/core";
import { PAGE_SIZES } from "@tc/types/Pagination";
import PaginatedListing from "../components/common/PaginatedListing";
import { headingLineHeight, repeatSkeleton, textLineHeight } from "../components/common/skeletonUtils";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

// Components
import VotingCreateModal from "../components/votings/VotingCreateModal";
import VotingCard from "../components/votings/VotingCard";
import VotingFilters, { type VotingFilterValues } from "../components/votings/VotingFilters";
import { pickStringUnion } from "@tc/utils/client";

// Atom
import { useAtom } from "jotai";
import { loggedInUserAtom } from "../store/atoms";
import { PageSection, PageSections } from "../components/common/PageSection";

function VotingListLoadingState() {
    return (
        <Stack gap="md">
            {repeatSkeleton(PAGE_SIZES.votings, (i) => (
                <Card key={i} shadow="sm" p="lg" radius="md">
                    <Stack gap={0} mb="xs">
                        <Skeleton height={headingLineHeight(4)} width="40%" />
                        <Skeleton height={textLineHeight("sm")} width="25%" />
                    </Stack>
                    <Group gap="xs" mt="md">
                        <Skeleton height={20} width={40} radius="xl" />
                        <Skeleton height={20} width={40} radius="xl" />
                        <Skeleton height={20} width={70} radius="xl" />
                    </Group>
                </Card>
            ))}
        </Stack>
    );
}

function VotingListEmptyState({ hasError, showCommitteeHint }: { hasError: boolean; showCommitteeHint: boolean }) {
    return (
        <Stack align="center" justify="center" h={200}>
            <FontAwesomeIcon icon="poll-h" size="2x" style={{ opacity: 0.5 }} />
            <Text size="lg" c="dimmed">
                {hasError ? "Error loading votes" : "No votes found..."}
            </Text>
            <Text size="sm" c="dimmed">
                {hasError
                    ? `Try refreshing the page`
                    : showCommitteeHint
                      ? "Try adjusting your filters or create a new vote"
                      : ""}
            </Text>
        </Stack>
    );
}

export default function VotingListPage() {
    const [user] = useAtom(loggedInUserAtom);
    const automaticTypeFilter = getSavedPreference<boolean>("automatic_type_filter", true);

    const getTypeFilterFromUser = () => {
        if (!user?.isCommittee || !automaticTypeFilter) return "";
        if (user?.isTournamentCommittee) return "tc";
        if (user?.isContestCommittee) return "cc";
        return "";
    };

    // Define query state parsers with default values
    const [queryState, setQueryState] = useQueryStates(
        {
            title: parseAsString.withDefault(""),
            category: parseAsString.withDefault(""),
            group: parseAsString.withDefault(getTypeFilterFromUser()),
            status: parseAsString.withDefault(""),
            needsAttention: parseAsBoolean.withDefault(false),
            visibility: parseAsString.withDefault(""),
            page: parseAsInteger.withDefault(1),
        },
        {
            // Only include non-default values in URL
            clearOnDefault: true,
        },
    );

    const [opened, { open, close }] = useDisclosure(false);

    // Create filters object for VotingFilters component
    const filters: VotingFilterValues = {
        title: queryState.title,
        category: pickStringUnion(queryState.category, VOTING_CATEGORIES) ?? "",
        assignedGroup: pickStringUnion(queryState.group, USER_GROUPS) ?? "",
        status: queryState.status,
        showNeedsAttention: queryState.needsAttention,
        visibility: queryState.visibility,
    };

    const handleFilterChange = (newFilters) => {
        // Check if any filter has changed to reset page
        const filterChanged =
            newFilters.title !== filters.title ||
            newFilters.category !== filters.category ||
            newFilters.assignedGroup !== filters.assignedGroup ||
            newFilters.status !== filters.status ||
            newFilters.showNeedsAttention !== filters.showNeedsAttention ||
            newFilters.visibility !== filters.visibility;

        setQueryState({
            title: newFilters.title,
            category: newFilters.category,
            group: newFilters.assignedGroup,
            status: newFilters.status,
            needsAttention: newFilters.showNeedsAttention,
            visibility: newFilters.visibility,
            page: filterChanged ? 1 : queryState.page,
        });
    };

    const { data, isLoading, error } = useVotings({
        title: queryState.title,
        category: pickStringUnion(queryState.category, VOTING_CATEGORIES),
        assignedGroup: pickStringUnion(queryState.group, USER_GROUPS),
        status: queryState.status,
        showNeedsAttention: queryState.needsAttention,
        visibility: queryState.visibility,
        page: queryState.page,
    });

    // Handle page changes
    const handlePageChange = (newPage: number) => {
        setQueryState({ page: newPage });
    };

    // Ensure page number is valid when data changes
    useEffect(() => {
        if (data && queryState.page > data.pages && data.pages > 0) {
            setQueryState({ page: data.pages });
        }
    }, [data, queryState.page, setQueryState]);

    return (
        <PageSections>
            {/* Only show filters and create button for committee members */}
            <PageSection>
                <Stack gap="md">
                    <VotingFilters user={user} values={filters} onChange={handleFilterChange} />
                    {user?.isCommittee && (
                        <Button
                            onClick={open}
                            leftSection={<FontAwesomeIcon icon="plus" />}
                            variant="filled"
                            color="primary"
                            fullWidth>
                            New Vote
                        </Button>
                    )}
                </Stack>

                {/* Create voting modal */}
                <VotingCreateModal opened={opened} onClose={close} />
            </PageSection>

            {/* Content area */}
            <PageSection>
                <PaginatedListing
                    page={queryState.page}
                    onPageChange={handlePageChange}
                    pages={data?.pages}
                    isLoading={isLoading}
                    isEmpty={!data || data.votings.length === 0}
                    skeleton={<VotingListLoadingState />}
                    empty={<VotingListEmptyState hasError={!!error} showCommitteeHint={!!user?.isCommittee} />}
                    placement="bottom">
                    <Stack gap="md">
                        {data?.votings.map((voting: IVoting) => (
                            <VotingCard key={voting.id} voting={voting} />
                        ))}
                    </Stack>
                </PaginatedListing>
            </PageSection>
        </PageSections>
    );
}
