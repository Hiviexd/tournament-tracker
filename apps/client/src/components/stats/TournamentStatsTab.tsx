import { Anchor, Avatar, Group, SimpleGrid, Skeleton, Stack, Text, Title } from "@mantine/core";
import { BarChart } from "@mantine/charts";
import utils from "@tc/utils/client";
import { TournamentType } from "@tc/types/Tournament";
import { IStatsPeriod } from "@tc/types/Stats";
import { useTournamentStats } from "../../hooks/useStats";
import CountryFlag from "../common/CountryFlag";
import GameModeIcon from "../common/GameModeIcon";
import TournamentStatusBadge from "../common/badges/TournamentStatusBadge";
import AlertText from "../common/AlertText";
import StatTile from "./StatTile";
import StatsCard from "./StatsCard";
import RankList from "./RankList";
import DurationTable from "./DurationTable";
import { formatMonth, formatPercent, MODE_NAMES } from "./statsFormat";

interface IProps {
    type: TournamentType;
    period: IStatsPeriod;
}

export function StatsTabSkeleton() {
    return (
        <Stack gap="md">
            <SimpleGrid cols={{ base: 2, md: 4 }}>
                {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} height={96} radius="md" />
                ))}
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, md: 2 }}>
                <Skeleton height={300} radius="md" />
                <Skeleton height={300} radius="md" />
            </SimpleGrid>
        </Stack>
    );
}

