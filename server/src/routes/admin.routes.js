import { Router } from "express";
import { setOrganiserApproval } from "../controllers/admin.controller.js";
import { authenticate, authorize } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { organiserApprovalSchema } from "../validators/admin.validators.js";

const router = Router();
router.patch("/organisers/:id/approval", authenticate, authorize("ADMIN"), validate(organiserApprovalSchema), setOrganiserApproval);
export default router;
