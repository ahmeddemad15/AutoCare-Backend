import mongoose from "mongoose";
import { ServiceCenter } from "../models/center/center.model.js";

export async function requireOwnedCenter(req, res, next) {
  const ownerId = req.user?._id || req.user?.id || req.user?.sub;

  if (!ownerId || !mongoose.Types.ObjectId.isValid(ownerId)) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const centerId = req.params.centerId;
  if (!mongoose.Types.ObjectId.isValid(centerId)) {
    return res.status(400).json({ message: "Invalid service center id." });
  }

  try {
    const center = await ServiceCenter.findOne({
      _id: centerId,
      owner: ownerId,
    });

    if (!center) {
      return res.status(404).json({ message: "Service center not found." });
    }

    req.center = center;
    return next();
  } catch (error) {
    return next(error);
  }
}
