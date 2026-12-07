import mongoose from "mongoose";
import { Report } from "../../models/report/report.model.js";
import { Service } from "../../models/service/service.model.js";
import { readPagination } from "../../utils/pagination.js";

const REPORT_STATUSES = new Set(["open", "resolved"]);

const USER_FIELDS = "name email phone role";
const SERVICE_FIELDS = "name category price image isActive";

const POPULATE = [
  { path: "user", select: USER_FIELDS },
  { path: "service", select: SERVICE_FIELDS },
  { path: "resolvedBy", select: USER_FIELDS },
];

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// Converts request input to an ObjectId, or null. Nothing tainted reaches a query.
function readObjectId(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!isValidObjectId(raw)) return null;
  return new mongoose.Types.ObjectId(raw);
}

function invalidId(res, what) {
  return res.status(400).json({ message: `Invalid ${what} id.` });
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Returns our own constant, never the raw query value.
function allowedStatus(value) {
  return [...REPORT_STATUSES].find((item) => item === value);
}

function currentUserId(req) {
  return req.user?._id || req.user?.id || req.user?.sub || null;
}

export async function createReport(req, res) {
  const userId = readObjectId(currentUserId(req));
  if (!userId) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const body = req.body || {};
  const serviceId = readObjectId(body.service);
  if (!serviceId) {
    return res.status(400).json({ message: "A valid service id is required." });
  }

  const reason = text(body.reason);
  if (!reason) return res.status(400).json({ message: "Report reason is required." });
  if (reason.length < 5) {
    return res.status(400).json({ message: "Report reason must be at least 5 characters." });
  }
  if (reason.length > 1000) {
    return res.status(400).json({ message: "Report reason cannot be longer than 1000 characters." });
  }

  try {
    if (!(await Service.exists({ _id: serviceId }))) {
      return res.status(404).json({ message: "Service not found." });
    }

    const report = await Report.create({ user: userId, service: serviceId, reason });
    await report.populate(POPULATE);

    return res.status(201).json({ report });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not create the report." });
  }
}

export async function getAllReports(req, res) {
  const { page, limit, skip } = readPagination(req.query);
  const filter = {};

  const status = allowedStatus(req.query.status);
  if (status) filter.status = status;

  if (req.query.service !== undefined && req.query.service !== "") {
    const serviceId = readObjectId(req.query.service);
    if (!serviceId) return invalidId(res, "service");
    filter.service = serviceId;
  }

  if (req.query.user !== undefined && req.query.user !== "") {
    const userId = readObjectId(req.query.user);
    if (!userId) return invalidId(res, "user");
    filter.user = userId;
  }

  try {
    const [reports, total] = await Promise.all([
      Report.find(filter).populate(POPULATE).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Report.countDocuments(filter),
    ]);

    return res.json({ reports, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch {
    return res.status(500).json({ message: "Could not load reports." });
  }
}

export async function resolveReport(req, res) {
  const reportId = readObjectId(req.params.reportId);
  if (!reportId) return invalidId(res, "report");

  const body = req.body || {};
  const resolutionNote = body.resolutionNote === undefined ? undefined : text(body.resolutionNote);
  if ((resolutionNote?.length ?? 0) > 1000) {
    return res.status(400).json({ message: "Resolution note cannot be longer than 1000 characters." });
  }

  try {
    const report = await Report.findById(reportId);
    if (!report) return res.status(404).json({ message: "Report not found." });
    if (report.status === "resolved") {
      return res.status(409).json({ message: "This report is already resolved." });
    }

    report.status = "resolved";
    report.resolvedBy = currentUserId(req);
    report.resolvedAt = new Date();
    if (resolutionNote !== undefined) report.resolutionNote = resolutionNote;

    await report.save();
    await report.populate(POPULATE);

    return res.json({ report });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not resolve the report." });
  }
}
