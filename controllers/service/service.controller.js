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

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function invalidId(res) {
  return res.status(400).json({ message: "Invalid service id." });
}

function serviceNotFound(res) {
  return res.status(404).json({ message: "Service not found." });
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function hasValue(body, key) {
  return body[key] !== undefined && body[key] !== null && String(body[key]).trim() !== "";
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
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Returns an error message, or "" when the input is valid.
// partial = true checks only the fields that were sent (updates).
function validateServiceInput(body, { partial = false } = {}) {
  if (!partial || hasValue(body, "name")) {
    const name = text(body.name);
    if (!name) return "Service name is required.";
    if (name.length > 100) return "Service name cannot be longer than 100 characters.";
  }

  if (!partial || hasValue(body, "description")) {
    const description = text(body.description);
    if (!description) return "Service description is required.";
    if (description.length > 1000) return "Description cannot be longer than 1000 characters.";
  }

  if (!partial || hasValue(body, "category")) {
    const category = text(body.category);
    if (!category) return "Service category is required.";
    if (category.length > 60) return "Category cannot be longer than 60 characters.";
  }

  if (!partial || hasValue(body, "price")) {
    if (!hasValue(body, "price")) return "Service price is required.";
    const price = Number(body.price);
    if (!Number.isFinite(price)) return "Price must be a number.";
    if (price < 0) return "Price cannot be negative.";
  }

  if (hasValue(body, "image") && !IMAGE_URL_PATTERN.test(text(body.image))) {
    return "Image must be a valid http(s) URL.";
  }

  if (hasValue(body, "isActive") && toBoolean(body.isActive) === undefined) {
    return "isActive must be true or false.";
  }

  return "";
}

function buildServiceFilter(query, { onlyActive = false } = {}) {
  const filter = {};

  if (onlyActive) {
    filter.isActive = true;
  } else if (query.isActive !== undefined && query.isActive !== "") {
    const isActive = toBoolean(query.isActive);
    if (isActive !== undefined) filter.isActive = isActive;
  }

  const category = text(query.category).toLowerCase();
  if (category) filter.category = category;

  const search = text(query.search);
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { description: pattern }, { category: pattern }];
  }

  const minPrice = Number(query.minPrice);
  const maxPrice = Number(query.maxPrice);
  if (query.minPrice !== undefined && query.minPrice !== "" && Number.isFinite(minPrice)) {
    filter.price = { ...filter.price, $gte: minPrice };
  }
  if (query.maxPrice !== undefined && query.maxPrice !== "" && Number.isFinite(maxPrice)) {
    filter.price = { ...filter.price, $lte: maxPrice };
  }

  return filter;
}

async function listServices(req, res, { onlyActive }) {
  const { page, limit, skip } = readPagination(req.query);
  const filter = buildServiceFilter(req.query, { onlyActive });

  try {
    const [services, total] = await Promise.all([
      Service.find(filter).sort(readSort(req.query.sort)).skip(skip).limit(limit),
      Service.countDocuments(filter),
    ]);

    return res.json({ services, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch {
    return res.status(500).json({ message: "Could not load services." });
  }
}

export async function createService(req, res) {
  const body = req.body || {};
  const message = validateServiceInput(body);
  if (message) return res.status(400).json({ message });

  if (req.file && !isCloudinaryConfigured()) {
    return res.status(503).json({ message: "Image upload is not configured." });
  }

  let uploadedImage = null;
  if (req.file) {
    try {
      uploadedImage = await uploadImageBuffer(req.file.buffer);
    } catch (error) {
      console.error(`Could not upload the service image: ${error.message}`);
      return res.status(502).json({ message: "Could not upload the image to Cloudinary." });
    }
  }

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
  const { serviceId } = req.params;
  if (!isValidObjectId(serviceId)) return invalidId(res);

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);
    return res.json({ service });
  } catch {
    return res.status(500).json({ message: "Could not load the service." });
  }
}

export async function updateService(req, res) {
  const { serviceId } = req.params;
  if (!isValidObjectId(serviceId)) return invalidId(res);

  const body = req.body || {};
  const message = validateServiceInput(body, { partial: true });
  if (message) return res.status(400).json({ message });

  if (req.file && !isCloudinaryConfigured()) {
    return res.status(503).json({ message: "Image upload is not configured." });
  }

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    if (body.name !== undefined) service.name = text(body.name);
    if (body.description !== undefined) service.description = text(body.description);
    if (body.category !== undefined) service.category = text(body.category).toLowerCase();
    if (body.price !== undefined) service.price = Number(body.price);
    if (body.isActive !== undefined) service.isActive = toBoolean(body.isActive);

    const previousPublicId = service.imagePublicId;
    const removeImage = toBoolean(body.removeImage) === true;

    if (req.file) {
      let uploadedImage;
      try {
        uploadedImage = await uploadImageBuffer(req.file.buffer);
      } catch (error) {
        console.error(`Could not upload the service image: ${error.message}`);
        return res.status(502).json({ message: "Could not upload the image to Cloudinary." });
      }
      service.image = uploadedImage.secure_url;
      service.imagePublicId = uploadedImage.public_id;
    } else if (removeImage) {
      service.image = undefined;
      service.imagePublicId = undefined;
    } else if (body.image !== undefined) {
      service.image = text(body.image) || undefined;
    }

    await service.save();

    // Clean the old file only after the new one is saved.
    const imageChanged = Boolean(req.file) || removeImage || body.image !== undefined;
    if (imageChanged && previousPublicId && previousPublicId !== service.imagePublicId) {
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
  const { serviceId } = req.params;
  if (!isValidObjectId(serviceId)) return invalidId(res);

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    // A report cannot survive without the service it points at.
    const reports = await Report.deleteMany({ service: service._id });

    await service.deleteOne();
    await deleteImage(service.imagePublicId);

    return res.json({
      message: "Service deleted.",
      serviceId,
      deletedReports: reports.deletedCount,
    });
  } catch {
    return res.status(500).json({ message: "Could not delete the service." });
  }
}

export async function updateServiceStatus(req, res) {
  const { serviceId } = req.params;
  if (!isValidObjectId(serviceId)) return invalidId(res);

  const body = req.body || {};
  const isActive = body.isActive === undefined ? undefined : toBoolean(body.isActive);
  if (body.isActive !== undefined && isActive === undefined) {
    return res.status(400).json({ message: "isActive must be true or false." });
  }

  try {
    const service = await Service.findById(serviceId);
    if (!service) return serviceNotFound(res);

    // No body means "flip the current state".
    service.isActive = isActive === undefined ? !service.isActive : isActive;
    await service.save();

    return res.json({ service });
  } catch {
    return res.status(500).json({ message: "Could not update the service status." });
  }
}
