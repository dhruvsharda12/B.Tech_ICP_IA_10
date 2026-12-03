import mongoose from 'mongoose';
import { INVITE_EXPIRY_HOURS } from '../../shared/constants/index.js';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;

export function createInvitesService({ Invite, Team, Event, User, Match, safety, publisher }) {
  async function assertNotLocked(eventId) {
    const event = await Event.findById(eventId).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    if (new Date(event.teamDeadline).getTime() <= Date.now()) {
      await Team.updateMany({ eventId: event._id, status: { $ne: 'LOCKED' } }, { $set: { status: 'LOCKED' } });
      throw new ApiError(409, 'EVENT_DEADLINE_PASSED', 'Team formation deadline has passed');
    }
    return event;
  }

  async function atomicAddMember({ teamId, eventId, userId, role, inviteId, actorId, kind }) {
    const uid = new ObjectId(userId);
    const eid = new ObjectId(eventId);
    const tid = new ObjectId(teamId);
    const session = await Team.db.startSession();
    let updated;
    try {
      await session.withTransaction(async () => {
        const event = await Event.findById(eid).session(session).lean();
        if (!event || new Date(event.teamDeadline).getTime() <= Date.now()) throw new ApiError(409, 'EVENT_DEADLINE_PASSED', 'Team formation closed');
        if (!(event.participants ?? []).some((p) => String(p.userId) === userId)) throw new ApiError(403, 'NOT_IN_EVENT', 'Join the event first');
        const invitation = await Invite.findOne({ _id: inviteId, kind, teamId: tid, userId: uid, status: 'PENDING', expiresAt: { $gt: new Date() } }).session(session);
        if (!invitation) throw new ApiError(409, 'INVITE_ALREADY_HANDLED', 'Invitation expired or already handled');
        const account = await User.findById(uid).session(session).lean();
        if (!account || account.isBanned) throw new ApiError(404, 'USER_UNAVAILABLE', 'Builder unavailable');
        const team = await Team.findById(tid).session(session);
        if (!team || String(team.eventId) !== eventId) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
        if (kind === 'JOIN_REQUEST' && String(team.captainId) !== actorId) throw new ApiError(403, 'NOT_CAPTAIN', 'Only captain can accept');
        if (safety?.isBlocked && await safety.isBlocked(userId, String(team.captainId))) throw new ApiError(403, 'FORBIDDEN', 'Team unavailable');
        if (await Team.exists({ eventId: eid, 'members.userId': uid }).session(session)) throw new ApiError(409, 'ALREADY_IN_TEAM', 'Builder already has a team');
        if (team.status !== 'OPEN' || team.members.length >= team.maxSize) throw new ApiError(409, 'TEAM_FULL', 'Team is full');
        team.members.push({ userId: uid, role, joinedAt: new Date() });
        const roleIdx = team.openRoles.indexOf(role);
        if (roleIdx !== -1) team.openRoles.splice(roleIdx, 1);
        if (team.members.length >= team.maxSize) team.status = 'FULL';
        await team.save({ session });
        invitation.status = 'ACCEPTED';
        await invitation.save({ session });
        updated = team;
      });
      return updated;
    } catch (error) {
      if (error?.code === 11000) throw new ApiError(409, 'ALREADY_IN_TEAM', 'Builder already has a team');
      throw error;
    } finally { await session.endSession(); }
  }

  async function sendInvite(captainId, teamId, { userId, role }) {
    const team = await Team.findById(teamId).lean();
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    if (String(team.captainId) !== captainId) {
      throw new ApiError(403, 'NOT_CAPTAIN', 'Only the team captain can send invites');
    }
    await assertNotLocked(team.eventId);

    if (team.status !== 'OPEN' || team.members.length >= team.maxSize) {
      throw new ApiError(409, 'TEAM_FULL', 'Team is already full');
    }
    if (safety?.isBlocked && await safety.isBlocked(captainId, userId)) {
      throw new ApiError(404, 'USER_UNAVAILABLE', 'Builder unavailable');
    }

    const target = await User.findById(userId).select('_id name displayName isBanned roles').lean();
    if (!target || target.isBanned) throw new ApiError(404, 'USER_UNAVAILABLE', 'Builder unavailable');

    const matched = await Match.exists({
      eventId: team.eventId,
      participants: { $all: [new ObjectId(captainId), new ObjectId(userId)] },
    });
    if (!matched) {
      throw new ApiError(403, 'MATCH_REQUIRED', 'Match with this builder before sending a team invite');
    }

    const targetInTeam = await Team.exists({ eventId: team.eventId, 'members.userId': new ObjectId(userId) });
    if (targetInTeam) {
      throw new ApiError(409, 'ALREADY_IN_TEAM', 'This builder is already in a team for this event');
    }

    const existing = await Invite.findOne({
      kind: 'INVITE',
      teamId: team._id,
      userId: new ObjectId(userId),
      status: 'PENDING',
    });
    if (existing && new Date(existing.expiresAt).getTime() > Date.now()) {
      return {
        id: String(existing._id),
        teamId,
        userId,
        role: existing.role,
        status: existing.status,
        expiresAt: existing.expiresAt,
      };
    }

    const assignedRole = role ?? target.roles?.[0] ?? 'FULLSTACK';
    const invite = await Invite.create({
      kind: 'INVITE',
      teamId: team._id,
      eventId: team.eventId,
      userId: new ObjectId(userId),
      invitedBy: new ObjectId(captainId),
      role: assignedRole,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000),
    });

    const inviteId = String(invite._id);
    if (publisher) {
      await publisher.publish({
        recipientId: userId,
        type: 'TEAM_INVITE',
        dedupeKey: `invite:${inviteId}`,
        payload: {
          teamId,
          teamName: team.name,
          inviteId,
          peerId: captainId,
          message: `You were invited to join ${team.name} as ${assignedRole}`,
        },
      });
    }

    return {
      id: inviteId,
      teamId,
      userId,
      role: assignedRole,
      status: invite.status,
      expiresAt: invite.expiresAt,
    };
  }

  async function respondInvite(inviteId, actorId, action) {
    const invite = await Invite.findById(inviteId);
    if (!invite || invite.kind !== 'INVITE') {
      throw new ApiError(404, 'INVITE_NOT_FOUND', 'Invitation not found');
    }
    if (String(invite.userId) !== actorId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only respond to your own invitations');
    }
    if (invite.status !== 'PENDING') {
      throw new ApiError(409, 'INVITE_ALREADY_HANDLED', `Invitation is already ${invite.status}`);
    }
    if (new Date(invite.expiresAt).getTime() <= Date.now()) {
      invite.status = 'EXPIRED';
      await invite.save();
      throw new ApiError(409, 'INVITE_EXPIRED', 'This invitation has expired');
    }

    const team = await Team.findById(invite.teamId).lean();
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team no longer exists');

    if (action === 'DECLINE') {
      invite.status = 'DECLINED';
      await invite.save();
      if (publisher) {
        await publisher.publish({
          recipientId: String(team.captainId),
          type: 'INVITE_REJECTED',
          dedupeKey: `invite:${inviteId}:declined`,
          payload: {
            teamId: String(team._id),
            teamName: team.name,
            inviteId,
            peerId: actorId,
            message: 'Invitation declined',
          },
        }).catch(() => {});
      }
      return { inviteId, status: 'DECLINED', teamId: String(team._id) };
    }

    await assertNotLocked(team.eventId);
    const updatedTeam = await atomicAddMember({
      teamId: String(team._id),
      eventId: String(team.eventId),
      userId: actorId,
      role: invite.role, inviteId, actorId, kind: 'INVITE',
    });

    if (publisher) {
      await publisher.publish({
        recipientId: String(team.captainId),
        type: 'INVITE_ACCEPTED',
        dedupeKey: `invite:${inviteId}:accepted`,
        payload: {
          teamId: String(team._id),
          teamName: team.name,
          inviteId,
          peerId: actorId,
          message: `Joined ${team.name} as ${invite.role}`,
        },
      }).catch(() => {});
    }

    return {
      inviteId,
      status: 'ACCEPTED',
      teamId: String(updatedTeam._id),
      memberCount: updatedTeam.members.length,
      teamStatus: updatedTeam.status,
    };
  }

  async function requestToJoin(userId, teamId, { role }) {
    const team = await Team.findById(teamId).lean();
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    await assertNotLocked(team.eventId);
    if (team.status !== 'OPEN') throw new ApiError(409, 'TEAM_FULL', 'Team is not accepting requests');

    if (safety?.isBlocked && await safety.isBlocked(userId, String(team.captainId))) {
      throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team unavailable');
    }

    const alreadyInTeam = await Team.exists({ eventId: team.eventId, 'members.userId': new ObjectId(userId) });
    if (alreadyInTeam) throw new ApiError(409, 'ALREADY_IN_TEAM', 'You are already in a team for this event');

    const assignedRole = role ?? team.openRoles?.[0] ?? 'FULLSTACK';
    const existing = await Invite.findOne({
      kind: 'JOIN_REQUEST',
      teamId: team._id,
      userId: new ObjectId(userId),
      status: 'PENDING',
    }).lean();
    if (existing) {
      return { id: String(existing._id), teamId, role: existing.role, status: existing.status };
    }

    const reqDoc = await Invite.create({
      kind: 'JOIN_REQUEST',
      teamId: team._id,
      eventId: team.eventId,
      userId: new ObjectId(userId),
      invitedBy: new ObjectId(userId),
      role: assignedRole,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000),
    });

    if (publisher) {
      await publisher.publish({
        recipientId: String(team.captainId),
        type: 'TEAM_UPDATED',
        dedupeKey: `joinreq:${reqDoc._id}`,
        payload: {
          teamId,
          teamName: team.name,
          peerId: userId,
          message: `New join request for ${team.name} (${assignedRole})`,
        },
      }).catch(() => {});
    }

    return { id: String(reqDoc._id), teamId, role: assignedRole, status: reqDoc.status };
  }

  async function respondJoinRequest(requestId, captainId, action) {
    const reqDoc = await Invite.findById(requestId);
    if (!reqDoc || reqDoc.kind !== 'JOIN_REQUEST') {
      throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Join request not found');
    }
    const team = await Team.findById(reqDoc.teamId).lean();
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    if (String(team.captainId) !== captainId) {
      throw new ApiError(403, 'NOT_CAPTAIN', 'Only the team captain can respond to join requests');
    }
    if (reqDoc.status !== 'PENDING') {
      throw new ApiError(409, 'REQUEST_ALREADY_HANDLED', `Request is already ${reqDoc.status}`);
    }

    if (action === 'DECLINE') {
      reqDoc.status = 'DECLINED';
      await reqDoc.save();
      if (publisher) {
        await publisher.publish({
          recipientId: String(reqDoc.userId),
          type: 'TEAM_UPDATED',
          dedupeKey: `joinreq:${requestId}:declined`,
          payload: {
            teamId: String(team._id),
            teamName: team.name,
            peerId: captainId,
            message: `Your request to join ${team.name} was declined`,
          },
        }).catch(() => {});
      }
      return { requestId, status: 'DECLINED', teamId: String(team._id) };
    }

    await assertNotLocked(team.eventId);
    const updatedTeam = await atomicAddMember({
      teamId: String(team._id),
      eventId: String(team.eventId),
      userId: String(reqDoc.userId),
      role: reqDoc.role, inviteId: requestId, actorId: captainId, kind: 'JOIN_REQUEST',
    });

    if (publisher) {
      await publisher.publish({
        recipientId: String(reqDoc.userId),
        type: 'TEAM_UPDATED',
        dedupeKey: `joinreq:${requestId}:accepted`,
        payload: {
          teamId: String(team._id),
          teamName: team.name,
          peerId: captainId,
          message: `You were accepted into ${team.name}!`,
        },
      }).catch(() => {});
    }

    return {
      requestId,
      status: 'ACCEPTED',
      teamId: String(updatedTeam._id),
      memberCount: updatedTeam.members.length,
      teamStatus: updatedTeam.status,
    };
  }

  async function listMyInvites(userId) {
    const items = await Invite.find({
      userId: new ObjectId(userId),
      kind: 'INVITE',
      status: 'PENDING',
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 }).lean();

    const teamIds = [...new Set(items.map((i) => i.teamId))];
    const teams = teamIds.length
      ? await Team.find({ _id: { $in: teamIds } }).select('_id name maxSize members eventId').lean()
      : [];
    const teamMap = new Map(teams.map((t) => [String(t._id), t]));

    return items.map((item) => {
      const team = teamMap.get(String(item.teamId));
      return {
        id: String(item._id),
        teamId: String(item.teamId),
        teamName: team?.name ?? 'Team',
        eventId: String(item.eventId),
        role: item.role,
        status: item.status,
        expiresAt: item.expiresAt,
        memberCount: team?.members?.length ?? 0,
        maxSize: team?.maxSize ?? 4,
      };
    });
  }

  return { sendInvite, respondInvite, requestToJoin, respondJoinRequest, listMyInvites };
}
