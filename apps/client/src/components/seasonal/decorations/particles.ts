import { prefersReducedMotion } from "./motion";

// Short-lived particle bursts (confetti, smoke, hearts...). Imperative DOM in one shared fixed layer, so bursts
// cost no React renders and can't grow the page's scroll area. Positions are viewport px, speeds per 60fps frame.

export type ParticleKind = "rect" | "streak" | "circle" | "heart" | "star" | "petal";

export interface BurstOptions {
    x: number;
    y: number;
    count: number;
    direction?: number; // degrees, 0 = up, clockwise
    spread?: number; // degrees either side of `direction`
    speed: [number, number];
    gravity?: number; // negative floats upwards
    drag?: number;
    life: [number, number]; // ms
    size: [number, number];
    colors: string[];
    kind: ParticleKind;
    spin?: number; // max degrees/frame
    wobble?: number; // px of side-to-side drift
    grow?: number; // scale reached at the end of its life
}

interface Particle {
    el: HTMLElement;
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotation: number;
    spin: number;
    gravity: number;
    drag: number;
    wobble: number;
    wobblePhase: number;
    grow: number;
    born: number;
    life: number;
}

function svgFor(kind: ParticleKind) {
    if (kind === "heart") return '<svg viewBox="0 0 24 22"><path d="M12 21 C2 14 0 9 3 4 C6 0 10 1 12 5 C14 1 18 0 21 4 C24 9 22 14 12 21 Z" fill="currentColor"/></svg>';
    if (kind === "star") return '<svg viewBox="0 0 24 24"><path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" fill="currentColor"/></svg>';
    if (kind === "petal") return '<svg viewBox="0 0 20 24"><path d="M10 24 C2 18 0 8 6 2 L10 5 L14 2 C20 8 18 18 10 24 Z" fill="currentColor"/></svg>';
    return null;
}

const particles: Particle[] = [];
let layer: HTMLDivElement | null = null;
let frame = 0;
let last = 0;

const random = (min: number, max: number) => min + Math.random() * (max - min);

function createElement(kind: ParticleKind, size: number, color: string) {
    const el = document.createElement("div");
    el.className = "decoration-particle";
    el.style.width = `${size}px`;
    const heights = { rect: 0.6, streak: 0.15 } as const;
    el.style.height = `${size * (kind === "rect" || kind === "streak" ? heights[kind] : 1)}px`;
    el.style.color = color;

    const svg = svgFor(kind);
    if (svg) el.innerHTML = svg;
    else {
        el.style.background = color;
        if (kind === "circle") el.style.borderRadius = "50%";
        if (kind === "streak") el.style.borderRadius = "999px";
    }
    return el;
}

function tick(now: number) {
    const dt = Math.min((now - last) / (1000 / 60), 3);
    last = now;

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const age = (now - p.born) / p.life;
        if (age >= 1) {
            p.el.remove();
            particles.splice(i, 1);
            continue;
        }

        p.vy += p.gravity * dt;
        p.vx *= p.drag ** dt;
        p.vy *= p.drag ** dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.spin * dt;

        const sway = p.wobble * Math.sin(p.wobblePhase + age * Math.PI * 4);
        const scale = 1 + (p.grow - 1) * age;
        p.el.style.transform = `translate(${p.x + sway}px, ${p.y}px) translate(-50%, -50%) rotate(${p.rotation}deg) scale(${scale})`;
        p.el.style.opacity = String(Math.min(1, (1 - age) / 0.35));
    }

    if (particles.length > 0) {
        frame = requestAnimationFrame(tick);
    } else {
        layer?.remove();
        layer = null;
        frame = 0;
    }
}

export function burst(options: BurstOptions) {
    if (prefersReducedMotion()) return;

    if (!layer) {
        layer = document.createElement("div");
        layer.className = "decoration-layer";
        document.body.appendChild(layer);
    }

    const now = performance.now();
    for (let i = 0; i < options.count; i++) {
        const angle = (((options.direction ?? 0) + random(-1, 1) * (options.spread ?? 180)) * Math.PI) / 180;
        const speed = random(...options.speed);
        const size = random(...options.size);
        const color = options.colors[Math.floor(Math.random() * options.colors.length)];
        const el = createElement(options.kind, size, color);
        layer.appendChild(el);

        particles.push({
            el,
            x: options.x,
            y: options.y,
            vx: Math.sin(angle) * speed,
            vy: -Math.cos(angle) * speed,
            // Streaks point the way they travel; everything else starts at any angle
            rotation: options.kind === "streak" ? (angle * 180) / Math.PI - 90 : random(0, 360),
            spin: random(-1, 1) * (options.spin ?? 0),
            gravity: options.gravity ?? 0,
            drag: options.drag ?? 1,
            wobble: options.wobble ?? 0,
            wobblePhase: random(0, Math.PI * 2),
            grow: options.grow ?? 1,
            born: now,
            life: random(...options.life),
        });
    }

    if (!frame) {
        last = now;
        frame = requestAnimationFrame(tick);
    }
}

/** Viewport centre of an element, for aiming bursts at part of a decoration. */
export function centerOf(element: Element | null | undefined) {
    const rect = element?.getBoundingClientRect();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
}
