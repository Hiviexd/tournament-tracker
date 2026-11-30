import { DISCORD_SERVER_ID, REVIEW_BOARD_STATUSES } from "../../constants";
import { Table, Group, Text, ScrollArea, Card, Tooltip, Stack } from "@mantine/core";
import { Link } from "react-router-dom";
import { ITournament } from "@tc/types/Tournament";
import UserLink from "../common/UserLink";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import DateBadge from "../common/badges/DateBadge";
import CopyActionIcon from "../common/buttons/CopyActionIcon";
import TournamentStatusBadge from "../common/badges/TournamentStatusBadge";

/** Long names are cut off with an ellipsis (full name on hover) so the reviewer columns get the room */
const NAME_COLUMN_WIDTH = 240;

interface IProps {
    tournaments: ITournament[];
}

export default function TournamentReviewBoard({ tournaments }: IProps) {
    const getReviewerStatus = (tournament: ITournament, reviewerIndex: number) => {
        const reviewer = tournament.assignedReviewers?.[reviewerIndex];
        if (!reviewer) return null;

        const review = tournament.reviews.find((r) => r.author?.id === reviewer.id);
        if (!review) {
            return (
                <Group gap="xs" wrap="nowrap">
                    <Text c="danger">
                        <FontAwesomeIcon icon="xmark-circle" />
                    </Text>
                    <UserLink user={reviewer} fw={500} />
                </Group>
            );
        }

        return (
            <Group gap="xs" wrap="nowrap">
                <Text c="success">
                    <FontAwesomeIcon icon="check-circle" />
                </Text>
                <Stack gap={2} align="flex-start">
                    <UserLink user={reviewer} fw={500} />
                    {review.createdAt && <DateBadge date={review.createdAt} size="sm" staticColor />}
                </Stack>
            </Group>
        );
    };

    const getDiscordThreadLink = (tournament: ITournament) => {
        return `https://discord.com/channels/${DISCORD_SERVER_ID}/${tournament.threadId}`;
    };

    // grouped by status in REVIEW_BOARD_STATUSES order (under review first), then newest review start first
    const statusRank = (tournament: ITournament) => {
        const index = REVIEW_BOARD_STATUSES.indexOf(tournament.status);
        return index === -1 ? REVIEW_BOARD_STATUSES.length : index;
    };
    const sortedTournaments = tournaments.toSorted(
        (a, b) =>
            statusRank(a) - statusRank(b) ||
            new Date(b.startedReviewAt || b.createdAt).getTime() - new Date(a.startedReviewAt || a.createdAt).getTime(),
    );

    // contests assign the whole CC, so there can be more than the usual two reviewers
    const reviewerColumns = Math.max(2, ...tournaments.map((t) => t.assignedReviewers?.length ?? 0));
    const reviewerIndexes = Array.from({ length: reviewerColumns }, (_, i) => i);

    return (
        <Card shadow="sm" p="lg">
            <ScrollArea>
                <Table miw={{ base: 1200, md: 800 }}>
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th>Tournament Name</Table.Th>
                            <Table.Th>Status</Table.Th>
                            {reviewerIndexes.map((i) => (
                                <Table.Th key={i}>Reviewer {i + 1}</Table.Th>
                            ))}
                            <Table.Th>Review Start Date</Table.Th>
                            <Table.Th ta="center">Thread</Table.Th>
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {sortedTournaments.map((tournament) => {
                            return (
                                <Table.Tr key={tournament.id} mod={{ deleted: !!tournament.deletedAt }}>
                                    <Table.Td>
                                        <Tooltip label={tournament.name} openDelay={300}>
                                            <Text fw={500} truncate="end" maw={NAME_COLUMN_WIDTH}>
                                                <Link to={`/tournaments/${tournament.id}`}>{tournament.name}</Link>
                                            </Text>
                                        </Tooltip>
                                    </Table.Td>

                                    <Table.Td>
                                        <TournamentStatusBadge status={tournament.status} size="sm" />
                                    </Table.Td>

                                    {reviewerIndexes.map((i) => (
                                        <Table.Td key={i}>{getReviewerStatus(tournament, i) || "-"}</Table.Td>
                                    ))}

                                    <Table.Td>
                                        {tournament.startedReviewAt ? (
                                            <DateBadge date={tournament.startedReviewAt} size="sm" />
                                        ) : (
                                            "-"
                                        )}
                                    </Table.Td>

                                    <Table.Td ta="center">
                                        {tournament.threadId ? (
                                            <CopyActionIcon
                                                value={getDiscordThreadLink(tournament)}
                                                tooltip="Copy Discord thread link"
                                                size="sm"
                                                color="primary"
                                            />
                                        ) : (
                                            "-"
                                        )}
                                    </Table.Td>
                                </Table.Tr>
                            );
                        })}
                    </Table.Tbody>
                </Table>
            </ScrollArea>
        </Card>
    );
}
