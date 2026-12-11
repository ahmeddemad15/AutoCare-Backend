import mongoose from "mongoose";

export const REMINDER_TYPES = [
  "oil_change",
  "tires",
  "brakes",
  "battery",
  "inspection",
  "other",
];

const maintenanceReminderSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User Name Required"],
      immutable: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: [true, "User Name Required"],
      immutable: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: REMINDER_TYPES, default: "other" },
    dueDate: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["pending", "completed"],
      default: "pending",
    },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const MaintenanceReminder =
  mongoose.models.MaintenanceReminder ||
  mongoose.model("MaintenanceReminder", maintenanceReminderSchema);
