import { isPlainObject } from "@tc/utils/common";

/** Deep equality for JSON-like data (primitives, arrays and plain objects) */
export function isDeepEqual<T>(a: T, b: T): boolean {
    if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return true;

    const bothArrays = Array.isArray(a) && Array.isArray(b);
    const bothObjects = isPlainObject(a) && isPlainObject(b);
    if (!bothArrays && !bothObjects) return false;

    const entries = Object.entries(a);
    const other = new Map(Object.entries(b));
    return (
        entries.length === other.size &&
        entries.every(([key, value]) => other.has(key) && isDeepEqual(value, other.get(key)))
    );
}
