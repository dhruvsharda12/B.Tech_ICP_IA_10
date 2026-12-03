import { EventModel } from '../models/external/Event.stub.js';
import { TeamModel } from '../models/Team.js';
import { TEAM_MODERATION_STATUS } from '../constants/statuses.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Checks whether an event's teamLockDeadline has passed.
 */
export function isEventDeadlinePassed(event, now = new Date()) {
  if (!event?.teamLockDeadline) return false;
  return new Date(event.teamLockDeadline).getTime() <= now.getTime();
}

/**
 * Enforces backend deadline-based locking and manual lock checks.
 * Must be called inside every team-mutating service operation.
 */
export async function assertEventUnlocked(eventId, session = null) {
  const event = await EventModel.findById(eventId).session(session);
  if (!event) {
    throw new ApiError(404, 'Event not found.');
  }

  if (isEventDeadlinePassed(event)) {
    throw new ApiError(
      423,
      `Team operations are locked because the event deadline (${new Date(
        event.teamLockDeadline
      ).toISOString()}) has passed.`
    );
  }

  return event;
}

/**
 * Enforces both event deadline and team-level lock/moderation status.
 */
export async function assertTeamMutable(teamId, session = null, { allowAdminOverride = false } = {}) {
  const team = await TeamModel.findById(teamId).session(session);
  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  if (team.moderationStatus === TEAM_MODERATION_STATUS.DISBANDED) {
    throw new ApiError(409, 'This team has been disbanded.');
  }

  const event = await EventModel.findById(team.eventId).session(session);
  if (!event) {
    throw new ApiError(404, 'Associated event not found.');
  }

  if (!allowAdminOverride) {
    if (isEventDeadlinePassed(event)) {
      if (!team.isLocked) {
        team.isLocked = true;
        team.lockedAt = new Date();
        team.lockReason = 'Event team lock deadline passed';
        await team.save({ session });
      }
      throw new ApiError(
        423,
        `Team is locked: event deadline (${new Date(event.teamLockDeadline).toISOString()}) has passed.`
      );
    }

    if (team.isLocked) {
      throw new ApiError(
        423,
        team.lockReason ? `Team is locked: ${team.lockReason}` : 'Team is currently locked.'
      );
    }
  }

  return { team, event };
}
