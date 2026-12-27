import { Router } from "express";
import TicketsController from "../controllers/TicketsController";
import auth from "../middlewares/auth";
import { handleUpload } from "../middlewares/upload";
import { requireScopes } from "../middlewares/authenticateRequest";

const router = Router();

router.get("/", requireScopes(["tickets:read"]), auth.optionalAuth, TicketsController.index);
router.post("/create", auth.isLoggedIn, handleUpload, TicketsController.create);
router.get("/:ticketId", requireScopes(["tickets:read"]), auth.optionalAuth, TicketsController.getTicket);
router.patch("/:ticketId/sendMessage", auth.isLoggedIn, handleUpload, TicketsController.sendMessage);
router.patch("/:ticketId/toggleStatus", auth.isLoggedIn, auth.isCommittee, TicketsController.toggleStatus);
router.patch("/:ticketId/autoClose", auth.isLoggedIn, auth.isCommittee, TicketsController.scheduleAutoClose);
router.patch("/:ticketId/updateThreadId", auth.isLoggedIn, auth.isCommittee, TicketsController.updateThreadId);
router.patch("/:ticketId/snooze", auth.isLoggedIn, auth.isCommittee, TicketsController.snoozeTicket);
router.patch("/:ticketId/edit", auth.isLoggedIn, auth.isCommittee, TicketsController.editReport);
router.patch("/:ticketId/convertToReport", auth.isLoggedIn, auth.isAdmin, TicketsController.convertToReport);
router.delete("/:ticketId/messages/:messageId/delete", auth.isLoggedIn, auth.isAdmin, TicketsController.deleteMessage);
router.post("/:ticketId/messages/:messageId/restore", auth.isLoggedIn, auth.isAdmin, TicketsController.restoreMessage);

export default router;
