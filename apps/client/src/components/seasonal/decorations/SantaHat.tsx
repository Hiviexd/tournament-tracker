import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import DecorationLayer from "./DecorationLayer";
import {
    clamp,
    setPageCursor,
    stepSpring,
    useAnimationFrame,
    useReleasePageCursor,
    useWindowPointer,
    type Spring,
} from "./motion";
import { burst } from "./particles";

// Positions are viewport px of the hat's centre; speeds are per 60fps frame.

const FOLLOW = 0.4;
const CARRY_TILT = 2; // degrees per px/frame of sideways movement
const MAX_CARRY_TILT = 35;
const GRAVITY = 0.45;
const AIR_SPIN_DAMPING = 0.995;
const THROW_SPIN = 0.5; // degrees/frame per px/frame of sideways throw speed
const MAX_THROW_SPIN = 14;
const MAX_THROW_SPEED = 45;
const STALE_POINTER_MS = 80; // a pointer that stopped this long before release throws nothing

const OFFSCREEN_MARGIN = 40;
const OFFSCREEN_RESPAWN_MS = 1500;
const MAX_FLIGHT_MS = 8000;

type Phase = "resting" | "carried" | "flying";

interface Pose {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: Spring;
}

/** Rotation of an element's CSS transform, in degrees. */
function rotationOf(element: Element) {
    const transform = getComputedStyle(element).transform;
    if (!transform || transform === "none") return 0;
    const [a, b] = transform.slice(transform.indexOf("(") + 1).split(",").map(Number);
    return (Math.atan2(b, a) * 180) / Math.PI;
}

