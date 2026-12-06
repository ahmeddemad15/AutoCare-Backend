import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { isValidEmail } from "../../utils/isValidEmail.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      validate: { validator: isValidEmail, message: "A valid email is required." },
    },
    phone: { type: String, trim: true, match: /^01[0125]\d{8}$/ },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ["owner", "center", "admin"], default: "owner" },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    profilePicture: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, status: 1 });

userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.models.User || mongoose.model("User", userSchema);
