import mongoose from "mongoose";
import { User } from "../../models/user/user.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";
import { CenterApplication } from "../../models/centerApplication/centerApplication.model.js";

const USER_ROLES = ["owner", "center", "admin"];
const USER_STATUSES = ["active", "suspended"];
const CENTER_STATUSES = ["pending", "approved", "rejected", "suspended"];

function invalidId(res, what) {
  return res.status(400).json({ message: `Invalid ${what} id.` });
}

export async function getAllUsers(req, res) {
  const filter = {};
  if (USER_ROLES.includes(req.query.role)) filter.role = req.query.role;
  if (USER_STATUSES.includes(req.query.status)) filter.status = req.query.status;

  try {
    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({ users });
  } catch {
    return res.status(500).json({ message: "Could not load users." });
  }
}

export async function updateUserStatus(req, res) {
  const { userId } = req.params;
  const { status } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(userId)) return invalidId(res, "user");
  if (!USER_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Status must be active or suspended." });
  }
  if (userId === req.user._id) {
    return res.status(400).json({ message: "You cannot change your own status." });
  }

  try {
    const user = await User.findByIdAndUpdate(userId, { status }, { returnDocument: "after" });
    if (!user) return res.status(404).json({ message: "User not found." });
    return res.json({ user });
  } catch {
    return res.status(500).json({ message: "Could not update the user status." });
  }
}

export async function getAllCenters(req, res) {
  const filter = CENTER_STATUSES.includes(req.query.status) ? { status: req.query.status } : {};

  try {
    const centers = await ServiceCenter.find(filter)
      .populate("owner", "name email phone status")
      .sort({ createdAt: -1 });
    return res.json({ centers });
  } catch {
    return res.status(500).json({ message: "Could not load service centers." });
  }
}

export async function getPendingCenterApplications(_req, res) {
  try {
    const applications = await CenterApplication.find({ status: "pending" })
      .populate("applicant", "name email phone")
      .sort({ createdAt: 1 });
    return res.json({ applications });
  } catch {
    return res.status(500).json({ message: "Could not load center applications." });
  }
}

async function findPendingApplication(req, res) {
  const { applicationId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    invalidId(res, "application");
    return null;
  }
  const application = await CenterApplication.findById(applicationId).populate("applicant");
  if (!application) {
    res.status(404).json({ message: "Center application not found." });
    return null;
  }
  if (application.status !== "pending") {
    res.status(409).json({ message: `This application is already ${application.status}.` });
    return null;
  }
  if (!application.applicant) {
    res.status(409).json({ message: "The applicant account no longer exists." });
    return null;
  }
  return application;
}

export async function approveCenterApplication(req, res) {
  try {
    const application = await findPendingApplication(req, res);
    if (!application) return;
    const applicant = application.applicant;

    let center = await ServiceCenter.findOne({ owner: applicant._id });
    if (center) {
      center.status = "approved";
      await center.save();
    } else {
      center = await ServiceCenter.create({
        owner: applicant._id,
        name: application.centerName,
        email: applicant.email,
        phone: application.phone,
        address: application.address,
        status: "approved",
      });
    }

    applicant.role = "center";
    await applicant.save();

    application.status = "approved";
    application.center = center._id;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    return res.json({ application, center });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not approve the application." });
  }
}

export async function rejectCenterApplication(req, res) {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason) {
    return res.status(400).json({ message: "A rejection reason is required." });
  }

  try {
    const application = await findPendingApplication(req, res);
    if (!application) return;

    const center = await ServiceCenter.findOne({ owner: application.applicant._id });
    if (center && center.status === "pending") {
      center.status = "rejected";
      await center.save();
    }

    application.status = "rejected";
    application.rejectionReason = reason;
    application.center = center?._id;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    return res.json({ application });
  } catch {
    return res.status(500).json({ message: "Could not reject the application." });
  }
}
