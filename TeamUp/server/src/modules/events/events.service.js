import mongoose from 'mongoose';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;


// Stable, joinable practice spaces. No demo accounts or real user data are reset.
const PRACTICE_OWNER = '7465616d7570000000000000';
const DEMO_OWNER = '7c35fe7378b9177687d7d0ac';
const PRACTICE_EVENTS = [
  { id: '7465616d7570000000000001', name: '[Demo] AI Innovation Sprint', description: 'Practice building AI tools and finding complementary teammates. Fictional event hosted by TeamUp.', themes: ['AI', 'DevTools'], location: 'Online practice space', days: 7 },
  { id: '7465616d7570000000000002', name: '[Demo] Campus Build Challenge', description: 'Practice forming a team around education and student-life projects. Fictional event.', themes: ['EdTech', 'Design'], location: 'Hybrid practice space', days: 14 },
  { id: '7465616d7570000000000003', name: '[Demo] GreenTech Hack Weekend', description: 'Explore sustainability ideas and rehearse team recruitment. Fictional event.', themes: ['Climate', 'IoT'], location: 'Online practice space', days: 21 },
  { id: '35eddb7074d5c03b514641e4', name: '[Demo] Campus Innovation Hackathon', description: 'Fictional event to practice forming teams.', themes: ['AI', 'EdTech'], location: 'Demo Campus', days: 7 },
  { id: '01d63281b89210e6d6b3cd6c', name: '[Demo] Request & Approval Hackathon', description: 'Practice sending a join request and reviewing it with an organiser.', themes: ['AI', 'Design'], location: 'Demo Campus', days: 30 },
];

async function ensurePracticeEvents(Event) {
  const demo = Event.db.name.startsWith('teamup_public_demo_');
  if (!demo && process.env.ENABLE_PRACTICE_EVENTS !== 'true') return;
  const organiserId = new ObjectId(demo ? DEMO_OWNER : PRACTICE_OWNER);
  const day = 86400000;
  const now = Date.now();
  await Promise.all(PRACTICE_EVENTS.map(({ id, days, ...details }) =>
    Event.updateOne({ _id: new ObjectId(id) }, { $setOnInsert: {
      ...details, organiserId,
      startAt: new Date(now + days * day), endAt: new Date(now + (days + 2) * day),
      teamDeadline: new Date(now + (days - 1) * day), teamMin: 2, teamMax: 4, participants: [],
    } }, { upsert: true })
  ));
  if (demo) await Event.updateMany({ _id: { $in: PRACTICE_EVENTS.map(e => new ObjectId(e.id)) }, organiserId: new ObjectId(PRACTICE_OWNER) }, { $set: { organiserId } });
}

