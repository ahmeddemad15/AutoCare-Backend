import multer from "multer";

export const MAX_IMAGE_SIZE_MB = 5;
const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

// The file stays in memory, then config/cloudinary.js streams it to Cloudinary
// from the controller. That works with every multer version and needs no extra package.
const storage = multer.memoryStorage();

function imageTypeError() {
  const error = new Error("Only JPG, PNG or WebP images are allowed.");
  error.statusCode = 400;
  return error;
}

const imageUpload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 },
  fileFilter(request, file, callback) {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(imageTypeError());
  },
});

const MULTER_ERROR_MESSAGES = {
  LIMIT_FILE_SIZE: () => `Image is too large. Maximum size is ${MAX_IMAGE_SIZE_MB}MB.`,
  LIMIT_UNEXPECTED_FILE: (error) =>
    `Unexpected file field "${error.field}". Use the field name "image".`,
};

function multerMessage(error) {
  const buildMessage = MULTER_ERROR_MESSAGES[error.code];
  return buildMessage ? buildMessage(error) : "Could not upload the image.";
}

// Use as: router.post("/", uploadServiceImage, createService)
// The form-data field name must be "image".
export function uploadServiceImage(req, res, next) {
  imageUpload.single("image")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      return res.status(400).json({ message: multerMessage(error) });
    }

    return res.status(error.statusCode || 400).json({ message: error.message });
  });
}
