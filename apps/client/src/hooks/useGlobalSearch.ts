import { useQuery } from "@tanstack/react-query";
import utils from "@tc/utils/client";
import { routes, IRoute } from "../base/header.config";
import { ITournament } from "@tc/types/Tournament";
import { IVoting } from "@tc/types/Voting";
import { ITicket } from "@tc/types/Ticket";
import { IArticle } from "@tc/types/Article";
import { IResource } from "@tc/types/Resource";
import { useAtom } from "jotai";
import { loggedInUserAtom } from "../store/atoms";
import { useLocalPreference } from "./useLocalPreferences";

export interface ISearchItem {
    object: Partial<ITournament | IVoting | ITicket | IArticle | IResource | IRoute>;
    type: string;
    link: string;
}

interface IGlobalSearchResponse {
    tournaments: ITournament[];
    votings: IVoting[];
    tickets: ITicket[];
    reports: ITicket[];
    resources: IResource[];
    articles: IArticle[];
}

export function useGlobalSearch(query: string) {
    const [user] = useAtom(loggedInUserAtom);

    // Get available routes filtered by permissions
    const availableRoutes = routes.filter((route) => utils.hasRequiredPermissions(user, route.permissions));

    // Frontend search types (only page type)
    const FRONTEND_SEARCH_TYPES = utils.getSearchTypes({ searchType: "frontend" });

    // Search routes by title
    const searchRoutes = (searchQuery: string): ISearchItem[] => {
        if (!searchQuery.trim()) return [];

        const searchTerm = searchQuery.toLowerCase();
        const routeResults: ISearchItem[] = [];

        // Search main routes (only if they don't have children - filter out parent routes)
        availableRoutes.forEach((route) => {
            // Skip parent routes (routes that have children/links)
            if (route.links && route.links.length > 0) {
                // This is a parent route, only search its children
                route.links.forEach((subRoute) => {
                    if (subRoute.title.toLowerCase().includes(searchTerm)) {
                        routeResults.push({
                            object: subRoute,
                            type: "route",
                            link: subRoute.link || "#",
                        });
                    }
                });
            } else {
                // This is a leaf route (no children), search it directly
                if (route.title.toLowerCase().includes(searchTerm)) {
                    routeResults.push({
                        object: route,
                        type: "route",
                        link: route.link || "#",
                    });
                }
            }
        });

        return routeResults.slice(0, 5); // Limit to 5 results
    };

    const { searchType, searchContent } = utils.parseSearchQuery(query, FRONTEND_SEARCH_TYPES);

    // API search query - only enabled when not searching for pages specifically
    const {
        data: apiResults,
        isLoading,
        error,
    } = useQuery({
        queryKey: ["globalSearch", query],
        queryFn: () =>
            utils.apiQuery<IGlobalSearchResponse>({
                method: "get",
                url: "/api/search",
                params: { query },
            }),
        enabled: !!query && query.trim().length > 0 && searchType !== "page",
    });

    // Combine route and API search results
    const searchResults: ISearchItem[] = [];

    // Only add results when not loading (wait for API to complete) or when searching for pages
    if (!isLoading || searchType === "page") {
        // Add route results first
        if (query) {
            searchResults.push(...searchRoutes(searchContent));
        }

        // Add API results (only if not searching for pages specifically)
        if (apiResults && searchType !== "page") {
            // Add tournaments
            apiResults.tournaments.forEach((tournament) => {
                searchResults.push({
                    object: tournament,
                    type: "tournament",
                    link: `/tournaments/${tournament._id}`,
                });
            });

            // Add votings
            apiResults.votings.forEach((voting) => {
                searchResults.push({
                    object: voting,
                    type: "voting",
                    link: `/votes/${voting._id}`,
                });
            });

            // Add tickets
            apiResults.tickets.forEach((ticket) => {
                searchResults.push({
                    object: ticket,
                    type: "ticket",
                    link: `/tickets/${ticket._id}`,
                });
            });

            // Add reports
            apiResults.reports.forEach((report) => {
                searchResults.push({
                    object: report,
                    type: "report",
                    link: `/reports/${report._id}`,
                });
            });

            // Add resources
            apiResults.resources.forEach((resource) => {
                searchResults.push({
                    object: resource,
                    type: "resource",
                    link: resource.link || "#",
                });
            });

            // Add articles (docs) and news posts
            apiResults.articles.forEach((article) => {
                const isNews = article.type === "news";
                searchResults.push({
                    object: article,
                    type: isNews ? "news" : "article",
                    link: isNews ? `/?news=${article.slug}` : `/docs/${article.slug}`,
                });
            });
        }
    }

    return {
        results: searchResults,
        isLoading,
        error,
    };
}

/**
 * Hook to manage search history in localStorage, maintaining a maximum of 4 items
 * @returns {Object} - An object containing the last searches, a function to add a search item, and a function to clear the search history
 * @returns {ISearchItem[]} lastSearches - The last 4 searches
 * @returns {Function} addSearchItem - A function to add a search item
 * @returns {Function} clearLastSearches - A function to clear the search history
 */
export function useSearchHistory() {
    const [lastSearches, setLastSearches] = useLocalPreference<ISearchItem[]>("lastSearches", []);

    const addSearchItem = (item: ISearchItem) => {
        // Dedupe items by where they lead, since their data can change between searches
        const filtered = lastSearches.filter((search) => search.type !== item.type || search.link !== item.link);

        // Add the new item at the beginning and limit to 4 items
        const newSearches = [item, ...filtered].slice(0, 4);
        setLastSearches(newSearches);
    };

    const clearLastSearches = () => {
        setLastSearches([]);
    };

    return {
        lastSearches,
        addSearchItem,
        clearLastSearches,
    };
}
