import { Fragment } from "react";
import { Avatar, Badge, Card, Group, Loader, Stack, Text, Title, Tooltip } from "@mantine/core";
import { getInfringementLabel } from "../common/badges/BanIconBadge";
import { Link } from "react-router-dom";
import { ITournament } from "@tc/types/Tournament";
import GameModeIcon from "../common/GameModeIcon";
import HostsOverflowPill from "../common/HostsOverflowPill";
import TournamentStatusBadge from "../common/badges/TournamentStatusBadge";
import ReviewStatusBadge from "../common/badges/ReviewStatusBadge";
import { loggedInUserAtom } from "../../store/atoms";
import { useAtom } from "jotai";
import VoteCountBadge from "../common/badges/VoteCountBadge";
import TournamentTypeBadge from "../common/badges/TournamentTypeBadge";
import { useImageLoad } from "../../hooks/useImageLoad";
import { cssVars } from "../../themes/cssVars";

// Hosts named in the row; the rest go into the "+N" pill
const NAMED_HOSTS = 2;
const AVATAR_STACK = 3;

interface IProps {
    tournament: ITournament;
}

export default function TournamentCard({ tournament }: IProps) {
    const [user] = useAtom(loggedInUserAtom);
    const { loading, error } = useImageLoad(tournament.bannerUrl);
    const isMainReviewer = !!user && tournament.type === "contest" && tournament.mainReviewer?._id === user._id;
    const showReviewCount = user?.isCommittee && ["reviewOngoing", "changesRequested"].includes(tournament.status);

    // Use fallback image if there's an error or no banner URL
    const bannerImageUrl = error || !tournament.bannerUrl ? "/assets/default-banner.jpg" : tournament.bannerUrl;

    return (
        <Card
            shadow="sm"
            px="lg"
            py="md"
            radius="md"
            className="tournament-card"
            component={Link}
            to={`/tournaments/${tournament._id}`}
            data-active={tournament.isActive}
            mod={{ deleted: !!tournament.deletedAt }}
            style={cssVars({
                "--card-status-color": "var(--mantine-color-success-6)",
                "--banner-url": `url(${bannerImageUrl})`,
                "--banner-opacity": loading ? 0 : 1,
            })}>
            <div className="tournament-card-banner" />

            {loading && (
                <div className="tournament-card-loader">
                    <Loader size="xs" color="primary" />
                </div>
            )}

            <Group className="tournament-card-content" justify="space-between" align="center" gap="md" wrap="nowrap">
                <Stack gap={6} className="tournament-card-main">
                    <Group gap="xs" wrap="nowrap">
                        <Title order={4} className="tournament-card-title" lineClamp={1}>
                            {tournament.name}
                        </Title>
                        {isMainReviewer && (
                            <Badge color="primary" variant="light" size="sm" style={{ flexShrink: 0 }}>
                                Main reviewer
                            </Badge>
                        )}
                    </Group>

                    <Group gap="xs" wrap="nowrap">
                        <TournamentTypeBadge type={tournament.type} />
                        <GameModeIcon mode={tournament.modes} />
                        <Avatar.Group spacing={8} className="host-avatar-stack">
                            {tournament.hosts.slice(0, AVATAR_STACK).map((host) => (
                                <Avatar key={host.id} src={host.avatarUrl} size={22} />
                            ))}
                        </Avatar.Group>
                        <Text size="sm" fw={700} truncate className="tournament-card-hosts">
                            {tournament.hosts.slice(0, NAMED_HOSTS).map((host, i) => (
                                <Fragment key={host.id}>
                                    {i > 0 && ", "}
                                    {/* No room for the ban badge here, so sanctioned hosts are red with its tooltip */}
                                    {host.activeInfringement ? (
                                        <Tooltip label={getInfringementLabel(host.activeInfringement)}>
                                            <Text span inherit c="danger.5">
                                                {host.username}
                                            </Text>
                                        </Tooltip>
                                    ) : (
                                        host.username
                                    )}
                                </Fragment>
                            ))}
                        </Text>
                        <HostsOverflowPill hosts={tournament.hosts} shownCount={NAMED_HOSTS} />
                    </Group>
                </Stack>

                {/* justify comes from the stylesheet: right on desktop, left once the row stacks */}
                <Group gap="xs" className="tournament-card-status">
                    <TournamentStatusBadge status={tournament.status} />
                    {showReviewCount && (
                        <VoteCountBadge
                            voteCount={tournament.reviews.length}
                            totalVotes={tournament.assignedReviewers?.length || 2}
                            textOverride="reviews"
                            variant="light"
                        />
                    )}
                    <ReviewStatusBadge tournament={tournament} user={user} />
                </Group>
            </Group>
        </Card>
    );
}
