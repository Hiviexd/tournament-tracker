import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

// The view box is 1 unit = 1px, with the thread anchored at (ANCHOR_X, 0).

const WIDTH = 24;
const HEIGHT = 64;
const ANCHOR_X = WIDTH / 2;
const REST_Y = 50;
const HEAD_OFFSET = 7; // thread attachment, above the spider's centre

const BOB_AMPLITUDE = 3.5;
const BOB_PERIOD_MS = 3000;
const SPRING = 0.1;
const DAMPING = 0.82;

const LET_GO_DISTANCE = 26; // from the resting spot
const REGRAB_COOLDOWN_MS = 300; // so it doesn't re-grab while swinging back under the cursor
const RESPAWN_DELAY_MS = 3500;
const THREAD_RETRACT_SPEED = 0.08;

const HOLDING_CLASS = "is-holding-spider";

type Phase = "idle" | "stuck" | "squished";

interface Motion {
    phase: Phase;
    x: number; // offset from the resting spot
    y: number;
    vx: number;
    vy: number;
    grabX: number; // spider minus pointer at grab time, so it doesn't jump to the cursor
    grabY: number;
    pointerX: number;
    pointerY: number;
    releasedAt: number;
    thread: number; // 1 = reaches the spider, 0 = fully retracted
}

