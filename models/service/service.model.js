import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    price: { type: Number, required: true, min: 0 },
    // Cloudinary URL of the service image.
    image: { type: String, trim: true, maxlength: 500 },
    // Cloudinary public_id, kept so the image can be replaced or deleted later.
    imagePublicId: { type: String, trim: true, maxlength: 200 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// The public list is "active services in a category", and the admin list is newest first.
serviceSchema.index({ category: 1, isActive: 1 });
serviceSchema.index({ createdAt: -1 });

serviceSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.imagePublicId;
    delete ret.__v;
    return ret;
  },
});

export const Service = mongoose.models.Service || mongoose.model("Service", serviceSchema);
