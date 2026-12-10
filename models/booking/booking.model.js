import mongoose from "mongoose";
import { Vehicle } from "../../models/vehicle/vehicle.model.js";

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
      required: [true, "User ID is required"],
      index: true,
    },
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ServiceCenter",
      required: [true, "Service center ID is required"],
      index: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: [true, "Branch ID is required"],
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: [true, "Vehicle ID is required"],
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
      required: [true, "Appointment date is required"],
    },
    timeSlot: {
      type: String,
      required: [true, "Time slot is required"],
      trim: true,
    },
    contactPhone: {
      type: String,
      required: [true, "Contact mobile number is required"],
      trim: true,
    },
    problemDescription: {
      type: String,
      trim: true,
      maxlength: [200, "Problem description cannot exceed 200 characters"],
      default: "",
    },
    estimatedTotal: {
      type: Number,
      required: [true, "Estimated total is required"],
      min: [0, "Estimated total cannot be negative"],
    },
    finalAmountPaid: {
      type: Number,
      min: [1, "Final amount paid must be at least 1 EGP"],
      default: null,
    },
    odometerAfterService: {
      type: Number,
      min: [0, "Odometer cannot be negative"],
      default: null,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "rejected", "cancelled"],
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

bookingSchema.pre("save", async function () {
  if (!this.referenceNumber) {
    let isUnique = false;
    while (!isUnique) {
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const candidate = `#AC-${randomNum}`;
      const existing = await mongoose.models.Booking.findOne({
        referenceNumber: candidate,
      });
      if (!existing) {
        this.referenceNumber = candidate;
        isUnique = true;
      }
    }
  }
});

export const Booking =
  mongoose.models.Booking || mongoose.model("Booking", bookingSchema);

export default Booking;
