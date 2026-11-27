import User from "../models/userModel";
import isEqual from "lodash/isEqual.js";
import sampleSize from "lodash/sampleSize.js";
import shuffle from "lodash/shuffle.js";
import { IUser, UserGroup } from "@tc/types/User";
import { IOsuUser } from "@tc/types/OsuApi";
import OsuApiService from "./OsuApiService";
import LogService from "./LogService";
import { Document, Types } from "mongoose";

class UserService {
    /**
     *  Create or update a user based on an osu! API response
     * @param userResponse - osu! API response
     * @param existingUser - optional existing user to update
     */
    public async createOrUpdateUser(
        userResponse: IOsuUser,
        existingUser: (Document & IUser) | null = null,
    ): Promise<Document & IUser> {
        const osuId = userResponse.id;
        const username = userResponse.username;
        const groups = ["user"];
        const coverUrl = userResponse.cover.url;
        const country = userResponse.country;
        const osuGroups = userResponse.groups?.map((group) => group.id);

        let user = existingUser;

        if (!user) {
            user = new User({
                osuId,
                username,
                groups,
                coverUrl,
                country,
            });

            await user.save();
            LogService.generate(user.id, "Verified their account for the first time", "account");
        } else {
            let saveTrigger = false;
            let oldUsername: string | undefined;

            if (user.username !== username) {
                oldUsername = user.username;
                user.username = username;
                saveTrigger = true;
            }

            if (user.coverUrl !== coverUrl) {
                user.coverUrl = coverUrl;
                saveTrigger = true;
            }

            if (!isEqual(user.country, country)) {
                user.country = country;
                saveTrigger = true;
            }

            if (saveTrigger) {
                await user.save();

                if (oldUsername) {
                    LogService.generate(user.id, `Username changed from "${oldUsername}" to "${username}"`, "account");
                }
            }
        }

        // Mark non-committee users in dev usergroup as admin
        if (osuGroups?.includes(11) && !user.isCommitteeOrAdmin) {
            user.groups.push("admin");
            await user.save();
        }

        return user;
    }

    /** Find or create a user
     * @param accessToken - osu! API access token
     * @param userInput - osu! username or osu! ID
     */
    public async findOrCreateUser(accessToken: string, userInput: string | number): Promise<IUser | null> {
        const user = await User.findByUsernameOrOsuId(userInput);

        if (user) return user;

        const userResponse = await OsuApiService.getUserInfo(accessToken, userInput);

        if (OsuApiService.isOsuResponseError(userResponse)) {
            return null;
        }

        return this.createOrUpdateUser(userResponse);
    }

    /**
     * Assign reviewers via bag randomization
     * @param type - user group to assign reviewers from
     * @param usersToExclude - array of user IDs to exclude from assignment (e.g., tournament host, winners)
     * @returns - 2 randomly selected reviewers
     * * Main concept is to fetch all users who have isBag set to true, randomly pick 2, and set their isBag to false.
     * * If there's less than 2 users with isBag set to true, set all users' isBag to true.
     */
    public assignReviewers(type: UserGroup, usersToExclude: string[] = []): Promise<IUser[]> {
        return this.drawFromBag(type, "inBag", 2, usersToExclude);
    }

    /**
     * Draw a single reviewer from the regular bag (e.g. to randomly replace a reviewer)
     * @returns the selected reviewer, or null if no eligible user exists
     */
    public async drawReviewer(type: UserGroup, usersToExclude: string[] = []): Promise<IUser | null> {
        const [reviewer] = await this.drawFromBag(type, "inBag", 1, usersToExclude);
        return reviewer ?? null;
    }

    /**
     * Assign a single main reviewer via its own bag (`inMainReviewerBag`), independent from the regular bag
     * @param type - user group to assign the main reviewer from
     * @param usersToExclude - array of user IDs to exclude from assignment (e.g., tournament host, winners)
     * @returns the selected main reviewer, or null if no eligible user exists
     */
    public async assignMainReviewer(type: UserGroup, usersToExclude: string[] = []): Promise<IUser | null> {
        const [mainReviewer] = await this.drawFromBag(type, "inMainReviewerBag", 1, usersToExclude);
        return mainReviewer ?? null;
    }

    /**
     * Draw `count` active reviewers of a group from a bag. Drawn users are taken out of the bag;
     * once the bag runs dry it is refilled with every eligible user not already drawn.
     */
    private async drawFromBag(
        type: UserGroup,
        bagField: "inBag" | "inMainReviewerBag",
        count: number,
        usersToExclude: string[],
    ): Promise<IUser[]> {
        const baseQuery = {
            groups: { $in: [type] },
            isActiveReviewer: true,
        };

        // Copy so callers' arrays are not mutated, then convert string IDs to ObjectIds for MongoDB queries
        const excludedIds = [...usersToExclude];
        const buildQuery = () =>
            excludedIds.length > 0
                ? { ...baseQuery, _id: { $nin: excludedIds.map((id) => new Types.ObjectId(id)) } }
                : baseQuery;

        let excludeQuery = buildQuery();

        const totalUsersCount = await User.countDocuments(excludeQuery);

        if (totalUsersCount < count) {
            // Not enough reviewers to assign
            return [];
        }

        let users = await User.find({
            ...excludeQuery,
            [bagField]: true,
        });

        const selectedUsers: IUser[] = [];

        if (users.length < count) {
            // take everyone left in the bag, then exclude them from the refill
            for (const user of users) {
                selectedUsers.push(user);
                excludedIds.push(user.id);
            }
            excludeQuery = buildQuery();

            // Reset only relevant users
            await User.updateMany(excludeQuery, { $set: { [bagField]: true } });

            // Refetch after reset
            users = await User.find({
                ...excludeQuery,
                [bagField]: true,
            });
        }

        // shuffle users to ensure random pairings
        const shuffledUsers = shuffle(users);

        selectedUsers.push(...sampleSize(shuffledUsers, count - selectedUsers.length));

        await User.updateMany({ _id: { $in: selectedUsers.map((user) => user._id) } }, { $set: { [bagField]: false } });

        return selectedUsers;
    }

    /**
     * * Removes the following from non-committee users:
     * * email
     * * infringements
     * @param targetUser - the user to sanitize
     * @param actor - the user who is receiving the user data
     * @returns the sanitized user
     */
    public sanitizeUser(targetUser: IUser, actor: IUser | undefined): IUser {
        if (!actor || !actor.isCommitteeOrAdmin) {
            targetUser.email = undefined;
            targetUser.infringements = [];
            targetUser.activeInfringement = undefined;
            targetUser.latestAction = undefined;
        }

        return targetUser;
    }
}

export default new UserService();
