import { Group, SegmentedControl, Stack, Tabs, useMantineTheme } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { DatePickerInput } from "@mantine/dates";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useSearchParams } from "react-router-dom";
import { useAtom } from "jotai";
import { TOURNAMENT_TYPES, TournamentType } from "@tc/types/Tournament";
import { IStatsPeriod, STATS_RANGE_LABELS, STATS_RANGES, StatsRange } from "@tc/types/Stats";
import dayjs from "@tc/utils/dayjs";
import { loggedInUserAtom } from "../store/atoms";
import TournamentStatsTab from "../components/stats/TournamentStatsTab";
import ReviewStatsTab from "../components/stats/ReviewStatsTab";
import TicketStatsTab from "../components/stats/TicketStatsTab";

const TABS = ["tournaments", "reviews", "tickets"] as const;
type StatsTab = (typeof TABS)[number];

const DEFAULT_RANGE: StatsRange = "6m";
const DAY_FORMAT = "YYYY-MM-DD";

/** Range labels for narrow screens, where the full ones don't fit on one line */
const SHORT_RANGE_LABELS = {
    "3m": "3m",
    "6m": "6m",
    "1y": "1y",
    all: "All",
    custom: "Custom",
} as const satisfies Record<StatsRange, string>;

/** How many months back a custom range starts when switched to from each range */
const CUSTOM_PREFILL_MONTHS = { "3m": 3, "6m": 6, "1y": 12, all: 6, custom: 6 } as const satisfies Record<
    StatsRange,
    number
>;

/** A YYYY-MM-DD string, or null when it isn't one */
function parseDay(value: string | null): string | null {
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayjs(value, DAY_FORMAT, true).isValid() ? value : null;
}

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
    const theme = useMantineTheme();
    const isMobile = useMediaQuery(`(max-width: ${theme.breakpoints.xs})`);
    const rangeLabels = isMobile ? SHORT_RANGE_LABELS : STATS_RANGE_LABELS;

    const tab = pick<StatsTab>(searchParams.get("tab"), TABS) ?? "tournaments";
    const type =
        pick<TournamentType>(searchParams.get("type"), TOURNAMENT_TYPES) ??
        (user?.isContestCommittee && !user?.isTournamentCommittee ? "contest" : "tournament");
    const range = pick<StatsRange>(searchParams.get("range"), STATS_RANGES) ?? DEFAULT_RANGE;
    const today = dayjs().format(DAY_FORMAT);

    // a custom range always has both ends, in order; anything else in the URL falls back to the last 6 months
    const fromParam = parseDay(searchParams.get("from"));
    const toParam = parseDay(searchParams.get("to"));
    const customValid = !!fromParam && !!toParam && fromParam <= toParam;
    const period: IStatsPeriod =
        range === "custom"
            ? {
                  range,
                  from: customValid ? fromParam : dayjs().subtract(6, "month").format(DAY_FORMAT),
                  to: customValid ? toParam : today,
              }
            : { range };

    const update = (values: Partial<Record<"tab" | "type" | "range" | "from" | "to", string | null>>) => {
        const next = new URLSearchParams(searchParams);
        for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setSearchParams(next, { replace: true });
    };

    const changeRange = (value: string) => {
        if (value !== "custom") return update({ range: value, from: null, to: null });
        // start the custom range from the preset that was picked, ending today
        const months = CUSTOM_PREFILL_MONTHS[range];
        update({ range: value, from: dayjs().subtract(months, "month").format(DAY_FORMAT), to: today });
    };

    return (
        <Tabs value={tab} onChange={(value) => value && update({ tab: value })} keepMounted={false}>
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
                        onChange={(value) => update({ type: value })}
                        data={[
                            { label: "Tournaments", value: "tournament" },
                            { label: "Contests", value: "contest" },
                        ]}
                        styles={SWITCH_STYLES}
                    />
                    <Group gap="sm" w={isMobile ? "100%" : undefined}>
                        {period.range === "custom" && (
                            <Group gap="xs" wrap="nowrap" w={isMobile ? "100%" : undefined}>
                                <DatePickerInput
                                    aria-label="From"
                                    placeholder="From"
                                    valueFormat="MMM D, YYYY"
                                    leftSection={<FontAwesomeIcon icon="calendar" />}
                                    value={period.from}
                                    maxDate={period.to}
                                    onChange={(value) =>
                                        value && update({ from: dayjs(value).format(DAY_FORMAT), to: period.to })
                                    }
                                    w={isMobile ? undefined : 160}
                                    flex={isMobile ? 1 : undefined}
                                />
                                <FontAwesomeIcon icon="chevron-right" size="xs" />
                                <DatePickerInput
                                    aria-label="To"
                                    placeholder="To"
                                    valueFormat="MMM D, YYYY"
                                    leftSection={<FontAwesomeIcon icon="calendar" />}
                                    value={period.to}
                                    minDate={period.from}
                                    maxDate={today}
                                    onChange={(value) =>
                                        value && update({ from: period.from, to: dayjs(value).format(DAY_FORMAT) })
                                    }
                                    w={isMobile ? undefined : 160}
                                    flex={isMobile ? 1 : undefined}
                                />
                            </Group>
                        )}
                        <SegmentedControl
                            color="primary"
                            withItemsBorders={false}
                            value={range}
                            onChange={changeRange}
                            fullWidth={isMobile}
                            w={isMobile ? "100%" : undefined}
                            data={STATS_RANGES.map((r) => ({ label: rangeLabels[r], value: r }))}
                            styles={SWITCH_STYLES}
                        />
                    </Group>
                </Group>

                <Tabs.Panel value="tournaments">
                    <TournamentStatsTab type={type} period={period} />
                </Tabs.Panel>
                <Tabs.Panel value="reviews">
                    <ReviewStatsTab type={type} period={period} />
                </Tabs.Panel>
                <Tabs.Panel value="tickets">
                    <TicketStatsTab type={type} period={period} />
                </Tabs.Panel>
            </Stack>
        </Tabs>
    );
}
