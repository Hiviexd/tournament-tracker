import { Group, List, Stack, Menu, ActionIcon, Divider, Collapse, Button, Badge, Text } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import UserCard from "../common/UserCard";
import UserLink from "../common/UserLink";
import { ITournament } from "@tc/types/Tournament";
import { IUser } from "@tc/types/User";
import { useReassignMainReviewer, useReassignReviewer, useRemoveReviewer } from "../../hooks/useTournaments";
import { useConfirmModal } from "../../hooks/useModals";
import { useDisclosure } from "@mantine/hooks";
import { useState } from "react";
import ReviewerReassignModal from "./ReviewerReassignModal";
import AddReviewersForm from "./AddReviewersForm";
import utils from "@tc/utils/client";
import AlertText from "../common/AlertText";

interface IProps {
    tournament: ITournament;
    committeeUsers: IUser[] | undefined;
    currentUserId?: string;
    /** When true, committee can see edit/delete menu (only when isEditing). */
    canEdit?: boolean;
    /** When true, show edit UI (menu per card) and parent may show AddReviewersForm. */
    isEditing?: boolean;
    /** Pass through to UserCard fullWidth (e.g. for mobile). */
    fullWidthCards?: boolean;
}

export default function AssignedReviewersList({
    tournament,
    committeeUsers,
    currentUserId,
    canEdit = false,
    isEditing = false,
    fullWidthCards = false,
}: IProps) {
    const [reassignModalOpened, { open: openReassignModal, close: closeReassignModal }] = useDisclosure(false);
    const [reviewerToReassign, setReviewerToReassign] = useState<IUser | null>(null);
    const reassignMutation = useReassignReviewer(tournament.id);
    const removeMutation = useRemoveReviewer(tournament.id);
    const [mainModalOpened, { open: openMainModal, close: closeMainModal }] = useDisclosure(false);
    const reassignMainMutation = useReassignMainReviewer(tournament.id);
    const confirmModal = useConfirmModal();

    const currentReviewerIds = tournament.assignedReviewers?.map((r) => r.id) || [];
    const options = utils.getReviewerCommitteeOptions(tournament, committeeUsers, currentReviewerIds, currentUserId);

    // Main reviewer (contests only): any active committee member (or yourself) other than the current main, hosts and winners
    const isContest = tournament.type === "contest";
    const mainReviewer = tournament.mainReviewer ?? null;
    const mainReviewerOptions = utils.getReviewerCommitteeOptions(
        tournament,
        committeeUsers,
        [
            ...(mainReviewer ? [mainReviewer.id] : []),
            ...tournament.hosts.map((host) => host.id),
            ...(tournament.winners ?? []).map((winner) => winner.id),
        ],
        currentUserId,
    );

    const handleSetMainReviewer = async (reviewer: IUser) => {
        const confirmed = await confirmModal({
            title: "Set main reviewer?",
            text: `Make ${reviewer.username} the main reviewer${mainReviewer ? ` instead of ${mainReviewer.username}` : ""}?`,
            confirmText: "Confirm",
        });
        if (confirmed) {
            await reassignMainMutation.mutateAsync(reviewer.id);
        }
    };

    /** Omit `newReviewerId` to draw the new main reviewer randomly */
    const handleMainReassignSubmit = async (newReviewerId?: string) => {
        await reassignMainMutation.mutateAsync(newReviewerId);
        closeMainModal();
    };

    const handleOpenReassign = (reviewer: IUser) => {
        setReviewerToReassign(reviewer);
        openReassignModal();
    };

    const handleCloseReassign = () => {
        closeReassignModal();
        setReviewerToReassign(null);
    };

    const handleDelete = async (reviewer: IUser) => {
        const confirmed = await confirmModal({
            preset: "delete",
            title: "Remove reviewer?",
            text: `Are you sure you want to remove ${reviewer.username} from the reviewer list?`,
            confirmText: "Remove",
        });
        if (confirmed) {
            await removeMutation.mutateAsync(reviewer.id);
        }
    };

    /** Omit `newReviewerId` to draw the replacement randomly */
    const handleReassignSubmit = async (newReviewerId?: string) => {
        if (!reviewerToReassign) return;
        await reassignMutation.mutateAsync({ oldReviewerId: reviewerToReassign.id, newReviewerId });
        handleCloseReassign();
    };

    if (!tournament.assignedReviewers?.length) return null;

    const showEditList = canEdit && isEditing;
    const showMissingMainReviewer = isContest && canEdit && !mainReviewer && tournament.isActive;

    return (
        <>
            <Stack gap="md">
                {showMissingMainReviewer && (
                    <Group gap="sm" justify="space-between">
                        <AlertText type="danger">This contest has no main reviewer assigned.</AlertText>
                        <Button
                            size="xs"
                            variant="light"
                            leftSection={<FontAwesomeIcon icon="user-tie" />}
                            loading={reassignMainMutation.isPending}
                            onClick={() => reassignMainMutation.mutate(undefined)}>
                            Assign main reviewer
                        </Button>
                    </Group>
                )}

                {isContest && mainReviewer && (
                    <Group gap="md" align="flex-start">
                        <UserCard static showBadges user={mainReviewer} fullWidth={fullWidthCards} isMainReviewer />
                    </Group>
                )}

                <Group gap="md" align="flex-start">
                    {tournament.assignedReviewers
                        .filter((reviewer) => !isContest || reviewer.id !== mainReviewer?.id)
                        .map((reviewer) => (
                            <UserCard key={reviewer.id} static showBadges user={reviewer} fullWidth={fullWidthCards} />
                        ))}
                </Group>

                <Collapse expanded={showEditList}>
                    <Stack gap="md">
                        <Divider />
                        {isContest && mainReviewer && (
                            <Group gap="xs" align="center">
                                <Text size="sm" fw={500}>
                                    Main reviewer:
                                </Text>
                                <UserLink user={mainReviewer} size="sm" />
                                <Button
                                    size="compact-xs"
                                    variant="light"
                                    leftSection={<FontAwesomeIcon icon="user-pen" />}
                                    onClick={openMainModal}>
                                    Reassign
                                </Button>
                            </Group>
                        )}
                        <List spacing={6} listStyleType="disc" size="sm">
                            {tournament.assignedReviewers.map((reviewer) => (
                                <List.Item key={reviewer.id}>
                                    <Group gap="xs" wrap="nowrap" align="center">
                                        <UserLink user={reviewer} size="sm" />
                                        {isContest && reviewer.id === mainReviewer?.id && (
                                            <Badge size="xs" variant="light" color="primary">
                                                Main
                                            </Badge>
                                        )}
                                        <Menu position="right-start" withArrow>
                                            <Menu.Target>
                                                <ActionIcon size="sm" variant="subtle" color="gray">
                                                    <FontAwesomeIcon icon="ellipsis-vertical" />
                                                </ActionIcon>
                                            </Menu.Target>
                                            <Menu.Dropdown>
                                                <Menu.Item
                                                    leftSection={<FontAwesomeIcon icon="user-pen" />}
                                                    onClick={() => handleOpenReassign(reviewer)}>
                                                    Reassign
                                                </Menu.Item>
                                                {isContest &&
                                                    reviewer.id !== mainReviewer?.id &&
                                                    (reviewer.isActiveReviewer || reviewer.id === currentUserId) && (
                                                        <Menu.Item
                                                            leftSection={<FontAwesomeIcon icon="user-tie" />}
                                                            onClick={() => handleSetMainReviewer(reviewer)}>
                                                            Set as main reviewer
                                                        </Menu.Item>
                                                    )}
                                                <Menu.Item
                                                    leftSection={<FontAwesomeIcon icon="user-minus" />}
                                                    color="danger"
                                                    onClick={() => handleDelete(reviewer)}>
                                                    Remove
                                                </Menu.Item>
                                            </Menu.Dropdown>
                                        </Menu>
                                    </Group>
                                </List.Item>
                            ))}
                        </List>
                        <AddReviewersForm
                            tournament={tournament}
                            committeeUsers={committeeUsers}
                            currentUserId={currentUserId}
                        />
                    </Stack>
                </Collapse>
            </Stack>

            <ReviewerReassignModal
                opened={reassignModalOpened}
                onClose={handleCloseReassign}
                options={options}
                onSubmit={handleReassignSubmit}
                onRandom={() => handleReassignSubmit()}
                loading={reassignMutation.isPending}
            />

            {isContest && (
                <ReviewerReassignModal
                    opened={mainModalOpened}
                    onClose={closeMainModal}
                    options={mainReviewerOptions}
                    onSubmit={handleMainReassignSubmit}
                    onRandom={() => handleMainReassignSubmit()}
                    loading={reassignMainMutation.isPending}
                    title="Reassign main reviewer"
                    label="New main reviewer"
                />
            )}
        </>
    );
}
