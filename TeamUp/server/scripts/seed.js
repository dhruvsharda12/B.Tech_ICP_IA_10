import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { connectMongo } from '../src/config/mongodb.js';
import { hashPassword } from '../src/modules/auth/auth.service.js';
import { registerDomainModels } from '../src/modules/domainModels.js';
import { DEFAULT_SKILLS } from '../src/modules/skills/skills.service.js';

const { ObjectId } = mongoose.Types;
const oid = (key) => new ObjectId(createHash('sha256').update(key).digest('hex').slice(0, 24));

const COLLEGES = [
  { college: 'GLA University', city: 'Mathura' },
  { college: 'IIT Delhi', city: 'Delhi' },
  { college: 'DTU', city: 'Delhi' },
  { college: 'BITS Pilani', city: 'Pilani' },
  { college: 'NIT Surathkal', city: 'Bengaluru' },
  { college: 'IIIT Hyderabad', city: 'Hyderabad' },
];

const INTEREST_POOL = ['AI', 'EdTech', 'HealthTech', 'FinTech', 'Climate', 'Web3', 'DevTools', 'Gaming'];
const SLOT_POOL = ['WEEKDAY_EVE', 'WEEKEND_DAY', 'WEEKDAY_AFT', 'WEEKEND_EVE'];

// Deliberately unbalanced roles so complementarity scoring visibly outperforms naive similarity
const ROLE_DISTRIBUTION = [
  ...Array(55).fill('FRONTEND'),
  ...Array(28).fill('BACKEND'),
  ...Array(22).fill('FULLSTACK'),
  ...Array(15).fill('ML'),
  ...Array(10).fill('DESIGN'),
  ...Array(8).fill('MOBILE'),
  ...Array(6).fill('DEVOPS'),
  ...Array(6).fill('PITCH/PM'),
];

const ROLE_NEEDS = {
  FRONTEND: ['BACKEND', 'DESIGN'],
  BACKEND: ['FRONTEND', 'DESIGN'],
  FULLSTACK: ['DESIGN', 'ML'],
  ML: ['FRONTEND', 'BACKEND'],
  DESIGN: ['FRONTEND', 'BACKEND'],
  MOBILE: ['BACKEND', 'DESIGN'],
  DEVOPS: ['FULLSTACK', 'FRONTEND'],
  'PITCH/PM': ['FULLSTACK', 'DESIGN'],
};

const ROLE_SKILLS = {
  FRONTEND: ['React', 'TypeScript', 'Tailwind CSS', 'Next.js'],
  BACKEND: ['Node.js', 'MongoDB', 'PostgreSQL', 'Redis'],
  FULLSTACK: ['React', 'Node.js', 'MongoDB', 'TypeScript'],
  ML: ['Python', 'PyTorch', 'LangChain', 'TensorFlow'],
  DESIGN: ['Figma', 'Framer Motion', 'Tailwind CSS'],
  MOBILE: ['React Native', 'Flutter', 'TypeScript'],
  DEVOPS: ['Docker', 'Kubernetes', 'Redis'],
  'PITCH/PM': ['Product Pitching', 'Figma'],
};

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Ishaan', 'Kabir', 'Rohan', 'Karan',
  'Ananya', 'Diya', 'Priya', 'Meera', 'Kavya', 'Riya', 'Sneha', 'Tanvi', 'Pooja', 'Zoya',
];

