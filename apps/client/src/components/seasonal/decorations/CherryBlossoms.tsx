import { useRef } from "react";
import { stepSpring, useAnimationFrame, type Spring } from "./motion";
import { burst } from "./particles";

const SWAY_DEGREES = 9;
const SWAY_SPEED = 0.08; // radians per frame
const PETALS_COOLDOWN_MS = 600;
const PETAL_COLORS = ["#fbcfe8", "#f9a8d4", "#fce7f3"];

const FLOWERS = [
    { x: 19, y: 31, scale: 1 },
    { x: 41, y: 18, scale: 0.9 },
    { x: 27, y: 10, scale: 0.75 },
];
const BUDS = [
    { x: 57, y: 8 },
    { x: 49, y: 26 },
];

function Flower() {
    return (
        <>
            {[0, 72, 144, 216, 288].map((angle) => (
                <ellipse
                    key={angle}
                    cx="0"
                    cy="-4.6"
                    rx="3.9"
                    ry="5"
                    transform={`rotate(${angle})`}
                    fill="#fbcfe8"
                    stroke="#f9a8d4"
                    strokeWidth="0.8"
                />
            ))}
            <circle r="2.1" fill="#f472b6" />
            {[0, 120, 240].map((angle) => (
                <circle key={angle} cx="0" cy="-1.6" r="0.6" transform={`rotate(${angle + 30})`} fill="#fde047" />
            ))}
        </>
    );
}

export default function CherryBlossoms() {
    const flowerRefs = useRef<(SVGGElement | null)[]>([]);
    const hovered = useRef(false);
    const sway = useRef<Spring>({ value: 0, velocity: 0 });
    const swayPhase = useRef(0);
    const lastPetalsAt = useRef(-Infinity);

    // Sway eases in from rest and back out, like the shamrock's leaves
    useAnimationFrame((dt) => {
        stepSpring(sway.current, hovered.current ? 1 : 0, 0.04, 0.8, dt);
        const amount = sway.current.value;
        if (Math.abs(amount) < 0.001 && Math.abs(sway.current.velocity) < 0.001 && !hovered.current) {
            swayPhase.current = 0;
            return;
        }
        swayPhase.current += SWAY_SPEED * dt;
        flowerRefs.current.forEach((flower, i) => {
            const angle = amount * SWAY_DEGREES * Math.sin(swayPhase.current + i * 1.7);
            flower?.setAttribute("transform", `rotate(${angle})`);
        });
    });

    const handleClick = () => {
        const now = performance.now();
        if (now - lastPetalsAt.current < PETALS_COOLDOWN_MS) return;
        lastPetalsAt.current = now;
        sway.current.velocity += 0.25;

        flowerRefs.current.forEach((flower) => {
            const rect = flower?.getBoundingClientRect();
            if (!rect) return;
            burst({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
                count: 4,
                direction: 180,
                spread: 120,
                speed: [0.6, 1.6],
                gravity: 0.025,
                drag: 0.985,
                life: [1800, 2800],
                size: [5, 8],
                colors: PETAL_COLORS,
                kind: "petal",
                spin: 4,
                wobble: 10,
            });
        });
    };

    return (
        <svg
            viewBox="0 0 64 44"
            className="decoration-clickable"
            onPointerEnter={() => (hovered.current = true)}
            onPointerLeave={() => (hovered.current = false)}
            onClick={handleClick}>
            {/* Fixed hover area, so swaying flowers don't slip out from under a still cursor */}
            <rect x="4" y="2" width="58" height="40" fill="transparent" />
            <path d="M1 42 Q18 33 33 25 T63 6" stroke="#5b3a29" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M31 26 Q33 17 27 10" stroke="#5b3a29" strokeWidth="2" strokeLinecap="round" fill="none" />
            <path d="M44 20 Q48 23 49 26" stroke="#5b3a29" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            {BUDS.map((bud) => (
                <g key={`${bud.x},${bud.y}`} transform={`translate(${bud.x} ${bud.y})`}>
                    <ellipse rx="2.4" ry="3.2" fill="#f9a8d4" transform="rotate(30)" />
                    <path d="M-1.6 1.8 L0 3.6 L1.6 1.8" fill="#4d7c0f" />
                </g>
            ))}
            {FLOWERS.map((flower, i) => (
                <g key={i} transform={`translate(${flower.x} ${flower.y}) scale(${flower.scale})`}>
                    <g ref={(el) => void (flowerRefs.current[i] = el)}>
                        <Flower />
                    </g>
                </g>
            ))}
        </svg>
    );
}
