import dayjs from "@tc/utils/dayjs";
import { Badge, BadgeVariant, Tooltip, type MantineSize } from "@mantine/core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

interface IPropTypes {
    date: Date;
    /** Text before the relative time, e.g. "Due" in 3 days */
    label?: string;
    variant?: BadgeVariant;
    size?: MantineSize;
}

export default function DueDateBadge({ date, label = "Due", variant = "filled", size }: IPropTypes) {
    const getDueDateColor = (): string => {
        const deadline = dayjs(date);
        const now = dayjs();
        if (deadline.isBefore(now)) return "danger";
        if (deadline.isBefore(now.add(24, "hours"))) return "warning";
        return "success";
    };

    return (
        <Tooltip label={dayjs(date).format("LLL")}>
            <Badge color={getDueDateColor()} variant={variant} size={size}>
                <FontAwesomeIcon icon="clock" /> {label} {dayjs(date).fromNow()}
            </Badge>
        </Tooltip>
    );
}
