import { DISCORD_SERVER_ID } from "../../constants";
import { Table, Group, Text, ScrollArea, Card } from "@mantine/core";
import { Link } from "react-router-dom";
import { ITournament } from "@tc/types/Tournament";
import UserLink from "../common/UserLink";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import DateBadge from "../common/badges/DateBadge";
import truncate from "lodash/truncate.js";
import CopyActionIcon from "../common/buttons/CopyActionIcon";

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
                <Group gap="xs">
                    <Text c="danger">
                        <FontAwesomeIcon icon="xmark-circle" />
                    </Text>
                    <UserLink user={reviewer} fw={500} />
                </Group>
            );
        }

        return (
            <Group gap="xs">
                <Text c="success">
                    <FontAwesomeIcon icon="check-circle" />
                </Text>
                <UserLink user={reviewer} fw={500} />
                {review.createdAt && <DateBadge date={review.createdAt} staticColor />}
            </Group>
        );
    };

    const getDiscordThreadLink = (tournament: ITournament) => {
        return `https://discord.com/channels/${DISCORD_SERVER_ID}/${tournament.threadId}`;
    };

    // Sort tournaments by createdAt in descending order (newest first)
    const sortedTournaments = tournaments.toSorted(
        (a, b) =>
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
                                        <Text fw={500} truncate>
                                            <Link to={`/tournaments/${tournament.id}`}>
                                                {truncate(tournament.name, { length: 45 })}
                                            </Link>
                                        </Text>
                                    </Table.Td>

                                    {reviewerIndexes.map((i) => (
                                        <Table.Td key={i}>{getReviewerStatus(tournament, i) || "-"}</Table.Td>
                                    ))}

                                    <Table.Td>
                                        {tournament.startedReviewAt ? (
                                            <DateBadge date={tournament.startedReviewAt} />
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
