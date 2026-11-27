const HEADING_RE = /^#{1,6}\s+/;
const HR_RE = /^(?:[-*_]\s*){3,}$/;
const TABLE_DIVIDER_RE = /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?$/;

function stripInlineMarkdown(text: string): string {
    return (
        text
            // images first so their alt text doesn't get picked up as a link
            .replace(/!\[([^\]]*)\]\([^)]*\)/g, "")
            .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
            .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
            .replace(/<\/?[a-z][^>]*>/gi, "")
            .replace(/`([^`]+)`/g, "$1")
            .replace(/(\*\*|__)(.+?)\1/g, "$2")
            .replace(/(\*|_)(.+?)\1/g, "$2")
            .replace(/~~(.+?)~~/g, "$1")
            .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, "$1")
    );
}

function stripBlockMarkdown(line: string): string {
    return line
        .replace(/^(?:>\s?)+/, "")
        .replace(HEADING_RE, "")
        .replace(/^[-*+]\s+\[[ xX]\]\s+/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(/^\||\|$/g, "")
        .replace(/\s*\|\s*/g, " · ");
}

function truncateAtWord(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;

    const cut = text.slice(0, maxLength - 1);
    const lastSpace = cut.lastIndexOf(" ");
    const base = lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut;

    return base.replace(/[\s.,;:!?·-]+$/, "") + "…";
}

/**
 * Builds a plain-text preview of a markdown news post, pulling from as many
 * lines as needed to fill `maxLength` rather than just the first one.
 * Headings are skipped unless the post has nothing else to show.
 */
export function getNewsPreview(content: string, maxLength = 140): string {
    const body: string[] = [];
    const headings: string[] = [];
    let inCodeBlock = false;

    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();

        if (/^(```|~~~)/.test(line)) {
            inCodeBlock = !inCodeBlock;
            continue;
        }
        if (inCodeBlock || !line || HR_RE.test(line) || TABLE_DIVIDER_RE.test(line)) continue;

        const text = stripInlineMarkdown(stripBlockMarkdown(line)).replace(/\s+/g, " ").trim();
        if (!text) continue;

        (HEADING_RE.test(line) ? headings : body).push(text);

        if (body.join(" ").length >= maxLength) break;
    }

    const parts = body.length > 0 ? body : headings;
    return truncateAtWord(parts.join(" "), maxLength);
}
