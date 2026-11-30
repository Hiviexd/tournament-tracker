import { Table, Text, Group, Badge, Tooltip } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import dayjs from "dayjs";

export interface IReviewAssignmentRow {
    tournament: { id: string; name: string };
    dateAssigned: string | Date | null;
    dateReviewed: string | Date | null;
    timespan: string | null;
    actionIcon: "add" | "remove";
}

interface IProps {
    rows: IReviewAssignmentRow[];
    /** Date format for the action and reviewed columns */
    dateFormat?: string;
}

/** Parse timespan string (e.g. "Same day", "5 days") to number of days, or null if none. */
function parseTimespanDays(timespan: string | null | undefined): number | null {
    if (timespan == null || timespan === "—") return null;
    if (timespan === "Same day") return 0;
    const m = timespan.match(/^(\d+)\s*day/);
    return m ? parseInt(m[1], 10) : null;
}

/** Badge color for timespan: green <=7, yellow 8–12, red >12. */
function timespanBadgeColor(days: number): "success" | "warning" | "danger" | "blue" {
    if (days === 0) return "blue";
    if (days <= 7) return "success";
    if (days <= 12) return "warning";
    return "danger";
}

export default function ReviewAssignmentsTable({ rows, dateFormat = "DD MMM" }: IProps) {
    return (
        <Table>
            <Table.Thead>
                <Table.Tr>
                    <Table.Th>Review</Table.Th>
                    <Table.Th ta="center">Action</Table.Th>
                    <Table.Th ta="center">Reviewed</Table.Th>
                    <Table.Th ta="center">Timespan</Table.Th>
                </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
                {rows.map((row, index) => {
                    const days = parseTimespanDays(row.timespan);
                    return (
                        <Table.Tr key={`${row.tournament.id}-${String(row.dateAssigned)}-${index}`}>
                            {/* Tournament name */}
                            <Table.Td>
                                <Text
                                    fw={700}
                                    component="a"
                                    href={`/tournaments/${row.tournament.id}`}
                                    size="sm"
                                    style={{ color: "var(--mantine-color-anchor)" }}
                                    target="_blank"
                                    rel="noopener noreferrer">
                                    {row.tournament.name}
                                </Text>
                            </Table.Td>
                            {/* Action date */}
                            <Table.Td ta="center">
                                <Group justify="center" gap="xs" wrap="nowrap">
                                    <Tooltip label={row.actionIcon === "add" ? "Assigned" : "Removed"}>
                                        <FontAwesomeIcon
                                            icon={row.actionIcon === "add" ? "user-plus" : "user-minus"}
                                            size="sm"
                                            style={{
                                                color:
                                                    row.actionIcon === "add"
                                                        ? "var(--mantine-color-success-6)"
                                                        : "var(--mantine-color-red-6)",
                                            }}
                                        />
                                    </Tooltip>
                                    <Text size="sm">
                                        {row.dateAssigned ? dayjs(row.dateAssigned).format(dateFormat) : "—"}
                                    </Text>
                                </Group>
                            </Table.Td>
                            {/* Reviewed date */}
                            <Table.Td ta="center">
                                <Text size="sm">
                                    {row.dateReviewed ? dayjs(row.dateReviewed).format(dateFormat) : "—"}
                                </Text>
                            </Table.Td>
                            {/* Timespan */}
                            <Table.Td ta="center">
                                {days === null ? (
                                    <Text size="sm">—</Text>
                                ) : (
                                    <Badge color={timespanBadgeColor(days)} size="sm" variant="light">
                                        {row.timespan}
                                    </Badge>
                                )}
                            </Table.Td>
                        </Table.Tr>
                    );
                })}
            </Table.Tbody>
        </Table>
    );
}
