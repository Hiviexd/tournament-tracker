import { Anchor } from "@mantine/core";
import { Link } from "react-router-dom";
import { ILinkedTournament } from "@tc/types/Tournament";

interface IProps {
    item: {
        targetTournament?: ILinkedTournament | null;
        targetTournamentName?: string;
        targetTournamentLink?: string;
    };
}

/** Links to the target's page on the website, or to the submitted link when it isn't there */
export default function TargetTournamentLink({ item }: IProps) {
    const { targetTournament, targetTournamentName, targetTournamentLink } = item;

    // The cards these sit in are clickable themselves
    const stopPropagation = (event: React.MouseEvent) => event.stopPropagation();

    if (targetTournament) {
        return (
            <Anchor
                component={Link}
                to={`/tournaments/${String(targetTournament._id)}`}
                onClick={stopPropagation}
                inherit>
                {targetTournament.name}
            </Anchor>
        );
    }
    if (!targetTournamentLink) return targetTournamentName;

    return (
        <Anchor href={targetTournamentLink} target="_blank" rel="noopener noreferrer" onClick={stopPropagation} inherit>
            {targetTournamentName}
        </Anchor>
    );
}
