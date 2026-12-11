import mongoose from "mongoose";
import "../../models/vehicle/vehicle.model.js";
import { Booking } from "../../models/booking/booking.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";
import { Branch } from "../../models/center/branch.model.js";

// @desc    Create a new service booking
// @route   POST /api/bookings
//Create booking controller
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
    if (
      idsToCheck.some(
        (id) => typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id),
      )
    ) {
      return res
        .status(400)
        .json({ message: "One or more provided IDs are invalid." });
    }

    const safeCenterId = new mongoose.Types.ObjectId(String(center));
    const safeBranchId = new mongoose.Types.ObjectId(String(branch));
    const safeVehicleId = new mongoose.Types.ObjectId(String(vehicle));
    const safeServiceIds = services.map(
      (id) => new mongoose.Types.ObjectId(String(id)),
    );
    const safeTimeSlot = String(timeSlot).trim();
    const safeContactPhone = String(contactPhone).trim();
    const safeProblemDescription =
      typeof problemDescription === "string" ? problemDescription.trim() : "";

    const parsedDate = new Date(String(appointmentDate));
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: "Invalid appointment date." });
    }

    // Verify center & branch exist and are active
    const [centerDoc, branchDoc] = await Promise.all([
      ServiceCenter.findById(safeCenterId),
      Branch.findOne({ _id: safeBranchId, center: safeCenterId }),
    ]);

    if (!centerDoc) {
      return res.status(404).json({ message: "Service center not found." });
    }
    if (!branchDoc?.active) {
      return res
        .status(400)
        .json({ message: "Selected branch is unavailable or inactive." });
    }
    const startOfDay = new Date(parsedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(parsedDate);
    endOfDay.setHours(23, 59, 59, 999);

    const dailyCount = await Booking.countDocuments({
      branch: safeBranchId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ["pending", "confirmed"] },
    });

    if (dailyCount >= branchDoc.limit) {
      return res.status(409).json({
        message:
          "This branch has reached its daily booking limit for the selected date.",
      });
    }
    const existingConflict = await Booking.findOne({
      user: userId,
      vehicle: safeVehicleId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      timeSlot: safeTimeSlot,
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
      center: safeCenterId,
      branch: safeBranchId,
      vehicle: safeVehicleId,
      services: safeServiceIds,
      appointmentDate: parsedDate,
      timeSlot: safeTimeSlot,
      contactPhone: safeContactPhone,
      problemDescription: safeProblemDescription,
      estimatedTotal: Number(estimatedTotal),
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
//get my bookings controller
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
    const allowedStatuses = new Set([
      "pending",
      "confirmed",
      "completed",
      "cancelled",
      "rejected",
    ]);

    const filter = { user: userId };

    if (includeDismissed !== "true") {
      filter.isDismissed = false;
    }

    if (typeof status === "string") {
      const normalizedStatus = String(status).trim().toLowerCase();
      if (allowedStatuses.has(normalizedStatus)) {
        filter.status = normalizedStatus;
      }
    }

    if (
      typeof vehicle === "string" &&
      mongoose.Types.ObjectId.isValid(vehicle)
    ) {
      filter.vehicle = new mongoose.Types.ObjectId(String(vehicle));
    }

    const sortOption =
      sort === "oldest" ? { appointmentDate: 1 } : { createdAt: -1 };

    let bookings = await Booking.find(filter)
      .populate("center")
      .populate("branch")
      .populate("vehicle")
      .populate("services")
      .sort(sortOption);

    if (typeof search === "string" && search.trim()) {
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
//get booking using id controller
export async function getBookingById(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { bookingId } = req.params;

    if (
      typeof bookingId !== "string" ||
      !mongoose.Types.ObjectId.isValid(bookingId)
    ) {
      return res.status(400).json({ message: "Invalid booking ID." });
    }

    const safeBookingId = new mongoose.Types.ObjectId(String(bookingId));

    const booking = await Booking.findById(safeBookingId)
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
export async function cancelBooking(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { bookingId } = req.params;
    const { cancellationReason } = req.body || {};

    if (
      typeof bookingId !== "string" ||
      !mongoose.Types.ObjectId.isValid(bookingId)
    ) {
      return res.status(400).json({ message: "Invalid booking ID." });
    }

    const safeBookingId = new mongoose.Types.ObjectId(String(bookingId));
    const booking = await Booking.findById(safeBookingId).populate("center");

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
    if (typeof cancellationReason === "string" && cancellationReason.trim()) {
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
