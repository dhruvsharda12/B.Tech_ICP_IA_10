import sharp from "sharp";
import User from "../models/User.js";
import { configureCloudinary } from "../config/cloudinary.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

const uploadBuffer = (cloudinary, buffer) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream(
    { folder: "teamup/profile-photos", resource_type: "image" },
    (error, result) => error ? reject(error) : resolve(result)
  );
  stream.end(buffer);
});

export const uploadProfilePhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "PHOTO_REQUIRED", "Choose a profile photo to upload");
  const cloudinary = configureCloudinary();
  // Re-encoding with Sharp removes EXIF and other source metadata before upload.
  const cleanBuffer = await sharp(req.file.buffer).rotate().webp({ quality: 86 }).toBuffer();
  const uploaded = await uploadBuffer(cloudinary, cleanBuffer);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { photoUrl: uploaded.secure_url } },
    { new: true }
  ).select("-passwordHash");
  sendSuccess(res, { photoUrl: uploaded.secure_url, user }, "Profile photo updated");
});
