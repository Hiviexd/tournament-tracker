import { useState } from "react";
import { Badge, Checkbox, Group, Stack, Table, Text } from "@mantine/core";
import { IReviewerSummary } from "@tc/types/Stats";
import UserDisplay from "../common/UserDisplay";
import DateBadge from "../common/badges/DateBadge";
import SortableTh from "../common/SortableTh";
import { sortBy, useTableSort } from "../../hooks/useTableSort";
import { formatDays, formatPercent } from "./statsFormat";

interface IProps {
    reviewers: IReviewerSummary[];
}

const COMPARATORS = {
    username: sortBy.string((r: IReviewerSummary) => r.username),
    reviews: sortBy.number((r: IReviewerSummary) => r.reviews),
    assigned: sortBy.number((r: IReviewerSummary) => r.assigned),
    completionRate: sortBy.number((r: IReviewerSummary) => r.completionRate),
    turnaround: sortBy.number((r: IReviewerSummary) => r.turnaround.medianDays),
    removals: sortBy.number((r: IReviewerSummary) => r.removals),
    lastReviewAt: sortBy.date((r: IReviewerSummary) => r.lastReviewAt),
};

type SortKey = keyof typeof COMPARATORS;

const byUsername = (a: IReviewerSummary, b: IReviewerSummary) => a.username.localeCompare(b.username);

/** Last review age (a month is 30 days): green under a month, yellow from 1 to 2 months, red above 2 months */
const LAST_REVIEW_WARNING_DAYS = 30;
const LAST_REVIEW_DANGER_DAYS = 61;

/** Not currently in the selected committee (shown with the ALM badge) */
const isAlumni = (r: IReviewerSummary) => !r.isMember;

/** A current member who marked themselves inactive (shown with the Inactive badge) */
const isInactive = (r: IReviewerSummary) => r.isMember && !r.isActiveReviewer;

export default function ReviewersTable({ reviewers }: IProps) {
    const [excludeAlumni, setExcludeAlumni] = useState(false);
    const [excludeInactive, setExcludeInactive] = useState(false);

    const visible = reviewers.filter((r) => !(excludeAlumni && isAlumni(r)) && !(excludeInactive && isInactive(r)));

    const { sorted, getThProps } = useTableSort(
        visible,
        COMPARATORS,
        { key: "reviews", direction: "desc" },
        {
            // names start A→Z; numbers and dates start highest/latest first
            initialDirection: (key: SortKey) => (key === "username" ? "asc" : "desc"),
            tieBreaker: byUsername,
        },
    );

    const header = (key: SortKey, label: string, align: "left" | "right" = "right") => (
        <SortableTh {...getThProps(key)} align={align}>
            {label}
        </SortableTh>
    );

    return (
        <Stack gap="sm">
            <Group gap="lg">
                <Checkbox
                    label="Exclude alumni"
                    checked={excludeAlumni}
                    onChange={(e) => setExcludeAlumni(e.currentTarget.checked)}
                />
                <Checkbox
                    label="Exclude inactive"
                    checked={excludeInactive}
                    onChange={(e) => setExcludeInactive(e.currentTarget.checked)}
                />
            </Group>

            {sorted.length ? (
                <Table.ScrollContainer minWidth={760}>
                    <Table verticalSpacing="xs">
                        <Table.Thead>
                            <Table.Tr>
                                {header("username", "Reviewer", "left")}
                                {header("reviews", "Reviews")}
                                {header("assigned", "Assigned")}
                                {header("completionRate", "Completed")}
                                {header("turnaround", "Median turnaround")}
                                {header("removals", "Removals")}
                                {header("lastReviewAt", "Last review")}
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {sorted.map((r) => (
                                <Table.Tr key={r.userId}>
                                    <Table.Td>
                                        <UserDisplay
                                            {...(r.user ? { user: r.user } : { username: r.username })}
                                            badges={
                                                isInactive(r) && (
                                                    <Badge color="yellow" variant="light" size="xs">
                                                        Inactive
                                                    </Badge>
                                                )
                                            }
                                        />
                                    </Table.Td>
                                    <Table.Td ta="right">{r.reviews}</Table.Td>
                                    <Table.Td ta="right">{r.assigned}</Table.Td>
                                    <Table.Td ta="right">{formatPercent(r.completionRate)}</Table.Td>
                                    <Table.Td ta="right">{formatDays(r.turnaround.medianDays)}</Table.Td>
                                    <Table.Td ta="right">{r.removals}</Table.Td>
                                    <Table.Td ta="right">
                                        {r.lastReviewAt ? (
                                            <DateBadge
                                                date={new Date(r.lastReviewAt)}
                                                size="sm"
                                                warningAge={LAST_REVIEW_WARNING_DAYS}
                                                dangerAge={LAST_REVIEW_DANGER_DAYS}
                                                staticColor={isAlumni(r)}
                                            />
                                        ) : (
                                            "—"
                                        )}
                                    </Table.Td>
                                </Table.Tr>
                            ))}
                        </Table.Tbody>
                    </Table>
                </Table.ScrollContainer>
            ) : (
                <Text size="sm" c="dimmed">
                    Nobody left after these filters
                </Text>
            )}
        </Stack>
    );
}
