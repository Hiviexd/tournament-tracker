import { useRef } from "react";
import { stepSpring, useAnimationFrame, type Spring } from "./motion";
import { burst, centerOf } from "./particles";

const MIN_BPS = 1; // beats per second
const MAX_BPS = 3;
const SPEED_UP_MS = 4000; // hover time to reach MAX_BPS
const BEAT_SCALE = 0.14;
const HEARTS_COOLDOWN_MS = 400;

/** "Lub-dub": a strong then a weaker thump, as a 0-1 pulse over one beat. */
function heartbeat(phase: number) {
    const f = phase % 1;
    const thump = (center: number) => Math.exp(-(((f - center) / 0.06) ** 2));
    return thump(0.1) + 0.6 * thump(0.32);
}

export default function HeartArrow() {
    const heartRef = useRef<SVGGElement>(null);
    const hoveredSince = useRef<number | null>(null);
    const strength = useRef<Spring>({ value: 0, velocity: 0 });
    const phase = useRef(0);
    const lastHeartsAt = useRef(-Infinity);

    useAnimationFrame((dt, now) => {
        const hoveredFor = hoveredSince.current === null ? 0 : now - hoveredSince.current;
        const bps = MIN_BPS + (MAX_BPS - MIN_BPS) * Math.min(1, hoveredFor / SPEED_UP_MS);
        phase.current += (bps * dt) / 60;
        stepSpring(strength.current, hoveredSince.current === null ? 0 : 1, 0.1, 0.75, dt);

        const scale = 1 + BEAT_SCALE * Math.max(0, strength.current.value) * heartbeat(phase.current);
        heartRef.current?.setAttribute("transform", `translate(35 34) scale(${scale}) translate(-35 -34)`);
    });

    const handlePointerEnter = () => {
        hoveredSince.current = performance.now();
        phase.current = 0;
    };

    const handlePointerLeave = () => {
        hoveredSince.current = null;
    };

    const handleClick = () => {
        const now = performance.now();
        const heart = centerOf(heartRef.current);
        if (!heart || now - lastHeartsAt.current < HEARTS_COOLDOWN_MS) return;
        lastHeartsAt.current = now;

        burst({
            x: heart.x,
            y: heart.y,
            count: 6,
            spread: 35,
            speed: [0.8, 1.6],
            gravity: -0.015,
            drag: 0.99,
            life: [1400, 2200],
            size: [7, 11],
            colors: ["#e11d48", "#fb7185", "#fda4af"],
            kind: "heart",
            spin: 2,
            wobble: 6,
        });
    };

    return (
        <svg
            viewBox="0 0 70 60"
            className="decoration-clickable"
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onClick={handleClick}>
            <line x1="6" y1="48" x2="60" y2="14.2" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="6,48 13,43.8 9.5,40.4 3,44.6" fill="#fda4af" />
            <polygon points="6,48 13,43.8 15.1,47.2 8.1,51.4" fill="#fb7185" />
            {/* Fixed hover area: the beating heart would otherwise slip in and out from under a still cursor */}
            <rect x="12" y="13" width="46" height="41" fill="transparent" />
            <g ref={heartRef}>
                <path
                    d="M35 52 C10 36 14 14 27 16 C31 16.5 34 19 35 22 C36 19 39 16.5 43 16 C56 14 60 36 35 52 Z"
                    fill="#e11d48"
                />
                <path d="M22 22 Q19 27 21 33" stroke="#fda4af" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            </g>
            <line x1="49" y1="21.3" x2="60" y2="14.2" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="66,10.5 61.9,17.2 58.2,11.2" fill="#a8a29e" />
        </svg>
    );
}
