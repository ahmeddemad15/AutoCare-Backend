import mongoose from "mongoose";
import { User } from "../../models/user/user.model.js";

const EDITABLE_FIELDS = ["name", "phone", "profilePicture"];

export async function getSingleUser(req, res) {
  const userId = req.params.userId === "me" ? req.user._id : req.params.userId;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ message: "Invalid user id." });
  }
  if (userId !== req.user._id && req.user.role !== "admin") {
    return res.status(403).json({ message: "You do not have permission to do this." });
  }

  try {
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found." });
    return res.json({ user });
  } catch {
    return res.status(500).json({ message: "Could not load the user." });
  }
}

export async function updateProfile(req, res) {
  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (typeof req.body?.[field] === "string") updates[field] = req.body[field].trim();
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: "Nothing to update. Editable fields: name, phone, profilePicture." });
  }

  try {
    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      returnDocument: "after",
      runValidators: true,
    });
    if (!user) return res.status(404).json({ message: "User not found." });
    return res.json({ user });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not update the profile." });
  }
}