// A public demo event may be discovered by real users as a practice event.
export async function syncDemoCatalogue(Event, DemoEvent, eventId) {
  if (!DemoEvent || DemoEvent.db === Event.db || Event.db.name.startsWith('teamup_public_demo_')) return;
  const filter = eventId ? { _id: eventId } : {};
  const source = DemoEvent.find(filter).select('_id name description startAt endAt teamDeadline teamMin teamMax themes location createdAt').lean();
  // Stream the source so the catalogue can grow without loading all records in memory.
  for await (const row of source.cursor()) {
    const name = row.name.startsWith('[Demo]') ? row.name : '[Demo] ' + row.name;
    try {
      await Event.updateOne({ _id: row._id }, { $setOnInsert: {
        organiserId: new ObjectId(PRACTICE_OWNER), name: name.slice(0, 140),
        description: row.description, startAt: row.startAt, endAt: row.endAt,
        teamDeadline: row.teamDeadline, teamMin: row.teamMin, teamMax: row.teamMax,
        themes: row.themes, location: row.location, createdAt: row.createdAt,
        participants: [], joinRequests: [],
      } }, { upsert: true, runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

export function createEventsService({ Event, Team, User, publisher, getDemoEvent = () => null, getDemoPublisher = () => null, productionEventsService }) {
  async function refreshCatalogue(eventId) {
    await syncDemoCatalogue(Event, getDemoEvent(), eventId);
  }
  async function practiceSource(eventId) {
    const source = getDemoEvent();
    if (!source || source.db === Event.db) return null;
    return source.findById(eventId).select('_id organiserId name').lean();
  }

  async function notifyPracticeReviewer(eventId, requestId, source) {
    const demoPublisher = getDemoPublisher();
    const demoUser = getDemoEvent()?.db.models.User;
    if (!demoPublisher || !demoUser || !source || !requestId) return;
    const admins = await demoUser.find({ role: 'ADMIN', isBanned: { $ne: true } }).select('_id').lean();
    const recipients = new Set([String(source.organiserId), ...admins.map(u => String(u._id))]);
    await Promise.all([...recipients].map(recipientId => demoPublisher.publish({
      recipientId, type: 'EVENT_JOIN_REQUEST', dedupeKey: 'practice-review:' + requestId,
      payload: { eventId, message: 'An anonymous practice join request is awaiting review for ' + source.name },
    })));
  }

  function viewEvent(event, userId, myTeam) {
    const participant = userId
      ? (event.participants ?? []).find((p) => String(p.userId) === String(userId))
      : null;
    const request = userId ? (event.joinRequests ?? []).find((r) => String(r.userId) === String(userId)) : null;
    const deadlinePassed = Math.min(new Date(event.teamDeadline).getTime(), new Date(event.endAt).getTime()) <= Date.now();
    return {
      id: String(event._id),
      organiserId: String(event.organiserId),
      name: event.name,
      description: event.description ?? '',
      startAt: event.startAt,
      endAt: event.endAt,
      teamMin: event.teamMin,
      teamMax: event.teamMax,
      themes: event.themes ?? [],
      teamDeadline: event.teamDeadline,
      location: event.location ?? 'Hybrid',
      participantCount: event.participants?.length ?? 0,
      joined: Boolean(participant),
      joinRequestStatus: participant ? 'APPROVED' : request?.status === 'APPROVED' ? null : request?.status ?? null,
      demoReviewAllowed: Boolean(request?.demoReviewAllowed),
      myNeeds: participant?.needs ?? request?.needs ?? [],
      myMode: participant?.mode ?? request?.mode ?? 'HYBRID',
      myTeamId: myTeam ? String(myTeam._id) : null,
      deadlinePassed,
      createdAt: event.createdAt,
    };
  }

  async function listEvents(userId, { page = 1, limit = 20, search = '' } = {}) {
    await refreshCatalogue();
    await ensurePracticeEvents(Event);
    const filter = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { themes: regex }, { location: regex }];
    }
    const skip = (page - 1) * limit;
    const [rows, total, userTeams] = await Promise.all([
      Event.find(filter).sort({ startAt: 1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Event.countDocuments(filter),
      userId && Team
        ? Team.find({ 'members.userId': new ObjectId(userId) }).select('_id eventId').lean()
        : Promise.resolve([]),
    ]);
    const teamByEvent = new Map(userTeams.map((t) => [String(t.eventId), t]));
    return {
      items: rows.map((row) => viewEvent(row, userId, teamByEvent.get(String(row._id)))),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async function getEvent(eventId, userId) {
    await refreshCatalogue(eventId);
    const event = await Event.findById(eventId).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    const myTeam = userId && Team
      ? await Team.findOne({ eventId: event._id, 'members.userId': new ObjectId(userId) }).select('_id').lean()
      : null;
    return { ...viewEvent(event, userId, myTeam), practiceReviewAvailable: String(event.organiserId) === PRACTICE_OWNER && Boolean(await practiceSource(eventId)) };
  }

  async function createEvent(organiserId, input) {
    if (input.teamMin > input.teamMax) {
      throw new ApiError(400, 'INVALID_TEAM_BOUNDS', 'Minimum team size cannot exceed maximum');
    }
    const event = await Event.create({
      organiserId: new ObjectId(organiserId),
      ...input,
      participants: [],
    });
    return viewEvent(event, organiserId, null);
  }

  function checkDeadline(event) {
    if (new Date(event.teamDeadline).getTime() <= Date.now() || new Date(event.endAt).getTime() <= Date.now()) {
      throw new ApiError(409, 'EVENT_CLOSED', 'Hackathon registration is closed');
    }
  }

  function checkReviewer(event, actor) {
    if (actor.role !== 'ADMIN' && (actor.role !== 'ORGANISER' || String(event.organiserId) !== String(actor.id))) {
      throw new ApiError(403, 'FORBIDDEN', 'Only the event organiser or admin may review requests');
    }
  }

  async function dispatchNotice(notice) {
    if (notice) await publisher.dispatch(notice).catch(() => {});
  }

  async function joinEvent(eventId, userId, { needs = [], mode = 'HYBRID', demoReviewAllowed } = {}) {
    await refreshCatalogue(eventId);
    const uid = new ObjectId(userId);
    const source = demoReviewAllowed === true ? await practiceSource(eventId) : null;
    let notices = [];
    let practiceRequestId = null;
    await Event.db.transaction(async (session) => {
      notices = [];
      practiceRequestId = null;
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
      checkDeadline(event);
      if (demoReviewAllowed === true && (!source || String(event.organiserId) !== PRACTICE_OWNER)) {
        throw new ApiError(400, 'PRACTICE_REVIEW_UNAVAILABLE', 'Practice reviewer is unavailable for this event');
      }
      const existing = event.participants.find((p) => p.userId.equals(uid));
      if (existing) {
        existing.needs = [...new Set(needs)];
        existing.mode = mode;
      } else {
        const pending = event.joinRequests.find((r) => r.userId.equals(uid));
        if (pending?.status === 'PENDING') {
          if (typeof demoReviewAllowed === 'boolean') {
            pending.demoReviewAllowed = demoReviewAllowed;
            await event.save({ session });
            if (demoReviewAllowed) practiceRequestId = String(pending._id);
          }
          return;
        }
        if (pending?.status === 'REJECTED') throw new ApiError(409, 'REQUEST_REJECTED', 'Your request was rejected');
        if (pending) event.joinRequests.pull(pending._id);
        event.joinRequests.push({ userId: uid, needs: [...new Set(needs)], mode, status: 'PENDING', demoReviewAllowed: demoReviewAllowed === true });
        const request = event.joinRequests[event.joinRequests.length - 1];
        if (demoReviewAllowed) practiceRequestId = String(request._id);
        if (publisher) {
          const recipients = String(event.organiserId) === PRACTICE_OWNER
            ? (await User.find({ role: 'ADMIN', isBanned: { $ne: true } }).select('_id').session(session).lean()).map(u => String(u._id))
            : [String(event.organiserId)];
          for (const recipientId of recipients) notices.push(await publisher.record({
            recipientId, type: 'EVENT_JOIN_REQUEST', dedupeKey: 'event-join:' + request._id,
            payload: { eventId, message: 'A student requested to join ' + event.name },
          }, session));
        }
      }
      await event.save({ session });
    });
    await Promise.all(notices.map(dispatchNotice));
    if (practiceRequestId) await notifyPracticeReviewer(eventId, practiceRequestId, source).catch(() => {});
    return getEvent(eventId, userId);
  }

  async function listJoinRequests(eventId, actor) {
    const event = await Event.findById(eventId).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    checkReviewer(event, actor);
    const pending = (event.joinRequests ?? []).filter((r) => r.status === 'PENDING');
    const users = await User.find({ _id: { $in: pending.map((r) => r.userId) } }).select('name displayName email').lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const local = pending.map((r) => {
      const u = byId.get(String(r.userId));
      return { id: String(r._id), userId: String(r.userId), name: u?.displayName || u?.name || 'Student',
        email: u?.email ?? '', needs: r.needs, mode: r.mode, requestedAt: r.requestedAt };
    });
    if (!productionEventsService) return local;
    return [...local, ...await productionEventsService.listPracticeRequests(eventId, actor)];
  }

  async function authorizePracticeReviewer(eventId, actor) {
    const source = await practiceSource(eventId);
    if (!source) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Practice event not found');
    checkReviewer(source, actor);
  }

  async function listPracticeRequests(eventId, actor) {
    await authorizePracticeReviewer(eventId, actor);
    const event = await Event.findOne({ _id: eventId, organiserId: PRACTICE_OWNER }).select('joinRequests').lean();
    return (event?.joinRequests ?? []).filter(r => r.status === 'PENDING' && r.demoReviewAllowed === true)
      .map(r => ({ id: String(r._id), workspace: 'PRACTICE', name: 'Anonymous practice applicant' }));
  }

  async function reviewPracticeRequest(eventId, requestId, actor, status) {
    await authorizePracticeReviewer(eventId, actor);
    return reviewJoinRequest(eventId, requestId, actor, status, { practice: true });
  }

  async function reviewJoinRequest(eventId, requestId, actor, status, { practice = false } = {}) {
    let notice;
    await Event.db.transaction(async (session) => {
      notice = null;
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
      if (practice) {
        if (String(event.organiserId) !== PRACTICE_OWNER) throw new ApiError(403, 'FORBIDDEN', 'Only practice events can be reviewed here');
      } else checkReviewer(event, actor);
      const request = event.joinRequests.id(requestId);
      if (!request || (practice && request.demoReviewAllowed !== true)) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Join request not found');
      if (request.status === status) return;
      if (request.status !== 'PENDING') throw new ApiError(409, 'REQUEST_REVIEWED', 'Request has already been reviewed');
      if (status === 'APPROVED') {
        checkDeadline(event);
        if (!event.participants.some((p) => p.userId.equals(request.userId))) {
          event.participants.push({ userId: request.userId, needs: request.needs, mode: request.mode, joinedAt: new Date() });
        }
      }
      request.status = status;
      request.reviewedAt = new Date();
      request.reviewedBy = new ObjectId(actor.id);
      request.reviewedInDemo = practice;
      await event.save({ session });
      if (publisher) notice = await publisher.record({
        recipientId: String(request.userId), type: status === 'APPROVED' ? 'EVENT_JOIN_APPROVED' : 'EVENT_JOIN_REJECTED',
        dedupeKey: 'event-review:' + requestId,
        payload: { eventId, message: 'Your request to join ' + event.name + ' was ' + status.toLowerCase() },
      }, session);
    });
    await dispatchNotice(notice);
    return { status };
  }

  async function reviewRequest(eventId, requestId, actor, status, workspace) {
    if (workspace === 'PRACTICE') {
      if (!productionEventsService) throw new ApiError(403, 'FORBIDDEN', 'Practice reviewer is unavailable');
      const event = await Event.findById(eventId).lean();
      if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
      checkReviewer(event, actor);
      return productionEventsService.reviewPracticeRequest(eventId, requestId, actor, status);
    }
    return reviewJoinRequest(eventId, requestId, actor, status);
  }

  async function leaveEvent(eventId, userId) {
    const event = await Event.findById(eventId);
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    const uid = new ObjectId(userId);
    if (Team) {
      const inTeam = await Team.exists({ eventId: event._id, 'members.userId': uid });
      if (inTeam) {
        throw new ApiError(409, 'LEAVE_TEAM_FIRST', 'Leave your team before leaving this hackathon');
      }
    }
    event.participants = event.participants.filter((p) => !p.userId.equals(uid));
    await event.save();
    return viewEvent(event, userId, null);
  }

  return { listEvents, getEvent, createEvent, joinEvent, leaveEvent, listJoinRequests, reviewJoinRequest: reviewRequest, listPracticeRequests, reviewPracticeRequest };
}