export default function Spider() {
    const svgRef = useRef<SVGSVGElement>(null);
    const spiderRef = useRef<SVGGElement>(null);
    const threadRef = useRef<SVGLineElement>(null);
    const motion = useRef<Motion>({
        phase: "idle",
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        grabX: 0,
        grabY: 0,
        pointerX: 0,
        pointerY: 0,
        releasedAt: 0,
        thread: 1,
    });
    const [phase, setPhaseState] = useState<Phase>("idle");
    const [generation, setGeneration] = useState(0);
    const respawnTimeout = useRef<number | undefined>(undefined);

    const setPhase = (next: Phase) => {
        motion.current.phase = next;
        setPhaseState(next);
        document.documentElement.classList.toggle(HOLDING_CLASS, next === "stuck");
    };

    const toLocal = (event: { clientX: number; clientY: number }) => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        return { x: event.clientX - rect.left - ANCHOR_X, y: event.clientY - rect.top - REST_Y };
    };

    useEffect(() => {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let frame = 0;
        let last = performance.now();

        const tick = (now: number) => {
            const m = motion.current;
            const dt = Math.min((now - last) / (1000 / 60), 3);
            last = now;

            if (m.phase === "stuck") {
                const x = m.pointerX + m.grabX;
                const y = m.pointerY + m.grabY;
                // Kept so letting go carries the momentum into a swing
                m.vx = (x - m.x) / dt;
                m.vy = (y - m.y) / dt;
                m.x = x;
                m.y = y;
            } else if (m.phase === "idle") {
                const targetY = reducedMotion ? 0 : Math.sin((now / BOB_PERIOD_MS) * Math.PI * 2) * BOB_AMPLITUDE;
                const damping = DAMPING ** dt;
                m.vx = (m.vx + -m.x * SPRING * dt) * damping;
                m.vy = (m.vy + (targetY - m.y) * SPRING * dt) * damping;
                m.x += m.vx * dt;
                m.y += m.vy * dt;
            } else {
                m.thread = Math.max(0, m.thread - THREAD_RETRACT_SPEED * dt);
            }

            const spiderX = ANCHOR_X + m.x;
            const spiderY = REST_Y + m.y;
            // Point the head back along the thread
            const dx = spiderX - ANCHOR_X;
            const dy = spiderY;
            const length = Math.hypot(dx, dy) || 1;
            const angle = (-Math.atan2(dx, dy) * 180) / Math.PI;
            const headX = spiderX - (dx / length) * HEAD_OFFSET;
            const headY = spiderY - (dy / length) * HEAD_OFFSET;

            spiderRef.current?.setAttribute("transform", `translate(${spiderX} ${spiderY}) rotate(${angle})`);
            threadRef.current?.setAttribute("x2", String(ANCHOR_X + (headX - ANCHOR_X) * m.thread));
            threadRef.current?.setAttribute("y2", String(Math.max(0, headY) * m.thread));

            frame = requestAnimationFrame(tick);
        };

        const handlePointerMove = (event: PointerEvent) => {
            const m = motion.current;
            if (m.phase !== "stuck") return;

            const pointer = toLocal(event);
            m.pointerX = pointer.x;
            m.pointerY = pointer.y;

            if (Math.hypot(pointer.x + m.grabX, pointer.y + m.grabY) > LET_GO_DISTANCE) {
                m.releasedAt = performance.now();
                setPhase("idle");
            }
        };

        frame = requestAnimationFrame(tick);
        window.addEventListener("pointermove", handlePointerMove);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("pointermove", handlePointerMove);
            window.clearTimeout(respawnTimeout.current);
            document.documentElement.classList.remove(HOLDING_CLASS);
        };
    }, []);

    const handlePointerEnter = (event: ReactPointerEvent) => {
        const m = motion.current;
        if (m.phase !== "idle" || performance.now() - m.releasedAt < REGRAB_COOLDOWN_MS) return;

        const pointer = toLocal(event);
        m.pointerX = pointer.x;
        m.pointerY = pointer.y;
        m.grabX = m.x - pointer.x;
        m.grabY = m.y - pointer.y;
        setPhase("stuck");
    };

    const handleClick = () => {
        if (motion.current.phase === "squished") return;
        setPhase("squished");

        respawnTimeout.current = window.setTimeout(() => {
            const m = motion.current;
            m.x = 0;
            m.y = HEAD_OFFSET - REST_Y;
            m.vx = 0;
            m.vy = 0;
            m.thread = 1;
            setGeneration((g) => g + 1);
            setPhase("idle");
        }, RESPAWN_DELAY_MS);
    };

    const squished = phase === "squished";

    return (
        <svg ref={svgRef} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={squished ? "is-squished" : undefined}>
            <defs>
                <linearGradient
                    id="seasonal-spider-thread"
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="22">
                    <stop offset="0" stopColor="#e7e5e4" stopOpacity="0" />
                    <stop offset="1" stopColor="#e7e5e4" stopOpacity="0.7" />
                </linearGradient>
            </defs>

            <line
                ref={threadRef}
                x1={ANCHOR_X}
                y1="0"
                x2={ANCHOR_X}
                y2={REST_Y - HEAD_OFFSET}
                stroke="url(#seasonal-spider-thread)"
                strokeWidth="0.8"
            />

            <g ref={spiderRef} transform={`translate(${ANCHOR_X} ${REST_Y})`}>
                {squished && (
                    <g className="spider__splat" fill="#3f6212">
                        <ellipse cx="0" cy="2" rx="9" ry="3" />
                        <circle cx="-10" cy="-1" r="1.4" />
                        <circle cx="11" cy="0" r="1.1" />
                        <circle cx="7" cy="5" r="0.9" />
                    </g>
                )}

                <g key={generation} className="spider__body">
                    {/* Original 30x80 drawing, scaled and centred on its body */}
                    <g transform="scale(0.8) translate(-15 -60)">
                        <g stroke="#1c1917" strokeWidth="1.5" strokeLinecap="round" fill="none">
                            <path d="M13 56 Q6 50 3 54 M13 58 Q5 56 2 60 M13 61 Q5 63 3 68 M13 63 Q7 68 6 74" />
                            <path d="M17 56 Q24 50 27 54 M17 58 Q25 56 28 60 M17 61 Q25 63 27 68 M17 63 Q23 68 24 74" />
                        </g>
                        <ellipse cx="15" cy="64" rx="6" ry="7" fill="#1c1917" />
                        <circle cx="15" cy="55" r="4" fill="#292524" />
                        <circle cx="13.5" cy="54.5" r="1" fill="#f87171" />
                        <circle cx="16.5" cy="54.5" r="1" fill="#f87171" />
                    </g>
                </g>

                <circle
                    className="spider__hit"
                    r="11"
                    fill="transparent"
                    onPointerEnter={handlePointerEnter}
                    onClick={handleClick}
                />
            </g>
        </svg>
    );
}
