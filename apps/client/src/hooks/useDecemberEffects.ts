import { useAtomValue } from "jotai";
import { seasonalEffectsAtom } from "../store/atoms";

/** Whether December seasonal effects (snow, santa hat) should be shown. */
export function useDecemberEffects() {
    const seasonalEffects = useAtomValue(seasonalEffectsAtom);
    return seasonalEffects && new Date().getMonth() === 11;
}
