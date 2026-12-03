import { Router } from "express";
import { listSkills } from "../controllers/skill.controller.js";
const router = Router();
router.get("/", listSkills);
export default router;