export default function SantaHat() {
    const restingRef = useRef<HTMLImageElement>(null);
    const thrownRef = useRef<HTMLImageElement>(null);
    const phase = useRef<Phase>("resting");
    const wobble = useRef<Spring>({ value: 0, velocity: 0 });
    const pose = useRef<Pose>({ x: 0, y: 0, vx: 0, vy: 0, angle: { value: 0, velocity: 0 } });
    const pointer = useRef({ x: 0, y: 0, vx: 0, vy: 0, lastMoveAt: 0 });
    const size = useRef({ width: 0, height: 0 });
    const flight = useRef<{ start: number; offscreenSince: number | null }>({ start: 0, offscreenSince: null });
    const [away, setAway] = useState(false);
    const [thrownWidth, setThrownWidth] = useState(0);
    const [generation, setGeneration] = useState(0);

    useReleasePageCursor();

    const setPhase = (next: Phase) => {
        phase.current = next;
        setAway(next !== "resting");
        setPageCursor(next === "carried" ? "grabbing" : null);
    };

    /** Centre and angle of the hat in its corner. */
    const getHome = () => {
        const corner = restingRef.current?.parentElement;
        const rect = corner?.getBoundingClientRect();
        if (!corner || !rect) return null;
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, angle: rotationOf(corner) };
    };

    const paintThrown = () => {
        const p = pose.current;
        const { width, height } = size.current;
        if (thrownRef.current) {
            thrownRef.current.style.transform = `translate(${p.x - width / 2}px, ${p.y - height / 2}px) rotate(${p.angle.value}deg)`;
        }
    };

    // Place the thrown hat before the browser first paints it
    useLayoutEffect(paintThrown, [away]);

    const respawn = () => {
        setGeneration((g) => g + 1);
        setPhase("resting");
        const home = getHome();
        if (!home) return;
        burst({
            x: home.x,
            y: home.y - size.current.height / 3,
            count: 14,
            speed: [0.5, 2],
            gravity: 0.03,
            drag: 0.97,
            life: [900, 1500],
            size: [3, 6],
            colors: ["#ffffff", "#e0f2fe"],
            kind: "circle",
            wobble: 4,
        });
    };

    useAnimationFrame((dt, now) => {
        const p = pose.current;

        if (phase.current === "resting") {
            stepSpring(wobble.current, 0, 0.06, 0.92, dt);
            if (restingRef.current) restingRef.current.style.transform = `rotate(${wobble.current.value}deg)`;
            return;
        }

        if (phase.current === "carried") {
            const stale = now - pointer.current.lastMoveAt > STALE_POINTER_MS;
            const tilt = stale ? 0 : clamp(-pointer.current.vx * CARRY_TILT, -MAX_CARRY_TILT, MAX_CARRY_TILT);
            stepSpring(p.angle, (getHome()?.angle ?? 0) + tilt, 0.08, 0.85, dt);

            const follow = 1 - (1 - FOLLOW) ** dt;
            p.x += (pointer.current.x - p.x) * follow;
            p.y += (pointer.current.y - p.y) * follow;
        } else {
            p.vy += GRAVITY * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle.velocity *= AIR_SPIN_DAMPING ** dt;
            p.angle.value += p.angle.velocity * dt;

            const offscreen =
                p.x < -OFFSCREEN_MARGIN ||
                p.x > window.innerWidth + OFFSCREEN_MARGIN ||
                p.y < -OFFSCREEN_MARGIN ||
                p.y > window.innerHeight + OFFSCREEN_MARGIN;
            flight.current.offscreenSince = offscreen ? (flight.current.offscreenSince ?? now) : null;

            const since = flight.current.offscreenSince;
            if ((since !== null && now - since > OFFSCREEN_RESPAWN_MS) || now - flight.current.start > MAX_FLIGHT_MS) {
                respawn();
                return;
            }
        }

        paintThrown();
    });

    useWindowPointer({
        onMove: (event) => {
            if (phase.current !== "carried") return;
            const now = performance.now();
            const frames = Math.max((now - pointer.current.lastMoveAt) / (1000 / 60), 0.5);
            const ptr = pointer.current;
            ptr.vx = ptr.vx * 0.5 + ((event.clientX - ptr.x) / frames) * 0.5;
            ptr.vy = ptr.vy * 0.5 + ((event.clientY - ptr.y) / frames) * 0.5;
            ptr.x = event.clientX;
            ptr.y = event.clientY;
            ptr.lastMoveAt = now;
        },
        onUp: () => {
            if (phase.current !== "carried") return;
            const ptr = pointer.current;
            const stale = performance.now() - ptr.lastMoveAt > STALE_POINTER_MS;
            const speed = Math.hypot(ptr.vx, ptr.vy);
            const scale = stale ? 0 : Math.min(1, MAX_THROW_SPEED / (speed || 1));
            const p = pose.current;
            p.vx = ptr.vx * scale;
            p.vy = ptr.vy * scale;
            p.angle.velocity = clamp(p.angle.velocity + p.vx * THROW_SPIN, -MAX_THROW_SPIN, MAX_THROW_SPIN);
            flight.current = { start: performance.now(), offscreenSince: null };
            setPhase("flying");
        },
    });

    const handlePointerEnter = () => {
        wobble.current.velocity += 2.5;
    };

    const handlePointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
        const img = restingRef.current;
        const home = getHome();
        if (event.button !== 0 || phase.current !== "resting" || !img || !home) return;
        event.preventDefault();

        size.current = { width: img.offsetWidth, height: img.offsetHeight };
        setThrownWidth(img.offsetWidth);
        pointer.current = { x: event.clientX, y: event.clientY, vx: 0, vy: 0, lastMoveAt: performance.now() };
        pose.current = {
            x: home.x,
            y: home.y,
            vx: 0,
            vy: 0,
            angle: { value: home.angle + wobble.current.value, velocity: 0 },
        };
        wobble.current = { value: 0, velocity: 0 };
        setPhase("carried");
    };

    return (
        <>
            {/* Stays in the corner while away, hidden, to keep the corner's size for finding home */}
            <img
                key={generation}
                ref={restingRef}
                src="/assets/santa-hat.webp"
                alt=""
                draggable={false}
                className="decoration-grabbable santa-hat__resting"
                style={away ? { visibility: "hidden", transform: "none" } : undefined}
                onPointerEnter={handlePointerEnter}
                onPointerDown={handlePointerDown}
            />
            {away && (
                <DecorationLayer>
                    <img
                        ref={thrownRef}
                        src="/assets/santa-hat.webp"
                        alt=""
                        draggable={false}
                        style={{ width: thrownWidth }}
                    />
                </DecorationLayer>
            )}
        </>
    );
}
