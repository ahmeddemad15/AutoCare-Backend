import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    price: { type: Number, required: true, min: 0 },
    // Image stored as a data URL ("data:image/jpeg;base64,..."). The admin form
    // shrinks the picture to 600px before sending, so it stays well under 1.5M chars.
    image: { type: String, trim: true, maxlength: 1500000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// The public list is "active services in a category", and the admin list is newest first.
serviceSchema.index({ category: 1, isActive: 1 });
serviceSchema.index({ createdAt: -1 });

serviceSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Service = mongoose.models.Service || mongoose.model("Service", serviceSchema);
