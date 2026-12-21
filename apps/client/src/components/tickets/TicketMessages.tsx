import { Stack } from "@mantine/core";
import { useAtom } from "jotai";
import { loggedInUserAtom } from "../../store/atoms";
import { ITicket } from "@tc/types/Ticket";
import { IMessage } from "@tc/types/Message";
import TicketMessage from "./TicketMessage";
import { useDeleteTicketMessage, useRestoreTicketMessage } from "../../hooks/useTickets";
import { useConfirmModal } from "../../hooks/useModals";

interface IProps {
    ticket: ITicket;
}

export default function TicketMessages({ ticket }: IProps) {
    const [user] = useAtom(loggedInUserAtom);
    const confirmModal = useConfirmModal();
    const deleteMessage = useDeleteTicketMessage(ticket.id);
    const restoreMessage = useRestoreTicketMessage(ticket.id);
    const canModerate = !!(user?.isAdmin || user?.isDev);

    const handleDelete = async (message: IMessage) => {
        if (
            await confirmModal({
                preset: "delete",
                title: "Delete message?",
                text: "Are you sure you want to delete this message? Only admins will be able to view or restore it.",
            })
        ) {
            deleteMessage.mutate(message.id);
        }
    };

    const handleRestore = async (message: IMessage) => {
        if (
            await confirmModal({
                preset: "restore",
                title: "Restore message?",
                text: "Are you sure you want to restore this message? It will be visible to everyone who could see it before it was deleted.",
            })
        ) {
            restoreMessage.mutate(message.id);
        }
    };

    return (
        <Stack gap="md">
            {ticket.messages.map((message) => (
                <TicketMessage
                    key={message.id}
                    ticket={ticket}
                    message={message}
                    showTrueAuthor={!!(user && user.isCommitteeOrAdmin)}
                    onDelete={
                        canModerate && !message.deletedAt && !message.event ? () => handleDelete(message) : undefined
                    }
                    onRestore={canModerate && message.deletedAt ? () => handleRestore(message) : undefined}
                />
            ))}
        </Stack>
    );
}
