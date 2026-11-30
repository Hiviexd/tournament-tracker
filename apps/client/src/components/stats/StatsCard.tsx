import { Card, Text, Title } from "@mantine/core";

interface IProps {
    title: string;
    description?: React.ReactNode;
    children: React.ReactNode;
}

export default function StatsCard({ title, description, children }: IProps) {
    return (
        <Card withBorder padding="md">
            <Title order={5} className="header-border-left">
                {title}
            </Title>
            {description && (
                <Text size="xs" c="dimmed" mt={2}>
                    {description}
                </Text>
            )}
            <div style={{ marginTop: "var(--mantine-spacing-md)" }}>{children}</div>
        </Card>
    );
}
