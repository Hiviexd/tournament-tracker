import type { ReactElement } from "react";
import { useActiveSeason } from "../../hooks/useActiveSeason";
import type { Season } from "../../lib/seasons";
import BunnyEars from "./decorations/BunnyEars";
import CherryBlossoms from "./decorations/CherryBlossoms";
import Cupcake from "./decorations/Cupcake";
import HeartArrow from "./decorations/HeartArrow";
import Lantern from "./decorations/Lantern";
import MapleLeaf from "./decorations/MapleLeaf";
import PartyHat from "./decorations/PartyHat";
import SantaHat from "./decorations/SantaHat";
import Shamrock from "./decorations/Shamrock";
import Parasol from "./decorations/Parasol";
import Spider from "./decorations/Spider";

const DECORATIONS = {
    birthday: Cupcake,
    newYear: PartyHat,
    lunarNewYear: Lantern,
    valentines: HeartArrow,
    stPatricks: Shamrock,
    easter: BunnyEars,
    spring: CherryBlossoms,
    summer: Parasol,
    autumn: MapleLeaf,
    halloween: Spider,
    christmas: SantaHat,
} satisfies Record<Season, () => ReactElement>;

export function SeasonalDecoration({ season }: { season: Season }) {
    const Decoration = DECORATIONS[season];
    return (
        <span className={`seasonal-corner seasonal-corner--${season}`} aria-hidden="true">
            <Decoration />
        </span>
    );
}

export default function SeasonalCorner() {
    const season = useActiveSeason();
    return season ? <SeasonalDecoration season={season} /> : null;
}
