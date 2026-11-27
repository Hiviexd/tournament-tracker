import type { MantineSize } from "@mantine/core";

export function textLineHeight(size: MantineSize = "md"): string {
    return `calc(var(--mantine-font-size-${size}) * var(--mantine-line-height-${size}))`;
}

export function headingLineHeight(order: 1 | 2 | 3 | 4 | 5 | 6): string {
    return `calc(var(--mantine-h${order}-font-size) * var(--mantine-h${order}-line-height))`;
}

export function repeatSkeleton<T>(count: number, render: (index: number) => T): T[] {
    return Array.from({ length: count }, (_, i) => render(i));
}
