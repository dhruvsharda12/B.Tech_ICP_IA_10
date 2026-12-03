import { Router } from "express";
import { getMyProfile, updateMyProfile, getPublicProfile } from "../controllers/profile.controller.js";
import { uploadProfilePhoto } from "../controllers/photo.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { profilePhotoUpload } from "../middlewares/upload.js";
import { validate } from "../middlewares/validate.js";
import { updateProfileSchema } from "../validators/profile.validators.js";

const router = Router();
router.get("/me", authenticate, getMyProfile);
router.put("/me", authenticate, validate(updateProfileSchema), updateMyProfile);
router.post("/photo", authenticate, profilePhotoUpload.single("photo"), uploadProfilePhoto);
router.get("/:username", getPublicProfile);
export default router;
