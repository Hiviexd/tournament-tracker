/**
 * OpenAPI 3.1 spec for Scalar docs at /api/docs.
 * Replaces: https://github.com/Hiviexd/tournament-tracker/wiki/API-Documentation
 */

const LAST_UPDATED = "2026-11-28";

const openApiSpec = {
    openapi: "3.1.0",
    info: {
        title: "Tournament Tracker API",
        version: `Last updated: ${LAST_UPDATED}`,
        description: `
Programmatic access to Tournament Tracker data. Access is controlled through API keys with scope-based permissions.

If you only need the Mappool Compliance API in a pooling sheet, see the [Compliance API Usage Example](https://github.com/Hiviexd/tournament-tracker/wiki/Compliance-API-Example-Usage) wiki article.

Issues or bugs: open a [GitHub issue](https://github.com/Hiviexd/tournament-tracker/issues) or contact **hivie** on Discord or [osu!](https://osu.ppy.sh/users/14102976).

## Authentication

All API requests (except service status) must include an API key:

\`\`\`
Authorization: Bearer YOUR_API_KEY
\`\`\`

Only the endpoints listed in this reference can be called with an API key.

## Creating an API Key

1. Log in to Tournament Tracker with your osu! account
2. Open **Settings → API Keys**
3. Provide a descriptive name and select the required scopes
4. Click **Generate API Key**

The raw key is shown **only once** after creation. Store it securely as it cannot be retrieved later.

## Scopes

| Scope | Description |
| --- | --- |
| \`compliance:read\` | Mappool compliance checking |
| \`tournaments:read\` | Tournament data and listings |
| \`votings:read\` | Public voting data and results |
| \`resources:read\` | Resource library |
| \`users:read\` | Your own user profile |
| \`tickets:read\` | Ticket/report data |

## Rate Limits

**100 requests per 10 minutes** per API key. Responses include standard rate limit headers:

- \`RateLimit-Limit\`
- \`RateLimit-Remaining\`
- \`RateLimit-Reset\`

If these limits block a legitimate use case, reach out on Discord (hivie) or [osu!](https://osu.ppy.sh/users/14102976).

## Pagination

List endpoints take a \`page\` query parameter. Page sizes are fixed per endpoint:

| Endpoint | Items per page |
| --- | --- |
| \`GET /api/tournaments\` | 30 |
| \`GET /api/votes\` | 10 |
| \`GET /api/resources\` | 20 |
| \`GET /api/tickets\` | 12 |

## Notes

- Responses only contain publicly visible data.
- Session/cookie auth used by the web app is out of scope here.
        `.trim(),
    },
    servers: [
        { url: "https://tcomm.hivie.tn", description: "Production" },
        { url: "/", description: "Current host" },
    ],
    tags: [
        { name: "Compliance", description: "Requires `compliance:read`" },
        { name: "Tournaments", description: "Requires `tournaments:read`" },
        {
            name: "Votings",
            description: "Requires `votings:read`. Only concluded public votes are available.",
        },
        { name: "Resources", description: "Requires `resources:read`" },
        { name: "Users", description: "Requires `users:read`" },
        {
            name: "Tickets",
            description:
                "Requires `tickets:read`. Tickets and reports share one entity, differentiated by `type`. " +
                "Tickets are public. Reports are only visible to the user who submitted them.",
        },
        { name: "Status", description: "Public endpoint" },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                description: "API key from Settings → API Keys (`Authorization: Bearer <key>`)",
            },
        },
        schemas: {
            Error: {
                type: "object",
                required: ["error"],
                properties: {
                    error: { type: "string" },
                },
            },
            GameMode: {
                type: "string",
                enum: ["osu", "taiko", "catch", "mania"],
            },
            TournamentType: {
                type: "string",
                enum: ["tournament", "contest"],
            },
            TournamentStatus: {
                type: "string",
                enum: [
                    "supportRequestReceived",
                    "screeningConcluded",
                    "reviewOngoing",
                    "changesRequested",
                    "onHold",
                    "badgeApproved",
                    "badgeRejected",
                    "noBadgeRequested",
                ],
            },
            TournamentState: {
                type: "string",
                enum: ["active", "archived", "concluded", "all"],
                description:
                    "`active` = ongoing, `archived`/`concluded` = finished. Omit (or use `all`) to return both.",
            },
            UserGroup: {
                type: "string",
                enum: ["user", "tc", "cc", "admin", "alm", "dev"],
            },
            Country: {
                type: "object",
                properties: {
                    code: { type: "string", description: "ISO 3166-1 alpha-2 country code" },
                    name: { type: "string" },
                },
            },
            Attachment: {
                type: "object",
                properties: {
                    _id: { type: "string" },
                    originalName: { type: "string" },
                    url: { type: "string" },
                    size: { type: "integer", description: "File size in bytes" },
                    type: { type: "string", description: "MIME type" },
                },
            },
            UserSummary: {
                type: "object",
                description: "User fields returned on nested relations (hosts, authors, targets, etc.)",
                properties: {
                    _id: { type: "string" },
                    osuId: { type: "integer" },
                    username: { type: "string" },
                    groups: { type: "array", items: { $ref: "#/components/schemas/UserGroup" } },
                    coverUrl: { type: "string" },
                    country: { $ref: "#/components/schemas/Country" },
                    avatarUrl: { type: "string" },
                    osuProfileUrl: { type: "string" },
                },
            },
            User: {
                type: "object",
                description: "Profile of the API key owner (`GET /api/users/me`).",
                properties: {
                    _id: { type: "string" },
                    osuId: { type: "integer" },
                    username: { type: "string" },
                    groups: { type: "array", items: { $ref: "#/components/schemas/UserGroup" } },
                    history: {
                        type: "array",
                        description: "Group membership history",
                        items: {
                            type: "object",
                            properties: {
                                date: { type: "string", format: "date-time" },
                                group: { $ref: "#/components/schemas/UserGroup" },
                                kind: { type: "string", enum: ["join", "leave"] },
                            },
                        },
                    },
                    discordId: { type: "string" },
                    isSubscribedToNews: { type: "boolean" },
                    coverUrl: { type: "string" },
                    country: { $ref: "#/components/schemas/Country" },
                    badgeValue: { type: "integer" },
                    avatarUrl: { type: "string" },
                    osuProfileUrl: { type: "string" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            ExtraLinkType: {
                type: "string",
                enum: [
                    "news",
                    "wiki",
                    "challonge",
                    "sheet",
                    "website",
                    "mappersguild",
                    "contest",
                    "discord",
                    "twitch",
                    "youtube",
                ],
            },
            TournamentExtraLink: {
                type: "object",
                properties: {
                    type: { $ref: "#/components/schemas/ExtraLinkType" },
                    name: { type: "string" },
                    url: { type: "string" },
                },
            },
            HostReview: {
                type: "object",
                description: "Anonymized review entry, only shown to hosts of a tournament with changes requested",
                properties: {
                    _id: { type: "string" },
                    vote: { type: "string", enum: ["changesRequested"] },
                    checklist: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                item: { type: "string" },
                                checked: { type: "boolean" },
                            },
                        },
                    },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            Tournament: {
                type: "object",
                properties: {
                    _id: { type: "string" },
                    name: { type: "string" },
                    modes: { type: "array", items: { $ref: "#/components/schemas/GameMode" } },
                    startDate: { type: ["string", "null"], format: "date-time" },
                    endDate: { type: ["string", "null"], format: "date-time" },
                    forumUrl: { type: "string" },
                    hosts: { type: "array", items: { $ref: "#/components/schemas/UserSummary" } },
                    type: { $ref: "#/components/schemas/TournamentType" },
                    status: { $ref: "#/components/schemas/TournamentStatus" },
                    isActive: { type: "boolean" },
                    bannerUrl: { type: "string" },
                    tags: { type: "array", items: { type: "string" } },
                    extraLinks: { type: "array", items: { $ref: "#/components/schemas/TournamentExtraLink" } },
                    statusString: { type: "string", description: "Human-readable `status`" },
                    isTournament: { type: "boolean" },
                    isContest: { type: "boolean" },
                    badges: {
                        type: "array",
                        description: "Badge images awarded for this tournament",
                        items: {
                            type: "object",
                            properties: {
                                _id: { type: "string" },
                                url: { type: "string" },
                            },
                        },
                    },
                    winners: { type: "array", items: { $ref: "#/components/schemas/UserSummary" } },
                    reviews: {
                        type: "array",
                        description:
                            "Always empty, except on `GET /api/tournaments/{tournamentId}` when you host the tournament " +
                            "and its status is `changesRequested`.",
                        items: { $ref: "#/components/schemas/HostReview" },
                    },
                    startedReviewAt: { type: "string", format: "date-time" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            TournamentListResponse: {
                type: "object",
                properties: {
                    tournaments: { type: "array", items: { $ref: "#/components/schemas/Tournament" } },
                    page: { type: "integer" },
                    total: { type: "integer", description: "Total number of matching items" },
                    pages: { type: "integer", description: "Total number of pages" },
                },
            },
            TournamentDetailResponse: {
                type: "object",
                properties: {
                    tournament: { $ref: "#/components/schemas/Tournament" },
                },
            },
            VotingCategory: {
                type: "string",
                enum: ["tournament", "user", "discussion"],
            },
            VotingType: {
                type: "string",
                enum: ["variable", "binary", "classic", "binary-strict", "ranked-choice"],
                description:
                    "`variable`: score each option from -5 to 5. " +
                    "`binary`: one score from -5 to 5 between two options. " +
                    "`classic`: pick one option. " +
                    "`binary-strict`: one score from -1 to 1. " +
                    "`ranked-choice`: score each option from -2 to 2.",
            },
            VoteData: {
                description: "Ballot contents; shape depends on the voting `type`",
                oneOf: [
                    {
                        type: "object",
                        title: "variable / ranked-choice",
                        properties: {
                            type: { type: "string", enum: ["variable", "ranked-choice"] },
                            scores: {
                                type: "array",
                                items: {
                                    type: "object",
                                    properties: {
                                        optionIndex: { type: "integer" },
                                        score: { type: "integer" },
                                    },
                                },
                            },
                        },
                    },
                    {
                        type: "object",
                        title: "binary / binary-strict",
                        properties: {
                            type: { type: "string", enum: ["binary", "binary-strict"] },
                            score: { type: "integer" },
                        },
                    },
                    {
                        type: "object",
                        title: "classic",
                        properties: {
                            type: { type: "string", enum: ["classic"] },
                            option: { type: "integer", description: "Index of the selected option" },
                        },
                    },
                ],
            },
            Vote: {
                type: "object",
                description: "An anonymous ballot (voter identity and comment are not exposed)",
                properties: {
                    _id: { type: "string" },
                    data: { $ref: "#/components/schemas/VoteData" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            LinkedTournament: {
                type: "object",
                properties: {
                    _id: { type: "string" },
                    name: { type: "string" },
                    type: { $ref: "#/components/schemas/TournamentType" },
                    modes: { type: "array", items: { $ref: "#/components/schemas/GameMode" } },
                    forumUrl: { type: "string" },
                    bannerUrl: { type: "string" },
                    isActive: { type: "boolean", description: "`false` once archived" },
                    startDate: { type: "string", format: "date-time" },
                },
            },
            Voting: {
                type: "object",
                description: "A concluded public vote. Ballots are anonymous.",
                properties: {
                    _id: { type: "string" },
                    title: { type: "string" },
                    publicDescription: { type: "string" },
                    category: { $ref: "#/components/schemas/VotingCategory" },
                    assignedGroups: { type: "array", items: { $ref: "#/components/schemas/UserGroup" } },
                    isActive: { type: "boolean" },
                    isPublic: { type: "boolean" },
                    type: { $ref: "#/components/schemas/VotingType" },
                    options: { type: "array", items: { type: "string" } },
                    votes: { type: "array", items: { $ref: "#/components/schemas/Vote" } },
                    requiredVotes: { type: "integer" },
                    forceFullParticipation: { type: "boolean" },
                    allowNeutralVotes: { type: "boolean" },
                    binaryStrictPassThreshold: { type: "number" },
                    targetUsers: { type: "array", items: { $ref: "#/components/schemas/UserSummary" } },
                    targetTournament: {
                        $ref: "#/components/schemas/LinkedTournament",
                        description: "Target tournament, if it's on the website (tournament votes only)",
                    },
                    targetTournamentName: { type: "string" },
                    targetTournamentLink: { type: "string" },
                    isSanctionVote: { type: "boolean" },
                    duration: { type: "integer", description: "Voting duration in days" },
                    isOverdue: { type: "boolean" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                    concludedAt: { type: "string", format: "date-time" },
                    deadline: { type: "string", format: "date-time" },
                },
            },
            VotingListResponse: {
                type: "object",
                properties: {
                    votings: { type: "array", items: { $ref: "#/components/schemas/Voting" } },
                    page: { type: "integer" },
                    total: { type: "integer", description: "Total number of matching items" },
                    pages: { type: "integer", description: "Total number of pages" },
                },
            },
            ResourceCategory: {
                type: "string",
                enum: ["discord", "tool", "guide", "spreadsheet", "article"],
            },
            ResourceType: {
                type: "string",
                enum: ["official", "community"],
            },
            Resource: {
                type: "object",
                properties: {
                    _id: { type: "string" },
                    title: { type: "string" },
                    description: { type: "string" },
                    author: {
                        $ref: "#/components/schemas/UserSummary",
                        description: "Omitted when the resource has no author",
                    },
                    category: { $ref: "#/components/schemas/ResourceCategory" },
                    type: { $ref: "#/components/schemas/ResourceType" },
                    link: { type: "string" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            ResourceListResponse: {
                type: "object",
                properties: {
                    resources: { type: "array", items: { $ref: "#/components/schemas/Resource" } },
                    pagination: {
                        type: "object",
                        properties: {
                            current: { type: "integer" },
                            total: { type: "integer", description: "Total number of pages" },
                        },
                    },
                },
            },
            TicketType: {
                type: "string",
                enum: ["ticket", "report"],
            },
            TicketMessage: {
                type: "object",
                properties: {
                    _id: { type: "string" },
                    author: {
                        description: "Populated user, or just the user ID when `isCommittee` is true",
                        oneOf: [{ $ref: "#/components/schemas/UserSummary" }, { type: "string" }],
                    },
                    content: { type: "string" },
                    isCommittee: { type: "boolean", description: "Sent on behalf of the committee" },
                    attachments: { type: "array", items: { $ref: "#/components/schemas/Attachment" } },
                    event: {
                        type: "string",
                        enum: ["close", "reopen"],
                        description: "Set when the message records a status change",
                    },
                    createdAt: { type: "string", format: "date-time" },
                },
            },
            Ticket: {
                type: "object",
                description: "Ticket or report",
                properties: {
                    _id: { type: "string" },
                    type: { $ref: "#/components/schemas/TicketType" },
                    title: { type: "string" },
                    assignedGroup: { $ref: "#/components/schemas/UserGroup" },
                    isActive: { type: "boolean" },
                    author: { $ref: "#/components/schemas/UserSummary" },
                    messages: { type: "array", items: { $ref: "#/components/schemas/TicketMessage" } },
                    targetUser: {
                        $ref: "#/components/schemas/UserSummary",
                        description: "Reported user (reports only)",
                    },
                    targetTournament: {
                        $ref: "#/components/schemas/LinkedTournament",
                        description: "Reported tournament, if it's on the website (reports only)",
                    },
                    targetTournamentName: { type: "string", description: "Reported tournament (reports only)" },
                    targetTournamentLink: { type: "string", description: "Reported tournament (reports only)" },
                    lastResponseAt: { type: "string", format: "date-time" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            TicketListResponse: {
                type: "object",
                properties: {
                    tickets: { type: "array", items: { $ref: "#/components/schemas/Ticket" } },
                    page: { type: "integer" },
                    total: { type: "integer", description: "Total number of matching items" },
                    pages: { type: "integer", description: "Total number of pages" },
                },
            },
            ValidationResult: {
                type: "object",
                properties: {
                    beatmapIds: { type: "array", items: { type: "integer" } },
                    beatmapsetId: { type: "integer" },
                    complianceStatus: {
                        type: "integer",
                        enum: [0, 1, 2],
                        description: "0 = OK, 1 = potentially disallowed, 2 = disallowed",
                    },
                    complianceStatusString: { type: "string" },
                    complianceFailureReason: {
                        type: "integer",
                        enum: [0, 1, 2, 3, 4],
                        description:
                            "0 = DMCA, 1 = disallowed artist, 2 = disallowed source, " +
                            "3 = disallowed by rightsholder, 4 = FA tracks only",
                    },
                    complianceFailureReasonString: { type: "string" },
                    notes: { type: "string" },
                    cover: { type: "string" },
                    artist: { type: "string" },
                    title: { type: "string" },
                    ownerId: { type: "integer" },
                    ownerUsername: { type: "string" },
                    status: { type: "string" },
                },
            },
            ValidateBeatmapsResponse: {
                type: "object",
                properties: {
                    message: { type: "string" },
                    allowed: { type: "array", items: { $ref: "#/components/schemas/ValidationResult" } },
                    partial: { type: "array", items: { $ref: "#/components/schemas/ValidationResult" } },
                    disallowed: { type: "array", items: { $ref: "#/components/schemas/ValidationResult" } },
                    errors: {
                        type: "array",
                        items: { type: "string" },
                        description: "Beatmap IDs that were not found / failed lookup",
                    },
                },
            },
            StatusInfo: {
                type: "object",
                required: ["status", "version", "osuApi"],
                properties: {
                    status: {
                        type: "string",
                        enum: ["healthy", "degraded", "unhealthy"],
                        description: "Overall health. degraded = osu! API down; unhealthy = database disconnected.",
                    },
                    version: {
                        type: "object",
                        properties: {
                            hash: { type: "string" },
                            message: { type: "string" },
                            branchStatus: {
                                type: "object",
                                description: "Only included in preview environments",
                                properties: {
                                    currentBranch: { type: "string" },
                                    ahead: { type: "integer" },
                                    behind: { type: "integer" },
                                },
                            },
                        },
                    },
                    osuApi: {
                        type: "object",
                        properties: {
                            status: { type: "string", enum: ["healthy", "down"] },
                            since: {
                                type: ["string", "null"],
                                format: "date-time",
                                description: "When the osu! API was marked down; null when healthy",
                            },
                        },
                    },
                },
            },
        },
        responses: {
            Unauthorized: {
                description: "Missing, invalid, or revoked API key",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            invalidKey: { value: { error: "Invalid or revoked API key" } },
                        },
                    },
                },
            },
            ForbiddenScope: {
                description: "API key missing required scope",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            missingScope: { value: { error: "Missing required scope" } },
                        },
                    },
                },
            },
            RateLimited: {
                description: "API key rate limit exceeded (100 requests / 10 minutes)",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            rateLimit: {
                                value: { error: "Rate limit exceeded! (>100 requests in 10 minutes)" },
                            },
                        },
                    },
                },
            },
            InvalidId: {
                description: "The path ID is not a valid document ID",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            invalidId: { value: { error: "Invalid ID format" } },
                        },
                    },
                },
            },
            NotFound: {
                description: "No document exists with this ID",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            object: { value: { error: "Object not found" } },
                        },
                    },
                },
            },
            ServerError: {
                description: "Unexpected server error",
                content: {
                    "application/json": {
                        schema: { $ref: "#/components/schemas/Error" },
                        examples: {
                            generic: { value: { error: "Something went wrong!" } },
                            resources: { value: { error: "Internal server error" } },
                        },
                    },
                },
            },
        },
    },
    paths: {
        "/api/compliance/validate": {
            post: {
                tags: ["Compliance"],
                summary: "Check beatmap compliance",
                description:
                    "Validate beatmap (not beatmapset) IDs and/or osu! beatmap URLs. " +
                    "Separators like spaces, commas, and newlines are supported.",
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["input"],
                                properties: {
                                    input: {
                                        type: "string",
                                        description: "Beatmap IDs and/or beatmap URLs",
                                        example: "1234567 https://osu.ppy.sh/b/7654321",
                                    },
                                },
                            },
                        },
                    },
                },
                responses: {
                    "200": {
                        description: "Results grouped by compliance status",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ValidateBeatmapsResponse" },
                            },
                        },
                    },
                    "400": {
                        description: "Missing input, or no beatmap IDs could be parsed from it",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/Error" },
                                examples: {
                                    invalidInput: { value: { error: "Invalid input" } },
                                    noIds: { value: { error: "No valid beatmap IDs found" } },
                                },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                    default: {
                        description:
                            "The upstream compliance service returned an error. Its status code is passed through " +
                            "and `error` is formatted as `<error> — <message>`.",
                        content: {
                            "application/json": { schema: { $ref: "#/components/schemas/Error" } },
                        },
                    },
                },
            },
        },
        "/api/tournaments": {
            get: {
                tags: ["Tournaments"],
                summary: "Search tournaments",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "search",
                        in: "query",
                        schema: { type: "string" },
                        description: "Search by name or tags",
                    },
                    {
                        name: "mode",
                        in: "query",
                        schema: { $ref: "#/components/schemas/GameMode" },
                        description: "Filter by game mode",
                    },
                    {
                        name: "host",
                        in: "query",
                        schema: { type: "string" },
                        description: "Host osu! username or ID",
                    },
                    {
                        name: "type",
                        in: "query",
                        schema: { $ref: "#/components/schemas/TournamentType" },
                    },
                    {
                        name: "status",
                        in: "query",
                        schema: { type: "string", example: "reviewOngoing,changesRequested" },
                        description:
                            "Official support status. Pass several comma-separated to match any of them; see `TournamentStatus` for the values.",
                    },
                    {
                        name: "state",
                        in: "query",
                        schema: { $ref: "#/components/schemas/TournamentState" },
                        description: "Filter by whether the tournament is ongoing or finished",
                    },
                    {
                        name: "page",
                        in: "query",
                        schema: { type: "integer", minimum: 1, default: 1 },
                    },
                ],
                responses: {
                    "200": {
                        description: "Paginated tournament list (30 per page)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TournamentListResponse" },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/tournaments/{tournamentId}": {
            get: {
                tags: ["Tournaments"],
                summary: "Get tournament by ID",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "tournamentId",
                        in: "path",
                        required: true,
                        schema: { type: "string" },
                        description: "Tournament MongoDB document ID",
                    },
                ],
                responses: {
                    "200": {
                        description: "Tournament details",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TournamentDetailResponse" },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "400": { $ref: "#/components/responses/InvalidId" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "404": { $ref: "#/components/responses/NotFound" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/votes": {
            get: {
                tags: ["Votings"],
                summary: "Search votes",
                description: "Only concluded public votes are returned, newest first.",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "title",
                        in: "query",
                        schema: { type: "string" },
                        description: "Search by title (case-insensitive)",
                    },
                    {
                        name: "category",
                        in: "query",
                        schema: { $ref: "#/components/schemas/VotingCategory" },
                    },
                    {
                        name: "assignedGroup",
                        in: "query",
                        schema: { type: "string", enum: ["tc", "cc"] },
                        description: "Filter by assigned group",
                    },
                    {
                        name: "page",
                        in: "query",
                        schema: { type: "integer", minimum: 1, default: 1 },
                    },
                ],
                responses: {
                    "200": {
                        description: "Paginated voting list (10 per page)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/VotingListResponse" },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/votes/{votingId}": {
            get: {
                tags: ["Votings"],
                summary: "Get vote by ID",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "votingId",
                        in: "path",
                        required: true,
                        schema: { type: "string" },
                        description: "Voting MongoDB document ID",
                    },
                ],
                responses: {
                    "200": {
                        description: "Voting details",
                        content: {
                            "application/json": { schema: { $ref: "#/components/schemas/Voting" } },
                        },
                    },
                    "400": { $ref: "#/components/responses/InvalidId" },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": {
                        description: "Missing scope",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/Error" },
                                examples: {
                                    missingScope: { value: { error: "Missing required scope" } },
                                },
                            },
                        },
                    },
                    "404": {
                        description: "No vote exists with this ID, or the vote is still ongoing or not public",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/Error" },
                                examples: {
                                    object: { value: { error: "Object not found" } },
                                },
                            },
                        },
                    },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/resources": {
            get: {
                tags: ["Resources"],
                summary: "Get resources",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "search",
                        in: "query",
                        schema: { type: "string" },
                        description: "Search by title or description",
                    },
                    {
                        name: "author",
                        in: "query",
                        schema: { type: "string" },
                        description: "Author osu! username or ID",
                    },
                    {
                        name: "category",
                        in: "query",
                        schema: { $ref: "#/components/schemas/ResourceCategory" },
                    },
                    {
                        name: "type",
                        in: "query",
                        schema: { $ref: "#/components/schemas/ResourceType" },
                    },
                    {
                        name: "page",
                        in: "query",
                        schema: { type: "integer", minimum: 1, default: 1 },
                    },
                ],
                responses: {
                    "200": {
                        description: "Paginated resource list (20 per page)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ResourceListResponse" },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                    "500": { $ref: "#/components/responses/ServerError" },
                },
            },
        },
        "/api/users/me": {
            get: {
                tags: ["Users"],
                summary: "Get current user",
                description: "Returns the user profile that owns the API key.",
                security: [{ bearerAuth: [] }],
                responses: {
                    "200": {
                        description: "Authenticated user profile",
                        content: {
                            "application/json": { schema: { $ref: "#/components/schemas/User" } },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/tickets": {
            get: {
                tags: ["Tickets"],
                summary: "Search tickets/reports",
                description:
                    "Tickets and reports are the same entity (`type` field). " +
                    "Results include all tickets plus the reports you submitted; filters narrow that set further.",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "type",
                        in: "query",
                        schema: { $ref: "#/components/schemas/TicketType" },
                    },
                    {
                        name: "title",
                        in: "query",
                        schema: { type: "string" },
                        description:
                            "Only applies with `type=ticket`. Matches the title or any message content (min. 3 characters).",
                    },
                    {
                        name: "content",
                        in: "query",
                        schema: { type: "string" },
                        description: "Search message content (min. 3 characters). Takes precedence over `title`.",
                    },
                    {
                        name: "targetUser",
                        in: "query",
                        schema: { type: "string" },
                        description: "Only applies with `type=report`. Reported user's osu! username or ID.",
                    },
                    {
                        name: "targetTournament",
                        in: "query",
                        schema: { type: "string" },
                        description:
                            "Only applies with `type=report`. Search by reported tournament name, tags or forum post link.",
                    },
                    {
                        name: "assignedGroup",
                        in: "query",
                        schema: { type: "string", enum: ["tc", "cc"] },
                    },
                    {
                        name: "showOwn",
                        in: "query",
                        schema: { type: "string", enum: ["true", "false"] },
                        description: "When `true`, only tickets/reports authored by you",
                    },
                    {
                        name: "isActive",
                        in: "query",
                        schema: { type: "string", enum: ["true", "false"] },
                        description: "`true` for open, `false` for closed",
                    },
                    {
                        name: "page",
                        in: "query",
                        schema: { type: "integer", minimum: 1, default: 1 },
                    },
                ],
                responses: {
                    "200": {
                        description: "Paginated ticket/report list (12 per page)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TicketListResponse" },
                            },
                        },
                    },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": { $ref: "#/components/responses/ForbiddenScope" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/tickets/{ticketId}": {
            get: {
                tags: ["Tickets"],
                summary: "Get ticket/report by ID",
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: "ticketId",
                        in: "path",
                        required: true,
                        schema: { type: "string" },
                        description: "Ticket/report MongoDB document ID",
                    },
                ],
                responses: {
                    "200": {
                        description: "Ticket/report details",
                        content: {
                            "application/json": { schema: { $ref: "#/components/schemas/Ticket" } },
                        },
                    },
                    "400": { $ref: "#/components/responses/InvalidId" },
                    "401": { $ref: "#/components/responses/Unauthorized" },
                    "403": {
                        description: "Missing scope, or the ID belongs to a report you did not submit",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/Error" },
                                examples: {
                                    missingScope: { value: { error: "Missing required scope" } },
                                    notYourReport: { value: { error: "Not authorized to view this ticket" } },
                                },
                            },
                        },
                    },
                    "404": { $ref: "#/components/responses/NotFound" },
                    "429": { $ref: "#/components/responses/RateLimited" },
                },
            },
        },
        "/api/status": {
            get: {
                tags: ["Status"],
                summary: "Service status",
                description:
                    "Public health/version endpoint. No authentication required. Overall `status` is `healthy`, `degraded` (osu! API down), or `unhealthy` (database disconnected).",
                security: [],
                responses: {
                    "200": {
                        description: "Version and osu! API health",
                        content: {
                            "application/json": { schema: { $ref: "#/components/schemas/StatusInfo" } },
                        },
                    },
                },
            },
        },
    },
};

export default openApiSpec;
