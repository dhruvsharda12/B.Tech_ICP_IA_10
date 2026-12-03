import { connectDB, disconnectDB } from '../config/db.js';
import { UserModel } from '../models/external/User.stub.js';
import { EventModel } from '../models/external/Event.stub.js';
import { TeamModel } from '../models/Team.js';
import { MembershipModel } from '../models/Membership.js';
import { InviteModel } from '../models/Invite.js';
import { JoinRequestModel } from '../models/JoinRequest.js';
import { ROLES } from '../constants/roles.js';

async function seed() {
  await connectDB();
  console.log('[Seed] Connected to MongoDB.');

  await Promise.all([
    UserModel.deleteMany({}),
    EventModel.deleteMany({}),
    TeamModel.deleteMany({}),
    MembershipModel.deleteMany({}),
    InviteModel.deleteMany({}),
    JoinRequestModel.deleteMany({}),
  ]);

  const users = await UserModel.insertMany([
    {
      name: 'Alice Chen',
      email: 'alice@teamup.dev',
      role: ROLES.PARTICIPANT,
      skills: ['React', 'TypeScript', 'Node.js'],
    },
    {
      name: 'Bob Kumar',
      email: 'bob@teamup.dev',
      role: ROLES.PARTICIPANT,
      skills: ['Python', 'PyTorch', 'FastAPI'],
    },
    {
      name: 'Charlie Diaz',
      email: 'charlie@teamup.dev',
      role: ROLES.PARTICIPANT,
      skills: ['MongoDB', 'Express', 'Socket.io'],
    },
    {
      name: 'Diana Patel',
      email: 'diana@teamup.dev',
      role: ROLES.PARTICIPANT,
      skills: ['Figma', 'Tailwind CSS', 'React'],
    },
    {
      name: 'Olivia Organiser',
      email: 'organiser@teamup.dev',
      role: ROLES.ORGANISER,
      skills: ['Event Ops'],
    },
    {
      name: 'Adam Admin',
      email: 'admin@teamup.dev',
      role: ROLES.ADMIN,
      skills: ['Platform Moderation'],
    },
  ]);

  const organiser = users.find((u) => u.role === ROLES.ORGANISER);
  const now = Date.now();

  const events = await EventModel.insertMany([
    {
      title: 'HackBond Global 2026',
      organiserId: organiser._id,
      minTeamSize: 2,
      maxTeamSize: 4,
      teamLockDeadline: new Date(now + 7 * 24 * 60 * 60 * 1000), // 7 days ahead
      status: 'published',
    },
    {
      title: 'AI Builders Sprint',
      organiserId: organiser._id,
      minTeamSize: 2,
      maxTeamSize: 3,
      teamLockDeadline: new Date(now + 14 * 24 * 60 * 60 * 1000),
      status: 'published',
    },
  ]);

  console.log(`[Seed] Inserted ${users.length} users and ${events.length} events.`);
  await disconnectDB();
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
