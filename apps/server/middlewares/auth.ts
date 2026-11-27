import User from "../models/userModel";
import { refreshSessionTokens } from "../utils/sessionTokenRefresh";
import { IUser } from "@tc/types/User";
import { Request, Response, NextFunction } from "express";

function deny(req: Request, res: Response) {
    if (req.accepts(["html", "json"]) === "json") {
        res.status(401).json({ error: "Unauthorized, login first" });
    } else {
        res.redirect("/");
    }
}

/** Continue only once the session is destroyed, so the response can't race it */
function endSession(req: Request, then: () => void) {
    req.session.destroy((error) => {
        if (error) console.error("Failed to destroy session:", error);
        then();
    });
}

function requireRole(isAllowed: (user: IUser) => boolean) {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!checkApiKeyAccess(res)) return;

        const user = res.locals!.user;
        if (user && isAllowed(user)) return next();

        deny(req, res);
    };
}

/**
 * Check apiKey request has been granted access via requireScopes middleware
 * @param res
 * @returns boolean
 */
function checkApiKeyAccess(res: Response): boolean {
    if (res.locals?.authMethod === "apiKey" && !res.locals?.isAccessibleViaKey) {
        res.status(403).json({ error: "API is not accessible via key" });
        return false;
    }
    return true;
}

/**
 * Check if user is logged in, and assign user to res.locals
 * @param req
 * @param res
 * @param next
 */
async function isLoggedIn(req: Request, res: Response, next: NextFunction) {
    if (!checkApiKeyAccess(res)) return;

    const user = await User.findById(req.session.mongoId || res.locals!.user?._id);

    if (!user) {
        return deny(req, res);
    }

    if ((await refreshSessionTokens(req.session)) === "rejected") {
        return endSession(req, () => deny(req, res));
    }

    res.locals!.user = user;
    next();
}

// Hierarchy: each role includes everyone above it (dev -> admin -> committee)
const isDev = requireRole((user) => user.isDev);
const isAdmin = requireRole((user) => user.isDev || user.isAdmin);
const isCommittee = requireRole((user) => user.isDev || user.isAdmin || user.isCommittee);

/**
 * Optional authentication middleware
 * Allows logged-out users to access routes, but still sets res.locals for logged-in users
 * @param req
 * @param res
 * @param next
 */
async function optionalAuth(req: Request, res: Response, next: NextFunction) {
    if (!checkApiKeyAccess(res)) return;

    if (!req.session || !req.session.mongoId) {
        return next();
    }

    const user = await User.findById(req.session.mongoId || res.locals!.user?._id);

    if (!user) {
        return next();
    }

    if ((await refreshSessionTokens(req.session)) === "rejected") {
        return endSession(req, () => next());
    }

    res.locals!.user = user;
    next();
}

export default {
    isLoggedIn,
    isCommittee,
    isAdmin,
    isDev,
    optionalAuth,
};
