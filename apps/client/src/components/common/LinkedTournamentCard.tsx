import { Card, Group } from "@mantine/core";
import { Link } from "react-router-dom";
import { ILinkedTournament } from "@tc/types/Tournament";
import { cssVars } from "../../themes/cssVars";
import TournamentTypeBadge from "./badges/TournamentTypeBadge";
import { TruncatedText } from "./TruncatedText";
import { bannerBackground } from "./tournamentTarget";

interface IProps {
    tournament: ILinkedTournament;
}

/** Compact counterpart of `UserCard`, linking to the tournament's page */
export default function LinkedTournamentCard({ tournament }: IProps) {
    return (
        <Card
            shadow="sm"
            p="md"
            bg="primary.10"
            className="linked-tournament-card"
            component={Link}
            to={`/tournaments/${String(tournament._id)}`}
            style={cssVars({ "--banner": bannerBackground(tournament.bannerUrl) })}>
            <Group className="linked-tournament-card-content" gap="sm" justify="space-between" wrap="nowrap">
                <TruncatedText lineClamp={2} fw={700} lh={1.3} c="white">
                    {tournament.name}
                </TruncatedText>
                <TournamentTypeBadge type={tournament.type} />
            </Group>
        </Card>
    );
}
