import { Group, Progress, Stack, Text } from "@mantine/core";

export interface IRankItem {
    key: string;
    label: React.ReactNode;
    count: number;
    /** Bar color; defaults to the primary color */
    color?: string;
}

interface IProps {
    items: IRankItem[];
    emptyText?: string;
}

/** Ranked labels with their counts and a bar scaled to the largest count */
export default function RankList({ items, emptyText = "No data in this range" }: IProps) {
    if (!items.length) {
        return (
            <Text size="sm" c="dimmed">
                {emptyText}
            </Text>
        );
    }

    const max = Math.max(...items.map((i) => i.count));

    return (
        <Stack gap={8}>
            {items.map((item) => (
                <div key={item.key}>
                    <Group justify="space-between" gap="xs" wrap="nowrap" mb={4}>
                        <Text size="sm" truncate component="div">
                            {item.label}
                        </Text>
                        <Text size="sm" fw={600}>
                            {item.count}
                        </Text>
                    </Group>
                    <Progress
                        value={max ? (item.count / max) * 100 : 0}
                        size="sm"
                        radius="xl"
                        color={item.color ?? "primary.6"}
                    />
                </div>
            ))}
        </Stack>
    );
}
