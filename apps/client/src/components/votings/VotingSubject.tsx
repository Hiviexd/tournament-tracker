import { Avatar, Group, Text } from "@mantine/core";
import { IVoting } from "@tc/types/Voting";
import TargetTournamentLink from "../common/TargetTournamentLink";
import TournamentThumbnail from "../common/TournamentThumbnail";
import UserLink from "../common/UserLink";

const ICON_SIZE = 18;

interface IProps {
    voting: IVoting;
}

/** One-line summary of who or what a vote is about */
export default function VotingSubject({ voting }: IProps) {
    const users = voting.targetUsers ?? [];
    const tournamentName = voting.targetTournament?.name ?? voting.targetTournamentName;
    if (!users.length && !tournamentName) return null;

    return (
        <Group gap="4px 12px" mt={6}>
            {users.map((user) => (
                <Group key={user.id} gap={6} wrap="nowrap">
                    <Avatar src={user.avatarUrl} size={ICON_SIZE} radius="sm" />
                    <Text size="sm">
                        <UserLink user={user} />
                    </Text>
                </Group>
            ))}
            {tournamentName && (
                <Group gap={6} wrap="nowrap" miw={0} maw="100%">
                    <TournamentThumbnail tournament={voting.targetTournament} size={ICON_SIZE} radius="sm" />
                    <Text size="sm" fw={700} truncate title={tournamentName}>
                        <TargetTournamentLink item={voting} />
                    </Text>
                </Group>
            )}
        </Group>
    );
}
