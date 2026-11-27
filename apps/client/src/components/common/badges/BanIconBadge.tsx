import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Tooltip, Badge, type BadgeProps } from "@mantine/core";
import { IInfringement } from "@tc/types/Infringement";

interface IPropTypes extends BadgeProps {
    infringement: IInfringement;
    osuId: number;
}

/** Short description of an active infringement, e.g. "Indefinite ban" */
export function getInfringementLabel(infringement: IInfringement): string {
    return `${infringement.isIndefinite ? "Indefinite" : "Active"} ${infringement.typeString}`;
}

export default function BanIconBadge({ infringement, osuId, ...props }: IPropTypes) {
    return (
        <Tooltip label={getInfringementLabel(infringement)} zIndex={1000}>
            <Badge
                component="a"
                href={`/watchlist?user=${osuId}`}
                target="_blank"
                rel="noopener noreferrer"
                variant="light"
                color="danger"
                size="sm"
                ml={4}
                onClick={(e) => e.stopPropagation()}
                {...props}
                style={{ cursor: "pointer", ...props.style }}>
                <FontAwesomeIcon icon="gavel" />
            </Badge>
        </Tooltip>
    );
}
