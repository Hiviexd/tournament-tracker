import express from "express";
import VotingsController from "../controllers/VotingsController";
import auth from "../middlewares/auth";
import { handleUpload } from "../middlewares/upload";
import { requireScopes } from "../middlewares/authenticateRequest";

const votingsRouter = express.Router();

votingsRouter.get("/", requireScopes(["votings:read"]), auth.optionalAuth, VotingsController.index);
votingsRouter.post("/create", auth.isLoggedIn, auth.isCommittee, handleUpload, VotingsController.createVoting);
votingsRouter.get("/:votingId", requireScopes(["votings:read"]), auth.optionalAuth, VotingsController.getVoting);
votingsRouter.post("/:votingId/submitVote", auth.isLoggedIn, auth.isCommittee, VotingsController.submitVote);
votingsRouter.patch("/:votingId/toggleStatus", auth.isLoggedIn, auth.isCommittee, VotingsController.toggleVotingStatus);
votingsRouter.put("/:votingId/update", auth.isLoggedIn, auth.isCommittee, VotingsController.updateVoting);
votingsRouter.delete("/:votingId/delete", auth.isLoggedIn, auth.isCommittee, VotingsController.deleteVoting);
votingsRouter.post("/:votingId/restore", auth.isLoggedIn, auth.isAdmin, VotingsController.restoreVoting);
votingsRouter.patch("/:votingId/togglePublic", auth.isLoggedIn, auth.isCommittee, VotingsController.toggleVotingPublic);
votingsRouter.delete("/:votingId/clearVotes", auth.isLoggedIn, auth.isAdmin, VotingsController.clearVotes);
votingsRouter.patch(
    "/:votingId/toggleAbstention",
    auth.isLoggedIn,
    auth.isCommittee,
    VotingsController.toggleAbstention,
);
votingsRouter.patch(
    "/:votingId/recalibrateRequiredVotes",
    auth.isLoggedIn,
    auth.isCommittee,
    VotingsController.recalibrateRequiredVotes,
);
votingsRouter.post("/:votingId/apply-sanction", auth.isLoggedIn, auth.isCommittee, VotingsController.applySanction);
votingsRouter.post("/:votingId/undo-sanction", auth.isLoggedIn, auth.isAdmin, VotingsController.undoSanction);
votingsRouter.post(
    "/:votingId/convert-to-normal",
    auth.isLoggedIn,
    auth.isAdmin,
    VotingsController.convertToNormalVote,
);

export default votingsRouter;
