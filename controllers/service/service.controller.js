import mongoose from "mongoose";
import { Service } from "../../models/service/service.model.js";
import { Report } from "../../models/report/report.model.js";
import { deleteImage, isCloudinaryConfigured, uploadImageBuffer } from "../../config/cloudinary.js";
import { readPagination } from "../../utils/pagination.js";

const SORT_OPTIONS = {
  latest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  priceAsc: { price: 1 },
  priceDesc: { price: -1 },
  name: { name: 1 },
};

const IMAGE_URL_PATTERN = /^https?:\/\/\S+$/i;
const MAX_SEARCH_LENGTH = 100;

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function invalidId(res, what = "service") {
  return res.status(400).json({ message: `Invalid ${what} id.` });
}

function serviceNotFound(res) {
  return res.status(404).json({ message: "Service not found." });
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === "";
}

function hasValue(body, key) {
  return !isBlank(body[key]);
}

// "true"/"false" strings arrive from form-data, so accept both forms.
function toBoolean(value) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return undefined;
}

// Returns our own sort object, never the raw query value.
function readSort(value) {
  const key = typeof value === "string" ? value : "";
  return Object.hasOwn(SORT_OPTIONS, key) ? SORT_OPTIONS[key] : SORT_OPTIONS.latest;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

// --- input checks: one small function per field, each returns a message or "" ---

function checkName(value) {
  const name = text(value);
  if (!name) return "Service name is required.";
  if (name.length > 100) return "Service name cannot be longer than 100 characters.";
  return "";
}

function checkDescription(value) {
  const description = text(value);
  if (!description) return "Service description is required.";
  if (description.length > 1000) return "Description cannot be longer than 1000 characters.";
  return "";
}

function checkCategory(value) {
  const category = text(value);
  if (!category) return "Service category is required.";
  if (category.length > 60) return "Category cannot be longer than 60 characters.";
  return "";
}

function checkPrice(value) {
  if (isBlank(value)) return "Service price is required.";
  const price = Number(value);
  if (!Number.isFinite(price)) return "Price must be a number.";
  if (price < 0) return "Price cannot be negative.";
  return "";
}

function checkImage(value) {
  if (isBlank(value)) return "";
  return IMAGE_URL_PATTERN.test(text(value)) ? "" : "Image must be a valid http(s) URL.";
}

function checkIsActive(value) {
  if (isBlank(value)) return "";
  return toBoolean(value) === undefined ? "isActive must be true or false." : "";
}

const FIELD_CHECKS = [
  ["name", checkName],
  ["description", checkDescription],
  ["category", checkCategory],
  ["price", checkPrice],
  ["image", checkImage],
  ["isActive", checkIsActive],
];

// Returns an error message, or "" when the input is valid.
// partial = true checks only the fields that were sent (updates).
function validateServiceInput(body, { partial = false } = {}) {
  const source = body || {};
  for (const [key, check] of FIELD_CHECKS) {
    if (partial && !hasValue(source, key)) continue;
    const message = check(source[key]);
    if (message) return message;
  }
  return "";
}

// --- query filters ---
// Every value that reaches a Mongoose filter is converted to a plain number, boolean,
// ObjectId or allow-listed string first, so no query operator can arrive from a request.

function readObjectId(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!isValidObjectId(raw)) return null;
  return new mongoose.Types.ObjectId(raw);
}

function readNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function readIsActiveFilter(query) {
  return toBoolean(query.isActive);
}

function readPriceRange(query) {
  const minPrice = readNumber(query.minPrice);
  const maxPrice = readNumber(query.maxPrice);
  const range = {};

  if (minPrice !== undefined) range.$gte = minPrice;
  if (maxPrice !== undefined) range.$lte = maxPrice;
  return Object.keys(range).length > 0 ? range : undefined;
}

