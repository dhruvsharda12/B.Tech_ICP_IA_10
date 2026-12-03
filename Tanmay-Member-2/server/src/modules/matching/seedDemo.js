import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { ensureMatchingIndexes } from './models/ensureIndexes.js';
import { getExternalModels } from './models/externalModels.js';

/**
 * Idempotently seeds a realistic TeamUp hackathon event, seed builders (Aman, Sara, Kabir),
 * and an open recruiting team (Neural Ninjas) for local testing and live demos.
 */
export async function seedMatchingDemoData() {
  const { User, Event, EventParticipant, Team } = getExternalModels();

  const event = await Event.findOneAndUpdate(
    { title: 'TeamUp Global Hack 2026' },
    {
      $set: {
        title: 'TeamUp Global Hack 2026',
        teamFormationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        requireCompleteProfile: false,
        maxTeamSize: 4,
        status: 'OPEN',
      },
    },
    { upsert: true, new: true }
  );

  const seedUsers = [
    {
      email: 'aman@teamup.dev',
      name: 'Aman Sharma',
      bio: 'React & TypeScript frontend builder looking for backend & design partners.',
      roles: ['FRONTEND'],
      needs: ['BACKEND', 'DESIGN'],
      skills: [
        { name: 'React', level: 5 },
        { name: 'Tailwind', level: 4 },
      ],
      interests: ['AI', 'WEB'],
      availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
      experienceLevel: 3,
      college: 'NIT Trichy',
      city: 'Trichy',
      profileCompleted: true,
    },
    {
      email: 'sara@teamup.dev',
      name: 'Sara Nair',
      bio: 'Node.js, MongoDB & Redis backend engineer.',
      roles: ['BACKEND'],
      needs: ['FRONTEND'],
      skills: [
        { name: 'Node.js', level: 5 },
        { name: 'MongoDB', level: 4 },
        { name: 'Redis', level: 4 },
      ],
      interests: ['AI', 'FINTECH'],
      availability: ['FRI_NIGHT', 'SAT_EVENING', 'SUN_MORNING'],
      experienceLevel: 4,
      college: 'NIT Trichy',
      city: 'Trichy',
      profileCompleted: true,
    },
    {
      email: 'kabir@teamup.dev',
      name: 'Kabir Verma',
      bio: 'Backend + UI/UX designer building AI-powered developer tools.',
      roles: ['BACKEND', 'DESIGN'],
      needs: ['FRONTEND'],
      skills: [
        { name: 'FastAPI', level: 4 },
        { name: 'Figma', level: 5 },
      ],
      interests: ['AI', 'WEB', 'CLIMATE'],
      availability: ['SAT_MORNING', 'SAT_EVENING'],
      experienceLevel: 4,
      college: 'IIIT Trichy',
      city: 'Trichy',
      profileCompleted: true,
    },
    {
      email: 'meera@teamup.dev',
      name: 'Meera Iyer',
      bio: 'ML engineer leading Neural Ninjas.',
      roles: ['ML'],
      needs: ['FRONTEND', 'DESIGN'],
      skills: [{ name: 'PyTorch', level: 5 }],
      interests: ['AI', 'HEALTH'],
      availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
      experienceLevel: 4,
      college: 'NIT Trichy',
      city: 'Trichy',
      profileCompleted: true,
    },
  ];

  const usersByEmail = {};
  for (const u of seedUsers) {
    const doc = await User.findOneAndUpdate(
      { email: u.email },
      { $set: u },
      { upsert: true, new: true }
    );
    usersByEmail[u.email] = doc;
    await EventParticipant.updateOne(
      { eventId: event._id, userId: doc._id },
      { $set: { eventId: event._id, userId: doc._id, status: 'ACTIVE' } },
      { upsert: true }
    );
  }

  const meera = usersByEmail['meera@teamup.dev'];
  const team = await Team.findOneAndUpdate(
    { eventId: event._id, name: 'Neural Ninjas' },
    {
      $set: {
        eventId: event._id,
        name: 'Neural Ninjas',
        captainId: meera._id,
        members: [meera._id],
        maxSize: 4,
        isFull: false,
        isRecruiting: true,
        filledRoles: ['BACKEND', 'ML'],
        openRoles: ['FRONTEND', 'DESIGN'],
        interests: ['AI', 'WEB', 'HEALTH'],
        availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
        avgExperienceLevel: 4,
        college: 'NIT Trichy',
        city: 'Trichy',
      },
    },
    { upsert: true, new: true }
  );

  return {
    eventId: String(event._id),
    users: Object.fromEntries(
      Object.entries(usersByEmail).map(([email, doc]) => [email, String(doc._id)])
    ),
    teamId: String(team._id),
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/teamup';
  mongoose
    .connect(mongoUri)
    .then(async () => {
      await ensureMatchingIndexes();
      const summary = await seedMatchingDemoData();
      console.log('Seeded TeamUp Member 2 demo data:', JSON.stringify(summary, null, 2));
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
