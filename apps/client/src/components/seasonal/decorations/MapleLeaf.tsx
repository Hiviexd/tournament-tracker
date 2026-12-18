import { useEffect, useRef, useState } from "react";
import DecorationLayer from "./DecorationLayer";
import { prefersReducedMotion, rotationOf, useAnimationFrame } from "./motion";

// View box units throughout; speeds are per 60fps frame.

const VIEWBOX_WIDTH = 60;
const VIEWBOX_HEIGHT = 58;

const CRACK_MS = 220; // cracks show before it falls apart
const FALL_MS = 1800;
const RESPAWN_MS = 4500;
const GRAVITY = 0.09;
const AIR_DRAG = 0.985;
const FLUTTER = 0.35; // sideways sway while falling, like a leaf

type Point = [x: number, y: number];

// The outline below is drawn short and stretched down from its tip
const BODY_STRETCH = 1.12;
const stretchY = (y: number) => 2 + (y - 2) * BODY_STRETCH;
const BASE_Y = stretchY(39);

const RIGHT_HALF: Point[] = [
    [30, 2],
    [34, 11],
    [39, 8],
    [38, 19],
    [45, 14],
    [47, 19],
    [57, 16],
    [52, 26],
    [56, 29],
    [46, 34],
    [48, 40],
    [40, 38],
    [37, 43],
    [31, 39],
];
const LEAF_POINTS = [...RIGHT_HALF, ...RIGHT_HALF.slice(1).reverse().map(([x, y]): Point => [60 - x, y])]
    .map(([x, y]) => `${x},${stretchY(y)}`)
    .join(" ");

const CRACK_CENTER: Point = [30, stretchY(27)];
const CRACK_ANGLES = [20, 95, 160, 215, 290]; // degrees, 0 = up, clockwise
const CRACK_STEPS: Point[] = [
    // [distance from the centre, sideways jag]
    [0, 0],
    [7, 2],
    [15, -2],
    [24, 2.5],
    [34, 0],
];

/** A point `distance` along `angle` from the crack centre, pushed `jag` to its side. */
function along(angle: number, distance: number, jag = 0): Point {
    const radians = (angle * Math.PI) / 180;
    return [
        CRACK_CENTER[0] + Math.sin(radians) * distance + Math.cos(radians) * jag,
        CRACK_CENTER[1] - Math.cos(radians) * distance + Math.sin(radians) * jag,
    ];
}

const CRACKS = CRACK_ANGLES.map((angle) => CRACK_STEPS.map(([distance, jag]) => along(angle, distance, jag)));

// Each piece runs between two neighbouring cracks, out past the leaf's edge so together they cover all of it
const PIECES = CRACK_ANGLES.map((angle, i) => {
    const next = CRACK_ANGLES[(i + 1) % CRACK_ANGLES.length] + (i === CRACK_ANGLES.length - 1 ? 360 : 0);
    const middle = (angle + next) / 2;
    const outline = [
        ...CRACKS[i],
        along(angle, 70),
        along(middle, 90),
        along(next, 70),
        ...CRACKS[(i + 1) % CRACKS.length].toReversed(),
    ];
    return {
        points: outline.map((point) => point.join(",")).join(" "),
        direction: middle,
        pivot: along(middle, 14),
    };
});

interface PieceMotion {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    flutterPhase: number;
}

interface Placement {
    left: number;
    top: number;
    width: number;
    rotate: number;
}

type Phase = "intact" | "cracking" | "falling" | "gone";

const random = (min: number, max: number) => min + Math.random() * (max - min);

function LeafArt() {
    return (
        <>
            <path d={`M30 ${BASE_Y} Q30.5 51 27.5 55`} stroke="#6b3410" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <polygon points={LEAF_POINTS} fill="#a0522d" stroke="#6b3410" strokeWidth="1.2" strokeLinejoin="round" />
            <path
                d={`M30 ${BASE_Y} V${stretchY(7)} M30 ${stretchY(32)} L51 ${stretchY(19)} M30 ${stretchY(32)} L9 ${stretchY(19)} M30 ${stretchY(36)} L45 ${stretchY(37)} M30 ${stretchY(36)} L15 ${stretchY(37)}`}
                stroke="#7c3a12"
                strokeWidth="1.1"
                strokeLinecap="round"
                fill="none"
            />
        </>
    );
}

