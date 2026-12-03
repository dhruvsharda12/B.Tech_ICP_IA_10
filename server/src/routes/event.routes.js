import { Router } from "express";
import { getEvents, getEvent, createEvent, updateEvent, joinHackathon, leaveHackathon, updateEventNeeds } from "../controllers/event.controller.js";
import { authenticate, authorize } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { createEventSchema, updateEventSchema, updateNeedsSchema } from "../validators/event.validators.js";

const router = Router();
router.get("/", getEvents);
router.get("/:id", getEvent);
router.post("/:id/join", authenticate, authorize("BUILDER"), joinHackathon);
router.post("/:id/leave", authenticate, authorize("BUILDER"), leaveHackathon);
router.put("/:id/needs", authenticate, authorize("BUILDER"), validate(updateNeedsSchema), updateEventNeeds);
router.post("/", authenticate, authorize("ORGANISER"), validate(createEventSchema), createEvent);
router.patch("/:id", authenticate, authorize("ORGANISER"), validate(updateEventSchema), updateEvent);
export default router;
