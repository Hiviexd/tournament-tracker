import { useEffect, useLayoutEffect, useRef } from "react";

// Shared pieces for the interactive decorations. Speeds and springs are per 60fps frame.

const FRAME_MS = 1000 / 60;

/** Always holds the latest value, so long-lived listeners can call fresh callbacks without re-subscribing. */
function useLatest<T>(value: T) {
    const ref = useRef(value);
    useLayoutEffect(() => {
        ref.current = value;
    });
    return ref;
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Runs `onFrame` every animation frame while mounted. `dt` is in 60fps frames, capped after tab switches. */
export function useAnimationFrame(onFrame: (dt: number, now: number) => void) {
    const onFrameRef = useLatest(onFrame);

    useEffect(() => {
        let frame = 0;
        let last = performance.now();
        const loop = (now: number) => {
            onFrameRef.current(Math.min((now - last) / FRAME_MS, 3), now);
            last = now;
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [onFrameRef]);
}

/** Page-wide pointer listeners, so a drag keeps working once the pointer leaves the decoration. */
export function useWindowPointer(handlers: {
    onMove?: (event: PointerEvent) => void;
    onUp?: (event: PointerEvent) => void;
}) {
    const handlersRef = useLatest(handlers);

    useEffect(() => {
        const move = (event: PointerEvent) => handlersRef.current.onMove?.(event);
        const up = (event: PointerEvent) => handlersRef.current.onUp?.(event);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
        return () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
        };
    }, [handlersRef]);
}

export type PageCursor = "grab" | "grabbing" | "none";

/**
 * Forces a cursor on the whole page while a decoration is held: it can trail the pointer off its own hit area,
 * which would otherwise flicker the cursor. Pass null to release.
 */
export function setPageCursor(cursor: PageCursor | null) {
    if (cursor) document.documentElement.dataset.decorationCursor = cursor;
    else delete document.documentElement.dataset.decorationCursor;
}

/** Releases the page cursor on unmount, in case the decoration goes away mid-drag. */
export function useReleasePageCursor() {
    useEffect(() => () => setPageCursor(null), []);
}

export interface Spring {
    value: number;
    velocity: number;
}

/** Advances a damped spring towards `target`. */
export function stepSpring(spring: Spring, target: number, stiffness: number, damping: number, dt: number) {
    spring.velocity = (spring.velocity + (target - spring.value) * stiffness * dt) * damping ** dt;
    spring.value += spring.velocity * dt;
}

/** Rotation of an element's CSS transform, in degrees. */
export function rotationOf(element: Element) {
    const transform = getComputedStyle(element).transform;
    if (!transform || transform === "none") return 0;
    const [a, b] = transform.slice(transform.indexOf("(") + 1).split(",").map(Number);
    return (Math.atan2(b, a) * 180) / Math.PI;
}