export default function MapleLeaf() {
    const svgRef = useRef<SVGSVGElement>(null);
    const pieceRefs = useRef<(SVGGElement | null)[]>([]);
    const pieces = useRef<PieceMotion[]>([]);
    const phaseRef = useRef<Phase>("intact");
    const fallStart = useRef(0);
    const timeouts = useRef<number[]>([]);
    const [phase, setPhaseState] = useState<Phase>("intact");
    const [placement, setPlacement] = useState<Placement | null>(null);
    const [generation, setGeneration] = useState(0);

    useEffect(() => () => timeouts.current.forEach((timeout) => window.clearTimeout(timeout)), []);

    const setPhase = (next: Phase) => {
        phaseRef.current = next;
        setPhaseState(next);
    };

    const later = (ms: number, callback: () => void) => {
        timeouts.current.push(window.setTimeout(callback, ms));
    };

    const fallApart = () => {
        const corner = svgRef.current?.parentElement;
        if (!corner) return;

        // Same spot and tilt as the corner, but in the fixed layer, so falling pieces can't grow the page
        const rect = corner.getBoundingClientRect();
        const width = corner.offsetWidth;
        const height = (width * VIEWBOX_HEIGHT) / VIEWBOX_WIDTH;
        const rotate = rotationOf(corner);
        setPlacement({
            left: rect.left + rect.width / 2 - width / 2,
            top: rect.top + rect.height / 2 - height / 2,
            width,
            rotate,
        });

        // The pieces live in the leaf's tilted frame, so screen-down is tilted too
        const radians = (rotate * Math.PI) / 180;
        const upX = -Math.sin(radians);
        const upY = -Math.cos(radians);
        pieces.current = PIECES.map(({ direction }) => {
            const out = (direction * Math.PI) / 180;
            const speed = random(0.5, 1.1);
            return {
                x: 0,
                y: 0,
                vx: Math.sin(out) * speed + upX * 0.7,
                vy: -Math.cos(out) * speed + upY * 0.7,
                angle: 0,
                spin: random(-4, 4),
                flutterPhase: random(0, Math.PI * 2),
            };
        });
        fallStart.current = performance.now();
        setPhase("falling");
    };

    useAnimationFrame((dt, now) => {
        if (phaseRef.current !== "falling") return;

        const elapsed = now - fallStart.current;
        if (elapsed > FALL_MS) {
            setPhase("gone");
            setPlacement(null);
            return;
        }

        const radians = ((placement?.rotate ?? 0) * Math.PI) / 180;
        const downX = Math.sin(radians);
        const downY = Math.cos(radians);
        const opacity = String(Math.min(1, (1 - elapsed / FALL_MS) / 0.4));

        pieces.current.forEach((piece, i) => {
            const drag = AIR_DRAG ** dt;
            const flutter = Math.sin(elapsed / 180 + piece.flutterPhase) * FLUTTER;
            piece.vx = (piece.vx + downX * GRAVITY * dt) * drag;
            piece.vy = (piece.vy + downY * GRAVITY * dt) * drag;
            piece.x += (piece.vx + downY * flutter) * dt;
            piece.y += (piece.vy - downX * flutter) * dt;
            piece.angle += piece.spin * dt;

            const el = pieceRefs.current[i];
            if (!el) return;
            const [px, py] = PIECES[i].pivot;
            el.setAttribute("transform", `translate(${piece.x} ${piece.y}) rotate(${piece.angle} ${px} ${py})`);
            el.style.opacity = opacity;
        });
    });

    const handleClick = () => {
        if (phaseRef.current !== "intact") return;

        if (prefersReducedMotion()) {
            setPhase("gone");
        } else {
            setPhase("cracking");
            later(CRACK_MS, fallApart);
        }
        later(RESPAWN_MS, () => {
            setGeneration((g) => g + 1);
            setPhase("intact");
        });
    };

    const hidden = phase === "falling" || phase === "gone";

    return (
        <>
            <svg
                ref={svgRef}
                viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
                className={phase === "intact" ? "decoration-clickable" : `is-${phase}`}
                style={hidden ? { visibility: "hidden" } : undefined}
                onClick={handleClick}>
                <defs>
                    <clipPath id="seasonal-maple-leaf">
                        <polygon points={LEAF_POINTS} />
                    </clipPath>
                </defs>
                <g key={generation} className="maple-leaf__art">
                    <LeafArt />
                    {phase === "cracking" && (
                        <g clipPath="url(#seasonal-maple-leaf)" className="maple-leaf__cracks">
                            {CRACKS.map((crack, i) => (
                                <polyline
                                    key={i}
                                    points={crack.map((point) => point.join(",")).join(" ")}
                                    stroke="#3b1a06"
                                    strokeWidth="1.3"
                                    strokeLinejoin="round"
                                    fill="none"
                                />
                            ))}
                        </g>
                    )}
                </g>
            </svg>
            {placement && (
                <DecorationLayer>
                    <svg
                        viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
                        style={{
                            left: placement.left,
                            top: placement.top,
                            width: placement.width,
                            transform: `rotate(${placement.rotate}deg)`,
                            transformOrigin: "50% 50%",
                        }}>
                        <defs>
                            {PIECES.map((piece, i) => (
                                <clipPath key={i} id={`seasonal-maple-piece-${i}`}>
                                    <polygon points={piece.points} />
                                </clipPath>
                            ))}
                        </defs>
                        {PIECES.map((_, i) => (
                            <g key={i} ref={(el) => void (pieceRefs.current[i] = el)}>
                                <g clipPath={`url(#seasonal-maple-piece-${i})`}>
                                    <LeafArt />
                                </g>
                            </g>
                        ))}
                    </svg>
                </DecorationLayer>
            )}
        </>
    );
}
