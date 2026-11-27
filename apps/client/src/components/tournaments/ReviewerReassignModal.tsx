import { Modal, Stack, Group, Button, Select } from "@mantine/core";
import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

interface IProps {
    opened: boolean;
    onClose: () => void;
    options: { value: string; label: string }[];
    onSubmit: (newReviewerId: string) => Promise<void>;
    /** When set, shows a button to pick the new reviewer randomly */
    onRandom?: () => Promise<void>;
    loading?: boolean;
    title?: string;
    label?: string;
}

export default function ReviewerReassignModal({
    opened,
    onClose,
    options,
    onSubmit,
    onRandom,
    loading = false,
    title = "Reassign reviewer",
    label = "New reviewer",
}: IProps) {
    const [selectedId, setSelectedId] = useState<string>("");

    const [isRandomPending, setIsRandomPending] = useState(false);

    const handleSubmit = async () => {
        if (!selectedId) return;
        await onSubmit(selectedId);
        onClose();
    };

    const handleRandom = async () => {
        if (!onRandom) return;
        setIsRandomPending(true);
        try {
            await onRandom();
            onClose();
        } finally {
            setIsRandomPending(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={title} size="sm">
            <Stack gap="md">
                <Select
                    label={label}
                    placeholder="Select new reviewer"
                    data={options}
                    value={selectedId}
                    onChange={(value) => setSelectedId(value || "")}
                    allowDeselect={false}
                />
                <Group justify={onRandom ? "space-between" : "flex-end"} gap="xs">
                    {onRandom && (
                        <Button
                            variant="light"
                            color="info"
                            leftSection={<FontAwesomeIcon icon="shuffle" />}
                            onClick={handleRandom}
                            loading={loading && isRandomPending}
                            disabled={loading && !isRandomPending}>
                            Pick randomly
                        </Button>
                    )}
                    <Group gap="xs">
                        <Button variant="light" color="gray" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleSubmit}
                            disabled={!selectedId || (loading && isRandomPending)}
                            loading={loading && !isRandomPending}>
                            Confirm
                        </Button>
                    </Group>
                </Group>
            </Stack>
        </Modal>
    );
}
