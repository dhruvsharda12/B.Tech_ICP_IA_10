import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, installErrorHandlers } from '../../src/app.js';
import { connectMongo } from '../../src/config/mongodb.js';
import { installRealtime } from '../../src/realtime/runtime.js';
import { installDomainModules } from '../../src/routes/api.routes.js';

const secret = randomBytes(32).toString('hex');
const origin = 'http://localhost:5173';
let replica, connection, models, server, runtime, domain;

async function registerUser(payload) {
  const res = await request(server).post('/api/v1/auth/register').send(payload).expect(201);
  return res.body.data;
}

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  ({ connection, models } = await connectMongo(replica.getUri('teamup_domain_test')));
  const reportError = () => {};
  const app = createApp({ origins: [origin], ready: () => true, reportError });
  server = createServer(app);
  const env = { CLIENT_ORIGINS: [origin], JWT_ACCESS_SECRET: secret };
  runtime = installRealtime({ app, httpServer: server, connection, models, env, reportError });
  domain = await installDomainModules({ app, connection, realtimeModels: models, realtime: runtime, env });
  installErrorHandlers(app, reportError);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
}, 180_000);

afterAll(async () => {
  if (runtime) await runtime.io.close();
  if (connection) await connection.close();
  if (replica) await replica.stop();
});

