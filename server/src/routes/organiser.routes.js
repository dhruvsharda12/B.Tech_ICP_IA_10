import { Router } from "express";
import { createEvent, updateEvent } from "../controllers/event.controller.js";
import { authenticate, authorize } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { createEventSchema, updateEventSchema } from "../validators/event.validators.js";

const router = Router();
router.post("/events", authenticate, authorize("ORGANISER"), validate(createEventSchema), createEvent);
router.patch("/events/:id", authenticate, authorize("ORGANISER"), validate(updateEventSchema), updateEvent);
export default router;
