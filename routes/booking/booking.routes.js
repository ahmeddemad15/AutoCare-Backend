import express from "express";
import {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking,
} from "../../controllers/booking/booking.controller.js";
import { getCenterBookings } from "../../controllers/bookings/centerBookings.controller.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = express.Router();

router.post("/", createBooking);
router.get("/my", getMyBookings);
router.get("/center", authorizeMiddleware("center"), getCenterBookings);
router.get("/:bookingId", getBookingById);
router.patch("/:bookingId/cancel", cancelBooking);

export default router;
