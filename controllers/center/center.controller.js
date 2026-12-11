import mongoose from "mongoose";
import { ServiceCenter } from "../../models/center/center.model.js";
import { Branch } from "../../models/center/branch.model.js";

const CENTER_PROFILE_FIELDS = new Set([
  "name",
  "branchLabel",
  "email",
  "phone",
  "address",
  "description",
  "hours",
]);
const CENTER_SETTING_FIELDS = new Set([
  "automaticConfirmation",
  "allowCancellation",
  "advanceBookingHours",
  "cancellationDeadlineHours",
  "emailNotifications",
  "newBookingNotifications",
  "bookingStatusUpdates",
  "newCustomerNotifications",
  "showPhone",
  "showAddress",
]);
const BRANCH_FIELDS = new Set([
  "name",
  "address",
  "manager",
  "phone",
  "bays",
  "limit",
  "open",
  "close",
  "days",
  "active",
]);

function toObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (typeof value !== "string" || !/^[\da-f]{24}$/i.test(value)) return null;
  return new mongoose.Types.ObjectId(value);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pickFields(source, allowed) {
  return Object.fromEntries(
    Object.entries(source).filter(([key]) => allowed.has(key)),
  );
}

function getCenterId(req) {
  return toObjectId(req.center?._id);
}

function getOwnerId(req) {
  return toObjectId(req.user?._id || req.user?.id);
}

function centerNotFound(res) {
  return res.status(404).json({ message: "Service center not found." });
}

export async function getCurrentCenter(req, res) {
  if (req.user?.role !== "center") {
    return res.status(403).json({ message: "A service center account is required." });
  }

  try {
    const owner = getOwnerId(req);
    if (!owner) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ owner }),
    ).lean();
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch {
    return res.status(500).json({ message: "Could not load the service center." });
  }
}

export async function registerCenter(req, res) {
  try {
    const owner = getOwnerId(req);
    if (!owner) {
      return res.status(401).json({ message: "Authentication required." });
    }
    if (!isRecord(req.body)) {
      return res.status(400).json({ message: "A valid request body is required." });
    }

    const existing = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ owner }),
    );
    if (existing) {
      return res.status(409).json({ message: "A center is already registered for this user." });
    }

    const center = await ServiceCenter.create({
      ...pickFields(req.body, CENTER_PROFILE_FIELDS),
      owner,
      status: "pending",
    });
    return res.status(201).json({ center });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "A center is already registered for this user." });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not register the service center." });
  }
}

export async function getCenterDashboard(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ _id: centerId }),
    ).lean();
    if (!center) return centerNotFound(res);

    const [branchCount, activeBranchCount] = await Promise.all([
      Branch.countDocuments(mongoose.sanitizeFilter({ center: centerId })),
      Branch.countDocuments(
        mongoose.sanitizeFilter({ center: centerId, active: true }),
      ),
    ]);

    return res.json({
      center,
      operations: { branchCount, activeBranchCount },
    });
  } catch {
    return res.status(500).json({ message: "Could not load center dashboard." });
  }
}

export async function getCenterProfile(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ _id: centerId }),
    ).lean();
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch {
    return res.status(500).json({ message: "Could not load center profile." });
  }
}

export async function getCenterSettings(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ _id: centerId }),
    ).select("settings");
    if (!center) return centerNotFound(res);
    return res.json({ settings: center.settings });
  } catch {
    return res.status(500).json({ message: "Could not load center settings." });
  }
}

export async function updateCenterProfile(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }
    if (!isRecord(req.body)) {
      return res.status(400).json({ message: "A valid request body is required." });
    }

    const changes = pickFields(req.body, CENTER_PROFILE_FIELDS);

    const center = await ServiceCenter.findOneAndUpdate(
      mongoose.sanitizeFilter({ _id: centerId }),
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    );
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not update center profile." });
  }
}

export async function updateCenterSettings(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }
    if (!isRecord(req.body)) {
      return res.status(400).json({ message: "A valid request body is required." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ _id: centerId }),
    );
    if (!center) return centerNotFound(res);

    const changes = pickFields(req.body, CENTER_SETTING_FIELDS);
    for (const [key, value] of Object.entries(changes)) {
      center.settings[key] = value;
    }

    await center.save();
    return res.json({ settings: center.settings });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not update center settings." });
  }
}

export async function createBranch(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }
    if (!isRecord(req.body)) {
      return res.status(400).json({ message: "A valid request body is required." });
    }

    const center = await ServiceCenter.findOne(
      mongoose.sanitizeFilter({ _id: centerId }),
    ).select("_id");
    if (!center) return centerNotFound(res);

    const branch = await Branch.create({
      ...pickFields(req.body, BRANCH_FIELDS),
      center: centerId,
    });
    return res.status(201).json({ branch });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not create branch." });
  }
}

export async function getCenterBranches(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!centerId) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const branches = await Branch.find(
      mongoose.sanitizeFilter({ center: centerId }),
    ).sort({ createdAt: 1 });
    return res.json({ branches });
  } catch {
    return res.status(500).json({ message: "Could not load branches." });
  }
}

export async function getBranchById(req, res) {
  try {
    const centerId = getCenterId(req);
    const branchId = toObjectId(req.params.branchId);
    if (!centerId || !branchId) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }

    const branch = await Branch.findOne(
      mongoose.sanitizeFilter({ _id: branchId, center: centerId }),
    );
    if (!branch) {
      return res.status(404).json({ message: "Branch not found." });
    }
    return res.json({ branch });
  } catch {
    return res.status(500).json({ message: "Could not load branch." });
  }
}

export async function updateBranch(req, res) {
  try {
    const centerId = getCenterId(req);
    const branchId = toObjectId(req.params.branchId);
    if (!centerId || !branchId) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }
    if (!isRecord(req.body)) {
      return res.status(400).json({ message: "A valid request body is required." });
    }

    const changes = pickFields(req.body, BRANCH_FIELDS);

    const branch = await Branch.findOneAndUpdate(
      mongoose.sanitizeFilter({ _id: branchId, center: centerId }),
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    );
    if (!branch) {
      return res.status(404).json({ message: "Branch not found." });
    }
    return res.json({ branch });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not update branch." });
  }
}

export async function deleteBranch(req, res) {
  try {
    const centerId = getCenterId(req);
    const branchId = toObjectId(req.params.branchId);
    if (!centerId || !branchId) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }

    const branch = await Branch.findOneAndDelete(
      mongoose.sanitizeFilter({ _id: branchId, center: centerId }),
    );
    if (!branch) {
      return res.status(404).json({ message: "Branch not found." });
    }
    return res.json({ message: "Branch deleted.", branchId });
  } catch {
    return res.status(500).json({ message: "Could not delete branch." });
  }
}

export async function updateBranchStatus(req, res) {
  try {
    const centerId = getCenterId(req);
    const branchId = toObjectId(req.params.branchId);
    if (!centerId || !branchId) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }
    if (!isRecord(req.body) || typeof req.body.active !== "boolean") {
      return res.status(400).json({ message: "active must be a boolean." });
    }

    const branch = await Branch.findOneAndUpdate(
      mongoose.sanitizeFilter({ _id: branchId, center: centerId }),
      { $set: { active: req.body.active } },
      { returnDocument: "after", runValidators: true },
    );
    if (!branch) {
      return res.status(404).json({ message: "Branch not found." });
    }
    return res.json({ branch });
  } catch {
    return res.status(500).json({ message: "Could not update branch status." });
  }
}
