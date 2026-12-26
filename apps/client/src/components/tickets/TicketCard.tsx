// Base
import { Card, Group, Stack, Text, Badge, Tooltip, Anchor } from "@mantine/core";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import dayjs from "@tc/utils/dayjs";
import { useMemo } from "react";

// Types
import { ITicket } from "@tc/types/Ticket";

// Components
import UserDisplay from "../common/UserDisplay";
import UserLink from "../common/UserLink";
import DateBadge from "../common/badges/DateBadge";
import DueDateBadge from "../common/badges/DueDateBadge";
import UserGroupBadge from "../common/badges/UserGroupBadge";
import { cssVars } from "../../themes/cssVars";
import ReportTypeBadge from "../common/badges/ReportTypeBadge";
import { TruncatedText } from "../common/TruncatedText";

interface ITicketCardProps {
    ticket: ITicket;
}

export default function TicketCard({ ticket }: ITicketCardProps) {
    const handleLinkClick = (e: React.MouseEvent) => {
        e.stopPropagation();
    };

    const renderTarget = () => {
        if (ticket.type === "report") {
            if (ticket.targetUser) {
                return <UserDisplay user={ticket.targetUser} />;
            }
            if (ticket.targetTournamentName) {
                return (
                    <Text fw={700}>
                        Tournament:{" "}
                        <Anchor
                            onClick={handleLinkClick}
                            href={ticket.targetTournamentLink}
                            target="_blank"
                            rel="noopener noreferrer">
                            {ticket.targetTournamentName}
                        </Anchor>
                    </Text>
                );
            }
        }
        return null;
    };

    const getStatusColor = useMemo((): string => {
        if (!ticket.isActive) return "danger";

        const updatedDays = dayjs().diff(dayjs(ticket.lastResponseAt), "days");
        if (updatedDays >= 10) return "danger";
        if (updatedDays >= 7) return "warning";
        return "success";
    }, [ticket.isActive, ticket.lastResponseAt]);

    const visibleMessages = useMemo(
        () => ticket.messages.filter((message) => !message.isNote && !message.deletedAt),
        [ticket.messages],
    );
    const messageCount = visibleMessages.length;

    // dim if the status color is not success and the last non-note message is isCommittee
    const shouldDim = useMemo(() => {
        if (!ticket.isActive) return false;
        const lastMessage = visibleMessages[visibleMessages.length - 1];
        return getStatusColor !== "success" && lastMessage?.isCommittee;
    }, [visibleMessages, getStatusColor, ticket.isActive]);

    return (
        <Card
            component={Link}
            to={`/${ticket.type === "ticket" ? "tickets" : "reports"}/${ticket._id}`}
            shadow="sm"
            padding="lg"
            radius="md"
            className="ticket-card"
            data-active={ticket.isActive}
            data-dim={shouldDim}
            style={
                ticket.isActive
                    ? cssVars({
                          "--card-status-color": `var(--mantine-color-${getStatusColor}-6)`,
                      })
                    : undefined
            }>
            <Stack gap="md" justify="space-between" h="100%">
                <Group justify="space-between" align="flex-start">
                    <Stack gap="xs">
                        <TruncatedText lineClamp={2} size="lg" fw={500}>
                            {ticket.title}
                        </TruncatedText>
                        <Text size="sm" c="dimmed">
                            Created by <UserLink user={ticket.author} />
                        </Text>
                        {renderTarget()}
                    </Stack>
                </Group>

                {/* badges */}

                <Group gap="xs" mt="auto">
                    <ReportTypeBadge report={ticket} />

                    <UserGroupBadge group={ticket.assignedGroup} tooltip="top" variant="light" />

                    {ticket.isSnoozed && (
                        <Tooltip label={`Reminders snoozed until ${dayjs(ticket.snoozedUntil).format("MMM Do, YYYY")}`}>
                            <Badge color="grape" variant="light">
                                <FontAwesomeIcon icon="moon" />
                            </Badge>
                        </Tooltip>
                    )}

                    <Badge variant="light">
                        <Tooltip label={`${messageCount} ${messageCount === 1 ? "message" : "messages"}`}>
                            <span>
                                <FontAwesomeIcon icon="comments" /> {messageCount}
                            </span>
                        </Tooltip>
                    </Badge>

                    <DateBadge
                        date={ticket.lastResponseAt}
                        warningAge={7}
                        dangerAge={10}
                        staticColor={!ticket.isActive}
                    />

                    {ticket.isActive && ticket.autoCloseAt && (
                        <DueDateBadge date={ticket.autoCloseAt} label="Closes" variant="light" />
                    )}
                </Group>
            </Stack>
        </Card>
    );
}
