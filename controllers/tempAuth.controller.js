// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { isTempAuthEnabled } from "../config/tempAuth.js";
import { ServiceCenter } from "../models/center/center.model.js";
import { TempAuthUser } from "../models/tempAuthUser.model.js";

export async function loginWithTempAuth(req, res) {
  if (!isTempAuthEnabled()) {
    return res.sendStatus(404);
  }

  const email =
    typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  const secret = process.env.TEMP_AUTH_JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Temporary authentication is not configured." });
  }

  try {
    const user = await TempAuthUser.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const center = await ServiceCenter.findOne({ owner: user._id }).select("_id");
    if (!center) {
      return res.status(409).json({ message: "Temporary service center is not seeded." });
    }

    const token = jwt.sign(
      { role: "center" },
      secret,
      { subject: user._id.toString(), expiresIn: "1h" },
    );

    return res.json({
      token,
      centerId: center._id.toString(),
      user: { id: user._id.toString(), name: user.name, email: user.email },
    });
  } catch {
    return res.status(500).json({ message: "Could not authenticate temporary account." });
  }
}
