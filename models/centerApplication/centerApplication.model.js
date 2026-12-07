import mongoose from "mongoose";

const centerApplicationSchema = new mongoose.Schema(
  {
    applicant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    center: { type: mongoose.Schema.Types.ObjectId, ref: "ServiceCenter" },
    centerName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true },
);

centerApplicationSchema.index({ status: 1, createdAt: -1 });
centerApplicationSchema.index(
  { applicant: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);

export const CenterApplication =
  mongoose.models.CenterApplication ||
  mongoose.model("CenterApplication", centerApplicationSchema);
