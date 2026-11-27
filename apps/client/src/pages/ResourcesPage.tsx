import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Stack, SimpleGrid, Group, Text, Skeleton, Card, Alert } from "@mantine/core";
import { PAGE_SIZES } from "@tc/types/Pagination";
import PaginatedListing from "../components/common/PaginatedListing";
import { headingLineHeight, repeatSkeleton, textLineHeight } from "../components/common/skeletonUtils";
import { useDisclosure } from "@mantine/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useQueryStates, parseAsString, parseAsInteger } from "nuqs";
import { ResourceCategory, ResourceType, IResource, RESOURCE_CATEGORIES } from "@tc/types/Resource";
import { useResources, useRestoreResource } from "../hooks/useResources";
import { useConfirmModal } from "../hooks/useModals";
import ResourcesFilters from "../components/resources/ResourcesFilters";
import ResourcesCard from "../components/resources/ResourcesCard";
import ResourcesCreateModal from "../components/resources/ResourcesCreateModal";
import ResourcesEditModal from "../components/resources/ResourcesEditModal";
import { useAtom } from "jotai";
import { loggedInUserAtom } from "../store/atoms";
import MarkdownText from "../components/common/MarkdownText";
import { pickStringUnion } from "@tc/utils/client";
import { PageSection, PageSections } from "../components/common/PageSection";

function ResourcesLoadingState() {
    return (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
            {repeatSkeleton(PAGE_SIZES.resources, (i) => (
                <Card key={i} padding="lg" radius="md" className="hover-card">
                    <Group mb="xs" wrap="nowrap">
                        <Skeleton height={20} circle />
                        <Skeleton height={headingLineHeight(4)} width="60%" />
                    </Group>
                    <Stack gap={0} mb="xs">
                        <Skeleton height={textLineHeight("sm")} />
                        <Skeleton height={textLineHeight("sm")} width="70%" />
                    </Stack>
                    <Skeleton height={textLineHeight("xs")} width={120} />
                </Card>
            ))}
        </SimpleGrid>
    );
}

function ResourcesEmptyState() {
    return (
        <Stack align="center" justify="center" h={200}>
            <FontAwesomeIcon icon="book" size="2x" style={{ opacity: 0.5 }} />
            <Text size="lg" c="dimmed">
                No resources found...
            </Text>
            <Text size="sm" c="dimmed">
                Try adjusting your filters
            </Text>
        </Stack>
    );
}

interface FilterValues {
    search: string;
    author: string;
    category: ResourceCategory | "";
    type: ResourceType;
}

export default function ResourcesPage() {
    const [user] = useAtom(loggedInUserAtom);
    const restoreResourceMutation = useRestoreResource();
    const confirmModal = useConfirmModal();

    const handleRestoreResource = async (resource: IResource) => {
        if (
            await confirmModal({
                preset: "restore",
                title: "Restore resource?",
                text: `Are you sure you want to restore "${resource.title}"? It will be visible to everyone again.`,
            })
        ) {
            restoreResourceMutation.mutate(resource._id.toString());
        }
    };
    const location = useLocation();
    const type = location.pathname.includes("/official") ? "official" : "community";

    // Define query state parsers with default values
    const [queryState, setQueryState] = useQueryStates(
        {
            search: parseAsString.withDefault(""),
            author: parseAsString.withDefault(""),
            category: parseAsString.withDefault(""),
            page: parseAsInteger.withDefault(1),
        },
        {
            // Only include non-default values in URL
            clearOnDefault: true,
        },
    );

    const [createOpened, { open: openCreate, close: closeCreate }] = useDisclosure(false);
    const [editOpened, { open: openEdit, close: closeEdit }] = useDisclosure(false);
    const [selectedResource, setSelectedResource] = useState<IResource | null>(null);

    // Create filters object for ResourcesFilters component
    const filters: FilterValues = {
        search: queryState.search,
        author: queryState.author,
        category: pickStringUnion(queryState.category, RESOURCE_CATEGORIES) ?? "",
        type,
    };

    // Track previous type to detect actual changes
    const prevType = useRef(type);

    // Reset pagination when type changes
    useEffect(() => {
        if (prevType.current !== type) {
            prevType.current = type;
            setQueryState({ page: 1 });
        }
    }, [type, setQueryState]);

    const handleFilterChange = (newFilters: FilterValues) => {
        // Check if any filter has changed to reset page
        const filterChanged =
            newFilters.search !== filters.search ||
            newFilters.author !== filters.author ||
            newFilters.category !== filters.category;

        setQueryState({
            search: newFilters.search,
            author: newFilters.author,
            category: newFilters.category,
            page: filterChanged ? 1 : queryState.page,
        });
    };

    const handleEditResource = (resource: IResource) => {
        setSelectedResource(resource);
        openEdit();
    };

    const handleCloseEdit = () => {
        closeEdit();
        setSelectedResource(null);
    };

    // Handle page changes
    const handlePageChange = (newPage: number) => {
        setQueryState({ page: newPage });
    };

    const { data, isLoading } = useResources({
        search: queryState.search,
        author: queryState.author,
        category: pickStringUnion(queryState.category, RESOURCE_CATEGORIES),
        type,
        page: queryState.page,
    });

    return (
        <PageSections>
            <PageSection>
                <Stack gap="md">
                    {type === "community" && (
                        <Alert color="info" icon={<FontAwesomeIcon icon="circle-info" />} title="Info">
                            <MarkdownText
                                size="sm"
                                content={`If you want a resource to be added here, please contact a member of the Tournament Committee, or open [**a ticket**](/tickets/create).`}
                            />
                        </Alert>
                    )}
                    <ResourcesFilters values={filters} onChange={handleFilterChange} onCreateClick={openCreate} />
                </Stack>
            </PageSection>

            <PageSection>
                <PaginatedListing
                    page={queryState.page}
                    onPageChange={handlePageChange}
                    pages={data?.pagination.total}
                    isLoading={isLoading}
                    isEmpty={!data || data.resources.length === 0}
                    placement="bottom"
                    skeleton={<ResourcesLoadingState />}
                    empty={<ResourcesEmptyState />}>
                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                        {data?.resources.map((resource) => (
                            <ResourcesCard
                                key={resource._id}
                                resource={resource}
                                onEdit={user?.isCommittee ? handleEditResource : undefined}
                                onRestore={handleRestoreResource}
                            />
                        ))}
                    </SimpleGrid>
                </PaginatedListing>

                <ResourcesCreateModal opened={createOpened} onClose={closeCreate} defaultType={type} />

                <ResourcesEditModal opened={editOpened} onClose={handleCloseEdit} resource={selectedResource} />
            </PageSection>
        </PageSections>
    );
}
