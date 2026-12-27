import { Anchor, Box, Group, Stack } from "@mantine/core";
import { Link } from "react-router-dom";
import { ILinkedTournament } from "@tc/types/Tournament";
import TournamentTypeBadge from "./badges/TournamentTypeBadge";
import { TruncatedText } from "./TruncatedText";
import { bannerBackground } from "./tournamentTarget";

interface IProps {
    tournament: ILinkedTournament;
}

/** Counterpart of `UserDisplay`, with the banner in place of the avatar */
export default function TournamentDisplay({ tournament }: IProps) {
    return (
        <Group align="center" gap="sm" wrap="nowrap">
            <Box
                w={40}
                h={40}
                style={{
                    flexShrink: 0,
                    borderRadius: "var(--mantine-radius-md)",
                    backgroundImage: bannerBackground(tournament.bannerUrl),
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    filter: tournament.isActive ? undefined : "grayscale(1) brightness(0.7)",
                }}
            />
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
