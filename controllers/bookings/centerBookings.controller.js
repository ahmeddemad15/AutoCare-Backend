import mongoose from "mongoose";
import "../../models/vehicle/vehicle.model.js";
import { Booking } from "../../models/booking/booking.model.js";

const ALLOWED_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "rejected",
];

// Accepts only a plain 24-character hex string (blocks NoSQL injection)
function toObjectId(value) {
  const text = String(value ?? "");
  return /^[a-f\d]{24}$/i.test(text) ? new mongoose.Types.ObjectId(text) : null;
}

// @desc    Get all bookings of the logged-in center
// @route   GET /api/bookings/center?status=pending
export async function getCenterBookings(req, res) {
  try {
    const centerId = toObjectId(req.user?.centerId);
    if (!centerId) {
      return res
        .status(403)
        .json({ message: "No service center is linked to this account." });
    }

    const filter = { center: { $eq: centerId } };

    // The value is picked from our own list, never used straight from the request
    const status = ALLOWED_STATUSES.find(
      (item) =>
        item ===
        String(req.query.status ?? "")
          .trim()
          .toLowerCase(),
    );
    if (status) filter.status = { $eq: status };

    const bookings = await Booking.find(filter)
      .populate("user", "name phone")
      .populate("vehicle")
      .populate("services")
      .sort({ createdAt: -1 });

    return res.status(200).json({ count: bookings.length, bookings });
  } catch {
    return res
      .status(500)
      .json({ message: "Failed to fetch center bookings." });
  }
}
