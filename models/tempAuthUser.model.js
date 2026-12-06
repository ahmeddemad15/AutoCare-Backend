// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
import mongoose from "mongoose";

const tempAuthUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true, collection: "temp_auth_users" },
);

export const TempAuthUser =
  mongoose.models.TempAuthUser ||
  mongoose.model("TempAuthUser", tempAuthUserSchema);
