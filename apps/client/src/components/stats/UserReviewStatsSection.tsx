import { useState } from "react";
import { Anchor, Badge, Button, Group, Select, SimpleGrid, Skeleton, Stack, Text } from "@mantine/core";
import { TournamentType } from "@tc/types/Tournament";
import { IReviewStatsResponse, IStatsPeriod } from "@tc/types/Stats";
import { useUserReviewStats } from "../../hooks/useStats";
import AlertText from "../common/AlertText";
import UserCard from "../common/UserCard";
import ReviewAssignmentsTable from "../users/details/ReviewAssignmentsTable";
import StatTile from "./StatTile";
import StatsCard from "./StatsCard";
import VerdictBar from "./VerdictBar";
import { formatDays, formatPercent } from "./statsFormat";

interface IProps {
    type: TournamentType;
    period: IStatsPeriod;
    options: IReviewStatsResponse["reviewerOptions"];
}

export default function UserReviewStatsSection({ type, period, options }: IProps) {
    const [selected, setSelected] = useState<string | null>(null);
    const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
    const { data, isFetching, isError } = useUserReviewStats(loadedUserId, type, period);

    // the picker lists people for one type; drop a loaded user who isn't in the new type's list
    const loadedInOptions = !loadedUserId || options.some((o) => o.userId === loadedUserId);
    const activeUserId = loadedInOptions ? loadedUserId : null;

    return (
        <StatsCard title="Per-user review stats" description="Uses the same type and range as the rest of the page.">
            <Stack gap="md">
                <Group align="flex-end" gap="sm">
                    <Select
                        label="Reviewer"
                        placeholder="Search a reviewer"
                        searchable
                        clearable
                        nothingFoundMessage="Nobody found"
                        data={options.map((o) => ({ value: o.userId, label: o.username }))}
                        value={selected}
                        onChange={setSelected}
                        w={260}
                    />
                    <Button onClick={() => setLoadedUserId(selected)} disabled={!selected} loading={isFetching}>
                        Load
                    </Button>
                </Group>

                {activeUserId && isFetching && !data && <Skeleton height={200} radius="md" />}
                {activeUserId && isError && <AlertText type="danger">Failed to load this reviewer's stats!</AlertText>}

                {activeUserId && data?.summary && (
                    <Stack gap="md">
                        <Group gap="sm" align="center">
                            {data.profile ? (
                                <UserCard user={data.profile} static />
                            ) : (
                                <Anchor
                                    href={`https://osu.ppy.sh/users/${data.user.osuId}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    fw={700}>
                                    {data.user.username}
                                </Anchor>
                            )}
                            {!data.user.isActiveReviewer && (
                                <Badge color="yellow" variant="light" size="sm">
                                    Inactive reviewer
                                </Badge>
                            )}
                        </Group>

                        <SimpleGrid cols={{ base: 2, md: 3, lg: 6 }}>
                            <StatTile label="Reviews" value={data.summary.reviews} />
                            <StatTile
                                label="Assigned"
                                value={data.summary.assigned}
                                info="Distinct tournaments assigned in this range"
                            />
                            <StatTile
                                label="Completed"
                                value={formatPercent(data.summary.completionRate)}
                                info="Share of the assignments in this range they have reviewed"
                            />
                            <StatTile
                                label="Median turnaround"
                                value={formatDays(data.summary.turnaround.medianDays)}
                                hint={`${formatDays(data.summary.turnaround.averageDays)} average`}
                            />
                            <StatTile label="Removals" value={data.summary.removals} />
                            <StatTile
                                label="Pending now"
                                value={data.summary.pendingNow}
                                info="Assigned to an active tournament and not reviewed yet; ignores the range"
                            />
                        </SimpleGrid>

                        <VerdictBar verdicts={data.summary.verdicts} />

                        {data.assignments.length ? (
                            <ReviewAssignmentsTable rows={data.assignments} dateFormat="DD MMM YY" />
                        ) : (
                            <Text size="sm" c="dimmed">
                                No assignments in this range
                            </Text>
                        )}
                    </Stack>
                )}
            </Stack>
        </StatsCard>
    );
}
