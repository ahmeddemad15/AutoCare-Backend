import mongoose from "mongoose";

const centerSettingsSchema = new mongoose.Schema(
  {
    automaticConfirmation: { type: Boolean, default: true },
    allowCancellation: { type: Boolean, default: true },
    advanceBookingHours: { type: Number, default: 24, min: 0 },
    cancellationDeadlineHours: { type: Number, default: 12, min: 0 },
    emailNotifications: { type: Boolean, default: true },
    newBookingNotifications: { type: Boolean, default: true },
    bookingStatusUpdates: { type: Boolean, default: true },
    newCustomerNotifications: { type: Boolean, default: false },
    showPhone: { type: Boolean, default: true },
    showAddress: { type: Boolean, default: true },
  },
  { _id: false },
);

const serviceCenterSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    branchLabel: { type: String, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 1000 },
    hours: { type: String, trim: true, maxlength: 100 },
    settings: {
      type: centerSettingsSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending",
    },
  },
  { timestamps: true },
);

serviceCenterSchema.index({ owner: 1 });
serviceCenterSchema.index({ status: 1 });

export const ServiceCenter =
  mongoose.models.ServiceCenter ||
  mongoose.model("ServiceCenter", serviceCenterSchema);