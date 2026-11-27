import { Stack, Card, Skeleton, Text, Table, ScrollArea } from "@mantine/core";
import { PAGE_SIZES } from "@tc/types/Pagination";
import PaginatedListing from "../components/common/PaginatedListing";
import { repeatSkeleton, textLineHeight } from "../components/common/skeletonUtils";
import { useLogs } from "../hooks/useLogs";
import { LogCategory, LOG_CATEGORIES } from "@tc/types/Log";
import { useQueryStates, parseAsString, parseAsInteger } from "nuqs";
import LogsFilters from "../components/logs/LogsFilters";
import LogsTable from "../components/logs/LogsTable";
import { pickStringUnion } from "@tc/utils/client";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PageSection, PageSections } from "../components/common/PageSection";

function LogsLoadingState() {
    const line = textLineHeight("sm");
    return (
        <Card shadow="sm" p="lg">
            <ScrollArea>
                <Table miw={800}>
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th w={160}>Date</Table.Th>
                            <Table.Th w={30} p={0}></Table.Th>
                            <Table.Th w={150}>User</Table.Th>
                            <Table.Th w={120}>Category</Table.Th>
                            <Table.Th>Action</Table.Th>
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {repeatSkeleton(PAGE_SIZES.logs, (i) => (
                            <Table.Tr key={i}>
                                <Table.Td>
                                    <Skeleton height={line} width={90} />
                                </Table.Td>
                                <Table.Td p={0} />
                                <Table.Td>
                                    <Skeleton height={line} width={100} />
                                </Table.Td>
                                <Table.Td>
                                    <Skeleton height={line} width={80} />
                                </Table.Td>
                                <Table.Td>
                                    <Skeleton height={line} width={`${50 + (i % 4) * 10}%`} />
                                </Table.Td>
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                </Table>
            </ScrollArea>
        </Card>
    );
}

function LogsEmptyState({ hasError }: { hasError: boolean }) {
    return (
        <Stack align="center" justify="center" h={200}>
            <FontAwesomeIcon icon="history" size="2x" style={{ opacity: 0.5 }} />
            <Text size="lg" c="dimmed">
                {hasError ? "Error loading logs" : "No logs found"}
            </Text>
            <Text size="sm" c="dimmed">
                {hasError ? `Try refreshing the page` : "Try adjusting your filters"}
            </Text>
        </Stack>
    );
}

interface FilterValues {
    user: string;
    category: LogCategory | "";
    type: string;
    content: string;
}

export default function LogsPage() {
    // Define query state parsers with default values
    const [queryState, setQueryState] = useQueryStates(
        {
            user: parseAsString.withDefault(""),
            category: parseAsString.withDefault(""),
            type: parseAsString.withDefault(""),
            page: parseAsInteger.withDefault(1),
            content: parseAsString.withDefault(""),
        },
        {
            // Only include non-default values in URL
            clearOnDefault: true,
        },
    );

    // Create filters object for LogsFilters component
    const filters: FilterValues = {
        user: queryState.user,
        category: pickStringUnion(queryState.category, LOG_CATEGORIES) ?? "",
        type: queryState.type,
        content: queryState.content,
    };

    const handleFilterChange = (newFilters: FilterValues) => {
        // Check if any filter has changed to reset page
        const filterChanged =
            newFilters.user !== filters.user ||
            newFilters.category !== filters.category ||
            newFilters.type !== filters.type ||
            newFilters.content !== filters.content;

        setQueryState({
            user: newFilters.user,
            category: newFilters.category,
            type: newFilters.type,
            page: filterChanged ? 1 : queryState.page,
            content: newFilters.content,
        });
    };

    // Handle page changes
    const handlePageChange = (newPage: number) => {
        setQueryState({ page: newPage });
    };

    const { data, isLoading, error } = useLogs({
        // TODO: fix typing in user param
        // @ts-expect-error - if it works, it works.
        user: queryState.user,
        category: pickStringUnion(queryState.category, LOG_CATEGORIES),
        type: queryState.type,
        page: queryState.page,
        content: queryState.content,
    });

    return (
        <PageSections>
            <PageSection>
                <LogsFilters values={filters} onChange={handleFilterChange} />
            </PageSection>

            <PageSection>
                <PaginatedListing
                    page={queryState.page}
                    onPageChange={handlePageChange}
                    pages={data?.pages}
                    isLoading={isLoading}
                    isEmpty={!data || data.logs.length === 0}
                    skeleton={<LogsLoadingState />}
                    empty={<LogsEmptyState hasError={!!error} />}>
                    {data && <LogsTable logs={data.logs} />}
                </PaginatedListing>
            </PageSection>
        </PageSections>
    );
}
