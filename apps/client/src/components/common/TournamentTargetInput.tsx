import { Checkbox, Stack, TextInput } from "@mantine/core";
import utils from "@tc/utils/client";
import AlertText from "./AlertText";
import TournamentSearch from "./TournamentSearch";
import { TournamentTarget, TournamentTargetRules, validateTournamentTarget } from "./tournamentTarget";

interface IProps extends TournamentTargetRules {
    value: TournamentTarget;
    onChange: (value: TournamentTarget) => void;
    noun?: "Tournament" | "Contest";
    label?: string;
    allowUnlisted?: boolean;
    showErrors: boolean;
    disabled?: boolean;
}

export default function TournamentTargetInput({
    value,
    onChange,
    noun = "Tournament",
    label = noun,
    required,
    requireForumLink,
    allowUnlisted = true,
    showErrors,
    disabled,
}: IProps) {
    const errors = showErrors ? validateTournamentTarget(value, { required, requireForumLink }) : {};
    const link = value.link.trim();

    return (
        <Stack gap="xs">
            {value.isUnlisted ? (
                <>
                    <TextInput
                        label={`${noun} Name`}
                        placeholder={`Enter ${noun.toLowerCase()} name...`}
                        value={value.name}
                        onChange={(event) => onChange({ ...value, name: event.currentTarget.value })}
                        error={errors.name}
                        withAsterisk
                        disabled={disabled}
                    />
                    <TextInput
                        label={requireForumLink ? `${noun} Forum URL` : `${noun} Link`}
                        placeholder={
                            requireForumLink ? "https://osu.ppy.sh/community/forums/topics/..." : "https://..."
                        }
                        value={value.link}
                        onChange={(event) => onChange({ ...value, link: event.currentTarget.value })}
                        error={errors.link}
                        withAsterisk={requireForumLink}
                        disabled={disabled}
                    />
                    {!requireForumLink && utils.isValidUrl(link) && !utils.isOsuForumLink(link) && (
                        <AlertText type="warning">This isn't an osu! forum URL. Is that intentional?</AlertText>
                    )}
                </>
            ) : (
                <TournamentSearch
                    label={label}
                    value={value.tournament}
                    onChange={(tournament) => onChange({ ...value, tournament })}
                    error={errors.tournament}
                    required={required}
                    disabled={disabled}
                />
            )}
            {allowUnlisted && (
                <Checkbox
                    size="xs"
                    label={`This ${noun.toLowerCase()} doesn't exist on the website`}
                    checked={value.isUnlisted}
                    onChange={(event) => onChange({ ...value, isUnlisted: event.currentTarget.checked })}
                    disabled={disabled}
                />
            )}
        </Stack>
    );
}
