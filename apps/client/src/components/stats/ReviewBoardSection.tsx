import { useState } from "react";
import { Skeleton, Stack, Text, Title } from "@mantine/core";
import { TournamentType } from "@tc/types/Tournament";
import { useTournaments } from "../../hooks/useTournaments";
import PaginatedListing from "../common/PaginatedListing";
import TournamentReviewBoard from "../tournaments/TournamentReviewBoard";
import { REVIEW_BOARD_STATUSES } from "../../constants";

interface IProps {
    type: TournamentType;
}

/** The tournaments listing's review board for the selected type; it shows what's in review now, so it ignores the range */
export default function ReviewBoardSection({ type }: IProps) {
    const [page, setPage] = useState(1);
    const { data, isLoading } = useTournaments({ type, status: REVIEW_BOARD_STATUSES.join(","), page });

    return (
        <Stack gap="xs">
            <Title order={4} className="header-border-left">
                Review board
            </Title>
            <PaginatedListing
                page={page}
                onPageChange={setPage}
                pages={data?.pages}
                isLoading={isLoading}
                isEmpty={!data?.tournaments?.length}
                skeleton={<Skeleton height={240} radius="md" />}
                empty={
                    <Text size="sm" c="dimmed">
                        Nothing is in review, waiting on changes or on hold right now
                    </Text>
                }>
                {data?.tournaments && <TournamentReviewBoard tournaments={data.tournaments} />}
            </PaginatedListing>
        </Stack>
    );
}
