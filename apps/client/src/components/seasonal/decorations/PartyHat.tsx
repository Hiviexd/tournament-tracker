import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { stepSpring, useAnimationFrame, type Spring } from "./motion";
import { burst, centerOf } from "./particles";

const POP_COOLDOWN_MS = 500;
const CONFETTI_COLORS = ["#facc15", "#f472b6", "#22d3ee", "#a78bfa", "#34d399"];

export default function PartyHat() {
    const pomRef = useRef<SVGGElement>(null);
    const brimRef = useRef<SVGPathElement>(null);
    const wobble = useRef<Spring>({ value: 0, velocity: 0 });
    const lastPopAt = useRef(-Infinity);

    useAnimationFrame((dt) => {
        stepSpring(wobble.current, 0, 0.08, 0.9, dt);
        const x = wobble.current.value;
        pomRef.current?.setAttribute("transform", `translate(${x} ${Math.abs(x) * 0.25})`);
    });

    const kick = (direction: number, strength: number) => {
        wobble.current.velocity += (direction || 1) * strength;
    };

    const handlePointerEnter = (event: ReactPointerEvent) => kick(Math.sign(event.movementX), 1.6);

    const handleClick = () => {
        const now = performance.now();
        if (now - lastPopAt.current < POP_COOLDOWN_MS) return;
        lastPopAt.current = now;

        const tip = centerOf(pomRef.current);
        const brim = centerOf(brimRef.current);
        if (!tip || !brim) return;

        kick(1, 3);
        burst({
            x: tip.x,
            y: tip.y,
            count: 35,
            // Fire along the hat, whichever way the corner tilts it
            direction: (Math.atan2(tip.x - brim.x, brim.y - tip.y) * 180) / Math.PI,
            spread: 25,
            speed: [4, 9],
            gravity: 0.2,
            drag: 0.975,
            life: [1400, 2200],
            size: [4, 7],
            colors: CONFETTI_COLORS,
            kind: "rect",
            spin: 14,
        });
    };

    return (
        <svg
            viewBox="0 0 64 72"
            className="decoration-clickable"
            onPointerEnter={handlePointerEnter}
            onClick={handleClick}>
            <defs>
                <clipPath id="seasonal-party-hat-cone">
                    <path d="M32 10 L56 62 Q32 70 8 62 Z" />
                </clipPath>
            </defs>
            <path d="M32 10 L56 62 Q32 70 8 62 Z" fill="#7c3aed" />
            <g clipPath="url(#seasonal-party-hat-cone)" fill="#facc15">
                <path d="M0 18 L64 34 V40 L0 24 Z" />
                <path d="M0 34 L64 50 V56 L0 40 Z" />
                <path d="M0 50 L64 66 V72 L0 56 Z" />
            </g>
            <path ref={brimRef} d="M8 62 Q32 70 56 62 L57 66 Q32 75 7 66 Z" fill="#f472b6" />
            <g ref={pomRef}>
                <circle cx="32" cy="9" r="6" fill="#facc15" />
                <circle cx="30" cy="7" r="2" fill="#fef9c3" />
            </g>
            <rect x="2" y="20" width="4" height="4" rx="1" fill="#22d3ee" transform="rotate(20 4 22)" />
            <rect x="54" y="14" width="4" height="4" rx="1" fill="#f472b6" transform="rotate(-25 56 16)" />
            <circle cx="12" cy="8" r="2" fill="#facc15" />
            <circle cx="50" cy="32" r="1.6" fill="#22d3ee" />
        </svg>
    );
}
