import mongoose from 'mongoose';
import {
  DEFAULT_DAILY_SWIPE_LIMIT,
  MIN_COMPLETENESS_FOR_SWIPE,
  PASS_COOLDOWN_DAYS,
} from '../../shared/constants/index.js';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;
const DAY_MS = 24 * 60 * 60 * 1000;

export function createSwipesService({
  User,
  Event,
  Swipe,
  Match,
  Team,
  Invite,
  safety,
  publisher,
  deckCache,
  dailyLimit = DEFAULT_DAILY_SWIPE_LIMIT,
}) {
  async function swipe(userId, eventId, { targetType, targetId, action }) {
    if (targetType === 'USER' && targetId === userId) {
      throw new ApiError(400, 'INVALID_TARGET', 'You cannot swipe on yourself');
    }

    const uid = new ObjectId(userId);
    const eid = new ObjectId(eventId);
    const tid = new ObjectId(targetId);

    const [actor, event] = await Promise.all([
      User.findById(uid).select('_id name displayName photoUrl roles completeness isBanned').lean(),
      Event.findById(eid).lean(),
    ]);

    if (!actor || actor.isBanned) throw new ApiError(401, 'INVALID_ACCOUNT', 'Account unavailable');
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    if (new Date(event.teamDeadline).getTime() <= Date.now()) {
      throw new ApiError(409, 'EVENT_DEADLINE_PASSED', 'Team formation deadline has passed for this event');
    }

    const inEvent = (event.participants ?? []).some((p) => String(p.userId) === userId);
    if (!inEvent) {
      throw new ApiError(403, 'NOT_IN_EVENT', 'Join this hackathon before swiping');
    }
    if ((actor.completeness ?? 0) < MIN_COMPLETENESS_FOR_SWIPE) {
      throw new ApiError(
        403,
        'PROFILE_INCOMPLETE',
        `Complete at least ${MIN_COMPLETENESS_FOR_SWIPE}% of your profile before swiping`,
      );
    }

    if (safety?.limit) {
      await safety.limit('swipe:' + userId, dailyLimit, DAY_MS);
    }

    if (targetType === 'USER') {
      if (!(event.participants ?? []).some((p) => String(p.userId) === targetId)) {
        throw new ApiError(404, 'TARGET_NOT_FOUND', 'Builder unavailable');
      }
      const targetUser = await User.findById(tid).select('_id name displayName photoUrl roles role isBanned').lean();
      if (!targetUser || targetUser.isBanned || targetUser.role !== 'BUILDER') {
        throw new ApiError(404, 'TARGET_NOT_FOUND', 'Builder unavailable');
      }
      if (safety?.isBlocked && await safety.isBlocked(userId, targetId)) {
        throw new ApiError(404, 'TARGET_NOT_FOUND', 'Builder unavailable');
      }

      const existing = await Swipe.findOne({ eventId: eid, fromUser: uid, targetType, targetId: tid });
      const cooldownCutoff = Date.now() - PASS_COOLDOWN_DAYS * DAY_MS;

      if (!existing) {
        try {
          await Swipe.create({ eventId: eid, fromUser: uid, targetType, targetId: tid, action });
        } catch (error) {
          if (error?.code !== 11000) throw error;
        }
      } else if (existing.action === 'PASS' && new Date(existing.createdAt).getTime() < cooldownCutoff) {
        existing.action = action;
        existing.createdAt = new Date();
        await existing.save();
      } else if (existing.action !== action) {
        // Idempotency: preserve existing LIKE/SUPER without downgrading silently unless already PASS
        return { matched: false, matchId: null, action: existing.action, duplicate: true };
      }

      const persisted = await Swipe.findOne({ eventId: eid, fromUser: uid, targetType, targetId: tid }).lean();
      if (!persisted || persisted.action !== action) {
        return { matched: false, matchId: null, action: persisted?.action, duplicate: true };
      }
      if (deckCache) await deckCache.invalidate({ eventId, userId });
      if (action === 'PASS') {
        return { matched: false, matchId: null, action: 'PASS' };
      }

      // Notify on SUPER like (P2) via durable announcement-scoped notification
      if (action === 'SUPER' && publisher) {
        void publisher.publish({
          recipientId: targetId,
          type: 'ANNOUNCEMENT',
          dedupeKey: `super:${eventId}:${userId}:${targetId}`,
          payload: {
            eventId,
            message: `${actor.displayName || actor.name} super-liked your profile!`,
          },
        }).catch(() => {});
      }

      // Check reverse LIKE / SUPER for mutual match
      const reverse = await Swipe.findOne({
        eventId: eid,
        fromUser: tid,
        targetType: 'USER',
        targetId: uid,
        action: { $in: ['LIKE', 'SUPER'] },
      }).lean();

      if (!reverse) {
        return { matched: false, matchId: null, action };
      }

      const sortedIds = [userId, targetId].sort();
      const sortedObjIds = sortedIds.map((id) => new ObjectId(id));
      const pairKey = `${eventId}_${sortedIds[0]}_${sortedIds[1]}`;

      let matchDoc;
      let createdNow = false;
      try {
        matchDoc = await Match.create({
          eventId: eid,
          users: sortedObjIds,
          participants: sortedObjIds,
          pairKey,
        });
        createdNow = true;
      } catch (error) {
        if (error?.code !== 11000) throw error;
        matchDoc = await Match.findOne({ pairKey }).lean();
      }

      const matchId = String(matchDoc._id);

      if (createdNow && publisher) {
        const actorPublic = { id: userId, displayName: actor.displayName || actor.name };
        const targetPublic = { id: targetId, displayName: targetUser.displayName || targetUser.name };
        await Promise.all([
          publisher.publish({
            recipientId: userId,
            type: 'MATCH_NEW',
            dedupeKey: `match:${matchId}:${userId}`,
            payload: { matchId, user: targetPublic },
          }),
          publisher.publish({
            recipientId: targetId,
            type: 'MATCH_NEW',
            dedupeKey: `match:${matchId}:${targetId}`,
            payload: { matchId, user: actorPublic },
          }),
        ]);
      }

      return {
        matched: true,
        matchId,
        action,
        peer: {
          id: targetId,
          displayName: targetUser.displayName || targetUser.name,
          photoUrl: targetUser.photoUrl ?? '',
          roles: targetUser.roles ?? [],
        },
      };
    }

    // Swiping on a TEAM card (P1 TEAM-2)
    const team = await Team.findById(tid).lean();
    if (!team || String(team.eventId) !== eventId || team.status !== 'OPEN') {
      throw new ApiError(404, 'TEAM_UNAVAILABLE', 'Team is no longer recruiting');
    }
    if (safety?.isBlocked && await safety.isBlocked(userId, String(team.captainId))) {
      throw new ApiError(404, 'TEAM_UNAVAILABLE', 'Team is unavailable');
    }

    try {
      await Swipe.create({ eventId: eid, fromUser: uid, targetType: 'TEAM', targetId: tid, action });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    if (deckCache) await deckCache.invalidate({ eventId, userId });
    if (action === 'PASS') {
      return { matched: false, matchId: null, requestSent: false };
    }

    const alreadyInTeam = await Team.exists({ eventId: eid, 'members.userId': uid });
    if (alreadyInTeam) {
      throw new ApiError(409, 'ALREADY_IN_TEAM', 'You are already in a team for this hackathon');
    }

    const matchingRole = (team.openRoles ?? []).find((r) => (actor.roles ?? []).includes(r))
      ?? team.openRoles?.[0]
      ?? actor.roles?.[0]
      ?? 'FULLSTACK';

    const existingReq = await Invite.findOne({
      kind: 'JOIN_REQUEST',
      teamId: tid,
      userId: uid,
      status: 'PENDING',
    }).lean();

    if (!existingReq) {
      const requestDoc = await Invite.create({
        kind: 'JOIN_REQUEST',
        teamId: tid,
        eventId: eid,
        userId: uid,
        invitedBy: uid,
        role: matchingRole,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      });
      if (publisher) {
        await publisher.publish({
          recipientId: String(team.captainId),
          type: 'TEAM_UPDATED',
          dedupeKey: `joinreq:${requestDoc._id}`,
          payload: {
            teamId: targetId,
            teamName: team.name,
            peerId: userId,
            message: `${actor.displayName || actor.name} requested to join ${team.name} as ${matchingRole}`,
          },
        }).catch(() => {});
      }
    }

    return { matched: false, matchId: null, requestSent: true, teamId: targetId };
  }

  async function undoLastPass(userId, eventId) {
    if (safety?.limit) {
      await safety.limit('undo:' + userId, 1, DAY_MS);
    }
    const filter = {
      fromUser: new ObjectId(userId),
      action: 'PASS',
      createdAt: { $gte: new Date(Date.now() - DAY_MS) },
    };
    if (eventId) filter.eventId = new ObjectId(eventId);

    const lastPass = await Swipe.findOneAndDelete(filter).sort({ createdAt: -1 }).lean();
    if (!lastPass) {
      throw new ApiError(404, 'NO_PASS_TO_UNDO', 'No recent pass found to undo');
    }
    if (deckCache) await deckCache.invalidate({ eventId: String(lastPass.eventId), userId });
    return {
      undone: true,
      targetType: lastPass.targetType,
      targetId: String(lastPass.targetId),
      eventId: String(lastPass.eventId),
    };
  }

  return { swipe, undoLastPass };
}
