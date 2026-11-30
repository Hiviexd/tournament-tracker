import { Group, SegmentedControl, Stack, Tabs } from "@mantine/core";
import { useSearchParams } from "react-router-dom";
import { useAtom } from "jotai";
import { TOURNAMENT_TYPES, TournamentType } from "@tc/types/Tournament";
import { STATS_RANGE_LABELS, STATS_RANGES, StatsRange } from "@tc/types/Stats";
import { loggedInUserAtom } from "../store/atoms";
import TournamentStatsTab from "../components/stats/TournamentStatsTab";
import ReviewStatsTab from "../components/stats/ReviewStatsTab";
import TicketStatsTab from "../components/stats/TicketStatsTab";

const TABS = ["tournaments", "reviews", "tickets"] as const;
type StatsTab = (typeof TABS)[number];

const DEFAULT_RANGE: StatsRange = "6m";

/** Same look as the mode switch in the assets previewer's in-game banners tab */
const SWITCH_STYLES = {
    root: {
        backgroundColor: "var(--mantine-color-primary-11)",
        border: "1px solid var(--mantine-color-default-border)",
        boxShadow: "0 4px 8px rgba(0, 0, 0, 0.2)",
    },
};

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
    // SAFETY: the value is only returned after checking it is one of the allowed strings
    return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export default function StatsPage() {
    const [user] = useAtom(loggedInUserAtom);
    const [searchParams, setSearchParams] = useSearchParams();

    const tab = pick<StatsTab>(searchParams.get("tab"), TABS) ?? "tournaments";
    const type =
        pick<TournamentType>(searchParams.get("type"), TOURNAMENT_TYPES) ??
        (user?.isContestCommittee && !user?.isTournamentCommittee ? "contest" : "tournament");
    const range = pick<StatsRange>(searchParams.get("range"), STATS_RANGES) ?? DEFAULT_RANGE;

    const update = (key: "tab" | "type" | "range", value: string | null) => {
        if (!value) return;
        const next = new URLSearchParams(searchParams);
        next.set(key, value);
        setSearchParams(next, { replace: true });
    };

    return (
        <Tabs value={tab} onChange={(value) => update("tab", value)} keepMounted={false}>
            <Tabs.List>
                <Tabs.Tab value="tournaments">Tournaments</Tabs.Tab>
                <Tabs.Tab value="reviews">Reviews</Tabs.Tab>
                <Tabs.Tab value="tickets">Tickets & Reports</Tabs.Tab>
            </Tabs.List>

            <Stack gap="lg" mt="md">
                <Group justify="space-between" gap="sm">
                    <SegmentedControl
                        color="primary"
                        withItemsBorders={false}
                        value={type}
                        onChange={(value) => update("type", value)}
                        data={[
                            { label: "Tournaments", value: "tournament" },
                            { label: "Contests", value: "contest" },
                        ]}
                        styles={SWITCH_STYLES}
                    />
                    <SegmentedControl
                        color="primary"
                        withItemsBorders={false}
                        value={range}
                        onChange={(value) => update("range", value)}
                        data={STATS_RANGES.map((r) => ({ label: STATS_RANGE_LABELS[r], value: r }))}
                        styles={SWITCH_STYLES}
                    />
                </Group>

                <Tabs.Panel value="tournaments">
                    <TournamentStatsTab type={type} range={range} />
                </Tabs.Panel>
                <Tabs.Panel value="reviews">
                    <ReviewStatsTab type={type} range={range} />
                </Tabs.Panel>
                <Tabs.Panel value="tickets">
                    <TicketStatsTab type={type} range={range} />
                </Tabs.Panel>
            </Stack>
        </Tabs>
    );
}
