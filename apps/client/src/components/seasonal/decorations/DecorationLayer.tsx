import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A fixed, clipped full-screen layer for anything that leaves its corner, so it can't grow the page's scroll area.
 * Children position themselves in viewport coordinates.
 */
export default function DecorationLayer({ children }: { children: ReactNode }) {
    return createPortal(<div className="decoration-layer">{children}</div>, document.body);
}
