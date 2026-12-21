import { Stack } from "@mantine/core";
import { useState } from "react";
import AttachmentItem, { type AttachmentPreview } from "./AttachmentItem";
import AttachmentViewer from "./AttachmentViewer";

interface IProps {
    attachments: AttachmentPreview[];
    onRemove?: (index: number) => void;
}

export default function AttachmentDisplay({ attachments, onRemove }: IProps) {
    const [failedUrls, setFailedUrls] = useState<string[]>([]);
    const [opened, setOpened] = useState(false);
    const [initialIndex, setInitialIndex] = useState(0);

    if (!attachments.length) return null;

    // Images that fail to load fall back to a file row
    const isViewable = ({ type, url }: AttachmentPreview) => type.startsWith("image/") && !failedUrls.includes(url);
    const images = attachments.filter(isViewable);
    const files = attachments.filter((attachment) => !isViewable(attachment));

    const renderItem = (attachment: AttachmentPreview) => (
        <AttachmentItem
            key={attachment.id}
            attachment={attachment}
            asImage={isViewable(attachment)}
            onOpen={() => {
                setInitialIndex(images.indexOf(attachment));
                setOpened(true);
            }}
            onImageError={() => setFailedUrls((urls) => [...urls, attachment.url])}
            onRemove={onRemove ? () => onRemove(attachments.indexOf(attachment)) : undefined}
        />
    );

    return (
        <Stack gap="xs" w="100%">
            {images.length > 0 && <div className="attachment-images">{images.map(renderItem)}</div>}
            {files.length > 0 && <div className="attachment-files">{files.map(renderItem)}</div>}

            <AttachmentViewer
                images={images}
                initialIndex={initialIndex}
                opened={opened && images.length > 0}
                onClose={() => setOpened(false)}
            />
        </Stack>
    );
}
