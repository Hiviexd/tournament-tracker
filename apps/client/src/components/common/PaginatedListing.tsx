import { useState, type ReactNode } from "react";
import { Group, Pagination, Skeleton, Stack } from "@mantine/core";

const PAGINATION_HEIGHT = 32;

interface ListingPaginationProps {
    /** null while the page count isn't known yet (first load) */
    pages: number | null;
    page: number;
    onChange: (page: number) => void;
}

function ListingPagination({ pages, page, onChange }: ListingPaginationProps) {
    if (pages === null) {
        return (
            <Group justify="center">
                <Skeleton height={PAGINATION_HEIGHT} width={320} />
            </Group>
        );
    }

    if (pages <= 1) return null;

    return (
        <Group justify="center">
            <Pagination value={page} onChange={onChange} total={pages} color="primary" />
        </Group>
    );
}

interface PaginatedListingProps {
    page: number;
    onPageChange: (page: number) => void;
    pages: number | undefined;
    isLoading: boolean;
    /** Also true when the request failed */
    isEmpty: boolean;
    /** Should be a full page of placeholders the same size as real items, to avoid layout shifts */
    skeleton: ReactNode;
    empty: ReactNode;
    placement?: "top" | "bottom" | "both";
    children: ReactNode;
}

/** While a new page loads, the bars keep the last known page count so the layout doesn't shift. */
export default function PaginatedListing({
    page,
    onPageChange,
    pages,
    isLoading,
    isEmpty,
    skeleton,
    empty,
    placement = "both",
    children,
}: PaginatedListingProps) {
    const [knownPages, setKnownPages] = useState<number | null>(null);
    if (pages !== undefined && pages !== knownPages) {
        setKnownPages(pages);
    }

    if (!isLoading && isEmpty) return <>{empty}</>;

    const barPages = isLoading ? knownPages : (pages ?? null);
    const bar = <ListingPagination pages={barPages} page={page} onChange={onPageChange} />;

    return (
        <Stack gap="md">
            {placement !== "bottom" && bar}
            {isLoading ? skeleton : children}
            {placement !== "top" && bar}
        </Stack>
    );
}
