import EventParticipant from "../models/EventParticipant.js";
import { ApiError } from "./apiError.js";

export function assertEventOpen(event, now = new Date()) {
  if (!event || event.status !== "PUBLISHED") throw new ApiError(404, "EVENT_NOT_AVAILABLE", "This hackathon is not available");
  if (now > event.teamDeadline) throw new ApiError(409, "EVENT_DEADLINE_PASSED", "The event team-formation deadline has passed");
}

export async function assertEventParticipant(eventId, userId) {
  const participant = await EventParticipant.findOne({ eventId, userId, membershipStatus: "ACTIVE" });
  if (!participant) throw new ApiError(403, "EVENT_MEMBERSHIP_REQUIRED", "Join this hackathon before using this feature");
  return participant;
}
