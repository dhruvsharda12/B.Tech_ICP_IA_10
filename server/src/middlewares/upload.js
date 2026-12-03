import multer from "multer";
import { ApiError } from "../utils/apiError.js";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
export const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new ApiError(400, "INVALID_FILE_TYPE", "Upload a JPG, PNG or WebP image"));
    }
    callback(null, true);
  }
});
