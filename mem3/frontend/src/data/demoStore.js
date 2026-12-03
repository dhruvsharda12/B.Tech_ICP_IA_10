const STORAGE_KEY = 'teamup_member3_demo_v1';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function createInitialDemoState() {
  const now = Date.now();

  return {
    currentUserId: 'u1',
    users: [
      {
        id: 'u1',
        name: 'Alice Chen',
        email: 'alice@demo.teamup',
        role: 'participant',
        skills: ['React', 'TypeScript', 'Tailwind CSS'],
      },
      {
        id: 'u2',
        name: 'Bob Kumar',
        email: 'bob@demo.teamup',
        role: 'participant',
        skills: ['Python', 'PyTorch', 'FastAPI'],
      },
      {
        id: 'u3',
        name: 'Charlie Diaz',
        email: 'charlie@demo.teamup',
        role: 'participant',
        skills: ['Node.js', 'Express', 'PostgreSQL'],
      },
      {
        id: 'u4',
        name: 'Diana Patel',
        email: 'diana@demo.teamup',
        role: 'participant',
        skills: ['Figma', 'UI/UX', 'React'],
      },
      {
        id: 'u5',
        name: 'Olivia Organiser',
        email: 'organiser@demo.teamup',
        role: 'organiser',
        skills: ['Event Operations'],
      },
      {
        id: 'u6',
        name: 'Adam Admin',
        email: 'admin@demo.teamup',
        role: 'admin',
        skills: ['Moderation & Governance'],
      },
    ],
    events: [
      {
        id: 'e1',
        title: 'HackBond Global 2026',
        maxTeamSize: 4,
        teamLockDeadline: new Date(now + 6 * DAY).toISOString(),
      },
      {
        id: 'e2',
        title: 'AI Builders Sprint',
        maxTeamSize: 3,
        teamLockDeadline: new Date(now + 12 * DAY).toISOString(),
      },
    ],
    teams: [
      {
        id: 't1',
        eventId: 'e1',
        name: 'Quantum Builders',
        description:
          'Building an AI-assisted accessibility auditor for web apps with real-time WCAG scoring.',
        captainId: 'u1',
        memberIds: ['u1', 'u2'],
        maxSize: 4,
        isRecruiting: true,
        requiredSkills: ['React', 'Node.js', 'Figma'],
        lookingForRoles: ['UI/UX Designer', 'Backend Dev'],
        approvalStatus: 'approved',
        moderationStatus: 'active',
        createdAt: new Date(now - 3 * DAY).toISOString(),
      },
      {
        id: 't2',
        eventId: 'e1',
        name: 'Neural Ninjas',
        description:
          'Voice-first triage assistant for campus clinics using edge inference.',
        captainId: 'u3',
        memberIds: ['u3'],
        maxSize: 4,
        isRecruiting: true,
        requiredSkills: ['Python', 'React', 'Tailwind CSS'],
        lookingForRoles: ['Frontend Engineer', 'ML Engineer'],
        approvalStatus: 'pending',
        moderationStatus: 'active',
        createdAt: new Date(now - 2 * DAY).toISOString(),
      },
      {
        id: 't3',
        eventId: 'e2',
        name: 'VectorForge',
        description:
          'Semantic search engine for open-source research papers and codebases.',
        captainId: 'u4',
        memberIds: ['u4'],
        maxSize: 3,
        isRecruiting: true,
        requiredSkills: ['Python', 'FastAPI', 'React'],
        lookingForRoles: ['Full-Stack Developer'],
        approvalStatus: 'approved',
        moderationStatus: 'active',
        createdAt: new Date(now - 1 * DAY).toISOString(),
      },
      {
        id: 't4',
        eventId: 'e1',
        name: 'ByteStorm',
        description: 'Automated smart-grid load balancer simulation dashboard.',
        captainId: 'u2',
        memberIds: ['u2', 'u4'],
        maxSize: 2,
        isRecruiting: false,
        requiredSkills: ['TypeScript', 'Recharts'],
        lookingForRoles: [],
        approvalStatus: 'pending',
        moderationStatus: 'flagged',
        createdAt: new Date(now - 1 * DAY).toISOString(),
      },
    ],
    invites: [
      {
        id: 'inv1',
        teamId: 't2',
        eventId: 'e1',
        invitedBy: 'u3',
        inviteeId: 'u1',
        message: 'We saw your React + TypeScript skills — would love you on Neural Ninjas!',
        status: 'pending',
        createdAt: new Date(now - 5 * HOUR).toISOString(),
        expiresAt: new Date(now + 43 * HOUR).toISOString(),
      },
      {
        id: 'inv2',
        teamId: 't1',
        eventId: 'e1',
        invitedBy: 'u1',
        inviteeId: 'u4',
        message: 'Join Quantum Builders as our lead UI/UX designer!',
        status: 'pending',
        createdAt: new Date(now - 12 * HOUR).toISOString(),
        expiresAt: new Date(now + 36 * HOUR).toISOString(),
      },
      {
        id: 'inv3',
        teamId: 't3',
        eventId: 'e2',
        invitedBy: 'u4',
        inviteeId: 'u2',
        message: 'Expired demo invite to showcase 48-hour expiry enforcement.',
        status: 'expired',
        createdAt: new Date(now - 52 * HOUR).toISOString(),
        expiresAt: new Date(now - 4 * HOUR).toISOString(),
      },
    ],
    joinRequests: [
      {
        id: 'jr1',
        teamId: 't1',
        eventId: 'e1',
        applicantId: 'u4',
        proposedRole: 'UI/UX Designer',
        message: 'I have 3 years of Figma and Tailwind experience and can ship the UI fast.',
        status: 'pending',
        createdAt: new Date(now - 4 * HOUR).toISOString(),
      },
      {
        id: 'jr2',
        teamId: 't1',
        eventId: 'e1',
        applicantId: 'u3',
        proposedRole: 'Backend Developer',
        message: 'Happy to build the Express API and database layer.',
        status: 'pending',
        createdAt: new Date(now - 2 * HOUR).toISOString(),
      },
    ],
  };
}

export function loadDemoState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetDemoState() {
  const initial = createInitialDemoState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}