// Only letters, digits, spaces and a few punctuation marks survive, then the result is
// escaped and capped, so the pattern can only match literal text.
function readSearchPattern(search) {
  const value = text(search)
    .replace(/[^\p{L}\p{N}\s&'.-]/gu, "")
    .slice(0, MAX_SEARCH_LENGTH);
  return value ? escapeRegex(value) : "";
}

function buildServiceFilter(query, { onlyActive = false } = {}) {
  const filter = {};

  if (onlyActive) {
    filter.isActive = true;
  } else {
    const isActive = readIsActiveFilter(query);
    if (isActive !== undefined) filter.isActive = isActive;
  }

  const category = String(text(query.category)).toLowerCase().slice(0, 60);
  if (category) filter.category = category;

  const pattern = readSearchPattern(query.search);
  if (pattern) {
    filter.$or = [
      { name: { $regex: pattern, $options: "i" } },
      { description: { $regex: pattern, $options: "i" } },
      { category: { $regex: pattern, $options: "i" } },
    ];
  }

  const priceRange = readPriceRange(query);
  if (priceRange) filter.price = priceRange;

  return filter;
}

async function listServices(req, res, { onlyActive }) {
  const { page, limit, skip } = readPagination(req.query);
  const filter = buildServiceFilter(req.query, { onlyActive });

  try {
    // Values are validated and type-coerced in buildServiceFilter before reaching the query (false positive for S5147).
    const [services, total] = await Promise.all([
      Service.find(filter).sort(readSort(req.query.sort)).skip(skip).limit(limit), // NOSONAR
      Service.countDocuments(filter), // NOSONAR
    ]);

    return res.json({ services, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch {
    return res.status(500).json({ message: "Could not load services." });
  }
}

// Streams req.file to Cloudinary. On failure it answers the request and reports it.
async function uploadRequestImage(req, res) {
  if (!req.file) return { uploaded: null };

  try {
    return { uploaded: await uploadImageBuffer(req.file.buffer) };
  } catch (error) {
    console.error(`Could not upload the service image: ${error.message}`);
    res.status(502).json({ message: "Could not upload the image to Cloudinary." });
    return { failed: true };
  }
}

export async function createService(req, res) {
  const body = req.body || {};
  const message = validateServiceInput(body);
  if (message) return res.status(400).json({ message });

  if (req.file && !isCloudinaryConfigured()) {
    return res.status(503).json({ message: "Image upload is not configured." });
  }

  const upload = await uploadRequestImage(req, res);
  if (upload.failed) return;
  const uploadedImage = upload.uploaded;

  try {
    const service = await Service.create({
      name: text(body.name),
      description: text(body.description),
      category: text(body.category).toLowerCase(),
      price: Number(body.price),
      image: uploadedImage?.secure_url || text(body.image) || undefined,
      imagePublicId: uploadedImage?.public_id || undefined,
      isActive: toBoolean(body.isActive) ?? true,
    });

    return res.status(201).json({ service });
  } catch (error) {
    // Do not leave an orphan image in Cloudinary when saving fails.
    if (uploadedImage) await deleteImage(uploadedImage.public_id);
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not create the service." });
  }
}

export async function getAllServices(req, res) {
  return listServices(req, res, { onlyActive: false });
}

export async function getActiveServices(req, res) {
  return listServices(req, res, { onlyActive: true });
}

export async function getServiceById(req, res) {
  const serviceId = readObjectId(req.params.serviceId);
  if (!serviceId) return invalidId(res);

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);
    return res.json({ service });
  } catch {
    return res.status(500).json({ message: "Could not load the service." });
  }
}

const FIELD_APPLIERS = {
  name: (service, value) => {
    service.name = text(value);
  },
  description: (service, value) => {
    service.description = text(value);
  },
  category: (service, value) => {
    service.category = text(value).toLowerCase();
  },
  price: (service, value) => {
    service.price = Number(value);
  },
  isActive: (service, value) => {
    service.isActive = toBoolean(value);
  },
};

function applyServiceFields(service, body) {
  for (const [key, apply] of Object.entries(FIELD_APPLIERS)) {
    if (body[key] !== undefined) apply(service, body[key]);
  }
}

// Applies the image part of an update: { failed } or { changed }.
async function applyImageChange(service, req, body, res) {
  const removeImage = toBoolean(body.removeImage) === true;

  if (req.file) {
    const upload = await uploadRequestImage(req, res);
    if (upload.failed) return { failed: true, changed: false };
    service.image = upload.uploaded.secure_url;
    service.imagePublicId = upload.uploaded.public_id;
    return { failed: false, changed: true };
  }

  if (removeImage) {
    service.image = undefined;
    service.imagePublicId = undefined;
    return { failed: false, changed: true };
  }

  if (body.image !== undefined) {
    service.image = text(body.image) || undefined;
    return { failed: false, changed: true };
  }

  return { failed: false, changed: false };
}

export async function updateService(req, res) {
  const serviceId = readObjectId(req.params.serviceId);
  if (!serviceId) return invalidId(res);

  const body = req.body || {};
  const message = validateServiceInput(body, { partial: true });
  if (message) return res.status(400).json({ message });

  if (req.file && !isCloudinaryConfigured()) {
    return res.status(503).json({ message: "Image upload is not configured." });
  }

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    applyServiceFields(service, body);

    const previousPublicId = service.imagePublicId;
    const change = await applyImageChange(service, req, body, res);
    if (change.failed) return;

    await service.save();

    // Clean the old file only after the new one is saved.
    if (change.changed && previousPublicId && previousPublicId !== service.imagePublicId) {
      await deleteImage(previousPublicId);
    }

    return res.json({ service });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not update the service." });
  }
}

export async function deleteService(req, res) {
  const serviceId = readObjectId(req.params.serviceId);
  if (!serviceId) return invalidId(res);

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    // A report cannot survive without the service it points at.
    const reports = await Report.deleteMany({ service: service._id });

    await service.deleteOne();
    await deleteImage(service.imagePublicId);

    return res.json({
      message: "Service deleted.",
      serviceId: String(serviceId),
      deletedReports: reports.deletedCount,
    });
  } catch {
    return res.status(500).json({ message: "Could not delete the service." });
  }
}

export async function updateServiceStatus(req, res) {
  const serviceId = readObjectId(req.params.serviceId);
  if (!serviceId) return invalidId(res);

  const body = req.body || {};
  const isActive = body.isActive === undefined ? undefined : toBoolean(body.isActive);
  if (body.isActive !== undefined && isActive === undefined) {
    return res.status(400).json({ message: "isActive must be true or false." });
  }

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    // No body means "flip the current state".
    if (isActive === undefined) {
      service.isActive = !service.isActive;
    } else {
      service.isActive = isActive;
    }
    await service.save();

    return res.json({ service });
  } catch {
    return res.status(500).json({ message: "Could not update the service status." });
  }
}
