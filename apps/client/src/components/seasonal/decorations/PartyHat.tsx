export default function PartyHat() {
    return (
        <svg viewBox="0 0 64 72">
            <defs>
                <clipPath id="seasonal-party-hat-cone">
                    <path d="M32 10 L56 62 Q32 70 8 62 Z" />
                </clipPath>
            </defs>
            <path d="M32 10 L56 62 Q32 70 8 62 Z" fill="#7c3aed" />
            <g clipPath="url(#seasonal-party-hat-cone)" fill="#facc15">
                <path d="M0 18 L64 34 V40 L0 24 Z" />
                <path d="M0 34 L64 50 V56 L0 40 Z" />
                <path d="M0 50 L64 66 V72 L0 56 Z" />
            </g>
            <path d="M8 62 Q32 70 56 62 L57 66 Q32 75 7 66 Z" fill="#f472b6" />
            <circle cx="32" cy="9" r="6" fill="#facc15" />
            <circle cx="30" cy="7" r="2" fill="#fef9c3" />
            <rect x="2" y="20" width="4" height="4" rx="1" fill="#22d3ee" transform="rotate(20 4 22)" />
            <rect x="54" y="14" width="4" height="4" rx="1" fill="#f472b6" transform="rotate(-25 56 16)" />
            <circle cx="12" cy="8" r="2" fill="#facc15" />
            <circle cx="50" cy="32" r="1.6" fill="#22d3ee" />
        </svg>
    );
}
