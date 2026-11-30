import { Group, Table, TableThProps, Text, UnstyledButton } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { SortDirection } from "../../hooks/useTableSort";

interface IProps extends Omit<TableThProps, "children" | "align"> {
    children: React.ReactNode;
    /** Whether the table is currently sorted by this column */
    active: boolean;
    direction: SortDirection;
    onSort: () => void;
    /** Side the label and sort icon sit on; use "right" for numeric columns */
    align?: "left" | "center" | "right";
}

const JUSTIFY = { left: "flex-start", center: "center", right: "flex-end" } as const;

/**
 * A table header cell that sorts its column on click (Mantine's "table with sort" pattern).
 * Get `active`, `direction` and `onSort` from `useTableSort`'s `getThProps(key)`.
 */
export default function SortableTh({ children, active, direction, onSort, align = "left", ...thProps }: IProps) {
    const icon = !active ? "sort" : direction === "asc" ? "sort-up" : "sort-down";

    return (
        <Table.Th p={0} aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"} {...thProps}>
            <UnstyledButton onClick={onSort} w="100%" px="sm" py="xs" className="sortable-th">
                <Group gap={6} wrap="nowrap" justify={JUSTIFY[align]}>
                    <Text fw={700} size="sm">
                        {children}
                    </Text>
                    <FontAwesomeIcon
                        icon={icon}
                        size="xs"
                        style={{ color: active ? "var(--mantine-color-text)" : "var(--mantine-color-dimmed)" }}
                    />
                </Group>
            </UnstyledButton>
        </Table.Th>
    );
}
