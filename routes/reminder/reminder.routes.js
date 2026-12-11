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

// need to make sure of auth first then get back by next()
router.use(authMiddleware, authorizeMiddleware("owner"));

router.post("/", createReminder); // create
router.get("/", getMyReminders); // get my reminders
router.get("/:reminderId", getReminderById); // get single reminder
router.put("/:reminderId", updateReminder); // update
router.patch("/:reminderId", updateReminder); // update
router.patch("/:reminderId/complete", completeReminder); // mark as done
router.delete("/:reminderId", deleteReminder); // delete

export default router;
