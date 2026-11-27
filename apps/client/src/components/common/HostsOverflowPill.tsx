import { Avatar, Badge, BadgeProps, Divider, Group, HoverCard, Stack, Text } from "@mantine/core";
import { IUser } from "@tc/types/User";
import UserLink from "./UserLink";

interface IProps {
    hosts: IUser[];
    /** How many hosts are already displayed next to the pill */
    shownCount?: number;
    size?: BadgeProps["size"];
}

/** "+N" pill for hosts that didn't fit; hovering (or tapping) it lists every host as a link. */
export default function HostsOverflowPill({ hosts, shownCount = 1, size = "sm" }: IProps) {
    const hiddenCount = hosts.length - shownCount;
    if (hiddenCount < 1) return null;

    // Keep a tap on the pill from triggering a surrounding link (e.g. a tournament card)
    const stopClick = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    return (
        <HoverCard
            position="bottom-start"
            shadow="md"
            withArrow
            arrowSize={8}
            openDelay={100}
            closeDelay={150}
            styles={{
                dropdown: { backgroundColor: "var(--mantine-color-primary-11)" },
                arrow: { backgroundColor: "var(--mantine-color-primary-11)" },
            }}>
            <HoverCard.Target>
                {/* Badges don't forward ref, so the span is the hover target */}
                <span style={{ display: "inline-flex", flexShrink: 0, cursor: "pointer" }} onClick={stopClick}>
                    <Badge
                        variant="light"
                        color="primary"
                        size={size}
                        aria-label={`${hiddenCount} more host${hiddenCount > 1 ? "s" : ""}`}>
                        +{hiddenCount}
                    </Badge>
                </span>
            </HoverCard.Target>
            <HoverCard.Dropdown p="xs" onClick={(e) => e.stopPropagation()}>
                <Text size="xs" c="primary.3" fw={700}>
                    {hosts.length} Hosts
                </Text>
                <Divider my={6} />
                <Stack gap={6}>
                    {hosts.map((host) => (
                        <Group key={host.id} gap="xs" wrap="nowrap">
                            <Avatar src={host.avatarUrl} size={24} radius="md" />
                            <UserLink user={host} size="sm" fw={500} disablePopover displayActiveInfringement />
                        </Group>
                    ))}
                </Stack>
            </HoverCard.Dropdown>
        </HoverCard>
    );
}
