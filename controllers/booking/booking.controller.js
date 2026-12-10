import mongoose from "mongoose";
import { Booking } from "../../models/booking/booking.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";
import { Branch } from "../../models/center/branch.model.js";

// @desc    Create a new service booking
// @route   POST /api/bookings
export async function createBooking(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user." });
    }

    const {
      center,
      branch,
      vehicle,
      services,
      appointmentDate,
      timeSlot,
      contactPhone,
      problemDescription,
      estimatedTotal,
    } = req.body;

    if (
      !center ||
      !branch ||
      !vehicle ||
      !Array.isArray(services) ||
      services.length === 0 ||
      !appointmentDate ||
      !timeSlot ||
      !contactPhone ||
      estimatedTotal === undefined
    ) {
      return res.status(400).json({
        message:
          "Center, branch, vehicle, at least one service, appointmentDate, timeSlot, contactPhone, and estimatedTotal are required.",
      });
    }

    const idsToCheck = [center, branch, vehicle, ...services];
    if (idsToCheck.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res
        .status(400)
        .json({ message: "One or more provided IDs are invalid." });
    }

    const parsedDate = new Date(appointmentDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: "Invalid appointment date." });
    }

    // Verify center & branch exist and are active
    const [centerDoc, branchDoc] = await Promise.all([
      ServiceCenter.findById(center),
      Branch.findOne({ _id: branch, center }),
    ]);

    if (!centerDoc) {
      return res.status(404).json({ message: "Service center not found." });
    }
    if (!branchDoc || !branchDoc.active) {
      return res
        .status(400)
        .json({ message: "Selected branch is unavailable or inactive." });
    }

    // Check daily branch booking capacity (branch.limit)
    const startOfDay = new Date(parsedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(parsedDate);
    endOfDay.setHours(23, 59, 59, 999);

    const dailyCount = await Booking.countDocuments({
      branch,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ["pending", "confirmed"] },
    });

    if (dailyCount >= branchDoc.limit) {
      return res.status(409).json({
        message:
          "This branch has reached its daily booking limit for the selected date.",
      });
    }

    // Prevent double-booking the same vehicle at the exact same date & time slot
    const existingConflict = await Booking.findOne({
      user: userId,
      vehicle,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      timeSlot: timeSlot.trim(),
      status: { $in: ["pending", "confirmed"] },
    });

    if (existingConflict) {
      return res.status(409).json({
        message:
          "You already have an active booking for this vehicle at this date and time slot.",
      });
    }

    // Respect center's automaticConfirmation setting
    const initialStatus = centerDoc.settings?.automaticConfirmation
      ? "confirmed"
      : "pending";

    const booking = await Booking.create({
      user: userId,
      center,
      branch,
      vehicle,
      services,
      appointmentDate: parsedDate,
      timeSlot: timeSlot.trim(),
      contactPhone: contactPhone.trim(),
      problemDescription: problemDescription?.trim() || "",
      estimatedTotal,
      status: initialStatus,
    });

    const populatedBooking = await Booking.findById(booking._id)
      .populate("center")
      .populate("branch")
      .populate("vehicle")
      .populate("services");

    return res.status(201).json({
      message: "Booking created successfully.",
      booking: populatedBooking,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({
      message: "Failed to create booking.",
      error: error.message,
    });
  }
}

// @desc    Get all bookings for the logged-in user
// @route   GET /api/bookings/my
//Get my booking controller
export async function getMyBookings(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user." });
    }

    const {
      status,
      vehicle,
      search,
      sort = "newest",
      includeDismissed,
    } = req.query;

    const filter = { user: userId };

    if (includeDismissed !== "true") {
      filter.isDismissed = false;
    }

    if (status && status !== "all") {
      filter.status = status.toLowerCase();
    }

    if (vehicle && mongoose.Types.ObjectId.isValid(vehicle)) {
      filter.vehicle = vehicle;
    }

    const sortOption =
      sort === "oldest" ? { appointmentDate: 1 } : { createdAt: -1 };

    let bookings = await Booking.find(filter)
      .populate("center")
      .populate("branch")
      .populate("vehicle")
      .populate("services")
      .sort(sortOption);

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      bookings = bookings.filter((b) => {
        const refMatch = b.referenceNumber?.toLowerCase().includes(q);
        const centerMatch = b.center?.name?.toLowerCase().includes(q);
        const serviceMatch = b.services?.some((s) =>
          s.name?.toLowerCase().includes(q),
        );
        return refMatch || centerMatch || serviceMatch;
      });
    }

    return res.status(200).json({
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch bookings.",
      error: error.message,
    });
  }
}

// @desc    Get a single booking by ID
// @route   GET /api/bookings/:bookingId
//Get booking ID controller
export async function getBookingById(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { bookingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ message: "Invalid booking ID." });
    }

    const booking = await Booking.findById(bookingId)
      .populate("user", "name email")
      .populate("center")
      .populate("branch")
      .populate("vehicle")
      .populate("services");

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    if (booking.user._id.toString() !== userId.toString()) {
      return res.status(403).json({
        message: "Access denied. This booking does not belong to you.",
      });
    }

    return res.status(200).json({ booking });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch booking details.",
      error: error.message,
    });
  }
}

// @desc    Cancel an existing pending or confirmed booking
// @route   PATCH /api/bookings/:bookingId/cancel
//Cancel booking controller
export async function cancelBooking(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { bookingId } = req.params;
    const { cancellationReason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ message: "Invalid booking ID." });
    }

    const booking = await Booking.findById(bookingId).populate("center");

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    if (booking.user.toString() !== userId.toString()) {
      return res.status(403).json({
        message: "Access denied. You can only cancel your own bookings.",
      });
    }

    if (!["pending", "confirmed"].includes(booking.status)) {
      return res.status(400).json({
        message: `Cannot cancel a booking that is already ${booking.status}.`,
      });
    }

    if (booking.center?.settings?.allowCancellation === false) {
      return res.status(400).json({
        message: "This service center does not allow online cancellations.",
      });
    }

    booking.status = "cancelled";
    if (cancellationReason?.trim()) {
      booking.cancellationReason = cancellationReason.trim();
    }

    await booking.save();

    return res.status(200).json({
      message: "Booking cancelled successfully.",
      booking,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to cancel booking.",
      error: error.message,
    });
  }
}
