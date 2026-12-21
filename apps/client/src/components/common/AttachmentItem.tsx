import { ActionIcon, Text, UnstyledButton } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";
import { IAttachment } from "@tc/types/Attachment";
import { formatFileSize } from "@tc/utils/client";

export type AttachmentPreview = Pick<IAttachment, "id" | "originalName" | "url" | "type" | "size">;

interface IProps {
    attachment: AttachmentPreview;
    /** Render as an image thumbnail instead of a file row */
    asImage: boolean;
    onOpen: () => void;
    onImageError: () => void;
    onRemove?: () => void;
}

function splitFileName(name: string) {
    const dotIndex = name.lastIndexOf(".");
    if (dotIndex <= 0) return { stem: name, extension: "" };

    return { stem: name.slice(0, dotIndex), extension: name.slice(dotIndex) };
}

function getFileIcon(type: string): IconProp {
    if (type.startsWith("image/")) return "image";
    if (type.startsWith("text/")) return "file-alt";
    if (type.includes("zip") || type.includes("rar") || type === "application/octet-stream") return "file-archive";
    return "file";
}

export default function AttachmentItem({ attachment, asImage, onOpen, onImageError, onRemove }: IProps) {
    const { originalName, url, type, size } = attachment;
    const { stem, extension } = splitFileName(originalName);
    const details = [extension.slice(1).toUpperCase(), formatFileSize(size)].filter(Boolean).join(" · ");

    const removeButton = onRemove && (
        <ActionIcon
            className="attachment-remove"
            size={asImage ? "sm" : "md"}
            variant={asImage ? "filled" : "subtle"}
            color={asImage ? "dark" : "gray"}
            aria-label={`Remove ${originalName}`}
            onClick={onRemove}>
            <FontAwesomeIcon icon="xmark" />
        </ActionIcon>
    );

    if (asImage) {
        return (
            <div className="attachment-image">
                <UnstyledButton
                    className="attachment-image-button"
                    title={`${originalName} (${formatFileSize(size)})`}
                    aria-label={`View ${originalName}`}
                    onClick={onOpen}>
                    <img src={url} alt="" loading="lazy" onError={onImageError} />
                </UnstyledButton>
                {removeButton}
            </div>
        );
    }

    const opensInBrowser = type.startsWith("text/") || type.startsWith("image/");
    const content = (
        <>
            <FontAwesomeIcon icon={getFileIcon(type)} size="lg" fixedWidth className="attachment-file-icon" />
            <div className="attachment-file-info">
                <Text size="sm" className="attachment-file-name" title={originalName}>
                    <span>{stem}</span>
                    <span>{extension}</span>
                </Text>
                <Text size="xs" c="dimmed">
                    {details}
                </Text>
            </div>
        </>
    );

    // Removable files aren't uploaded yet, so there's nothing to open or download
    if (onRemove) {
        return (
            <div className="attachment-file">
                {content}
                {removeButton}
            </div>
        );
    }

    return (
        <a
            className="attachment-file"
            href={url}
            download={opensInBrowser ? undefined : originalName}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${opensInBrowser ? "Open" : "Download"} ${originalName}, ${details}`}>
            {content}
            <FontAwesomeIcon
                icon={opensInBrowser ? "up-right-from-square" : "download"}
                className="attachment-file-action"
            />
        </a>
    );
}
