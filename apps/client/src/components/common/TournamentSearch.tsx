import { useState } from "react";
import { ActionIcon, Combobox, Group, InputBase, Loader, Text, useCombobox } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { ILinkedTournament } from "@tc/types/Tournament";
import { useTournamentSearch } from "../../hooks/useTournaments";
import { cssVars } from "../../themes/cssVars";
import GameModeIcon from "./GameModeIcon";
import TournamentTypeBadge from "./badges/TournamentTypeBadge";

interface IProps {
    value: ILinkedTournament | null;
    onChange: (tournament: ILinkedTournament | null) => void;
    label?: string;
    error?: string;
    required?: boolean;
    disabled?: boolean;
}

function TournamentOption({ tournament }: { tournament: ILinkedTournament }) {
    return (
        <Group gap="xs" wrap="nowrap">
            <TournamentTypeBadge type={tournament.type} size="sm" />
            <GameModeIcon mode={[...tournament.modes]} noTooltip />
            <Text size="sm" truncate style={{ flex: 1, minWidth: 0 }}>
                {tournament.name}
            </Text>
        </Group>
    );
}

export default function TournamentSearch({ value, onChange, label, error, required, disabled }: IProps) {
    const [search, setSearch] = useState("");
    const [debouncedSearch] = useDebouncedValue(search.trim(), 400);
    const { data, isLoading } = useTournamentSearch(debouncedSearch);
    const tournaments = Array.isArray(data) ? data : [];
    const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });

    const isSearchComplete = !!debouncedSearch && search.trim() === debouncedSearch && !isLoading;

    const handleSelect = (tournament: ILinkedTournament | null) => {
        onChange(tournament);
        setSearch("");
        combobox.closeDropdown();
    };

    if (value) {
        return (
            <InputBase
                component="div"
                label={label}
                withAsterisk={required}
                error={error}
                disabled={disabled}
                rightSection={
                    <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        aria-label="Clear tournament"
                        disabled={disabled}
                        onClick={() => handleSelect(null)}>
                        <FontAwesomeIcon icon="times" />
                    </ActionIcon>
                }
                styles={{ input: { display: "flex", alignItems: "center" }, wrapper: { minWidth: 0 } }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <TournamentOption tournament={value} />
                </div>
            </InputBase>
        );
    }

    return (
        <Combobox
            store={combobox}
            onOptionSubmit={(id) => handleSelect(tournaments.find((t) => String(t._id) === id) ?? null)}>
            <Combobox.Target>
                <InputBase
                    label={label}
                    withAsterisk={required}
                    error={error}
                    disabled={disabled}
                    placeholder="Search by name or forum URL..."
                    value={search}
                    onChange={(event) => {
                        setSearch(event.currentTarget.value);
                        combobox.openDropdown();
                    }}
                    onClick={() => combobox.openDropdown()}
                    onFocus={() => combobox.openDropdown()}
                    onBlur={() => combobox.closeDropdown()}
                    onKeyDown={(event) => {
                        if (event.key !== "Enter" || combobox.getSelectedOptionIndex() !== -1) return;
                        event.preventDefault();
                        if (isSearchComplete && tournaments.length > 0) handleSelect(tournaments[0]);
                    }}
                    rightSection={isLoading ? <Loader size="xs" /> : <Combobox.Chevron />}
                    rightSectionPointerEvents="none"
                />
            </Combobox.Target>
            <Combobox.Dropdown hidden={!isSearchComplete}>
                <Combobox.Options>
                    {tournaments.map((tournament) => (
                        <Combobox.Option
                            value={String(tournament._id)}
                            key={String(tournament._id)}
                            className="tournament-search-option"
                            mod={{ banner: !!tournament.bannerUrl }}
                            style={
                                tournament.bannerUrl
                                    ? cssVars({ "--banner": `url(${JSON.stringify(tournament.bannerUrl)})` })
                                    : undefined
                            }>
                            <TournamentOption tournament={tournament} />
                        </Combobox.Option>
                    ))}
                    {tournaments.length === 0 && <Combobox.Empty>No tournaments found</Combobox.Empty>}
                </Combobox.Options>
            </Combobox.Dropdown>
        </Combobox>
    );
}