describe('Concurrency & End-to-End Domain Contracts', () => {
  it('shares demo event metadata with real users without copying private membership or approval data', async () => {
    const { registerEventModel } = await import('../../src/modules/events/event.model.js');
    const { syncDemoCatalogue } = await import('../../src/modules/events/events.service.js');
    const sourceDb = connection.useDb('teamup_public_demo_catalogue_test', { useCache: true });
    const DemoEvent = registerEventModel(sourceDb);
    const Event = domain.domainModels.Event;
    const owner = new mongoose.Types.ObjectId();
    const student = new mongoose.Types.ObjectId();
    const day = 86400000;
    const now = Date.now();
    const source = await DemoEvent.create({
      organiserId: owner, name: 'New public sample hackathon', description: 'Practice event',
      startAt: new Date(now + 2 * day), endAt: new Date(now + 3 * day),
      teamDeadline: new Date(now + day), participants: [{ userId: student }],
      joinRequests: [{ userId: student, status: 'PENDING' }],
    });
    try {
      await syncDemoCatalogue(Event, DemoEvent);
      const copied = await Event.findById(source._id).lean();
      expect(copied.name).toBe('[Demo] New public sample hackathon');
      expect(String(copied.organiserId)).not.toBe(String(owner));
      expect(copied.participants).toEqual([]);
      expect(copied.joinRequests).toEqual([]);
      const realStudent = new mongoose.Types.ObjectId();
      await Event.updateOne({ _id: source._id }, { $push: { participants: { userId: realStudent } } });
      await syncDemoCatalogue(Event, DemoEvent);
      const again = await Event.findById(source._id).lean();
      expect(again.participants.map(p => String(p.userId))).toEqual([String(realStudent)]);
      expect(await Event.countDocuments({ _id: source._id })).toBe(1);
      const { createEventsService } = await import('../../src/modules/events/events.service.js');
      const service = createEventsService({ Event, Team: domain.domainModels.Team, User: domain.domainModels.User, getDemoEvent: () => DemoEvent });
      const applicant = new mongoose.Types.ObjectId();
      const privateApplicant = new mongoose.Types.ObjectId();
      await service.joinEvent(String(source._id), String(applicant), { demoReviewAllowed: true });
      await service.joinEvent(String(source._id), String(privateApplicant), {});
      const reviewer = { id: String(owner), role: 'ORGANISER' };
      const requests = await service.listPracticeRequests(String(source._id), reviewer);
      expect(requests).toHaveLength(1);
      expect(Object.keys(requests[0]).sort()).toEqual(['id', 'name', 'workspace']);
      await expect(service.listPracticeRequests(String(source._id), { id: String(student), role: 'ORGANISER' })).rejects.toThrow('Only the event organiser or admin may review requests');
      await service.reviewPracticeRequest(String(source._id), requests[0].id, reviewer, 'APPROVED');
      expect((await service.getEvent(String(source._id), String(applicant))).joined).toBe(true);
      expect((await service.getEvent(String(source._id), String(privateApplicant))).joinRequestStatus).toBe('PENDING');
    } finally {
      await Event.deleteOne({ _id: source._id });
      await DemoEvent.deleteOne({ _id: source._id });
    }
  });
  it('handles simultaneous mutual likes with exactly one match and atomic team seat checks', async () => {
    const admin = await registerUser({ name: 'Admin', email: 'admin@test.dev', password: 'Password123!' });
    await domain.domainModels.User.updateOne({ _id: admin.user.id }, { $set: { role: 'ADMIN' } });

    const org = await registerUser({
      name: 'Organiser', email: 'org@test.dev', password: 'Password123!', role: 'ORGANISER',
    });
    await request(server)
      .patch(`/api/v1/admin/users/${org.user.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ isApproved: true })
      .expect(200);

    const eventRes = await request(server)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${org.accessToken}`)
      .send({
        name: 'GLA HackFest 2026',
        startAt: new Date(Date.now() + 86400000).toISOString(),
        endAt: new Date(Date.now() + 3 * 86400000).toISOString(),
        teamDeadline: new Date(Date.now() + 5 * 86400000).toISOString(),
        teamMin: 2,
        teamMax: 2,
        themes: ['AI', 'EdTech'],
      })
      .expect(201);
    const eventId = eventRes.body.data.event.id;
    const preflight = await request(server).options('/api/v1/profile/me').set('Origin', origin).set('Access-Control-Request-Method', 'PUT').set('Access-Control-Request-Headers', 'authorization,content-type').expect(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    expect(preflight.headers['access-control-allow-methods']).toContain('PUT');

    const aman = await registerUser({ name: 'Aman', email: 'aman@test.dev', password: 'Password123!' });
    const sara = await registerUser({ name: 'Sara', email: 'sara@test.dev', password: 'Password123!' });
    const nidhi = await registerUser({ name: 'Nidhi', email: 'nidhi@test.dev', password: 'Password123!' });

    for (const [acct, profile] of [
      [aman, { headline: 'React dev', roles: ['FRONTEND'], skills: [{ name: 'React', level: 4 }, { name: 'Tailwind', level: 4 }], availability: ['WEEKDAY_EVE'], interests: ['AI'], college: 'GLA', links: { github: 'https://github.com/aman' } }],
      [sara, { headline: 'Node dev', roles: ['BACKEND'], skills: [{ name: 'Node.js', level: 4 }, { name: 'MongoDB', level: 3 }], availability: ['WEEKDAY_EVE'], interests: ['AI'], college: 'GLA', links: { github: 'https://github.com/sara' } }],
      [nidhi, { headline: 'Design lead', roles: ['DESIGN'], skills: [{ name: 'Figma', level: 5 }, { name: 'Framer', level: 4 }], availability: ['WEEKDAY_EVE'], interests: ['AI'], college: 'GLA' }],
    ]) {
      await request(server)
        .put('/api/v1/profile/me')
        .set('Authorization', `Bearer ${acct.accessToken}`)
        .send(profile)
        .expect(200);
      await request(server)
        .post(`/api/v1/events/${eventId}/join`)
        .set('Authorization', `Bearer ${acct.accessToken}`)
        .send({ needs: ['BACKEND', 'DESIGN'] })
        .expect(200);
      const pending = await request(server).get(`/api/v1/org/events/${eventId}/join-requests`)
        .set('Authorization', `Bearer ${org.accessToken}`).expect(200);
      const joinRequest = pending.body.data.items.find(r => r.userId === acct.user.id);
      await request(server).patch(`/api/v1/org/events/${eventId}/join-requests/${joinRequest.id}`)
        .set('Authorization', `Bearer ${org.accessToken}`).send({ status: 'APPROVED' }).expect(200);
    }

    // Privacy check: contact links hidden before match
    const preMatch = await request(server)
      .get(`/api/v1/users/${sara.user.username}`)
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .expect(200);
    expect(preMatch.body.data.profile.links).toBeNull();

    // Simultaneous mutual swipe race condition
    const [r1, r2] = await Promise.all([
      request(server)
        .post(`/api/v1/events/${eventId}/swipes`)
        .set('Authorization', `Bearer ${aman.accessToken}`)
        .send({ targetType: 'USER', targetId: sara.user.id, action: 'LIKE' }),
      request(server)
        .post(`/api/v1/events/${eventId}/swipes`)
        .set('Authorization', `Bearer ${sara.accessToken}`)
        .send({ targetType: 'USER', targetId: aman.user.id, action: 'LIKE' }),
    ]);

    expect([r1.status, r2.status].some((s) => s === 201)).toBe(true);
    const matchCount = await domain.domainModels.Match.countDocuments({ eventId: new mongoose.Types.ObjectId(eventId) });
    expect(matchCount).toBe(1);

    // Contact links unlocked after match
    const postMatch = await request(server)
      .get(`/api/v1/users/${sara.user.username}`)
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .expect(200);
    expect(postMatch.body.data.profile.links.github).toBe('https://github.com/sara');

    // Also match Aman & Nidhi so Aman can invite both into a 2-seat team
    await request(server)
      .post(`/api/v1/events/${eventId}/swipes`)
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .send({ targetType: 'USER', targetId: nidhi.user.id, action: 'LIKE' })
      .expect(200);
    await request(server)
      .post(`/api/v1/events/${eventId}/swipes`)
      .set('Authorization', `Bearer ${nidhi.accessToken}`)
      .send({ targetType: 'USER', targetId: aman.user.id, action: 'LIKE' })
      .expect(201);

    // Create maxSize 2 team (1 seat left)
    const teamRes = await request(server)
      .post('/api/v1/teams')
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .send({ eventId, name: 'ChaiOps', role: 'FRONTEND', maxSize: 2, openRoles: ['BACKEND', 'DESIGN'] })
      .expect(201);
    const teamId = teamRes.body.data.team.id;

    const invSara = await request(server)
      .post(`/api/v1/teams/${teamId}/invites`)
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .send({ userId: sara.user.id, role: 'BACKEND' })
      .expect(201);
    const invNidhi = await request(server)
      .post(`/api/v1/teams/${teamId}/invites`)
      .set('Authorization', `Bearer ${aman.accessToken}`)
      .send({ userId: nidhi.user.id, role: 'DESIGN' })
      .expect(201);

    // Concurrent accept into 1-seat-left team: exactly one 200 and one 409 TEAM_FULL
    const [acc1, acc2] = await Promise.all([
      request(server)
        .post(`/api/v1/invites/${invSara.body.data.invite.id}/respond`)
        .set('Authorization', `Bearer ${sara.accessToken}`)
        .send({ action: 'ACCEPT' }),
      request(server)
        .post(`/api/v1/invites/${invNidhi.body.data.invite.id}/respond`)
        .set('Authorization', `Bearer ${nidhi.accessToken}`)
        .send({ action: 'ACCEPT' }),
    ]);

    expect([acc1.status, acc2.status].sort()).toEqual([200, 409]);

    // Organiser dashboard & CSV export
    const statsRes = await request(server)
      .get(`/api/v1/org/events/${eventId}/stats`)
      .set('Authorization', `Bearer ${org.accessToken}`)
      .expect(200);
    expect(statsRes.body.data.kpis.buildersCount).toBe(3);
    expect(statsRes.body.data.kpis.teamsFormed).toBe(1);
    expect(statsRes.body.data.kpis.soloBuildersCount).toBe(1);
  });
});
