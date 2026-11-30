import express from "express";
import StatsController from "../controllers/StatsController";
import auth from "../middlewares/auth";

const statsRouter = express.Router();

statsRouter.get("/tournaments", auth.isLoggedIn, auth.isCommittee, StatsController.tournaments);
statsRouter.get("/reviews", auth.isLoggedIn, auth.isCommittee, StatsController.reviews);
statsRouter.get("/reviews/users/:userId", auth.isLoggedIn, auth.isCommittee, StatsController.userReviews);
statsRouter.get("/tickets", auth.isLoggedIn, auth.isCommittee, StatsController.tickets);

export default statsRouter;
