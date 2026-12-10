import mongoose from "mongoose";
import { Invoice } from "../../models/invoice/invoice.model.js";
import { Booking } from "../../models/booking/booking.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";

// @desc    Generate an invoice for a completed/confirmed booking
// @route   POST /api/invoices
//create invoice controller
export async function createInvoice(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user." });
    }

    const {
      bookingId,
      items,
      tax = 0,
      discount = 0,
      paymentStatus = "paid",
      paymentMethod = "cash",
      notes = "",
      odometerAfterService,
    } = req.body;

    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res
        .status(400)
        .json({ message: "A valid bookingId is required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "At least one billed item is required.",
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    // Verify the caller owns the service center for this booking (or is admin)
    const center = await ServiceCenter.findById(booking.center);
    const isCenterOwner =
      center && center.owner.toString() === userId.toString();
    const isAdmin = req.user?.role === "admin";

    if (!isCenterOwner && !isAdmin) {
      return res.status(403).json({
        message:
          "Access denied. Only the assigned service center can issue an invoice.",
      });
    }

    const existingInvoice = await Invoice.findOne({ booking: booking._id });
    if (existingInvoice) {
      return res.status(409).json({
        message: "An invoice already exists for this booking.",
        invoice: existingInvoice,
      });
    }

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.price || 0),
      0,
    );
    const totalAmount = Math.max(0, subtotal + Number(tax) - Number(discount));

    if (totalAmount < 1) {
      return res.status(400).json({
        message: "Total invoice amount must be at least 1 EGP.",
      });
    }

    const invoice = await Invoice.create({
      booking: booking._id,
      user: booking.user,
      center: booking.center,
      vehicle: booking.vehicle,
      items,
      subtotal,
      tax: Number(tax),
      discount: Number(discount),
      totalAmount,
      paymentStatus,
      paymentMethod,
      notes: notes.trim(),
    });

    // Update booking status & final amount
    booking.status = "completed";
    booking.finalAmountPaid = totalAmount;
    booking.completedAt = new Date();
    if (odometerAfterService !== undefined) {
      booking.odometerAfterService = Number(odometerAfterService);
    }
    await booking.save();

    const populatedInvoice = await Invoice.findById(invoice._id)
      .populate("booking")
      .populate("user", "name email phone")
      .populate("center", "name address phone")
      .populate("vehicle");

    return res.status(201).json({
      message: "Invoice created successfully.",
      invoice: populatedInvoice,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({
      message: "Failed to create invoice.",
      error: error.message,
    });
  }
}

// @desc    Get invoice by booking ID
// @route   GET /api/invoices/booking/:bookingId
//Get invoice by booking controller

export async function getInvoiceByBooking(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { bookingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ message: "Invalid booking ID." });
    }

    const invoice = await Invoice.findOne({ booking: bookingId })
      .populate("booking")
      .populate("user", "name email phone")
      .populate("center", "name address phone")
      .populate("vehicle");

    if (!invoice) {
      return res
        .status(404)
        .json({ message: "Invoice not found for this booking." });
    }

    const center = await ServiceCenter.findById(
      invoice.center._id || invoice.center,
    );
    const isCustomer = invoice.user._id.toString() === userId.toString();
    const isCenterOwner =
      center && center.owner.toString() === userId.toString();
    const isAdmin = req.user?.role === "admin";

    if (!isCustomer && !isCenterOwner && !isAdmin) {
      return res
        .status(403)
        .json({ message: "Access denied to this invoice." });
    }

    return res.status(200).json({ invoice });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch invoice.",
      error: error.message,
    });
  }
}

// @desc    Get all invoices for a specific service center
// @route   GET /api/invoices/center/:centerId
//Generate the center invoices controller
export async function getCenterInvoices(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { centerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({ message: "Invalid service center ID." });
    }

    const center = await ServiceCenter.findById(centerId);
    if (!center) {
      return res.status(404).json({ message: "Service center not found." });
    }

    const isCenterOwner = center.owner.toString() === userId.toString();
    const isAdmin = req.user?.role === "admin";

    if (!isCenterOwner && !isAdmin) {
      return res.status(403).json({
        message:
          "Access denied. Only the center owner can view center invoices.",
      });
    }

    const invoices = await Invoice.find({ center: centerId })
      .populate("booking", "referenceNumber appointmentDate timeSlot status")
      .populate("user", "name email phone")
      .populate("vehicle")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      count: invoices.length,
      invoices,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch center invoices.",
      error: error.message,
    });
  }
}
