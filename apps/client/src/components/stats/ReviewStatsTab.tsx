import { SimpleGrid, Stack, Text } from "@mantine/core";
import { BarChart } from "@mantine/charts";
import { TournamentType } from "@tc/types/Tournament";
import { IStatsPeriod } from "@tc/types/Stats";
import { useReviewStatsOverview } from "../../hooks/useStats";
import AlertText from "../common/AlertText";
import StatTile from "./StatTile";
import StatsCard from "./StatsCard";
import RankList from "./RankList";
import VerdictBar from "./VerdictBar";
import UserReviewStatsSection from "./UserReviewStatsSection";
import ReviewersTable from "./ReviewersTable";
import ReviewBoardSection from "./ReviewBoardSection";
import { StatsTabSkeleton } from "./TournamentStatsTab";
import { formatDays, formatMonth, formatPercent, VERDICT_META } from "./statsFormat";

interface IProps {
    type: TournamentType;
    period: IStatsPeriod;
}

export default function ReviewStatsTab({ type, period }: IProps) {
    const { data, isLoading } = useReviewStatsOverview(type, period);

    if (isLoading) return <StatsTabSkeleton />;
    if (!data?.totals) return <AlertText type="danger">Failed to load review stats!</AlertText>;

    const { totals } = data;
    const reviewsPerMonth = data.reviewsPerMonth.map((m) => ({ ...m, month: formatMonth(m.month) }));

    return (
        <Stack gap="lg">
            <SimpleGrid cols={{ base: 2, md: 5 }}>
                <StatTile label="Reviews" value={totals.reviews} />
                <StatTile
                    label="Reviewers"
                    value={totals.reviewers}
                    info="People who submitted at least one review in this range"
                />
                <StatTile label="Tournaments reviewed" value={totals.tournamentsReviewed} />
                <StatTile
                    label="Median turnaround"
                    value={formatDays(totals.turnaround.medianDays)}
                    hint={`${formatDays(totals.turnaround.averageDays)} average`}
                    info="From the reviewer's assignment to their review"
                />
                <StatTile
                    label="Within a week"
                    value={formatPercent(totals.withinWeekRate)}
                    info="Reviews submitted within 7 days of the reviewer's assignment"
                />
            </SimpleGrid>

            <StatsCard
                title="Verdicts"
                description="Each review's current verdict. Edits overwrite a review, so earlier verdicts aren't counted.">
                <VerdictBar verdicts={data.verdicts} />
            </StatsCard>

            <SimpleGrid cols={{ base: 1, md: 2 }}>
                <StatsCard title="Reviews per month">
                    {reviewsPerMonth.length ? (
                        <BarChart
                            h={260}
                            data={reviewsPerMonth}
                            dataKey="month"
                            type="stacked"
                            withLegend
                            legendProps={{ verticalAlign: "bottom" }}
                            series={(["approve", "changesRequested", "deny"] as const).map((vote) => ({
                                name: vote,
                                label: VERDICT_META[vote].label,
                                color: VERDICT_META[vote].color,
                            }))}
                            tickLine="y"
                            gridAxis="y"
                        />
                    ) : (
                        <Text size="sm" c="dimmed">
                            No reviews in this range
                        </Text>
                    )}
                </StatsCard>

                <StatsCard title="Turnaround" description="Days from assignment to review">
                    <BarChart
                        h={260}
                        data={data.turnaroundBuckets}
                        dataKey="label"
                        series={[{ name: "count", label: "Reviews", color: "primary.6" }]}
                        tickLine="y"
                        gridAxis="y"
                    />
                </StatsCard>
            </SimpleGrid>

            {/* keyed so switching type goes back to the first page */}
            <ReviewBoardSection key={type} type={type} />

            <StatsCard title="Reviewers">
                {data.reviewers.length ? (
                    <ReviewersTable reviewers={data.reviewers} />
                ) : (
                    <Text size="sm" c="dimmed">
                        Nobody reviewed or was assigned in this range
                    </Text>
                )}
            </StatsCard>

            <StatsCard title="Most missed checklist items">
                <RankList
                    items={data.checklistMisses.map((m) => ({
                        key: m.item,
                        label: `${m.item} (${formatPercent(m.rate)})`,
                        count: m.count,
                    }))}
                    emptyText="No unchecked items in this range"
                />
            </StatsCard>

            <UserReviewStatsSection type={type} period={period} options={data.reviewerOptions} />
        </Stack>
    );
}
