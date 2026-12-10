import mongoose from "mongoose";
import { ServiceCenter } from "../../models/center/center.model.js";
import { Branch } from "../../models/center/branch.model.js";
import { Service } from "../../models/service/service.model.js";

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function getCenterId(req) {
  return (
    req.center?._id || req.user?.centerId || req.centerId || req.params.centerId
  );
}

function getOwnerId(req) {
  return req.user?._id || req.user?.id;
}

function centerNotFound(res) {
  return res.status(404).json({ message: "Service center not found." });
}

export async function getCurrentCenter(req, res) {
  if (req.user?.role !== "center") {
    return res
      .status(403)
      .json({ message: "A service center account is required." });
  }

  try {
    const center = await ServiceCenter.findOne({ owner: req.user._id }).lean();
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch {
    return res
      .status(500)
      .json({ message: "Could not load the service center." });
  }
}

export async function registerCenter(req, res) {
  try {
    const owner = getOwnerId(req);
    if (!owner) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const existing = await ServiceCenter.findOne({ owner });
    if (existing) {
      return res
        .status(409)
        .json({ message: "A center is already registered for this user." });
    }

    const center = await ServiceCenter.create({
      ...req.body,
      owner,
      status: "pending",
    });
    return res.status(201).json({ center });
  } catch (error) {
    if (error?.code === 11000) {
      return res
        .status(409)
        .json({ message: "A center is already registered for this user." });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res
      .status(500)
      .json({ message: "Could not register the service center." });
  }
}

export async function getCenterDashboard(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findById(centerId).lean();
    if (!center) return centerNotFound(res);

    const [branchCount, activeBranchCount] = await Promise.all([
      Branch.countDocuments({ center: centerId }),
      Branch.countDocuments({ center: centerId, active: true }),
    ]);

    return res.json({
      center,
      operations: { branchCount, activeBranchCount },
    });
  } catch {
    return res
      .status(500)
      .json({ message: "Could not load center dashboard." });
  }
}

export async function getCenterProfile(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findById(centerId).lean();
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch {
    return res.status(500).json({ message: "Could not load center profile." });
  }
}

export async function getCenterSettings(req, res) {
  try {
    const centerId = getCenterId(req);
    const center = await ServiceCenter.findById(centerId).select("settings");
    if (!center) return centerNotFound(res);
    return res.json({ settings: center.settings });
  } catch {
    return res.status(500).json({ message: "Could not load center settings." });
  }
}

export async function updateCenterProfile(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const allowed = [
      "name",
      "branchLabel",
      "email",
      "phone",
      "address",
      "description",
      "hours",
    ];
    const changes = Object.fromEntries(
      Object.entries(req.body).filter(([key]) => allowed.includes(key)),
    );

    const center = await ServiceCenter.findByIdAndUpdate(
      centerId,
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    );
    if (!center) return centerNotFound(res);
    return res.json({ center });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res
      .status(500)
      .json({ message: "Could not update center profile." });
  }
}

export async function updateCenterSettings(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findById(centerId);
    if (!center) return centerNotFound(res);

    const allowed = [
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
    ];

    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        center.settings[key] = req.body[key];
      }
    }

    await center.save();
    return res.json({ settings: center.settings });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res
      .status(500)
      .json({ message: "Could not update center settings." });
  }
}

export async function createBranch(req, res) {
  try {
    const centerId = getCenterId(req);
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const center = await ServiceCenter.findById(centerId).select("_id");
    if (!center) return centerNotFound(res);

    const branch = await Branch.create({ ...req.body, center: centerId });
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
    if (!isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const branches = await Branch.find({ center: centerId }).sort({
      createdAt: 1,
    });
    return res.json({ branches });
  } catch {
    return res.status(500).json({ message: "Could not load branches." });
  }
}

export async function getBranchById(req, res) {
  try {
    const centerId = getCenterId(req);
    const { branchId } = req.params;
    if (!isValidObjectId(centerId) || !isValidObjectId(branchId)) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }

    const branch = await Branch.findOne({ _id: branchId, center: centerId });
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
    const { branchId } = req.params;
    if (!isValidObjectId(centerId) || !isValidObjectId(branchId)) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }

    const allowed = [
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
    ];
    const changes = Object.fromEntries(
      Object.entries(req.body).filter(([key]) => allowed.includes(key)),
    );

    const branch = await Branch.findOneAndUpdate(
      { _id: branchId, center: centerId },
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
    const { branchId } = req.params;
    if (!isValidObjectId(centerId) || !isValidObjectId(branchId)) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }

    const branch = await Branch.findOneAndDelete({
      _id: branchId,
      center: centerId,
    });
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
    const { branchId } = req.params;
    if (!isValidObjectId(centerId) || !isValidObjectId(branchId)) {
      return res.status(400).json({ message: "Invalid center or branch id." });
    }
    if (typeof req.body.active !== "boolean") {
      return res.status(400).json({ message: "active must be a boolean." });
    }

    const branch = await Branch.findOneAndUpdate(
      { _id: branchId, center: centerId },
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
// @desc    Browse/search all approved service centers
// @route   GET /api/centers
export async function getAllCenters(req, res) {
  try {
    const rawStatus =
      typeof req.query.status === "string"
        ? String(req.query.status).trim()
        : "approved";
    const allowedStatuses = new Set([
      "pending",
      "approved",
      "rejected",
      "suspended",
    ]);
    const filter = {};

    if (allowedStatuses.has(rawStatus)) {
      filter.status = rawStatus;
    } else if (rawStatus !== "all") {
      filter.status = "approved";
    }

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escapedSearch = String(req.query.search)
        .trim()
        .slice(0, 100)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escapedSearch, "i");
      filter.$or = [
        { name: regex },
        { address: regex },
        { description: regex },
      ];
    }

    const centers = await ServiceCenter.find(filter)
      .select("-settings")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      count: centers.length,
      centers,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Could not load service centers.",
      error: error.message,
    });
  }
}

// @desc    Get single service center details + active branches
// @route   GET /api/centers/:centerId
export async function getCenterById(req, res) {
  try {
    const { centerId } = req.params;
    if (typeof centerId !== "string" || !isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const safeCenterId = new mongoose.Types.ObjectId(String(centerId));
    const center = await ServiceCenter.findById(safeCenterId)
      .select("-settings")
      .lean();
    if (!center) return centerNotFound(res);

    const branches = await Branch.find({ center: safeCenterId, active: true })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      center,
      branches,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Could not load service center details.",
      error: error.message,
    });
  }
}

// @desc    Get all active services offered by a specific center
// @route   GET /api/centers/:centerId/services
export async function getCenterServices(req, res) {
  try {
    const { centerId } = req.params;
    if (typeof centerId !== "string" || !isValidObjectId(centerId)) {
      return res.status(400).json({ message: "Invalid service center id." });
    }

    const safeCenterId = new mongoose.Types.ObjectId(String(centerId));
    const center = await ServiceCenter.findById(safeCenterId)
      .select("_id name")
      .lean();
    if (!center) return centerNotFound(res);

    const services = await Service.find({ center: safeCenterId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      count: services.length,
      services,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Could not load center services.",
      error: error.message,
    });
  }
}
