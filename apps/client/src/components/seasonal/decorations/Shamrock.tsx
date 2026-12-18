import { useEffect, useRef, useState, type AnimationEvent } from "react";
import { prefersReducedMotion, stepSpring, useAnimationFrame, type Spring } from "./motion";
import { burst, centerOf } from "./particles";

const FOUR_LEAF_CHANCE = 1 / 15;
const SPIN_MS = 1200; // keep in sync with the shamrock-spin animation
const SWAP_AT = 0.55; // share of the spin when a new leaf count is swapped in, while it's spinning fast

const SWAY_DEGREES = 6;
const SWAY_SPEED = 0.09; // radians per frame

const LEAF = "M0 0 C-14 -8 -14 -24 -6 -24 C-3 -24 -1 -22 0 -19 C1 -22 3 -24 6 -24 C14 -24 14 -8 0 0 Z";
const THREE_LEAVES = [0, 120, 240];
const FOUR_LEAVES = [-45, 45, 135, 225];

// Once found, the four-leaf clover stays until refresh
let fourLeafFound = false;

export default function Shamrock() {
    const svgRef = useRef<SVGSVGElement>(null);
    const swapTimeout = useRef<number | undefined>(undefined);
    const foundThisSpin = useRef(false);
    const leafRefs = useRef<(SVGGElement | null)[]>([]);
    const hovered = useRef(false);
    const swayAmount = useRef<Spring>({ value: 0, velocity: 0 });
    const swayPhase = useRef(0);
    const [spinning, setSpinning] = useState(false);
    const [fourLeaf, setFourLeaf] = useState(fourLeafFound);

    useEffect(() => () => window.clearTimeout(swapTimeout.current), []);

    // Sway eases in from rest and back out, instead of jumping to a keyframe
    useAnimationFrame((dt) => {
        stepSpring(swayAmount.current, hovered.current ? 1 : 0, 0.04, 0.8, dt);
        const amount = Math.max(0, swayAmount.current.value);
        if (amount < 0.001 && !hovered.current) {
            swayPhase.current = 0;
            return;
        }
        swayPhase.current += SWAY_SPEED * dt;
        leafRefs.current.forEach((leaf, i) => {
            const angle = amount * SWAY_DEGREES * Math.sin(swayPhase.current + i * 1.3);
            leaf?.setAttribute("transform", `rotate(${angle})`);
        });
    });

    const handleClick = () => {
        if (spinning) return;
        const lucky = !fourLeafFound && Math.random() < FOUR_LEAF_CHANCE;

        // No spin animation to wait for, so its end would never fire
        if (prefersReducedMotion()) {
            if (lucky) fourLeafFound = true;
            setFourLeaf(fourLeafFound);
            return;
        }

        setSpinning(true);
        if (!lucky) return;
        swapTimeout.current = window.setTimeout(() => {
            fourLeafFound = true;
            foundThisSpin.current = true;
            setFourLeaf(true);
        }, SPIN_MS * SWAP_AT);
    };

    const handleAnimationEnd = (event: AnimationEvent<SVGSVGElement>) => {
        if (event.animationName !== "shamrock-spin") return;
        setSpinning(false);

        if (foundThisSpin.current) {
            foundThisSpin.current = false;
            const center = centerOf(svgRef.current);
            if (!center) return;
            burst({
                x: center.x,
                y: center.y,
                count: 12,
                speed: [1.2, 3],
                gravity: 0.04,
                drag: 0.97,
                life: [600, 1100],
                size: [5, 9],
                colors: ["#facc15", "#fde047", "#fef08a"],
                kind: "star",
                spin: 6,
            });
        }
    };

    const leaves = fourLeaf ? FOUR_LEAVES : THREE_LEAVES;

    return (
        <svg
            ref={svgRef}
            viewBox="0 0 60 64"
            className={`decoration-clickable${spinning ? " is-spinning" : ""}`}
            onClick={handleClick}
            onPointerEnter={() => (hovered.current = true)}
            onPointerLeave={() => (hovered.current = false)}
            onAnimationEnd={handleAnimationEnd}>
            <path d="M30 31 Q35 47 25 61" stroke="#15803d" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <g transform={`translate(30 30) scale(${fourLeaf ? 0.85 : 1})`}>
                {leaves.map((angle, i) => (
                    <g key={angle} transform={`rotate(${angle})`}>
                        <g ref={(el) => void (leafRefs.current[i] = el)}>
                            <path d={LEAF} fill="#22c55e" stroke="#15803d" strokeWidth="1.2" />
                            <path d="M0 -3 V-15" stroke="#86efac" strokeWidth="1.2" strokeLinecap="round" />
                        </g>
                    </g>
                ))}
            </g>
        </svg>
    );
}
