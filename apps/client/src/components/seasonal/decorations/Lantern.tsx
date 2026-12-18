import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import DecorationLayer from "./DecorationLayer";
import {
    clamp,
    prefersReducedMotion,
    setPageCursor,
    useAnimationFrame,
    useReleasePageCursor,
    useWindowPointer,
} from "./motion";

// Distances are CSS px from the hook (the top centre of the lantern's box); speeds are per 60fps frame.

const SWAY_DEGREES = 6;
const SWAY_PERIOD_MS = 8000;
const ANGLE_SPRING = 0.015;
const ANGLE_DAMPING = 0.97;
const DROP_SPRING = 0.08;
const DROP_DAMPING = 0.8;

const RIP_DISTANCE = 40; // measured past the distance it was grabbed at
const STRETCH = 0.4; // px the string gives per px of pull, up to the rip
const STRETCH_FOLLOW = 0.5;
const STRING_WIDTH = 1.5;
const MIN_STRING_WIDTH = 0.8; // just before it snaps
const CARRY_FOLLOW = 0.35;
const CARRY_TILT = 3; // degrees per px/frame of sideways movement
const MAX_CARRY_TILT = 45;
const GRAVITY = 0.45;
const AIR_SPIN_DAMPING = 0.995;
const THROW_SPIN = 0.4; // degrees/frame per px/frame of sideways throw speed
const MAX_THROW_SPIN = 12;
const MAX_THROW_SPEED = 45;
const STALE_POINTER_MS = 80; // a pointer that stopped this long before release throws nothing

const OFFSCREEN_MARGIN = 40;
const OFFSCREEN_RESPAWN_MS = 1500;
const MAX_FLIGHT_MS = 8000;
const RESPAWN_DROP = 50;

const VIEWBOX_WIDTH = 50;
const VIEWBOX_HEIGHT = 92;
const BODY_CENTER_Y = 42;
const STRING_X = VIEWBOX_WIDTH / 2;
const STRING_BOTTOM = 15; // where the string meets the cap, in view box units

const ACTIVE_CLASS = "is-active";

type Phase = "hanging" | "held" | "carried" | "flying";

interface Motion {
    phase: Phase;
    angle: number; // degrees, 0 = hanging straight down
    angVel: number;
    x: number; // hook offset, once ripped off or while dropping back in
    y: number;
    vx: number;
    vy: number;
    pointerX: number;
    pointerY: number;
    pointerVx: number;
    pointerVy: number;
    lastMoveAt: number;
    pointerAngle: number;
    grabDistance: number;
    flightStart: number;
    offscreenSince: number | null;
}

const angleTowards = (x: number, y: number) => (-Math.atan2(x, y) * 180) / Math.PI;

/** Wraps an angle into [-180, 180). */
const wrapDegrees = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