export default function TournamentStatsTab({ type, period }: IProps) {
    const { data, isLoading } = useTournamentStats(type, period);
    const noun = type === "tournament" ? "tournaments" : "contests";

    if (isLoading) return <StatsTabSkeleton />;
    if (!data?.requested) return <AlertText type="danger">Failed to load {type} stats!</AlertText>;

    const { now, requested, pipeline } = data;
    const requestsPerMonth = data.requestsPerMonth.map((m) => ({ ...m, month: formatMonth(m.month) }));
    const decisionsPerMonth = data.decisionsPerMonth.map((m) => ({ ...m, month: formatMonth(m.month) }));
    const statusStyle = utils.getTournamentStatusStyles;

    return (
        <Stack gap="lg">
            <Stack gap="xs">
                <Title order={4} className="header-border-left">
                    Right now
                </Title>
                <SimpleGrid cols={{ base: 2, md: 4 }}>
                    <StatTile
                        label="In review"
                        value={now.inReview}
                        icon={statusStyle("reviewOngoing").icon}
                        color={statusStyle("reviewOngoing").color}
                    />
                    <StatTile
                        label="Changes requested"
                        value={now.changesRequested}
                        icon={statusStyle("changesRequested").icon}
                        color={statusStyle("changesRequested").color}
                    />
                    <StatTile
                        label="On hold"
                        value={now.onHold}
                        icon={statusStyle("onHold").icon}
                        color={statusStyle("onHold").color}
                    />
                    <StatTile
                        label="Overdue"
                        value={now.overdue}
                        icon="exclamation-triangle"
                        color="danger"
                        info="In review for 7 days or more"
                        tooltipInline
                    />
                </SimpleGrid>
            </Stack>

            <Stack gap="xs">
                <Title order={4} className="header-border-left">
                    Requested in this range
                </Title>
                <SimpleGrid cols={{ base: 2, md: 4 }}>
                    <StatTile
                        label="Requests"
                        value={requested.total}
                        icon={statusStyle("supportRequestReceived").icon}
                        color={statusStyle("supportRequestReceived").color}
                        hint={requested.imported ? `${requested.imported} imported from the sheet` : undefined}
                    />
                    <StatTile
                        label="Approved"
                        value={requested.approved}
                        icon={statusStyle("badgeApproved").icon}
                        color={statusStyle("badgeApproved").color}
                    />
                    <StatTile
                        label="Rejected"
                        value={requested.rejected}
                        icon={statusStyle("badgeRejected").icon}
                        color={statusStyle("badgeRejected").color}
                        hint={
                            requested.noBadgeRequested ? `${requested.noBadgeRequested} requested no badge` : undefined
                        }
                    />
                    <StatTile
                        label="Approval rate"
                        value={formatPercent(requested.approvalRate)}
                        icon="thumbs-up"
                        color="info"
                        info="Approved out of approved + rejected"
                        tooltipInline
                    />
                </SimpleGrid>
            </Stack>

            <SimpleGrid cols={{ base: 1, md: 2 }}>
                <StatsCard title="Requests per month" description={`New ${noun} by the date they were requested`}>
                    {requestsPerMonth.length ? (
                        <BarChart
                            h={260}
                            data={requestsPerMonth}
                            dataKey="month"
                            series={[{ name: "count", label: "Requests", color: "primary.6" }]}
                            tickLine="y"
                            gridAxis="y"
                        />
                    ) : (
                        <Text size="sm" c="dimmed">
                            No requests in this range
                        </Text>
                    )}
                </StatsCard>

                <StatsCard
                    title="Decisions per month"
                    description="Badge decisions by the date they were made. Website-created only">
                    {decisionsPerMonth.length ? (
                        <BarChart
                            h={260}
                            data={decisionsPerMonth}
                            dataKey="month"
                            type="stacked"
                            withLegend
                            legendProps={{ verticalAlign: "bottom" }}
                            series={[
                                { name: "approved", label: "Approved", color: "success.6" },
                                { name: "rejected", label: "Rejected", color: "danger.6" },
                            ]}
                            tickLine="y"
                            gridAxis="y"
                        />
                    ) : (
                        <Text size="sm" c="dimmed">
                            No decisions in this range
                        </Text>
                    )}
                </StatsCard>
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, md: 2 }}>
                <StatsCard title="Current status" description="Of the requests in this range">
                    <RankList
                        items={data.statusBreakdown.map((s) => ({
                            key: s.status,
                            label: <TournamentStatusBadge status={s.status} />,
                            count: s.count,
                            color: `${statusStyle(s.status).color}.6`,
                        }))}
                    />
                </StatsCard>

                <StatsCard
                    title="Time to decision"
                    description="Website-created requests decided in this range, from their status history">
                    <DurationTable
                        rows={[
                            { label: "Request → review start", summary: pipeline.requestToReview },
                            { label: "Review start → decision", summary: pipeline.reviewToDecision },
                            { label: "Request → decision", summary: pipeline.requestToDecision },
                            { label: "Time in changes requested", summary: pipeline.inChangesRequested },
                            { label: "Time on hold", summary: pipeline.onHold },
                        ]}
                    />
                </StatsCard>
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
                <StatsCard title="Game modes">
                    <RankList
                        items={data.modes.map((m) => ({
                            key: m.mode,
                            label: (
                                <Group gap={4} wrap="nowrap" component="span">
                                    <GameModeIcon mode={m.mode} noTooltip />
                                    {MODE_NAMES[m.mode]}
                                </Group>
                            ),
                            count: m.count,
                        }))}
                    />
                </StatsCard>
                <StatsCard title="Top hosts">
                    <RankList
                        items={data.topHosts.map((h) => ({
                            key: h.userId,
                            label: (
                                <Group gap={6} wrap="nowrap" component="span">
                                    <Avatar src={`https://a.ppy.sh/${h.osuId}`} size={20} radius="sm" />
                                    <Anchor
                                        href={`https://osu.ppy.sh/users/${h.osuId}`}
                                        target="_blank"
                                        rel="noopener noreferrer">
                                        {h.username}
                                    </Anchor>
                                </Group>
                            ),
                            count: h.count,
                        }))}
                    />
                </StatsCard>
                <StatsCard title="Host countries">
                    <RankList
                        items={data.hostCountries.map((c) => ({
                            key: c.code,
                            label: (
                                <Group gap={6} wrap="nowrap" component="span">
                                    <CountryFlag country={{ code: c.code, name: c.name }} />
                                    {c.name}
                                </Group>
                            ),
                            count: c.count,
                        }))}
                    />
                </StatsCard>
                <StatsCard title="Top winners">
                    <RankList
                        items={data.topWinners.map((w) => ({
                            key: w.userId,
                            label: (
                                <Group gap={6} wrap="nowrap" component="span">
                                    <Avatar src={`https://a.ppy.sh/${w.osuId}`} size={20} radius="sm" />
                                    <Anchor
                                        href={`https://osu.ppy.sh/users/${w.osuId}`}
                                        target="_blank"
                                        rel="noopener noreferrer">
                                        {w.username}
                                    </Anchor>
                                </Group>
                            ),
                            count: w.count,
                        }))}
                    />
                </StatsCard>
            </SimpleGrid>
        </Stack>
    );
}
