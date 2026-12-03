import Event from "../models/Event.js";
import EventParticipant from "../models/EventParticipant.js";
import { ApiError } from "../utils/apiError.js";
import { assertEventOpen } from "../utils/eventEligibility.js";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listEvents({ page = 1, limit = 12, search = "", sort = "startAt" }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 12));
  const filter = { status: "PUBLISHED" };
  if (search) filter.name = { $regex: escapeRegex(String(search).slice(0, 80)), $options: "i" };

  const sortValue = String(sort || "startAt");
  const descending = sortValue.startsWith("-");
  const requestedField = descending ? sortValue.slice(1) : sortValue;
  const allowedFields = new Set(["startAt", "endAt", "createdAt", "name"]);
  const sortField = allowedFields.has(requestedField) ? requestedField : "startAt";
  const sortSpec = { [sortField]: descending ? -1 : 1 };

  const [items, total] = await Promise.all([
    Event.find(filter).sort(sortSpec).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
    Event.countDocuments(filter)
  ]);
  return { items, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
}

export async function joinEvent(eventId, userId) {
  const event = await Event.findById(eventId);
  assertEventOpen(event);
  const existing = await EventParticipant.findOne({ eventId, userId });
  if (existing?.membershipStatus === "ACTIVE") throw new ApiError(409, "ALREADY_REGISTERED", "You have already joined this hackathon");
  if (existing) {
    existing.membershipStatus = "ACTIVE";
    existing.joinedAt = new Date();
    await existing.save();
    return existing;
  }
  try {
    return await EventParticipant.create({ eventId, userId, membershipStatus: "ACTIVE" });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, "ALREADY_REGISTERED", "You have already joined this hackathon");
    throw error;
  }
}

export async function leaveEvent(eventId, userId) {
  const event = await Event.findById(eventId);
  if (!event) throw new ApiError(404, "EVENT_NOT_FOUND", "Hackathon not found");
  const participant = await EventParticipant.findOneAndUpdate(
    { eventId, userId, membershipStatus: "ACTIVE" },
    { $set: { membershipStatus: "LEFT" } },
    { new: true }
  );
  if (!participant) throw new ApiError(409, "NOT_REGISTERED", "You are not an active participant");
  return participant;
}
