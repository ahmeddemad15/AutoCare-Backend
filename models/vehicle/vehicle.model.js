import mongoose from "mongoose";

export const OIL_CHANGE_INTERVAL_KM = 10000;

const vehicleSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      match: [/[A-Za-z]/, "Vehicle name must be written in English."],
    },
    year: {
      type: Number,
      required: true,
      min: 1980,
      max: new Date().getFullYear() + 1,
    },
    plate: { type: String, required: true, trim: true, maxlength: 20 },
    odometerKm: { type: Number, required: true, min: 0 },
    lastOilChangeKm: { type: Number, min: 0 },
    image: { type: String, trim: true, maxlength: 300 },
    // Soft delete: expenses of a removed car must stay valid
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// One active car per plate for each owner
vehicleSchema.index(
  { owner: 1, plate: 1 },
  { unique: true, partialFilterExpression: { isActive: true } },
);

// A new car starts with its oil counter at the current odometer reading
vehicleSchema.pre("validate", async function setInitialOilChange() {
  if (this.isNew && this.lastOilChangeKm === undefined) {
    this.lastOilChangeKm = this.odometerKm;
  }
});

vehicleSchema.virtual("oilKmUsed").get(function oilKmUsed() {
  return Math.max(
    0,
    this.odometerKm - (this.lastOilChangeKm ?? this.odometerKm),
  );
});

vehicleSchema.virtual("oilKmRemaining").get(function oilKmRemaining() {
  return Math.max(0, OIL_CHANGE_INTERVAL_KM - this.oilKmUsed);
});

vehicleSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Vehicle =
  mongoose.models.Vehicle || mongoose.model("Vehicle", vehicleSchema);
