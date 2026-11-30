import { useMemo, type CSSProperties } from "react";
import { useAtomValue } from "jotai";
import { seasonalEffectsAtom } from "../../store/atoms";

const FLAKE_COUNT = 50;

const random = (min: number, max: number) => min + Math.random() * (max - min);

function createFlakes() {
    return Array.from({ length: FLAKE_COUNT }, () => {
        const size = random(2, 9);
        const fall = 14 - size + random(0, 3); // bigger flakes fall faster

        // SAFETY: only CSS custom properties with string values; CSSProperties just doesn't type `--*` keys.
        return {
            "--x": `${random(0, 100)}vw`,
            "--size": `${size}px`,
            "--fall-duration": `${fall}s`,
            "--fall-delay": `${-random(0, fall)}s`, // negative delay so flakes start spread over the screen
            "--sway": `${random(15, 50)}px`,
            "--sway-duration": `${random(3, 6)}s`,
            "--sway-delay": `${-random(0, 6)}s`,
        } as CSSProperties;
    });
}

export default function SnowOverlay() {
    const seasonalEffects = useAtomValue(seasonalEffectsAtom);
    const isDecember = new Date().getMonth() === 11;
    const isSingleCpu = navigator.hardwareConcurrency === 1;
    const enabled = seasonalEffects && isDecember && !isSingleCpu;

    const flakes = useMemo(() => (enabled ? createFlakes() : []), [enabled]);

    if (!enabled) return null;

    return (
        <div className="snow-overlay" aria-hidden="true">
            {flakes.map((style, i) => (
                <div key={i} className="snow-overlay__flake" style={style}>
                    <div className="snow-overlay__dot" />
                </div>
            ))}
        </div>
    );
}
