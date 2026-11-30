import { useDecemberEffects } from "../../hooks/useDecemberEffects";

export default function SantaHat() {
    const enabled = useDecemberEffects();
    if (!enabled) return null;

    return <img className="santa-hat" src="/assets/santa-hat.webp" alt="" aria-hidden="true" draggable={false} />;
}
