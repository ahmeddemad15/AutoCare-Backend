import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";

export const VEHICLE_IMAGES_URL = "/uploads/vehicles";

export const VEHICLE_IMAGES_DIR = process.env.VERCEL
  ? path.join("/tmp", "uploads", "vehicles")
  : path.join(process.cwd(), "uploads", "vehicles");

const EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_SIZE_BYTES = 2 * 1024 * 1024;

function ensureUploadDir() {
  fs.mkdirSync(VEHICLE_IMAGES_DIR, { recursive: true });
  return VEHICLE_IMAGES_DIR;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      cb(null, ensureUploadDir());
    } catch (error) {
      cb(error);
    }
  },
  filename: (_req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${EXTENSIONS[file.mimetype]}`),
});

function fileFilter(_req, file, cb) {
  if (EXTENSIONS[file.mimetype]) return cb(null, true);
  const error = new Error("Only JPG, PNG or WebP images are allowed.");
  error.code = "INVALID_IMAGE_TYPE";
  return cb(error);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE_BYTES, files: 1 },
}).single("image");

export function uploadVehicleImageFile(req, res, next) {
  upload(req, res, (error) => {
    if (!error) return next();

    if (error.code === "LIMIT_FILE_SIZE") {
      return res
        .status(400)
        .json({ message: "Image must be 2 MB or smaller." });
    }
    if (error.code === "INVALID_IMAGE_TYPE") {
      return res.status(400).json({ message: error.message });
    }
    if (error instanceof multer.MulterError) {
      return res
        .status(400)
        .json({ message: "Send exactly one image in the 'image' field." });
    }
    return next(error);
  });
}
