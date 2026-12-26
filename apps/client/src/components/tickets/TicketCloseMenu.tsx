import { useRef, useState } from "react";
import { Button, Group, Menu, NumberInput, Text } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { ITicket, MAX_AUTO_CLOSE_DAYS } from "@tc/types/Ticket";
import dayjs from "@tc/utils/dayjs";
import { useScheduleAutoClose } from "../../hooks/useTickets";
import { useConfirmModal } from "../../hooks/useModals";
import AlertText from "../common/AlertText";

interface IProps {
    ticket: ITicket;
    onCloseNow: () => void;
    isClosing: boolean;
}

const DELAY_OPTIONS = [
    { hours: 1, label: "In an hour" },
    { hours: 24, label: "In a day" },
    { hours: 7 * 24, label: "In 7 days" },
];

const DEFAULT_CUSTOM_DAYS = 3;

/** Keys the menu should still handle while typing in the custom days input */
const MENU_KEYS = new Set(["ArrowUp", "ArrowDown", "Escape", "Tab"]);

export default function TicketCloseMenu({ ticket, onCloseNow, isClosing }: IProps) {
    const scheduleAutoCloseMutation = useScheduleAutoClose(ticket.id);
    const confirmModal = useConfirmModal();

    const [customDays, setCustomDays] = useState<number | string>(DEFAULT_CUSTOM_DAYS);
    const [isTyping, setIsTyping] = useState(false);
    const customItemRef = useRef<HTMLDivElement>(null);
    const customInputRef = useRef<HTMLInputElement>(null);

    const customHours = Number(customDays) * 24;

    const handleSchedule = async (hours: number) => {
        const closesAt = dayjs().add(hours, "hour").format("LLL");
        const confirmed = await confirmModal({
            title: `Schedule ${ticket.type} to close?`,
            children: (
                <>
                    <Text size="sm" mb="sm">
                        This {ticket.type} will close automatically on <b>{closesAt}</b>.
                    </Text>
                    <AlertText type="info">This gets cancelled if a new message is sent before then.</AlertText>
                </>
            ),
            confirmText: "Schedule",
            confirmProps: { color: "warning", leftSection: <FontAwesomeIcon icon="clock" /> },
        });
        if (!confirmed) return;
        await scheduleAutoCloseMutation.mutateAsync(hours);
    };

    const handleCustomClick = () => {
        if (customHours) handleSchedule(customHours);
        else customInputRef.current?.focus();
    };

    const handleCustomInputKeyDown = (event: React.KeyboardEvent) => {
        if (MENU_KEYS.has(event.key)) return;
        event.stopPropagation();
        if (event.key === "Enter") customItemRef.current?.click();
    };

    return (
        <Menu
            trigger={isTyping ? "click" : "click-hover"} // don't close on mouse leave while typing
            onClose={() => setIsTyping(false)}
            position="bottom-start"
            shadow="md">
            <Menu.Target>
                <Button
                    loading={isClosing || scheduleAutoCloseMutation.isPending}
                    color="warning"
                    leftSection={<FontAwesomeIcon icon="lock" />}
                    rightSection={<FontAwesomeIcon icon="caret-down" />}>
                    Close
                </Button>
            </Menu.Target>
            <Menu.Dropdown>
                <Menu.Item leftSection={<FontAwesomeIcon icon="lock" />} onClick={onCloseNow}>
                    Now
                </Menu.Item>
                {DELAY_OPTIONS.map(({ hours, label }) => (
                    <Menu.Item
                        key={hours}
                        leftSection={<FontAwesomeIcon icon="clock" />}
                        onClick={() => handleSchedule(hours)}>
                        {label}
                    </Menu.Item>
                ))}
                <Menu.Item
                    ref={customItemRef}
                    component="div" // a button can't contain an input
                    leftSection={<FontAwesomeIcon icon="clock" />}
                    closeMenuOnClick={!!customHours}
                    onClick={handleCustomClick}
                    onFocus={(event) => {
                        if (event.target === event.currentTarget) customInputRef.current?.focus();
                    }}>
                    <Group gap={6} wrap="nowrap">
                        In
                        <NumberInput
                            ref={customInputRef}
                            aria-label="Days until auto-close"
                            value={customDays}
                            onChange={setCustomDays}
                            min={1}
                            max={MAX_AUTO_CLOSE_DAYS}
                            clampBehavior="strict"
                            allowDecimal={false}
                            allowNegative={false}
                            hideControls
                            withKeyboardEvents={false}
                            size="xs"
                            w={36}
                            styles={{ input: { height: 22, minHeight: 22, paddingInline: 4, textAlign: "center" } }}
                            onFocus={(event) => {
                                setIsTyping(true);
                                event.target.select();
                            }}
                            onBlur={() => setIsTyping(false)}
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => event.stopPropagation()}
                            onKeyDown={handleCustomInputKeyDown}
                        />
                        {Number(customDays) === 1 ? "day" : "days"}
                    </Group>
                </Menu.Item>
                {ticket.autoCloseAt && (
                    <>
                        <Menu.Divider />
                        <Menu.Item
                            color="danger"
                            mod="color-override"
                            leftSection={<FontAwesomeIcon icon="ban" />}
                            onClick={() => scheduleAutoCloseMutation.mutate(null)}>
                            Cancel auto-close
                        </Menu.Item>
                    </>
                )}
            </Menu.Dropdown>
        </Menu>
    );
}
