import { ActionIcon, Group, Modal, Text, UnstyledButton } from "@mantine/core";
import { Carousel } from "@mantine/carousel";
import { useHotkeys } from "@mantine/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { formatFileSize } from "@tc/utils/client";
import type { EmblaCarouselType } from "embla-carousel";
import { useState } from "react";
import type { AttachmentPreview } from "./AttachmentItem";

interface IContentProps {
    images: AttachmentPreview[];
    initialIndex: number;
    onClose: () => void;
}

interface IProps extends IContentProps {
    opened: boolean;
}

// Only mounted while the viewer is open, so hotkeys never leak into the page and the index resets on every open
function ViewerContent({ images, initialIndex, onClose }: IContentProps) {
    const [activeIndex, setActiveIndex] = useState(initialIndex);
    const [embla, setEmbla] = useState<EmblaCarouselType | null>(null);
    const hasMultiple = images.length > 1;
    const active = images[activeIndex] ?? images[0];

    useHotkeys([
        ["ArrowLeft", () => embla?.scrollPrev()],
        ["ArrowRight", () => embla?.scrollNext()],
    ]);

    if (!active) return null;

    return (
        <>
            <Group gap="xs" wrap="nowrap" mb="sm">
                <div className="attachment-viewer-heading">
                    <Modal.Title className="attachment-viewer-title">{active.originalName}</Modal.Title>
                    <Text size="xs" c="dimmed">
                        {formatFileSize(active.size)}
                        {hasMultiple && ` · ${activeIndex + 1} of ${images.length}`}
                    </Text>
                </div>
                <ActionIcon
                    component="a"
                    href={active.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="subtle"
                    color="gray"
                    size="lg"
                    title="Open original"
                    aria-label="Open original">
                    <FontAwesomeIcon icon="up-right-from-square" />
                </ActionIcon>
                <Modal.CloseButton size="lg" ml={0} aria-label="Close" data-autofocus />
            </Group>

            <Carousel
                initialSlide={initialIndex}
                onSlideChange={setActiveIndex}
                getEmblaApi={setEmbla}
                withControls={hasMultiple}
                withKeyboardEvents={false}
                draggable={hasMultiple}
                controlSize={36}
                previousControlProps={{ "aria-label": "Previous image" }}
                nextControlProps={{ "aria-label": "Next image" }}
                emblaOptions={{ loop: hasMultiple }}>
                {images.map((image) => (
                    <Carousel.Slide key={image.id}>
                        <div
                            className="attachment-viewer-slide"
                            onClick={(event) => {
                                // The area around the image looks like the backdrop, so it should act like it
                                if (event.target === event.currentTarget) onClose();
                            }}>
                            <img src={image.url} alt={image.originalName} draggable={false} />
                        </div>
                    </Carousel.Slide>
                ))}
            </Carousel>

            {hasMultiple && (
                <Group justify="center" gap="xs" mt="sm">
                    {images.map((image, index) => (
                        <UnstyledButton
                            key={image.id}
                            className="attachment-viewer-thumbnail"
                            aria-label={`View ${image.originalName}`}
                            aria-current={index === activeIndex || undefined}
                            onClick={() => embla?.scrollTo(index)}>
                            <img src={image.url} alt="" />
                        </UnstyledButton>
                    ))}
                </Group>
            )}
        </>
    );
}

export default function AttachmentViewer({ images, initialIndex, opened, onClose }: IProps) {
    return (
        <Modal.Root
            opened={opened}
            onClose={onClose}
            centered
            size="min(75rem, 92vw)"
            classNames={{ content: "attachment-viewer" }}>
            <Modal.Overlay backgroundOpacity={0.75} blur={2} />
            <Modal.Content>
                <Modal.Body p="md">
                    <ViewerContent images={images} initialIndex={initialIndex} onClose={onClose} />
                </Modal.Body>
            </Modal.Content>
        </Modal.Root>
    );
}
