import { Table } from "@mantine/core";
import { IDurationSummary } from "@tc/types/Stats";
import { formatDays } from "./statsFormat";

interface IProps {
    rows: { label: string; summary: IDurationSummary }[];
}

/** Median, average and count for each duration */
export default function DurationTable({ rows }: IProps) {
    return (
        <Table>
            <Table.Thead>
                <Table.Tr>
                    <Table.Th>Stage</Table.Th>
                    <Table.Th ta="right">Median</Table.Th>
                    <Table.Th ta="right">Average</Table.Th>
                    <Table.Th ta="right">Count</Table.Th>
                </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
                {rows.map(({ label, summary }) => (
                    <Table.Tr key={label}>
                        <Table.Td>{label}</Table.Td>
                        <Table.Td ta="right">{formatDays(summary.medianDays)}</Table.Td>
                        <Table.Td ta="right">{formatDays(summary.averageDays)}</Table.Td>
                        <Table.Td ta="right">{summary.count}</Table.Td>
                    </Table.Tr>
                ))}
            </Table.Tbody>
        </Table>
    );
}
