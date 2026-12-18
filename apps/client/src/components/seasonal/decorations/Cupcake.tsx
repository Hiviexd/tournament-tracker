export default function Cupcake() {
    return (
        <svg viewBox="0 0 60 80">
            <path d="M14 50 H46 L42 76 H18 Z" fill="#f472b6" />
            <path d="M22 50 L23.5 76 M30 50 V76 M38 50 L36.5 76" stroke="#db2777" strokeWidth="2" />
            <path
                d="M10 52 Q7 43 17 41 Q18 31 30 32 Q42 31 43 41 Q53 43 50 52 Q30 57 10 52 Z"
                fill="#fff7ed"
                stroke="#fed7aa"
                strokeWidth="1"
            />
            <rect x="17" y="44" width="5" height="2" rx="1" fill="#60a5fa" transform="rotate(-20 19 45)" />
            <rect x="36" y="45" width="5" height="2" rx="1" fill="#facc15" transform="rotate(25 38 46)" />
            <rect x="26" y="40" width="5" height="2" rx="1" fill="#34d399" transform="rotate(10 28 41)" />
            <rect x="40" y="38" width="4" height="2" rx="1" fill="#f472b6" transform="rotate(-35 42 39)" />
            <rect x="27.5" y="15" width="5" height="18" rx="1.5" fill="#60a5fa" />
            <path d="M27.5 19 L32.5 16 M27.5 25 L32.5 22 M27.5 31 L32.5 28" stroke="#fff" strokeWidth="1.6" />
            <g className="seasonal-corner__flame">
                <path d="M30 1 Q36 8 30 13 Q24 8 30 1 Z" fill="#fb923c" />
                <path d="M30 5 Q33 9 30 12 Q27 9 30 5 Z" fill="#fde047" />
            </g>
        </svg>
    );
}
