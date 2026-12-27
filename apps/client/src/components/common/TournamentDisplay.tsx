import { Anchor, Group, Stack } from "@mantine/core";
import { Link } from "react-router-dom";
import { ILinkedTournament } from "@tc/types/Tournament";
import TournamentTypeBadge from "./badges/TournamentTypeBadge";
import TournamentThumbnail from "./TournamentThumbnail";
import { TruncatedText } from "./TruncatedText";

interface IProps {
    tournament: ILinkedTournament;
}

/** Counterpart of `UserDisplay`, with the banner in place of the avatar */
export default function TournamentDisplay({ tournament }: IProps) {
    return (
        <Group align="center" gap="sm" wrap="nowrap">
            <TournamentThumbnail tournament={tournament} size={40} />
            <Stack gap={2} align="flex-start" miw={0}>
                {/* The cards this sits in are links themselves */}
                <Anchor
                    component={Link}
                    to={`/tournaments/${String(tournament._id)}`}
                    onClick={(event) => event.stopPropagation()}
                    c={tournament.isActive ? "white" : "dimmed"}
                    maw="100%">
                    <TruncatedText fw={700}>{tournament.name}</TruncatedText>
                </Anchor>
                <TournamentTypeBadge type={tournament.type} withText size="sm" />
            </Stack>
        </Group>
    );
}
