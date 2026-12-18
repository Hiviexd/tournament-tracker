import { Anchor, Avatar, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router-dom";
import { BarChart, DonutChart } from "@mantine/charts";
import { TournamentType } from "@tc/types/Tournament";
import { IStatsPeriod } from "@tc/types/Stats";
import { useTicketStats } from "../../hooks/useStats";
import AlertText from "../common/AlertText";
import StatTile from "./StatTile";
import StatsCard from "./StatsCard";
import RankList from "./RankList";
import DurationTable from "./DurationTable";
import { StatsTabSkeleton } from "./TournamentStatsTab";
import { formatDays, formatMonth, formatPercent } from "./statsFormat";

interface IProps {
    type: TournamentType;
    period: IStatsPeriod;
}

const SERIES_COLORS = { ticket: "blue.6", report: "warning.6" } as const;
const TARGET_COLORS = { user: "success", tournament: "orange" } as const;

export default function TicketStatsTab({ type, period }: IProps) {
    const { data, isLoading } = useTicketStats(type, period);

    if (isLoading) return <StatsTabSkeleton />;
    if (!data?.opened) return <AlertText type="danger">Failed to load ticket stats!</AlertText>;

    const { now, opened, firstResponse, conclusion, conversation } = data;
    const noun = type === "tournament" ? "tournaments" : "contests";
    const openedPerMonth = data.openedPerMonth.map((m) => ({ ...m, month: formatMonth(m.month) }));
    const reportTargets = [
        { name: "Users", value: data.reportTargets.user, color: TARGET_COLORS.user },
        {
            name: type === "tournament" ? "Tournaments" : "Contests",
            value: data.reportTargets.tournament,
            color: TARGET_COLORS.tournament,
        },
    ].filter((target) => target.value);

    return (
        <Stack gap="lg">
            <Stack gap="xs">
                <Title order={4} className="header-border-left">
                    Right now
                </Title>
                <SimpleGrid cols={{ base: 2, md: 5 }}>
                    <StatTile label="Open tickets" value={now.openTickets} icon="envelope" color="info" />
                    <StatTile label="Open reports" value={now.openReports} icon="flag" color="orange" />
                    <StatTile
                        label="Awaiting first reply"
                        value={now.awaitingFirstReply.tickets + now.awaitingFirstReply.reports}
                        hint={`${now.awaitingFirstReply.tickets} tickets · ${now.awaitingFirstReply.reports} reports`}
                        icon="comments"
                        color="danger"
                    />
                    <StatTile label="Snoozed" value={now.snoozed} icon="clock" color="gray" />
                    <StatTile
                        label="Oldest open"
                        value={
                            now.oldestOpen ? (
                                <Anchor component={Link} to={`/${now.oldestOpen.type}s/${now.oldestOpen.id}`} inherit>
                                    {formatDays(now.oldestOpen.days)}
                                </Anchor>
                            ) : (
                                "—"
                            )
                        }
                        hint={now.oldestOpen?.title}
                        truncateHint
                        icon="inbox"
                        color="warning"
                    />
                </SimpleGrid>
            </Stack>

            <Stack gap="xs">
                <Title order={4} className="header-border-left">
                    Opened in this range
                </Title>
                <SimpleGrid cols={{ base: 2, md: 3 }}>
                    <StatTile label="Tickets" value={opened.tickets} icon="envelope" color="info" />
                    <StatTile
                        label="Reports"
                        value={opened.reports}
                        icon="flag"
                        color="orange"
                        hint={opened.importedReports ? `${opened.importedReports} imported` : undefined}
                    />
                    <StatTile
                        label="First response"
                        value={formatDays(firstResponse.all.medianDays)}
                        hint={`${formatDays(firstResponse.all.averageDays)} average`}
                        info="Median time from opening to the first committee reply"
                    />
                    <StatTile
                        label="Time to close"
                        value={formatDays(conclusion.all.medianDays)}
                        hint={`${formatDays(conclusion.all.averageDays)} average`}
                        info="Median time from opening to the final close, for those closed in this range"
                    />
                    <StatTile label="Replied within a day" value={formatPercent(data.respondedWithinDayRate)} />
                    <StatTile
                        label="Messages per thread"
                        value={conversation.medianMessages ?? "—"}
                        info="Median messages per ticket or report"
                        tooltipInline
                    />
                </SimpleGrid>
            </Stack>

            <SimpleGrid cols={{ base: 1, md: 2 }}>
                <StatsCard title="Opened per month">
                    {openedPerMonth.length ? (
                        <BarChart
                            h={260}
                            data={openedPerMonth}
                            dataKey="month"
                            type="stacked"
                            withLegend
                            legendProps={{ verticalAlign: "bottom" }}
                            series={[
                                { name: "ticket", label: "Tickets", color: SERIES_COLORS.ticket },
                                { name: "report", label: "Reports", color: SERIES_COLORS.report },
                            ]}
                            tickLine="y"
                            gridAxis="y"
                        />
                    ) : (
                        <Text size="sm" c="dimmed">
                            Nothing opened in this range
                        </Text>
                    )}
                </StatsCard>

                <StatsCard title="Response times">
                    <DurationTable
                        rows={[
                            { label: "Tickets: first response", summary: firstResponse.ticket },
                            { label: "Tickets: time to close", summary: conclusion.ticket },
                            { label: "Reports: first response", summary: firstResponse.report },
                            { label: "Reports: time to close", summary: conclusion.report },
                        ]}
                    />
                </StatsCard>
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, md: 3 }}>
                <StatsCard title="Report targets">
                    {reportTargets.length ? (
                        <DonutChart
                            data={reportTargets}
                            size={200}
                            thickness={30}
                            // the root defaults to a fixed width (chart + labels + legend) that overflows narrow cards;
                            // at full width the chart centers itself
                            styles={{ root: { width: "100%", minWidth: 0 } }}
                            chartLabel={opened.reports}
                            withTooltip
                            withLabels
                            withLabelsLine
                            labelsType="value"
                            withLegend
                            legendProps={{ verticalAlign: "bottom" }}
                        />
                    ) : (
                        <Text size="sm" c="dimmed">
                            No reports in this range
                        </Text>
                    )}
                </StatsCard>

                <StatsCard title="Most reported users">
                    <RankList
                        items={data.mostReportedUsers.map((r) => ({
                            key: r.userId,
                            label: (
                                <Group gap={6} wrap="nowrap" component="span">
                                    <Avatar src={`https://a.ppy.sh/${r.osuId}`} size={20} radius="sm" />
                                    <Anchor
                                        href={`https://osu.ppy.sh/users/${r.osuId}`}
                                        target="_blank"
                                        rel="noopener noreferrer">
                                        {r.username}
                                    </Anchor>
                                </Group>
                            ),
                            count: r.count,
                        }))}
                        emptyText="No user reports in this range"
                    />
                </StatsCard>

                <StatsCard title={`Most reported ${noun}`}>
                    <RankList
                        items={data.mostReportedTournaments.map((t) => ({
                            key: t.key,
                            label: t.tournamentId ? (
                                <Anchor component={Link} to={`/tournaments/${t.tournamentId}`} inherit>
                                    {t.name}
                                </Anchor>
                            ) : t.forumUrl ? (
                                <Anchor href={t.forumUrl} target="_blank" rel="noopener noreferrer" inherit>
                                    {t.name}
                                </Anchor>
                            ) : (
                                t.name
                            ),
                            count: t.count,
                        }))}
                        emptyText={`No ${noun} reports in this range`}
                    />
                </StatsCard>
            </SimpleGrid>
        </Stack>
    );
}
