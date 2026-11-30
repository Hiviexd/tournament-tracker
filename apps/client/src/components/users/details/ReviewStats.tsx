import { List, Stack, Title, Text, Skeleton, NumberInput, Group, Divider } from "@mantine/core";
import { useState } from "react";
import { useReviewStats } from "../../../hooks/useUsers";
import { isString } from "@tc/utils/client";
import { IUser } from "@tc/types/User";
import AlertText from "../../common/AlertText";
import ReviewAssignmentsTable from "./ReviewAssignmentsTable";

interface IProps {
    user: IUser;
}

function ReviewStatsLoadingState() {
    return (
        <Stack gap="xs" w="50%">
            <Skeleton height={20} radius="md" />
            <Skeleton height={20} radius="md" />
            <Skeleton height={20} radius="md" />
        </Stack>
    );
}

export default function ReviewStats({ user }: IProps) {
    const [days, setDays] = useState(180);
    const { data: stats, isLoading } = useReviewStats(user.id, days);

    if (!user.isCommittee) return null;

    return (
        <Stack gap="md">
            <Divider />
            <Title order={4}>Review Statistics</Title>

            <Group align="flex-end" gap="sm">
                <NumberInput
                    label="Days"
                    value={days}
                    onChange={(v) => setDays(isString(v) ? parseInt(v, 10) || 180 : (v ?? 180))}
                    min={1}
                    max={365}
                    w={100}
                />
            </Group>

            {isLoading ? (
                <ReviewStatsLoadingState />
            ) : stats ? (
                <Stack gap="md">
                    <List>
                        <List.Item>
                            <Text size="sm" c="dimmed">
                                Active Reviews:{" "}
                                <Text span fw={500}>
                                    {stats.activeReviews}
                                </Text>
                            </Text>
                        </List.Item>
                        <List.Item>
                            <Text size="sm" c="dimmed">
                                Assigned ({days}d):{" "}
                                <Text span fw={500}>
                                    {stats.totalAssignedLastNDays}
                                </Text>
                            </Text>
                        </List.Item>
                        <List.Item>
                            <Text size="sm" c="dimmed">
                                Submitted ({days}d):{" "}
                                <Text span fw={500}>
                                    {stats.totalSubmittedLastNDays}
                                </Text>
                            </Text>
                        </List.Item>
                    </List>

                    {stats.assignments && stats.assignments.length > 0 ? (
                        <ReviewAssignmentsTable rows={stats.assignments} />
                    ) : (
                        <AlertText type="warning">No assignments in the last {days} days.</AlertText>
                    )}
                </Stack>
            ) : (
                <AlertText type="danger">Failed to load review statistics!</AlertText>
            )}
        </Stack>
    );
}
