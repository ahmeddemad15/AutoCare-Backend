import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/user/user.model.js";
import { ServiceCenter } from "../models/center/center.model.js";

export async function authMiddleware(req, res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Authentication is not configured." });
  }

  const [scheme, token] = (req.get("authorization") || "").trim().split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const payload = jwt.verify(token, secret);
    if (typeof payload === "string" || !mongoose.Types.ObjectId.isValid(payload.sub)) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }
    if (user.status !== "active") {
      return res.status(403).json({ message: "This account is suspended." });
    }

    req.user = { _id: user._id.toString(), id: user._id.toString(), role: user.role };
    if (user.role === "center") {
      const center = await ServiceCenter.findOne({ owner: user._id }).select("_id");
      if (center) req.user.centerId = center._id.toString();
    }
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ message: "Invalid or expired authentication token." });
    }
    return next(error);
  }
}
