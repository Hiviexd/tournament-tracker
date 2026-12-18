export default function Shamrock() {
    const leaf = "M0 0 C-14 -8 -14 -24 -6 -24 C-3 -24 -1 -22 0 -19 C1 -22 3 -24 6 -24 C14 -24 14 -8 0 0 Z";
    return (
        <svg viewBox="0 0 60 64">
            <path d="M30 31 Q35 47 25 61" stroke="#15803d" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <g transform="translate(30 30)">
                {[0, 120, 240].map((angle) => (
                    <g key={angle} transform={`rotate(${angle})`}>
                        <path d={leaf} fill="#22c55e" stroke="#15803d" strokeWidth="1.2" />
                        <path d="M0 -3 V-15" stroke="#86efac" strokeWidth="1.2" strokeLinecap="round" />
                    </g>
                ))}
            </g>
        </svg>
    );
}
