import { Box } from "@mantine/core";
import { ILinkedTournament } from "@tc/types/Tournament";
import { bannerBackground } from "./tournamentTarget";

interface IProps {
    /** Shows the default banner when missing */
    tournament?: ILinkedTournament | null;
    size: number;
    radius?: "sm" | "md";
}

/** Square crop of a tournament's banner, for where a user would have an avatar */
export default function TournamentThumbnail({ tournament, size, radius = "md" }: IProps) {
    return (
        <Box
            w={size}
            h={size}
            style={{
                flexShrink: 0,
                borderRadius: `var(--mantine-radius-${radius})`,
                backgroundImage: bannerBackground(tournament?.bannerUrl),
                backgroundSize: "cover",
                backgroundPosition: "center",
            }}
        />
    );
}
