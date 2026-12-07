import { createHash, createHmac } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp, installErrorHandlers } from './app.js';
import { registerDomainModels } from './modules/domainModels.js';
import { registerRealtimeModels } from './modules/realtimeModels.js';
import { hashPassword } from './modules/auth/auth.service.js';
import { createSkillsService } from './modules/skills/skills.service.js';
import { installRealtime } from './realtime/runtime.js';
import { installDomainModules } from './routes/api.routes.js';

const accounts = [
  ['admin@demo.com', 'Admin@123', 'Demo Admin', 'ADMIN', 'demo_admin', []],
  ['organiser@demo.com', 'Organiser@123', 'Demo Organiser', 'ORGANISER', 'demo_organiser', []],
  ['aman@demo.com', 'Builder@123', 'Aman (Demo Student)', 'BUILDER', 'demo_aman', ['FRONTEND']],
  ['sara@demo.com', 'Builder@123', 'Sara (Demo Student)', 'BUILDER', 'demo_sara', ['BACKEND']],
];
const oid = (key) => new mongoose.Types.ObjectId(createHash('sha256').update('teamup-public-demo:' + key).digest('hex').slice(0, 24));

export async function installDemo({ connection, server, env, reportError, productionEventsService }) {
  const name = 'teamup_public_demo_' + createHash('sha256').update(connection.name).digest('hex').slice(0, 12);
  if (connection.name === name) throw new Error('Demo database must be separate');
  const db = connection.useDb(name, { useCache: true });
  const models = registerRealtimeModels(db);
  await Promise.all(Object.values(models).map((model) => model.init()));
  const { User, Profile, Skill, Event, Match } = await registerDomainModels(db);
  await createSkillsService({ Skill }).ensureDefaults();
  for (const [email, password, displayName, role, username, roles] of accounts) {
    const _id = oid(email);
    const passwordHash = await hashPassword(password);
    await User.updateOne({ _id }, {
      $set: { email, passwordHash, role, isApproved: true, isBanned: false, username },
      $setOnInsert: { name: displayName, displayName, roles, headline: 'TeamUp sample account', completeness: 100, college: 'Demo Campus', interests: ['AI', 'EdTech'] },
    }, { upsert: true });
    await Profile.updateOne({ userId: _id }, { $setOnInsert: { displayName, roles, headline: 'TeamUp sample account' } }, { upsert: true });
  }
  const eventId = oid('event');
  const aman = oid('aman@demo.com');
  const sara = oid('sara@demo.com');
  const day = 86400000;
  const now = Date.now();
  await Event.updateOne({ _id: eventId }, { $setOnInsert: {
    organiserId: oid('organiser@demo.com'), name: '[Demo] Campus Innovation Hackathon', description: 'Fictional event to practice forming teams.',
    startAt: new Date(now + 7 * day), endAt: new Date(now + 9 * day), teamDeadline: new Date(now + 6 * day),
    teamMin: 2, teamMax: 4, themes: ['AI', 'EdTech'], location: 'Demo Campus', participants: [
      { userId: aman, needs: ['BACKEND'] }, { userId: sara, needs: ['FRONTEND'] },
    ],
  } }, { upsert: true });
  await Event.updateOne({ _id: oid('approval-event') }, { $setOnInsert: {
    organiserId: oid('organiser@demo.com'), name: '[Demo] Request & Approval Hackathon',
    description: 'Practice sending a join request and reviewing it as the demo organiser.',
    startAt: new Date(now + 30 * day), endAt: new Date(now + 32 * day),
    teamDeadline: new Date(now + 29 * day), teamMin: 2, teamMax: 4,
    themes: ['AI', 'Design'], location: 'Demo Campus', participants: [],
  } }, { upsert: true });
  const matchId = oid('match');
  await Match.updateOne({ _id: matchId }, { $setOnInsert: {
    eventId, users: [aman, sara], participants: [aman, sara], pairKey: 'demo:' + String(eventId), status: 'ACTIVE', targetType: 'USER',
  } }, { upsert: true });
  await models.Message.updateOne({ matchId, from: sara, clientId: 'demo-welcome' }, { $setOnInsert: {
    text: 'Welcome! Want to build an AI study tool together?', readBy: [sara],
  } }, { upsert: true });

  const demoEnv = { ...env, JWT_ACCESS_SECRET: createHmac('sha256', env.JWT_ACCESS_SECRET).update('teamup-demo-v1').digest('hex'), UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined };
  const app = createApp({ origins: env.CLIENT_ORIGINS, ready: () => db.readyState === 1, reportError });
  app.post('/api/v1/auth/register', (_req, res) => res.status(403).json({ success: false, error: { code: 'DEMO_ONLY', message: 'Use the normal website to register a personal account.' } }));
  // Public demo visitors can restore a sample login, never a production account.
  app.post('/api/v1/auth/login', async (req, _res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const account = accounts.find(([address, pass]) => address === email && pass === req.body?.password);
    if (account) await User.updateOne({ _id: oid(email) }, { $set: { isBanned: false, isApproved: true } });
    next();
  });
  const realtime = installRealtime({ app, httpServer: server, connection: db, models, env: demoEnv, reportError, socketPath: '/demo/socket.io' });
  await installDomainModules({ app, connection: db, realtimeModels: models, realtime, env: demoEnv, productionEventsService });
  installErrorHandlers(app, reportError);
  return { app, Event, publisher: realtime.publisher };
}
