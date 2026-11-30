import { Card, Group, Text, Tooltip } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";

interface IProps {
    label: string;
    value: React.ReactNode;
    /** Secondary line under the value */
    hint?: React.ReactNode;
    /** Cut the hint off at one line instead of wrapping */
    truncateHint?: boolean;
    icon?: IconProp;
    /** Theme color for the label and icon (e.g. a tournament status color) */
    color?: string;
    /** Explains how the number is computed */
    info?: string;
    /** Size the info tooltip to its text instead of a fixed-width wrapping box; for one-line infos */
    tooltipInline?: boolean;
}

export default function StatTile({
    label,
    value,
    hint,
    truncateHint = false,
    icon,
    color,
    info,
    tooltipInline = false,
}: IProps) {
    const accent = color ? `var(--mantine-color-${color}-text)` : "var(--mantine-color-dimmed)";

    return (
        <Card withBorder padding="md">
            <Group gap={6} wrap="nowrap">
                {icon && <FontAwesomeIcon icon={icon} size="sm" style={{ color: accent }} />}
                <Text size="xs" tt="uppercase" fw={700} style={{ color: accent }}>
                    {label}
                </Text>
                {info && (
                    <Tooltip label={info} multiline={!tooltipInline} w={tooltipInline ? undefined : 260} withArrow>
                        <FontAwesomeIcon
                            icon="info-circle"
                            size="xs"
                            style={{ color: "var(--mantine-color-dimmed)", cursor: "help" }}
                        />
                    </Tooltip>
                )}
            </Group>
            <Text fz={28} fw={700} lh={1.2} mt={4}>
                {value}
            </Text>
            {hint && (
                <Text size="xs" c="dimmed" mt={2} truncate={truncateHint ? "end" : undefined}>
                    {hint}
                </Text>
            )}
        </Card>
    );
}
