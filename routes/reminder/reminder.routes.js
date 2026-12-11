import { Router } from "express";
import {
  createReminder,
  getMyReminders,
  getReminderById,
  updateReminder,
  deleteReminder,
  completeReminder,
} from "../../controllers/reminder/reminder.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = Router();

router.use(authMiddleware, authorizeMiddleware("owner"));

router.post("/", createReminder);
router.get("/", getMyReminders);
router.get("/:reminderId", getReminderById);
router.put("/:reminderId", updateReminder);
router.patch("/:reminderId", updateReminder);
router.patch("/:reminderId/complete", completeReminder);
router.delete("/:reminderId", deleteReminder);

export default router;
