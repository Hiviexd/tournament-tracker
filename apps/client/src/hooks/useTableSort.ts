import { useMemo, useState } from "react";

export type SortDirection = "asc" | "desc";

export interface TableSortState<K extends string> {
    key: K;
    direction: SortDirection;
}

/** Compares two rows for the given direction */
export type SortComparator<T> = (a: T, b: T, direction: SortDirection) => number;

/** Orders two values that are both present, ascending */
function nullsLast<V>(compareAsc: (x: V, y: V) => number) {
    return <T>(get: (row: T) => V | null | undefined): SortComparator<T> =>
        (a, b, direction) => {
            const x = get(a);
            const y = get(b);
            const xEmpty = x === null || x === undefined;
            const yEmpty = y === null || y === undefined;
            if (xEmpty && yEmpty) return 0;
            // rows without a value always go last, whatever the direction
            if (xEmpty) return 1;
            if (yEmpty) return -1;
            const result = compareAsc(x, y);
            return direction === "asc" ? result : -result;
        };
}

/** Ready-made comparators; each keeps rows without a value at the bottom */
export const sortBy = {
    number: nullsLast<number>((x, y) => x - y),
    string: nullsLast<string>((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" })),
    date: nullsLast<string | Date>((x, y) => new Date(x).getTime() - new Date(y).getTime()),
};

interface IOptions<T, K extends string> {
    /** Direction a column starts in when first clicked; defaults to "asc" */
    initialDirection?: (key: K) => SortDirection;
    /** Orders rows the active column considers equal */
    tieBreaker?: (a: T, b: T) => number;
}

/**
 * Sort state for a table with clickable headers. Pair with `SortableTh`:
 *
 * ```tsx
 * const { sorted, getThProps } = useTableSort(rows, { name: sortBy.string((r) => r.name) }, { key: "name", direction: "asc" });
 * <SortableTh {...getThProps("name")}>Name</SortableTh>
 * ```
 *
 * Clicking the active column flips its direction; clicking another column starts it in its initial direction.
 */
export function useTableSort<T, K extends string>(
    rows: T[],
    comparators: Record<K, SortComparator<T>>,
    // NoInfer: the column keys come from `comparators` only
    initial: TableSortState<NoInfer<K>>,
    { initialDirection = () => "asc", tieBreaker }: IOptions<T, NoInfer<K>> = {},
) {
    const [sort, setSort] = useState<TableSortState<K>>(initial);

    const sorted = useMemo(
        () =>
            [...rows].sort(
                (a, b) => comparators[sort.key](a, b, sort.direction) || (tieBreaker ? tieBreaker(a, b) : 0),
            ),
        [rows, comparators, sort, tieBreaker],
    );

    const toggle = (key: K) =>
        setSort((current) =>
            current.key === key
                ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
                : { key, direction: initialDirection(key) },
        );

    /** Props for the `SortableTh` of a column */
    const getThProps = (key: K) => ({
        active: sort.key === key,
        direction: sort.direction,
        onSort: () => toggle(key),
    });

    return { sorted, sort, setSort, toggle, getThProps };
}
