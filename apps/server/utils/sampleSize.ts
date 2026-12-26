/** Picks up to `size` random items, each with an equal chance. Leaves the input array untouched. */
export function sampleSize<T>(items: readonly T[], size: number): T[] {
    const pool = [...items];
    const count = Math.min(Math.max(size, 0), pool.length);

    for (let i = 0; i < count; i++) {
        const picked = i + Math.floor(Math.random() * (pool.length - i));
        [pool[i], pool[picked]] = [pool[picked], pool[i]];
    }

    return pool.slice(0, count);
}
