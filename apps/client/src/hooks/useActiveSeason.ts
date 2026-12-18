import { useAtomValue } from "jotai";
import { seasonalDateOverrideAtom, seasonalEffectsAtom } from "../store/atoms";
import { getActiveSeason, type Season } from "../lib/seasons";

export function useActiveSeason(): Season | null {
    const seasonalEffects = useAtomValue(seasonalEffectsAtom);
    const dateOverride = useAtomValue(seasonalDateOverrideAtom);
    if (!seasonalEffects) return null;
    return getActiveSeason(dateOverride ?? new Date());
}
