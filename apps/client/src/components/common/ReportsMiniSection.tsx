import { Stack, Text, Card, Group, Badge } from "@mantine/core";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { ITicket } from "@tc/types/Ticket";
import UserLink from "./UserLink";
import DateBadge from "./badges/DateBadge";
import { TruncatedText } from "./TruncatedText";

interface IProps {
    reports: ITicket[];
}

export default function ReportsMiniSection({ reports }: IProps) {
    if (!reports) return null;

    return (
        <Stack gap={5}>
            <Group gap="xs" align="center">
                <Text size="sm" fw={500} className="header-border-left">
                    Reports
                </Text>
                <Badge color={reports.length > 0 ? "red" : "gray"} variant="light" size="sm">
                    {reports.length}
                </Badge>
            </Group>

            <Stack gap="xs">
                {reports.length === 0 && (
                    <Text size="sm" c="dimmed" fs="italic">
                        No reports found
                    </Text>
                )}
                {reports.map((report) => (
                    <Card
                        key={report.id}
                        p="sm"
                        radius="sm"
                        component={Link}
                        to={`/reports/${report._id}`}
                        className="tournament-report-card">
                        <Group justify="space-between" align="flex-start" gap="xs">
                            <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                                <TruncatedText size="sm" fw={500}>
                                    {report.title}
                                </TruncatedText>
                                <Text size="xs" c="dimmed">
                                    by <UserLink user={report.author} />
                                </Text>
                            </Stack>
                            <Group gap={4} align="center">
                                <Badge
                                    color={report.isActive ? "warning" : "gray"}
                                    variant="light"
                                    size="xs"
                                    leftSection={<FontAwesomeIcon icon="flag" size="xs" />}>
                                    {report.isActive ? "Open" : "Closed"}
                                </Badge>
                                <DateBadge
                                    date={report.lastResponseAt}
                                    warningAge={7}
                                    dangerAge={10}
                                    staticColor={!report.isActive}
                                    size="xs"
                                />
                            </Group>
                        </Group>
                    </Card>
                ))}
            </Stack>
        </Stack>
    );
}