async function runSeed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Set MONGODB_URI in server/.env before running seed.js');
    process.exitCode = 1;
    return;
  }
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEMO_RESET !== 'true' || !/[_-](demo|test)$/i.test(new URL(uri).pathname)) {
    console.error('Seed deletes data: use a disposable database ending in -demo or -test and set ALLOW_DEMO_RESET=true. Production is forbidden.');
    process.exitCode = 1;
    return;
  }

  const { connection, models: rtModels } = await connectMongo(uri);
  try {
    const { User, Profile, Skill, Event, Swipe, Match, Team, Invite } = await registerDomainModels(connection);

    // 1. Skills taxonomy
    await Skill.deleteMany({});
    const insertedSkills = await Skill.insertMany(DEFAULT_SKILLS);
    const skillByName = new Map(insertedSkills.map((s) => [s.name, s._id]));

    // Clear demo collections for deterministic fresh seed
    await Promise.all([
      User.deleteMany({}),
      Profile.deleteMany({}),
      Event.deleteMany({}),
      Swipe.deleteMany({}),
      Match.deleteMany({}),
      Team.deleteMany({}),
      Invite.deleteMany({}),
      rtModels.Message.deleteMany({}),
      rtModels.Notification.deleteMany({}),
      rtModels.Report.deleteMany({}),
      rtModels.Block.deleteMany({}),
    ]);

    const [adminHash, orgHash, builderHash] = await Promise.all([
      hashPassword('Admin@123'),
      hashPassword('Organiser@123'),
      hashPassword('Builder@123'),
    ]);

    const adminId = oid('user:admin');
    const orgId = oid('user:organiser');
    const amanId = oid('user:aman');
    const saraId = oid('user:sara');
    const nidhiId = oid('user:nidhi');

    const baseAccounts = [
      {
        _id: adminId,
        name: 'Admin User',
        displayName: 'Admin User',
        email: 'admin@demo.com',
        passwordHash: adminHash,
        role: 'ADMIN',
        isApproved: true,
        username: 'admin_demo',
        headline: 'Platform Moderator',
        completeness: 100,
      },
      {
        _id: orgId,
        name: 'GLA Organiser',
        displayName: 'GLA Organiser',
        email: 'organiser@demo.com',
        passwordHash: orgHash,
        role: 'ORGANISER',
        isApproved: true,
        username: 'gla_organiser',
        headline: 'Lead Organiser at GLA HackFest 2026',
        college: 'GLA University',
        city: 'Mathura',
        completeness: 100,
      },
      {
        _id: amanId,
        name: 'Aman Sharma',
        displayName: 'Aman Sharma',
        email: 'aman@demo.com',
        passwordHash: builderHash,
        role: 'BUILDER',
        isApproved: true,
        username: 'aman_frontend',
        headline: 'Frontend engineer crafting fast React & motion UIs',
        wantToBuild: 'AI study co-pilot for college hackathons',
        skills: [
          { skillId: skillByName.get('React'), name: 'React', level: 4 },
          { skillId: skillByName.get('Tailwind CSS'), name: 'Tailwind CSS', level: 4 },
          { skillId: skillByName.get('TypeScript'), name: 'TypeScript', level: 3 },
        ],
        roles: ['FRONTEND'],
        interests: ['AI', 'EdTech'],
        availability: ['WEEKDAY_EVE', 'WEEKEND_DAY'],
        experienceLevel: 2,
        college: 'GLA University',
        city: 'Mathura',
        links: { github: 'https://github.com/aman-demo', linkedin: 'https://linkedin.com/in/aman-demo' },
        completeness: 100,
      },
      {
        _id: saraId,
        name: 'Sara Khan',
        displayName: 'Sara Khan',
        email: 'sara@demo.com',
        passwordHash: builderHash,
        role: 'BUILDER',
        isApproved: true,
        username: 'sara_backend',
        headline: 'Node + ML engineer, loves health & edtech data',
        wantToBuild: 'Scalable realtime backend with smart diagnostics',
        skills: [
          { skillId: skillByName.get('Node.js'), name: 'Node.js', level: 4 },
          { skillId: skillByName.get('MongoDB'), name: 'MongoDB', level: 3 },
          { skillId: skillByName.get('PyTorch'), name: 'PyTorch', level: 2 },
        ],
        roles: ['BACKEND'],
        interests: ['AI', 'HealthTech'],
        availability: ['WEEKDAY_EVE'],
        experienceLevel: 3,
        college: 'GLA University',
        city: 'Mathura',
        links: { github: 'https://github.com/sara-demo', linkedin: 'https://linkedin.com/in/sara-demo' },
        completeness: 100,
      },
      {
        _id: nidhiId,
        name: 'Nidhi Verma',
        displayName: 'Nidhi Verma',
        email: 'nidhi@demo.com',
        passwordHash: builderHash,
        role: 'BUILDER',
        isApproved: true,
        username: 'nidhi_design',
        headline: 'Product designer obsessed with clean systems in Figma',
        wantToBuild: 'High-polish hackathon experiences',
        skills: [
          { skillId: skillByName.get('Figma'), name: 'Figma', level: 5 },
          { skillId: skillByName.get('Framer Motion'), name: 'Framer Motion', level: 4 },
        ],
        roles: ['DESIGN'],
        interests: ['AI', 'EdTech'],
        availability: ['WEEKDAY_EVE', 'WEEKEND_DAY'],
        experienceLevel: 3,
        college: 'GLA University',
        city: 'Mathura',
        links: { portfolio: 'https://nidhi-demo.design' },
        completeness: 100,
      },
    ];

    const builders = [...baseAccounts];
    for (let i = 4; i <= 150; i += 1) {
      const role = ROLE_DISTRIBUTION[(i - 1) % ROLE_DISTRIBUTION.length];
      const loc = COLLEGES[i % COLLEGES.length];
      const fname = FIRST_NAMES[i % FIRST_NAMES.length];
      const skillNames = ROLE_SKILLS[role] ?? ['JavaScript'];
      const interests = [
        INTEREST_POOL[i % INTEREST_POOL.length],
        INTEREST_POOL[(i + 3) % INTEREST_POOL.length],
      ];
      const availability = [
        SLOT_POOL[i % SLOT_POOL.length],
        SLOT_POOL[(i + 1) % SLOT_POOL.length],
      ];
      builders.push({
        _id: oid(`user:builder:${i}`),
        name: `${fname} B${i}`,
        displayName: `${fname} B${i}`,
        email: `builder${i}@demo.com`,
        passwordHash: builderHash,
        role: 'BUILDER',
        isApproved: true,
        username: `builder_${i}`,
        headline: `${role} builder from ${loc.college}`,
        wantToBuild: `Shipping an ambitious ${interests[0]} project`,
        skills: skillNames.slice(0, 3).map((name, idx) => ({
          skillId: skillByName.get(name),
          name,
          level: Math.max(2, 5 - idx),
        })),
        roles: [role],
        interests: [...new Set(interests)],
        availability: [...new Set(availability)],
        experienceLevel: ((i % 4) + 1),
        college: loc.college,
        city: loc.city,
        links: { github: `https://github.com/builder-${i}` },
        completeness: 90,
        lastActiveAt: new Date(Date.now() - (i % 48) * 3600 * 1000),
      });
    }

    await User.insertMany(builders);
    await Profile.insertMany(
      builders.map((b) => ({
        userId: b._id,
        displayName: b.displayName,
        headline: b.headline ?? '',
        roles: b.roles ?? [],
      })),
    );

    const builderDocs = builders.filter((b) => b.role === 'BUILDER');

    // 2. Two Hackathon Events
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const event1Id = oid('event:gla-hackfest-2026');
    const event2Id = oid('event:national-buildsprint-2026');

    const participants1 = builderDocs.map((b, idx) => ({
      userId: b._id,
      needs: b._id.equals(amanId)
        ? ['BACKEND', 'DESIGN']
        : b._id.equals(saraId)
          ? ['FRONTEND']
          : ROLE_NEEDS[b.roles[0]] ?? ['BACKEND'],
      mode: idx % 3 === 0 ? 'REMOTE' : 'HYBRID',
      joinedAt: new Date(now - (idx % 5) * day),
    }));

    const participants2 = builderDocs.slice(0, 80).map((b, idx) => ({
      userId: b._id,
      needs: ROLE_NEEDS[b.roles[0]] ?? ['FRONTEND'],
      mode: 'REMOTE',
      joinedAt: new Date(now - (idx % 3) * day),
    }));

    await Event.insertMany([
      {
        _id: event1Id,
        organiserId: orgId,
        name: 'GLA HackFest 2026',
        description: '36-hour flagship campus hackathon focused on AI, EdTech, and HealthTech solutions.',
        startAt: new Date(now + 2 * day),
        endAt: new Date(now + 4 * day),
        teamDeadline: new Date(now + 5 * day),
        teamMin: 2,
        teamMax: 4,
        themes: ['AI', 'EdTech', 'HealthTech'],
        location: 'GLA Campus, Mathura',
        participants: participants1,
      },
      {
        _id: event2Id,
        organiserId: orgId,
        name: 'National BuildSprint 2026',
        description: 'Remote weekend sprint for FinTech, Climate, and Web3 builders.',
        startAt: new Date(now + 10 * day),
        endAt: new Date(now + 12 * day),
        teamDeadline: new Date(now + 9 * day),
        teamMin: 2,
        teamMax: 5,
        themes: ['FinTech', 'Climate', 'Web3'],
        location: 'Remote',
        participants: participants2,
      },
    ]);

    // Pre-seed Sara's right swipe on Aman so Aman gets an instant match in the live walkthrough
    await Swipe.create({
      eventId: event1Id,
      fromUser: saraId,
      targetType: 'USER',
      targetId: amanId,
      action: 'LIKE',
    });

    // 3. 20 Matches with chat histories
    const matchDocs = [];
    const swipeDocs = [];
    const messageDocs = [];
    const sampleTexts = [
      'Hey! Saw our skills complement each other well for GLA HackFest.',
      'Definitely! Are you thinking AI + EdTech or HealthTech?',
      'Let us sketch an architecture and pick open roles for our team.',
    ];

    for (let m = 0; m < 20; m += 1) {
      const u1 = builderDocs[10 + m * 2]._id;
      const u2 = builderDocs[11 + m * 2]._id;
      const sorted = [String(u1), String(u2)].sort().map((id) => new ObjectId(id));
      const matchId = oid(`match:${m}`);
      matchDocs.push({
        _id: matchId,
        eventId: event1Id,
        users: sorted,
        participants: sorted,
        pairKey: `${event1Id}_${sorted[0]}_${sorted[1]}`,
        lastMessageAt: new Date(now - (20 - m) * 60_000),
      });
      swipeDocs.push(
        { eventId: event1Id, fromUser: u1, targetType: 'USER', targetId: u2, action: 'LIKE' },
        { eventId: event1Id, fromUser: u2, targetType: 'USER', targetId: u1, action: 'LIKE' },
      );
      sampleTexts.forEach((text, idx) => {
        const from = sorted[idx % 2];
        messageDocs.push({
          matchId,
          from,
          text,
          clientId: `seed-msg-${m}-${idx}`,
          readBy: idx < 2 ? sorted : [from],
          createdAt: new Date(now - (3 - idx) * 60_000),
        });
      });
    }

    await Swipe.insertMany(swipeDocs);
    await Match.insertMany(matchDocs);
    await rtModels.Message.insertMany(messageDocs);

    // 4. 10 Teams in various states (OPEN, FULL, LOCKED)
    const teamDocs = [];
    for (let t = 0; t < 10; t += 1) {
      const baseIdx = 60 + t * 4;
      const cap = builderDocs[baseIdx];
      const m2 = builderDocs[baseIdx + 1];
      const m3 = builderDocs[baseIdx + 2];
      const m4 = builderDocs[baseIdx + 3];
      const status = t < 5 ? 'OPEN' : t < 8 ? 'FULL' : 'LOCKED';
      const members = status === 'OPEN'
        ? [
          { userId: cap._id, role: cap.roles[0] },
          { userId: m2._id, role: m2.roles[0] },
        ]
        : [
          { userId: cap._id, role: cap.roles[0] },
          { userId: m2._id, role: m2.roles[0] },
          { userId: m3._id, role: m3.roles[0] },
          { userId: m4._id, role: m4.roles[0] },
        ];
      teamDocs.push({
        _id: oid(`team:${t}`),
        eventId: t < 8 ? event1Id : event2Id,
        name: ['ChaiOps', 'ByteBrigade', 'PixelForge', 'VectorLabs', 'HackPulse', 'StackFlow', 'PromptCraft', 'ZeroLatency', 'CloudNine', 'ShipFast'][t],
        description: 'Building a high-impact hackathon MVP.',
        captainId: cap._id,
        members,
        maxSize: 4,
        openRoles: status === 'OPEN' ? ['DESIGN', 'ML'] : [],
        status,
      });
    }
    await Team.insertMany(teamDocs);

    // 5. 3 Sample Reports
    await rtModels.Report.insertMany([
      {
        _id: oid('report:1'),
        reporterId: builderDocs[12]._id,
        reportedId: builderDocs[13]._id,
        reason: 'SPAM',
        details: 'Repeated unsolicited promotional links in chat.',
        status: 'OPEN',
      },
      {
        _id: oid('report:2'),
        reporterId: builderDocs[14]._id,
        reportedId: builderDocs[15]._id,
        reason: 'HARASSMENT',
        details: 'Rude message after declining team invite.',
        status: 'REVIEWING',
      },
      {
        _id: oid('report:3'),
        reporterId: builderDocs[16]._id,
        reportedId: builderDocs[17]._id,
        reason: 'IMPERSONATION',
        details: 'Claiming false hackathon organiser affiliation.',
        status: 'RESOLVED',
      },
    ]);

    console.log('Seeded 150+ builders, 2 events, 20 matches with chat histories, 10 teams, and 3 reports.');
  } finally {
    await connection.close();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exitCode = 1;
});
