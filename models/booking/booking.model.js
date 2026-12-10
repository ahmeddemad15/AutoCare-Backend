import crypto from "node:crypto";
import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    referenceNumber: {
      type: String,
      unique: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ServiceCenter",
      required: true,
      index: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: true,
    },
    services: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Service",
        required: true,
      },
    ],
    appointmentDate: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
    },
    problemDescription: {
      type: String,
      trim: true,
      default: "",
    },
    estimatedTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    finalAmountPaid: {
      type: Number,
      min: 0,
      default: null,
    },
    odometerAfterService: {
      type: Number,
      min: 0,
      default: null,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "cancelled", "rejected"],
      default: "pending",
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    isDismissed: {
      type: Boolean,
      default: false,
    },
    isRated: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

bookingSchema.pre("save", function generateReferenceNumber() {
  if (!this.referenceNumber) {
    this.referenceNumber = `#AC-${crypto.randomInt(1000, 10000)}`;
  }
});

export const Booking =
  mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
