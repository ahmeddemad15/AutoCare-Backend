import mongoose from "mongoose";
import { Invoice } from "../../models/invoice/invoice.model.js";
import { Booking } from "../../models/booking/booking.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";
import { Vehicle } from "../../models/vehicle/vehicle.model.js";

function parseInvoicePayload({
  items,
  tax = 0,
  discount = 0,
  paymentStatus = "paid",
  paymentMethod = "cash",
  notes = "",
}) {
  const sanitizedItems = items.map((item) => ({
    ...(typeof item.service === "string" &&
    mongoose.Types.ObjectId.isValid(item.service)
      ? { service: new mongoose.Types.ObjectId(String(item.service)) }
      : {}),
    name: String(item.name || "").trim(),
    price: Number(item.price || 0),
  }));

  const subtotal = sanitizedItems.reduce((sum, item) => sum + item.price, 0);
  const totalAmount = Math.max(0, subtotal + Number(tax) - Number(discount));

  const allowedStatuses = new Set(["unpaid", "paid", "refunded"]);
  const allowedMethods = new Set(["cash", "card", "wallet", "other"]);

  const safePaymentStatus =
    typeof paymentStatus === "string" &&
    allowedStatuses.has(paymentStatus.trim())
      ? paymentStatus.trim()
      : "paid";

  const safePaymentMethod =
    typeof paymentMethod === "string" &&
    allowedMethods.has(paymentMethod.trim())
      ? paymentMethod.trim()
      : "cash";

  return {
    sanitizedItems,
    subtotal,
    totalAmount,
    safePaymentStatus,
    safePaymentMethod,
    safeNotes: typeof notes === "string" ? notes.trim() : "",
  };
}

// @desc    Generate an invoice for a completed/confirmed booking
// @route   POST /api/invoices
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
      odometerAfterService,
    } = req.body;

    if (
      typeof bookingId !== "string" ||
      !mongoose.Types.ObjectId.isValid(bookingId)
    ) {
      return res
        .status(400)
        .json({ message: "A valid bookingId is required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "At least one billed item is required.",
      });
    }

    const safeBookingId = new mongoose.Types.ObjectId(String(bookingId));
    const booking = await Booking.findById(safeBookingId);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    const center = await ServiceCenter.findById(booking.center);
    const isCenterOwner = center?.owner.toString() === userId.toString();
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

    const {
      sanitizedItems,
      subtotal,
      totalAmount,
      safePaymentStatus,
      safePaymentMethod,
      safeNotes,
    } = parseInvoicePayload(req.body);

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
      items: sanitizedItems,
      subtotal,
      tax: Number(tax),
      discount: Number(discount),
      totalAmount,
      paymentStatus: safePaymentStatus,
      paymentMethod: safePaymentMethod,
      notes: safeNotes,
    });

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
export async function getInvoiceByBooking(req, res) {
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

    const invoice = await Invoice.findOne({ booking: safeBookingId })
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
    const isCenterOwner = center?.owner.toString() === userId.toString();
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
export async function getCenterInvoices(req, res) {
  try {
    const userId = req.user?._id || req.user?.id;
    const { centerId } = req.params;

    if (
      typeof centerId !== "string" ||
      !mongoose.Types.ObjectId.isValid(centerId)
    ) {
      return res.status(400).json({ message: "Invalid service center ID." });
    }

    const safeCenterId = new mongoose.Types.ObjectId(String(centerId));

    const center = await ServiceCenter.findById(safeCenterId);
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

    const invoices = await Invoice.find({ center: safeCenterId })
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
