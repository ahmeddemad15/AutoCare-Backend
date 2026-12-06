// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { isTempAuthEnabled } from "../config/tempAuth.js";
import { TempAuthUser } from "../models/tempAuthUser.model.js";

export async function authenticateTempAuth(req, res, next) {
  if (!isTempAuthEnabled()) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const secret = process.env.TEMP_AUTH_JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Temporary authentication is not configured." });
  }

  const authorization = req.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const payload = jwt.verify(match[1], secret);
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !mongoose.Types.ObjectId.isValid(payload.sub)
    ) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }

    const userExists = await TempAuthUser.exists({ _id: payload.sub });
    if (!userExists) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }

    req.user = { _id: payload.sub, role: "center" };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ message: "Invalid or expired authentication token." });
    }
    return next(error);
  }
}
