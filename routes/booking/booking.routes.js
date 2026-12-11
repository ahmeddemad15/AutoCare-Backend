import express from "express";
import {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking,
} from "../../controllers/booking/booking.controller.js";

const router = express.Router();

router.post("/", createBooking);
router.get("/my", getMyBookings);
router.get("/:bookingId", getBookingById);
router.patch("/:bookingId/cancel", cancelBooking);

export default router;
