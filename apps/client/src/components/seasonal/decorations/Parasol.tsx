import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { stepSpring, useAnimationFrame, type Spring } from "./motion";
import { burst } from "./particles";

type Point = [x: number, y: number];

const TOP: Point = [32, 5]; // the finial: the canopy's ribs pivot around it
const BASE: Point = [32, 50]; // where the pole meets the sand: everything tilts around it
const SWAY_DEGREES = 3;
const SWAY_SPEED = 0.06; // radians per frame
const GUST_TILT = 14; // degrees
const INSIDE_OUT_MS = 1400;

// Ribs run from the finial to the rim, swinging from drooping to blown upwards
const RIB_LENGTH = 33.4;
const OPEN_RIB_ANGLE = 39; // degrees below horizontal
const INSIDE_OUT_RIB_ANGLE = -55;
const OPEN_BULGE = 11; // the dome's fabric bows out past the straight rib
const INSIDE_OUT_BULGE = -6; // and caves the other way once blown inside out
const SCALLOP_DIP = 4.5;
const FLUTTER = 1.6; // fabric shaking in the wind while inside out

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const fmt = ([x, y]: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * The canopy's outline and its two red panels, `t` of the way from open (0) to inside out (1).
 * The other two panels are the cream showing through.
 */
function canopyAt(t: number, flutter = 0) {
    const angle = (lerp(OPEN_RIB_ANGLE, INSIDE_OUT_RIB_ANGLE, t) * Math.PI) / 180;
    const bulge = lerp(OPEN_BULGE, INSIDE_OUT_BULGE, t) + flutter;
    const reach = Math.cos(angle) * RIB_LENGTH;
    const drop = Math.sin(angle) * RIB_LENGTH;

    const left: Point = [TOP[0] - reach, TOP[1] + drop];
    const right: Point = [TOP[0] + reach, TOP[1] + drop];
    // Pushed off the middle of each rib, square to it, so the bulge turns with the rib
    const ribMiddle = (rimX: number): Point => [(TOP[0] + rimX) / 2, TOP[1] + drop / 2];
    const leftBow: Point = [ribMiddle(left[0])[0] - Math.sin(angle) * bulge, ribMiddle(left[0])[1] - Math.cos(angle) * bulge];
    const rightBow: Point = [ribMiddle(right[0])[0] + Math.sin(angle) * bulge, ribMiddle(right[0])[1] - Math.cos(angle) * bulge];

    // Fabric sags between the rib tips, less once the rim is up in the air
    const dip = SCALLOP_DIP * lerp(1, 0.6, t);
    const rim = [0, 1, 2, 3, 4].map((i): Point => [lerp(left[0], right[0], i / 4), left[1]]);
    const scallop = (from: number, to: number) => {
        const [x, y] = rim[to];
        return `Q ${((rim[from][0] + x) / 2).toFixed(2)} ${(y + dip).toFixed(2)} ${fmt([x, y])}`;
    };

    return {
        outline: `M ${fmt(left)} Q ${fmt(leftBow)} ${fmt(TOP)} Q ${fmt(rightBow)} ${fmt(right)} ${scallop(4, 3)} ${scallop(3, 2)} ${scallop(2, 1)} ${scallop(1, 0)} Z`,
        outerPanel: `M ${fmt(TOP)} Q ${fmt(leftBow)} ${fmt(left)} ${scallop(0, 1)} Z`,
        innerPanel: `M ${fmt(TOP)} L ${fmt(rim[2])} ${scallop(2, 3)} Z`,
    };
}

const OPEN = canopyAt(0);

export default function Parasol() {
    const tiltRef = useRef<SVGGElement>(null);
    const outlineRef = useRef<SVGPathElement>(null);
    const fabricRef = useRef<SVGPathElement>(null);
    const outerPanelRef = useRef<SVGPathElement>(null);
    const innerPanelRef = useRef<SVGPathElement>(null);
    const hovered = useRef(false);
    const breeze = useRef<Spring>({ value: 0, velocity: 0 });
    const breezePhase = useRef(0);
    const tilt = useRef<Spring>({ value: 0, velocity: 0 });
    const tiltTarget = useRef(0);
    const flip = useRef<Spring>({ value: 0, velocity: 0 }); // 0 = open, 1 = inside out
    const flipTarget = useRef(0);
    const restoreTimeout = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(restoreTimeout.current), []);

    useAnimationFrame((dt, now) => {
        stepSpring(breeze.current, hovered.current ? 1 : 0, 0.04, 0.8, dt);
        breezePhase.current += SWAY_SPEED * dt;
        stepSpring(tilt.current, tiltTarget.current, 0.08, 0.82, dt);
        stepSpring(flip.current, flipTarget.current, 0.1, 0.8, dt);

        const sway = Math.max(0, breeze.current.value) * SWAY_DEGREES * Math.sin(breezePhase.current);
        tiltRef.current?.setAttribute("transform", `rotate(${tilt.current.value + sway} ${BASE[0]} ${BASE[1]})`);

        const t = flip.current.value;
        if (Math.abs(t) < 0.001 && Math.abs(flip.current.velocity) < 0.001) return;
        const canopy = canopyAt(t, Math.sin(now / 70) * FLUTTER * Math.max(0, t));
        outlineRef.current?.setAttribute("d", canopy.outline);
        fabricRef.current?.setAttribute("d", canopy.outline);
        outerPanelRef.current?.setAttribute("d", canopy.outerPanel);
        innerPanelRef.current?.setAttribute("d", canopy.innerPanel);
    });

    const handleClick = (event: ReactMouseEvent<SVGSVGElement>) => {
        if (flipTarget.current !== 0) return;

        // The gust blows away from the side that was clicked
        const rect = event.currentTarget.getBoundingClientRect();
        const fromLeft = event.clientX < rect.left + rect.width / 2;

        flipTarget.current = 1;
        tiltTarget.current = GUST_TILT * (fromLeft ? 1 : -1);
        burst({
            x: fromLeft ? rect.left - 10 : rect.right + 10,
            y: rect.top + rect.height * 0.3,
            count: 6,
            direction: fromLeft ? 90 : 270,
            spread: 12,
            speed: [4, 6],
            drag: 0.96,
            life: [400, 650],
            size: [12, 20],
            colors: ["rgba(255, 255, 255, 0.75)"],
            kind: "streak",
            wobble: 3,
        });

        restoreTimeout.current = window.setTimeout(() => {
            flipTarget.current = 0;
            tiltTarget.current = 0;
            flip.current.velocity -= 0.08; // pops back with a bounce
        }, INSIDE_OUT_MS);
    };

    return (
        <svg
            viewBox="0 0 64 52"
            className="decoration-clickable"
            onPointerEnter={() => (hovered.current = true)}
            onPointerLeave={() => (hovered.current = false)}
            onClick={handleClick}>
            {/* Hit area is the parasol itself, so it follows the tilt and flip; the pole gets a wider, invisible grip */}
            <g ref={tiltRef}>
                <line
                    x1={TOP[0]}
                    y1={TOP[1]}
                    x2={BASE[0]}
                    y2={BASE[1]}
                    stroke="transparent"
                    strokeWidth="9"
                    strokeLinecap="round"
                />
                <line x1={TOP[0]} y1={TOP[1]} x2={BASE[0]} y2={BASE[1]} stroke="#78716c" strokeWidth="2.2" strokeLinecap="round" />
                <path ref={fabricRef} d={OPEN.outline} fill="#fff7ed" />
                <path ref={outerPanelRef} d={OPEN.outerPanel} fill="#ef4444" />
                <path ref={innerPanelRef} d={OPEN.innerPanel} fill="#ef4444" />
                <path
                    ref={outlineRef}
                    d={OPEN.outline}
                    fill="none"
                    stroke="#b91c1c"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                />
                <circle cx={TOP[0]} cy={TOP[1] - 0.5} r="2" fill="#facc15" stroke="#b45309" strokeWidth="0.8" />
            </g>
        </svg>
    );
}
