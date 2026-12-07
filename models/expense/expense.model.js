import mongoose from "mongoose";

export const EXPENSE_CATEGORIES = [
  "fuel",
  "mechanical",
  "detailing",
  "insurance",
];

// Every field is immutable: the expense ledger can never be edited
const expenseSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: true,
      immutable: true,
    },
    // Snapshot of the car name, so old records stay readable
    vehicleLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      immutable: true,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      required: true,
      immutable: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
      immutable: true,
    },
    amount: { type: Number, required: true, min: 1, immutable: true },
    date: { type: Date, required: true, immutable: true },
  },
  { timestamps: true },
);

expenseSchema.index({ owner: 1, date: -1 });
expenseSchema.index({ owner: 1, vehicle: 1, date: -1 });

export const Expense =
  mongoose.models.Expense || mongoose.model("Expense", expenseSchema);
