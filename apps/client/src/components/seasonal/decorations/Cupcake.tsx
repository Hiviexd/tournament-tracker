import { useEffect, useRef, useState } from "react";
import { clamp, stepSpring, useAnimationFrame, useWindowPointer, type Spring } from "./motion";
import { burst } from "./particles";

const LEAN_RANGE = 80; // px from the flame where the cursor starts to push it
const MAX_LEAN = 28; // degrees
const RELIGHT_DELAY_MS = 4000;
const CONFETTI_COLORS = ["#f472b6", "#60a5fa", "#facc15", "#34d399", "#a78bfa"];

let celebratedThisVisit = false;

export default function Cupcake() {
    const leanRef = useRef<SVGGElement>(null);
    const candleRef = useRef<SVGRectElement>(null);
    const lean = useRef<Spring>({ value: 0, velocity: 0 });
    const leanTarget = useRef(0);
    const relightTimeout = useRef<number | undefined>(undefined);
    const [lit, setLit] = useState(true);

    useEffect(() => () => window.clearTimeout(relightTimeout.current), []);

    /** Top centre of the candle, in viewport px. */
    const getWick = () => {
        const rect = candleRef.current?.getBoundingClientRect();
        return rect ? { x: rect.left + rect.width / 2, y: rect.top } : null;
    };

    useWindowPointer({
        onMove: (event) => {
            const wick = getWick();
            if (!wick) return;
            const dx = event.clientX - wick.x;
            const dy = event.clientY - (wick.y - 6);
            const distance = Math.hypot(dx, dy) || 1;
            const proximity = clamp(1 - distance / LEAN_RANGE, 0, 1);
            leanTarget.current = (-dx / distance) * MAX_LEAN * proximity;
        },
    });

    useAnimationFrame((dt) => {
        stepSpring(lean.current, leanTarget.current, 0.12, 0.8, dt);
        leanRef.current?.setAttribute("transform", `rotate(${lean.current.value} 30 14)`);
    });

    const handleClick = () => {
        const wick = getWick();
        if (!lit || !wick) return;

        setLit(false);
        burst({
            x: wick.x,
            y: wick.y - 4,
            count: 6,
            spread: 20,
            speed: [0.3, 0.8],
            gravity: -0.02,
            life: [900, 1500],
            size: [4, 7],
            colors: ["#d6d3d1", "#a8a29e"],
            kind: "circle",
            wobble: 3,
            grow: 2.5,
        });

        if (!celebratedThisVisit) {
            celebratedThisVisit = true;
            burst({
                x: wick.x,
                y: wick.y + 20,
                count: 40,
                spread: 55,
                speed: [3, 7],
                gravity: 0.18,
                drag: 0.98,
                life: [1400, 2200],
                size: [5, 8],
                colors: CONFETTI_COLORS,
                kind: "rect",
                spin: 12,
            });
        }

        relightTimeout.current = window.setTimeout(() => {
            setLit(true);
            const relitWick = getWick();
            if (!relitWick) return;
            burst({
                x: relitWick.x,
                y: relitWick.y - 3,
                count: 7,
                speed: [1, 2.5],
                gravity: 0.05,
                life: [350, 650],
                size: [3, 5],
                colors: ["#fde047", "#fb923c"],
                kind: "star",
                spin: 8,
            });
        }, RELIGHT_DELAY_MS);
    };

    return (
        <svg viewBox="0 0 60 80" className={lit ? "decoration-clickable" : "is-unlit"} onClick={handleClick}>
            <path d="M14 50 H46 L42 76 H18 Z" fill="#f472b6" />
            <path d="M22 50 L23.5 76 M30 50 V76 M38 50 L36.5 76" stroke="#db2777" strokeWidth="2" />
            <path
                d="M10 52 Q7 43 17 41 Q18 31 30 32 Q42 31 43 41 Q53 43 50 52 Q30 57 10 52 Z"
                fill="#fff7ed"
                stroke="#fed7aa"
                strokeWidth="1"
            />
            <rect x="17" y="44" width="5" height="2" rx="1" fill="#60a5fa" transform="rotate(-20 19 45)" />
            <rect x="36" y="45" width="5" height="2" rx="1" fill="#facc15" transform="rotate(25 38 46)" />
            <rect x="26" y="40" width="5" height="2" rx="1" fill="#34d399" transform="rotate(10 28 41)" />
            <rect x="40" y="38" width="4" height="2" rx="1" fill="#f472b6" transform="rotate(-35 42 39)" />
            <rect ref={candleRef} x="27.5" y="15" width="5" height="18" rx="1.5" fill="#60a5fa" />
            <path d="M27.5 19 L32.5 16 M27.5 25 L32.5 22 M27.5 31 L32.5 28" stroke="#fff" strokeWidth="1.6" />
            <line x1="30" y1="15" x2="30" y2="12.5" stroke="#44403c" strokeWidth="1" strokeLinecap="round" />
            <circle className="cupcake__ember" cx="30" cy="12.5" r="1.3" fill="#f97316" />
            {/* Lean, relight and flicker each own a group, since they all transform */}
            <g ref={leanRef}>
                <g className="cupcake__flame">
                    <g className="seasonal-corner__flame">
                        <path d="M30 1 Q36 8 30 13 Q24 8 30 1 Z" fill="#fb923c" />
                        <path d="M30 5 Q33 9 30 12 Q27 9 30 5 Z" fill="#fde047" />
                    </g>
                </g>
            </g>
        </svg>
    );
}
