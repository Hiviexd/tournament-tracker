import { Button, Menu, Text } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { AUTO_CLOSE_DELAYS, AutoCloseDelay, ITicket } from "@tc/types/Ticket";
import dayjs from "@tc/utils/dayjs";
import { useScheduleAutoClose } from "../../hooks/useTickets";
import { useConfirmModal } from "../../hooks/useModals";
import AlertText from "../common/AlertText";

interface IProps {
    ticket: ITicket;
    onCloseNow: () => void;
    isClosing: boolean;
}

const DELAY_OPTIONS: { delay: AutoCloseDelay; label: string }[] = [
    { delay: "hour", label: "In an hour" },
    { delay: "day", label: "In a day" },
    { delay: "week", label: "In 7 days" },
];

export default function TicketCloseMenu({ ticket, onCloseNow, isClosing }: IProps) {
    const scheduleAutoCloseMutation = useScheduleAutoClose(ticket.id);
    const confirmModal = useConfirmModal();

    const handleSchedule = async (delay: AutoCloseDelay) => {
        const closesAt = dayjs().add(AUTO_CLOSE_DELAYS[delay], "millisecond").format("LLL");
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
        await scheduleAutoCloseMutation.mutateAsync(delay);
    };

    return (
        <Menu trigger="click-hover" position="bottom-start" shadow="md">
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
                {DELAY_OPTIONS.map(({ delay, label }) => (
                    <Menu.Item
                        key={delay}
                        leftSection={<FontAwesomeIcon icon="clock" />}
                        onClick={() => handleSchedule(delay)}>
                        {label}
                    </Menu.Item>
                ))}
                {ticket.autoCloseAt && (
                    <>
                        <Menu.Divider />
                        <Menu.Item
                            color="danger"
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
