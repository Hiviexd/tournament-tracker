import { Stack, Text } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useAtom, useAtomValue } from "jotai";
import dayjs from "@tc/utils/dayjs";
import { seasonalDateOverrideAtom, seasonalEffectsAtom } from "../../../store/atoms";
import { useActiveSeason } from "../../../hooks/useActiveSeason";

export default function SeasonalDateEditor() {
    const [dateOverride, setDateOverride] = useAtom(seasonalDateOverrideAtom);
    const seasonalEffects = useAtomValue(seasonalEffectsAtom);
    const activeSeason = useActiveSeason();

    return (
        <Stack gap="xs">
            <Text size="sm" fw={500}>
                Seasonal Effects Date
            </Text>

            <DatePickerInput
                label="Pretend today is"
                description="Not saved: resets on refresh"
                placeholder="Today"
                clearable
                value={dateOverride}
                onChange={(value) => setDateOverride(value ? dayjs(value).toDate() : null)}
            />

            <Text size="xs" c="dimmed">
                {seasonalEffects
                    ? `Active season: ${activeSeason ?? "none"}`
                    : "Seasonal effects are turned off in theme settings"}
            </Text>
        </Stack>
    );
}
