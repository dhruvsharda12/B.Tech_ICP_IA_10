import mongoose from 'mongoose';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;


// Stable, joinable practice spaces. No demo accounts or real user data are reset.
const PRACTICE_EVENTS = [
  { id: '7465616d7570000000000001', name: '[Demo] AI Innovation Sprint', description: 'Practice building AI tools and finding complementary teammates. Fictional event hosted by TeamUp.', themes: ['AI', 'DevTools'], location: 'Online practice space', days: 7 },
  { id: '7465616d7570000000000002', name: '[Demo] Campus Build Challenge', description: 'Practice forming a team around education and student-life projects. Fictional event.', themes: ['EdTech', 'Design'], location: 'Hybrid practice space', days: 14 },
  { id: '7465616d7570000000000003', name: '[Demo] GreenTech Hack Weekend', description: 'Explore sustainability ideas and rehearse team recruitment. Fictional event.', themes: ['Climate', 'IoT'], location: 'Online practice space', days: 21 },
];

async function ensurePracticeEvents(Event) {
  if (process.env.ENABLE_PRACTICE_EVENTS !== 'true') return;
  const day = 86400000;
  const now = Date.now();
  await Promise.all(PRACTICE_EVENTS.map(({ id, days, ...details }) =>
    Event.updateOne({ _id: new ObjectId(id) }, { $setOnInsert: {
      ...details, organiserId: new ObjectId('7465616d7570000000000000'),
      startAt: new Date(now + days * day), endAt: new Date(now + (days + 2) * day),
      teamDeadline: new Date(now + (days - 1) * day), teamMin: 2, teamMax: 4, participants: [],
    } }, { upsert: true })
  ));
}

export function createEventsService({ Event, Team }) {
  function viewEvent(event, userId, myTeam) {
    const participant = userId
      ? (event.participants ?? []).find((p) => String(p.userId) === String(userId))
      : null;
    const deadlinePassed = new Date(event.teamDeadline).getTime() <= Date.now();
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
      myNeeds: participant?.needs ?? [],
      myMode: participant?.mode ?? 'HYBRID',
      myTeamId: myTeam ? String(myTeam._id) : null,
      deadlinePassed,
      createdAt: event.createdAt,
    };
  }

  async function listEvents(userId, { page = 1, limit = 20, search = '' } = {}) {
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
    const event = await Event.findById(eventId).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    const myTeam = userId && Team
      ? await Team.findOne({ eventId: event._id, 'members.userId': new ObjectId(userId) }).select('_id').lean()
      : null;
    return viewEvent(event, userId, myTeam);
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

  async function joinEvent(eventId, userId, { needs = [], mode = 'HYBRID' } = {}) {
    const event = await Event.findById(eventId);
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    const uid = new ObjectId(userId);
    const existing = event.participants.find((p) => p.userId.equals(uid));
    if (existing) {
      existing.needs = [...new Set(needs)];
      existing.mode = mode;
    } else {
      event.participants.push({ userId: uid, needs: [...new Set(needs)], mode, joinedAt: new Date() });
    }
    await event.save();
    const myTeam = Team
      ? await Team.findOne({ eventId: event._id, 'members.userId': uid }).select('_id').lean()
      : null;
    return viewEvent(event, userId, myTeam);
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

  return { listEvents, getEvent, createEvent, joinEvent, leaveEvent };
}
