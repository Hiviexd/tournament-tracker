import { useState } from "react";
import { useForm } from "@mantine/form";
import { Modal, Stack, Select, Button, Group, LoadingOverlay } from "@mantine/core";
import { ITicket } from "@tc/types/Ticket";
import UserSearch from "../common/UserSearch";
import TournamentTargetInput from "../common/TournamentTargetInput";
import {
    EMPTY_TOURNAMENT_TARGET,
    getTournamentTarget,
    toTournamentTargetPayload,
    tournamentTargetError,
} from "../common/tournamentTarget";
import { useEditTicket } from "../../hooks/useTickets";
import { pickStringUnion } from "@tc/utils/client";

interface IProps {
    ticket: ITicket;
    opened: boolean;
    onClose: () => void;
}

const REPORT_TARGET_TYPES = ["user", "tournament"] as const;

const TARGET_RULES = { required: true, requireForumLink: true };

export default function ReportEditModal({ ticket, opened, onClose }: IProps) {
    const editTicketMutation = useEditTicket(ticket.id);
    const [reportType, setReportType] = useState<"user" | "tournament">(ticket.targetUser ? "user" : "tournament");

    const form = useForm({
        initialValues: {
            targetUserId: ticket.targetUser?.id || "",
            target: getTournamentTarget(ticket),
        },
        validate: {
            targetUserId: (value) => (reportType === "user" && !value ? "Target user is required" : null),
            target: (value) => (reportType === "tournament" ? tournamentTargetError(value, TARGET_RULES) : null),
        },
    });

    const handleReportTypeChange = (value: string | null) => {
        if (!value) return;

        const type = pickStringUnion(value, REPORT_TARGET_TYPES);
        if (!type) return;
        setReportType(type);

        if (type === "user") {
            form.setValues({
                ...form.values,
                target: EMPTY_TOURNAMENT_TARGET,
            });
        } else if (type === "tournament") {
            form.setValues({
                ...form.values,
                targetUserId: "",
            });
        }
    };

    const handleSubmit = async (values) => {
        try {
            const payload =
                reportType === "user"
                    ? { targetUserId: values.targetUserId }
                    : toTournamentTargetPayload(values.target);

            await editTicketMutation.mutateAsync(payload);
            onClose();
        } catch (error) {
            console.error("Failed to edit report:", error);
        }
    };

    const handleClose = () => {
        form.reset();
        setReportType(ticket.targetUser ? "user" : "tournament");
        onClose();
    };

    return (
        <Modal opened={opened} onClose={handleClose} title="Edit Report Target" size="lg">
            <LoadingOverlay
                visible={editTicketMutation.isPending}
                zIndex={1000}
                overlayProps={{ radius: "sm", blur: 2 }}
            />

            <form onSubmit={form.onSubmit(handleSubmit)}>
                <Stack gap="md">
                    <Select
                        label="Report Type"
                        placeholder="Select report type"
                        data={[
                            { value: "user", label: "User Report" },
                            {
                                value: "tournament",
                                label: ticket.assignedGroup === "cc" ? "Contest Report" : "Tournament Report",
                            },
                        ]}
                        value={reportType}
                        onChange={handleReportTypeChange}
                        withAsterisk
                    />

                    {reportType === "user" && (
                        <UserSearch
                            label="Target User"
                            error={form.errors.targetUserId}
                            onChange={(user) => form.setFieldValue("targetUserId", user?.id || "")}
                            required
                            allowUserCreation
                            preloadUser={ticket.targetUser?.id}
                        />
                    )}

                    {reportType === "tournament" && (
                        <TournamentTargetInput
                            {...TARGET_RULES}
                            noun={ticket.assignedGroup === "cc" ? "Contest" : "Tournament"}
                            value={form.values.target}
                            onChange={(target) => form.setFieldValue("target", target)}
                            showErrors={!!form.errors.target}
                        />
                    )}

                    <Group justify="flex-end">
                        <Button variant="subtle" onClick={handleClose}>
                            Cancel
                        </Button>
                        <Button type="submit" loading={editTicketMutation.isPending}>
                            Save Changes
                        </Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    );
}
