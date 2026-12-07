import cloudinaryPackage from "cloudinary";

const { v2: cloudinary } = cloudinaryPackage;

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;

// Warn at boot instead of failing later with a confusing upload error.
const missingVariables = [
  ["CLOUDINARY_CLOUD_NAME", CLOUDINARY_CLOUD_NAME],
  ["CLOUDINARY_API_KEY", CLOUDINARY_API_KEY],
  ["CLOUDINARY_API_SECRET", CLOUDINARY_API_SECRET],
]
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missingVariables.length > 0) {
  console.warn(
    `Cloudinary is not configured. Missing: ${missingVariables.join(", ")}. Image upload will fail until they are set.`,
  );
}

cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
  secure: true,
});

export const CLOUDINARY_FOLDER = process.env.CLOUDINARY_FOLDER || "autocare/services";

export function isCloudinaryConfigured() {
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

// Uploads an image buffer (from multer memory storage) and returns the Cloudinary result.
export function uploadImageBuffer(buffer, { folder = CLOUDINARY_FOLDER } = {}) {
  return new Promise((resolve, reject) => {
    if (!isCloudinaryConfigured()) {
      reject(new Error("Cloudinary is not configured."));
      return;
    }
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      reject(new Error("There is no image to upload."));
      return;
    }

    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation: [{ width: 1200, height: 1200, crop: "limit" }, { quality: "auto" }],
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      },
    );

    stream.end(buffer);
  });
}

// Deletes an image. Never throws: a failed cleanup must not break a request that already succeeded.
export async function deleteImage(publicId) {
  if (!publicId || !isCloudinaryConfigured()) return null;

  try {
    return await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch (error) {
    console.error(`Could not delete the Cloudinary image ${publicId}: ${error.message}`);
    return null;
  }
}

export { cloudinary };
