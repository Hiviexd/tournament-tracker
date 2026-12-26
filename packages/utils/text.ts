/** Uppercases the first letter and lowercases the rest */
export function capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

/**
 * Turns an identifier into a readable label.
 * @example
 * startCase("reviewOngoing") // "Review Ongoing"
 * startCase("hosting_ban") // "Hosting Ban"
 */
export function startCase(value: string | null | undefined): string {
    return (value ?? "")
        .replace(/_/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
