import { Group, Progress, Stack, Text, Tooltip } from "@mantine/core";
import { ReviewVoteType } from "@tc/types/Review";
import { VERDICT_META } from "./statsFormat";

interface IProps {
    verdicts: { vote: ReviewVoteType; count: number }[];
}

export default function VerdictBar({ verdicts }: IProps) {
    const total = verdicts.reduce((sum, v) => sum + v.count, 0);

    if (!total) {
        return (
            <Text size="sm" c="dimmed">
                No reviews in this range
            </Text>
        );
    }

    return (
        <Stack gap="sm">
            <Progress.Root size={14} radius="xl">
                {verdicts
                    .filter((v) => v.count > 0)
                    .map((v) => (
                        <Tooltip key={v.vote} label={`${VERDICT_META[v.vote].label}: ${v.count}`} withArrow>
                            <Progress.Section value={(v.count / total) * 100} color={VERDICT_META[v.vote].color} />
                        </Tooltip>
                    ))}
            </Progress.Root>
            <Group gap="lg">
                {verdicts.map((v) => (
                    <Group key={v.vote} gap={6} wrap="nowrap">
                        <span
                            style={{
                                width: 10,
                                height: 10,
                                borderRadius: 3,
                                background: `var(--mantine-color-${VERDICT_META[v.vote].color.replace(".", "-")})`,
                            }}
                        />
                        <Text size="sm">
                            {VERDICT_META[v.vote].label}{" "}
                            <Text span fw={600}>
                                {v.count}
                            </Text>{" "}
                            <Text span c="dimmed" size="xs">
                                ({Math.round((v.count / total) * 100)}%)
                            </Text>
                        </Text>
                    </Group>
                ))}
            </Group>
        </Stack>
    );
}
