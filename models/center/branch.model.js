import mongoose from "mongoose";

const branchSchema = new mongoose.Schema(
  {
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ServiceCenter",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    manager: { type: String, trim: true, maxlength: 100, default: "Branch manager" },
    phone: { type: String, trim: true, maxlength: 30, default: "+20" },
    bays: { type: Number, min: 0, default: 4 },
    limit: { type: Number, min: 0, default: 12 },
    open: { type: String, trim: true, maxlength: 10, default: "09:00" },
    close: { type: String, trim: true, maxlength: 10, default: "21:00" },
    days: {
      type: [String],
      enum: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      default: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

branchSchema.index({ center: 1, name: 1 });

export const Branch =
  mongoose.models.Branch || mongoose.model("Branch", branchSchema);
