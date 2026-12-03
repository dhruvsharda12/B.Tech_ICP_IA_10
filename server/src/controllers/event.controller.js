import Event from "../models/Event.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { assertEventOpen, assertEventParticipant } from "../utils/eventEligibility.js";
import { listEvents, joinEvent, leaveEvent } from "../services/event.service.js";

export const getEvents = asyncHandler(async (req, res) => sendSuccess(res, await listEvents(req.query)));

export const getEvent = asyncHandler(async (req, res) => {
  const event = await Event.findOne({ _id: req.params.id, status: "PUBLISHED" }).populate("organiserId", "name username");
  if (!event) throw new ApiError(404, "EVENT_NOT_FOUND", "Hackathon not found");
  sendSuccess(res, { event });
});

export const createEvent = asyncHandler(async (req, res) => {
  if (!req.user.organiserApproved) throw new ApiError(403, "ORGANISER_PENDING", "Organiser approval is required");
  const event = await Event.create({ ...req.validated.body, organiserId: req.user._id });
  sendSuccess(res, { event }, "Hackathon created", 201);
});

export const updateEvent = asyncHandler(async (req, res) => {
  if (!req.user.organiserApproved) throw new ApiError(403, "ORGANISER_PENDING", "Organiser approval is required");
  const event = await Event.findById(req.params.id);
  if (!event) throw new ApiError(404, "EVENT_NOT_FOUND", "Hackathon not found");
  if (event.organiserId.toString() !== req.user._id.toString()) throw new ApiError(403, "FORBIDDEN", "You can only edit your own hackathons");

  const next = { ...event.toObject(), ...req.validated.body };
  if (next.endAt <= next.startAt) throw new ApiError(400, "INVALID_EVENT_DATES", "Event end must be after its start");
  if (next.teamMax < next.teamMin) throw new ApiError(400, "INVALID_TEAM_SIZE", "Maximum team size must be greater than or equal to minimum team size");
  if (next.teamDeadline > next.endAt) throw new ApiError(400, "INVALID_TEAM_DEADLINE", "Team deadline must be on or before event end");

  Object.assign(event, req.validated.body);
  await event.save();
  sendSuccess(res, { event }, "Hackathon updated");
});

export const joinHackathon = asyncHandler(async (req, res) => {
  const participant = await joinEvent(req.params.id, req.user._id);
  sendSuccess(res, { participant }, "Joined hackathon", 201);
});

export const leaveHackathon = asyncHandler(async (req, res) => {
  const participant = await leaveEvent(req.params.id, req.user._id);
  sendSuccess(res, { participant }, "Left hackathon");
});

export const updateEventNeeds = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOpen(event);
  const participant = await assertEventParticipant(event._id, req.user._id);
  participant.needs = req.validated.body.needs;
  await participant.save();
  sendSuccess(res, { participant }, "Teammate needs updated");
});
