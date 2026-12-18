import { useRef, useState, type AnimationEvent } from "react";

const EAR_TWITCH_COOLDOWN_MS = 1000;

export default function BunnyEars() {
    const [twitching, setTwitching] = useState(false);
    const lastTwitchAt = useRef(0);

    const handlePointerEnter = () => {
        const now = performance.now();
        if (now - lastTwitchAt.current < EAR_TWITCH_COOLDOWN_MS) return;
        lastTwitchAt.current = now;
        setTwitching(true);
    };

    const handleAnimationEnd = (event: AnimationEvent<SVGSVGElement>) => {
        if (event.animationName === "seasonal-hover-twitch") setTwitching(false);
    };

    // Separate groups per transform: a CSS animation would override a transform attribute on the same element
    return (
        <svg
            viewBox="0 0 60 50"
            className={twitching ? "is-twitching" : undefined}
            onPointerEnter={handlePointerEnter}
            onAnimationEnd={handleAnimationEnd}>
            <g transform="rotate(-14 20 52)">
                <g className="seasonal-corner__ear-hover seasonal-corner__ear-hover--left">
                    <ellipse cx="20" cy="30" rx="8.5" ry="26" fill="#fafaf9" stroke="#d6d3d1" strokeWidth="1.2" />
                    <ellipse cx="20" cy="33" rx="4" ry="18" fill="#f9a8d4" />
                </g>
            </g>
            <g transform="rotate(12 40 52)">
                <g className="seasonal-corner__ear">
                    <g className="seasonal-corner__ear-hover seasonal-corner__ear-hover--right">
                        <ellipse cx="40" cy="30" rx="8.5" ry="26" fill="#fafaf9" stroke="#d6d3d1" strokeWidth="1.2" />
                        <ellipse cx="40" cy="33" rx="4" ry="18" fill="#f9a8d4" />
                    </g>
                </g>
            </g>
        </svg>
    );
}
