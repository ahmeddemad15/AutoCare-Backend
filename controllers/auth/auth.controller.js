import jwt from "jsonwebtoken";
import { User } from "../../models/user/user.model.js";
import { CenterApplication } from "../../models/centerApplication/centerApplication.model.js";
import { isValidEmail } from "../../utils/isValidEmail.js";

const PHONE_PATTERN = /^01[0125]\d{8}$/;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function signToken(user) {
  return jwt.sign({ role: user.role }, process.env.JWT_SECRET, {
    subject: user._id.toString(),
    expiresIn: "7d",
  });
}

function validateRegistration({
  name,
  email,
  phone,
  password,
  centerName,
  isCenter,
}) {
  if (name.length < 3) return "Name must be at least 3 characters.";
  if (!isValidEmail(email)) return "A valid email is required.";
  if (phone && !PHONE_PATTERN.test(phone))
    return "A valid Egyptian mobile number is required.";
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (isCenter && !centerName)
    return "Center name is required for center accounts.";
  if (isCenter && !phone) return "Phone is required for center accounts.";
  return "";
}

export async function register(req, res) {
  if (!process.env.JWT_SECRET) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured." });
  }

  const body = req.body || {};
  const input = {
    name: text(body.name),
    email: text(body.email).toLowerCase(),
    phone: text(body.phone),
    password: typeof body.password === "string" ? body.password : "",
    isCenter: body.accountType === "center",
    centerName: text(body.centerName),
    centerAddress: text(body.centerAddress),
  };

  const message = validateRegistration(input);
  if (message) return res.status(400).json({ message });

  try {
    if (await User.exists({ email: input.email })) {
      return res
        .status(409)
        .json({ message: "An account with this email already exists." });
    }

    const user = await User.create({
      name: input.name,
      email: input.email,
      phone: input.phone || undefined,
      password: input.password,
      role: input.isCenter ? "center" : "owner",
    });

    let application = null;
    if (input.isCenter) {
      application = await CenterApplication.create({
        applicant: user._id,
        centerName: input.centerName,
        phone: input.phone,
        address: input.centerAddress || undefined,
      });
    }

    return res.status(201).json({ token: signToken(user), user, application });
  } catch (error) {
    if (error?.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this email already exists." });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not create the account." });
  }
}

export async function login(req, res) {
  if (!process.env.JWT_SECRET) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured." });
  }

  const email = text(req.body?.email).toLowerCase();
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    return res
      .status(400)
      .json({ message: "Email and password are required." });
  }

  try {
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    if (user.status !== "active") {
      return res.status(403).json({ message: "This account is suspended." });
    }

    return res.json({ token: signToken(user), user });
  } catch {
    return res.status(500).json({ message: "Could not log in." });
  }
}