export default function Lantern() {
    const svgRef = useRef<SVGSVGElement>(null);
    const stringRef = useRef<SVGLineElement>(null);
    const cornerRef = useRef<HTMLElement | null>(null);
    const motion = useRef<Motion>({
        phase: "hanging",
        angle: 0,
        angVel: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        pointerX: 0,
        pointerY: 0,
        pointerVx: 0,
        pointerVy: 0,
        lastMoveAt: 0,
        pointerAngle: 0,
        grabDistance: 0,
        flightStart: 0,
        offscreenSince: null,
    });
    const [generation, setGeneration] = useState(0);
    const reducedMotion = useRef(prefersReducedMotion());
    // Once ripped off it moves to the decoration layer, so flying offscreen can't grow the page's scroll area
    const [detached, setDetached] = useState(false);

    const setPhase = (next: Phase) => {
        motion.current.phase = next;
        setPageCursor(next === "held" || next === "carried" ? "grabbing" : null);
        cornerRef.current?.classList.toggle(ACTIVE_CLASS, next !== "hanging");
    };

    // Measured on the corner, which stays put. Its width is fixed in CSS; its height collapses while detached.
    const getHook = () => {
        const rect = cornerRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0, width: 0, bodyCenter: 0 };
        return {
            x: rect.left + rect.width / 2,
            y: rect.top,
            width: rect.width,
            bodyCenter: (rect.width * BODY_CENTER_Y) / VIEWBOX_WIDTH,
        };
    };

    const paint = () => {
        const svg = svgRef.current;
        if (!svg) return;

        const m = motion.current;
        svg.style.transform = `translate(${m.x}px, ${m.y}px) rotate(${m.angle}deg)`;
        paintString();
        if (svg.parentElement !== cornerRef.current) {
            const hook = getHook();
            svg.style.left = `${hook.x - hook.width / 2}px`;
            svg.style.top = `${hook.y}px`;
            svg.style.width = `${hook.width}px`;
        }
    };

    // Until ripped off, the string's top stays on the hook, like the spider's thread, so pulling on the
    // lantern or dropping it back in stretches the string instead of carrying it along
    const paintString = () => {
        const line = stringRef.current;
        if (!line) return;

        const m = motion.current;
        let topX = STRING_X;
        let topY = 0;
        const { width } = getHook();
        let stretch = 0;
        if ((m.phase === "hanging" || m.phase === "held") && width > 0) {
            // The hook in the lantern's own coordinates: undo its translate, then its rotation
            const scale = VIEWBOX_WIDTH / width;
            const radians = (m.angle * Math.PI) / 180;
            const cos = Math.cos(radians);
            const sin = Math.sin(radians);
            topX = STRING_X + (-m.x * cos - m.y * sin) * scale;
            topY = (m.x * sin - m.y * cos) * scale;
            stretch = Math.hypot(topX - STRING_X, topY) / scale; // px past its resting length
            // Hook below the cap: the lantern is still falling past it, so there's no string to show yet
            if (topY > STRING_BOTTOM) {
                topX = STRING_X;
                topY = STRING_BOTTOM;
            }
        }
        line.setAttribute("x1", String(topX));
        line.setAttribute("y1", String(topY));
        const thinning = clamp(stretch / (RIP_DISTANCE * STRETCH), 0, 1);
        line.setAttribute("stroke-width", String(STRING_WIDTH - (STRING_WIDTH - MIN_STRING_WIDTH) * thinning));
    };

    useLayoutEffect(() => {
        cornerRef.current = svgRef.current?.parentElement ?? null;
    }, []);

    // The SVG remounts when it moves layers; place it before the browser paints it
    useLayoutEffect(paint, [detached]);

    useReleasePageCursor();

    const respawn = () => {
        const m = motion.current;
        m.angle = 0;
        m.angVel = 0;
        m.x = 0;
        m.y = -RESPAWN_DROP;
        m.vx = 0;
        m.vy = 0;
        m.offscreenSince = null;
        setGeneration((g) => g + 1);
        setDetached(false);
        setPhase("hanging");
    };

    useAnimationFrame((dt, now) => {
        const m = motion.current;

        if (m.phase === "hanging") {
            const target = reducedMotion.current ? 0 : Math.sin((now / SWAY_PERIOD_MS) * Math.PI * 2) * SWAY_DEGREES;
            m.angVel = (m.angVel + (target - m.angle) * ANGLE_SPRING * dt) * ANGLE_DAMPING ** dt;
            m.angle += m.angVel * dt;

            const dropDamping = DROP_DAMPING ** dt;
            m.vx = (m.vx - m.x * DROP_SPRING * dt) * dropDamping;
            m.vy = (m.vy - m.y * DROP_SPRING * dt) * dropDamping;
            m.x += m.vx * dt;
            m.y += m.vy * dt;
        } else if (m.phase === "held") {
            // The string gives a little under the pull, along the direction the lantern hangs
            const pull = Math.max(0, Math.hypot(m.pointerX, m.pointerY) - m.grabDistance);
            const stretch = pull * STRETCH;
            const radians = (m.angle * Math.PI) / 180;
            const follow = 1 - (1 - STRETCH_FOLLOW) ** dt;
            m.x += (-Math.sin(radians) * stretch - m.x) * follow;
            m.y += (Math.cos(radians) * stretch - m.y) * follow;
        } else if (m.phase === "carried") {
            const stale = now - m.lastMoveAt > STALE_POINTER_MS;
            const tilt = stale ? 0 : -m.pointerVx * CARRY_TILT;
            const target = clamp(tilt, -MAX_CARRY_TILT, MAX_CARRY_TILT);
            m.angVel = (m.angVel + (target - m.angle) * ANGLE_SPRING * 4 * dt) * ANGLE_DAMPING ** dt;
            m.angle += m.angVel * dt;

            // Place the hook so the rotated body centre sits under the pointer
            const { bodyCenter } = getHook();
            const radians = (m.angle * Math.PI) / 180;
            const targetX = m.pointerX + bodyCenter * Math.sin(radians);
            const targetY = m.pointerY - bodyCenter * Math.cos(radians);
            const follow = 1 - (1 - CARRY_FOLLOW) ** dt;
            m.x += (targetX - m.x) * follow;
            m.y += (targetY - m.y) * follow;
        } else if (m.phase === "flying") {
            m.vy += GRAVITY * dt;
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            m.angVel *= AIR_SPIN_DAMPING ** dt;
            m.angle += m.angVel * dt;

            const hook = getHook();
            const centerX = hook.x + m.x;
            const centerY = hook.y + m.y + hook.bodyCenter;
            const offscreen =
                centerX < -OFFSCREEN_MARGIN ||
                centerX > window.innerWidth + OFFSCREEN_MARGIN ||
                centerY < -OFFSCREEN_MARGIN ||
                centerY > window.innerHeight + OFFSCREEN_MARGIN;
            m.offscreenSince = offscreen ? (m.offscreenSince ?? now) : null;

            const goneLongEnough = m.offscreenSince !== null && now - m.offscreenSince > OFFSCREEN_RESPAWN_MS;
            if (goneLongEnough || now - m.flightStart > MAX_FLIGHT_MS) respawn();
        }

        paint();
    });

    const handlePointerMove = (event: PointerEvent) => {
        const m = motion.current;
        if (m.phase !== "held" && m.phase !== "carried") return;

        const hook = getHook();
        const x = event.clientX - hook.x;
        const y = event.clientY - hook.y;
        const now = performance.now();
        const frames = Math.max((now - m.lastMoveAt) / (1000 / 60), 0.5);
        m.pointerVx = m.pointerVx * 0.5 + ((x - m.pointerX) / frames) * 0.5;
        m.pointerVy = m.pointerVy * 0.5 + ((y - m.pointerY) / frames) * 0.5;
        m.pointerX = x;
        m.pointerY = y;
        m.lastMoveAt = now;

        if (m.phase === "held") {
            // Accumulate wrapped deltas so it can be swung all the way round
            const pointerAngle = angleTowards(x, y);
            const previous = m.angle;
            m.angle += wrapDegrees(pointerAngle - m.pointerAngle);
            m.angVel = (m.angle - previous) / frames;
            m.pointerAngle = pointerAngle;

            if (Math.hypot(x, y) - m.grabDistance > RIP_DISTANCE) {
                m.angle = wrapDegrees(m.angle);
                setDetached(true);
                setPhase("carried");
            }
        }
    };

    const handlePointerUp = () => {
        const m = motion.current;
        if (m.phase === "held") {
            m.angle = wrapDegrees(m.angle); // swing back the short way instead of unwinding every turn
            setPhase("hanging");
        } else if (m.phase === "carried") {
            const stale = performance.now() - m.lastMoveAt > STALE_POINTER_MS;
            const speed = Math.hypot(m.pointerVx, m.pointerVy);
            const scale = stale ? 0 : Math.min(1, MAX_THROW_SPEED / (speed || 1));
            m.vx = m.pointerVx * scale;
            m.vy = m.pointerVy * scale;
            m.angVel = clamp(m.angVel + m.vx * THROW_SPIN, -MAX_THROW_SPIN, MAX_THROW_SPIN);
            m.flightStart = performance.now();
            m.offscreenSince = null;
            setPhase("flying");
        }
    };

    useWindowPointer({ onMove: handlePointerMove, onUp: handlePointerUp });

    const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
        const m = motion.current;
        if (event.button !== 0 || m.phase !== "hanging") return;
        event.preventDefault();

        const hook = getHook();
        const x = event.clientX - hook.x;
        const y = event.clientY - hook.y;
        m.pointerX = x;
        m.pointerY = y;
        m.pointerVx = 0;
        m.pointerVy = 0;
        m.lastMoveAt = performance.now();
        m.pointerAngle = angleTowards(x, y);
        m.grabDistance = Math.hypot(x, y);
        m.angVel = 0;
        setPhase("held");
    };

    const lantern = (
        <svg ref={svgRef} viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`} onPointerDown={handlePointerDown}>
            <line
                ref={stringRef}
                x1={STRING_X}
                y1="0"
                x2={STRING_X}
                y2={STRING_BOTTOM}
                stroke="#b45309"
                strokeWidth={STRING_WIDTH}
                strokeLinecap="round"
            />
            <g key={generation} className="lantern__body">
                <rect x="15" y="14" width="20" height="6" rx="2" fill="#f59e0b" />
                <ellipse cx="25" cy={BODY_CENTER_Y} rx="21" ry="23" fill="#dc2626" />
                <ellipse cx="25" cy={BODY_CENTER_Y} rx="12" ry="23" fill="none" stroke="#991b1b" strokeWidth="1.4" />
                <line x1="25" y1="19" x2="25" y2="65" stroke="#991b1b" strokeWidth="1.4" />
                <ellipse cx="17" cy="33" rx="3" ry="7" fill="#f87171" opacity="0.7" />
                <rect x="15" y="63" width="20" height="6" rx="2" fill="#f59e0b" />
                <path d="M20 69 V88 M23.5 69 V91 M26.5 69 V91 M30 69 V88" stroke="#f59e0b" strokeWidth="1.6" />
            </g>
        </svg>
    );

    return detached ? <DecorationLayer>{lantern}</DecorationLayer> : lantern;
}
