import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { io as connectSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, installErrorHandlers } from '../../src/app.js';
import { connectMongo } from '../../src/config/mongodb.js';
import { installRealtime } from '../../src/realtime/runtime.js';
import { installDomainModules } from '../../src/routes/api.routes.js';

const { ObjectId } = mongoose.Types;
const [alice, bob, outsider, match] = Array.from({ length: 4 }, () => new ObjectId().toString());
const secret = randomBytes(32).toString('hex');
const origin = 'http://localhost:5173';
const openSockets = [];
const internalErrors = [];
const deckInvalidations = [];
let replica, connection, models, server, runtime, url;

const socketEvent = (socket, event) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => {
    socket.off(event, receive);
    reject(new Error('Timed out waiting for ' + event));
  }, 3000);
  function receive(payload) {
    clearTimeout(timeout);
    resolve(payload);
  }
  socket.once(event, receive);
});
const token = (id, expiresIn = '5m') => jwt.sign({ sub: id, tokenVersion: 0 }, secret, { expiresIn });
const ack = (socket, event, data) => socket.timeout(4000).emitWithAck(event, data);
const http = (method, path, user) => request(server)[method](path).set('Authorization', 'Bearer ' + token(user));

function socketFor(credential, options) {
  const socket = connectSocket(url, {
    auth: { token: credential }, forceNew: true,
    transports: ['websocket'], autoConnect: false, timeout: 3000, reconnectionDelay: 100, ...options,
  });
  openSockets.push(socket);
  return socket;
}

async function connect(id, credential = token(id)) {
  const socket = socketFor(credential);
  const connected = socketEvent(socket, 'connect');
  socket.connect();
  await connected;
  return socket;
}

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  ({ connection, models } = await connectMongo(replica.getUri('teamup_test')));
  await connection.collection('users').insertMany([alice, bob, outsider].map((id) => ({
    _id: new ObjectId(id), name: 'User ' + id.slice(-2), role: 'BUILDER', isBanned: false, tokenVersion: 0,
    email: id + '@example.test', username: id,
  })));
  await connection.collection('matches').insertOne({
    _id: new ObjectId(match), users: [new ObjectId(alice), new ObjectId(bob)], status: 'ACTIVE', targetType: 'USER',
    pairKey: 'fixture:' + match,
  });
  const reportError = (error) => internalErrors.push(error);
  const app = createApp({ origins: [origin], ready: () => true, reportError });
  server = createServer(app);
  runtime = installRealtime({
    app, httpServer: server, connection, models,
    env: { CLIENT_ORIGINS: [origin], JWT_ACCESS_SECRET: secret }, reportError,
    invalidateDecks: async (pair) => { deckInvalidations.push(pair); },
  });
  await installDomainModules({
    app, connection, realtimeModels: models, realtime: runtime, env: { JWT_ACCESS_SECRET: secret },
  });
  installErrorHandlers(app, reportError);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
}, 180_000);

afterAll(async () => {
  for (const socket of openSockets) socket.disconnect();
  if (runtime) await runtime.io.close();
  if (connection) await connection.close();
  if (replica) await replica.stop();
  expect(internalErrors).toEqual([]);
});

describe('Member 4 HTTP and realtime contracts', () => {
  it('rejects unauthenticated, expired, banned and cross-origin connections', async () => {
    const invalid = socketFor(undefined, { reconnection: false });
    const invalidError = socketEvent(invalid, 'connect_error');
    invalid.connect();
    expect((await invalidError).data.code).toBe('INVALID_TOKEN');

    const expired = socketFor(token(alice, '-1s'), { reconnection: false });
    const expiredError = socketEvent(expired, 'connect_error');
    expired.connect();
    expect((await expiredError).data.code).toBe('TOKEN_EXPIRED');

    const crossOrigin = socketFor(token(alice), {
      reconnection: false, extraHeaders: { Origin: 'https://untrusted.example' },
    });
    const originError = socketEvent(crossOrigin, 'connect_error');
    crossOrigin.connect();
    expect(await originError).toBeInstanceOf(Error);

    const account = { _id: new ObjectId(outsider) };
    await connection.collection('users').updateOne(account, { $set: { isBanned: true } });
    const banned = socketFor(token(outsider), { reconnection: false });
    const bannedError = socketEvent(banned, 'connect_error');
    banned.connect();
    expect((await bannedError).data.code).toBe('ACCOUNT_BANNED');
    await connection.collection('users').updateOne(account, { $set: { isBanned: false } });

    const approvedSession = await connect(outsider);
    await connection.collection('users').updateOne(account, { $inc: { tokenVersion: 1 } });
    const revoked = await http('get', '/api/v1/notifications', outsider).expect(401);
    expect(revoked.body.error.code).toBe('SESSION_REVOKED');
    const socketRevoked = await ack(approvedSession, 'match:join', { matchId: match });
    expect(socketRevoked.error.code).toBe('SESSION_REVOKED');
    await connection.collection('users').updateOne(account, { $set: { tokenVersion: 0 } });

    await request(server).get('/health').expect(200);
    await request(server).get('/health').set('Origin', 'https://untrusted.example').expect(403);
    await request(server).get('/api/v1/notifications').expect(401);
  });

  it('checks ownership, handles concurrent retries, receipts, reconnect, and blocking', async () => {
    const [first, second, stranger] = await Promise.all([connect(alice), connect(bob), connect(outsider)]);
    expect((await ack(stranger, 'match:join', { matchId: match })).error.code).toBe('MATCH_UNAVAILABLE');
    expect((await ack(first, 'match:join', { matchId: 'invalid' })).error.code).toBe('INVALID_PAYLOAD');
    await http('get', '/api/v1/matches/' + match + '/messages', outsider).expect(404);
    expect((await ack(first, 'match:join', { matchId: match })).success).toBe(true);
    expect((await ack(second, 'match:join', { matchId: match })).success).toBe(true);
    const matchCreated = socketEvent(first, 'match:new');
    const publishedMatch = await runtime.publisher.publish({
      recipientId: alice, type: 'MATCH_NEW', dedupeKey: 'match:' + match,
      payload: { matchId: match, user: { id: bob, displayName: 'Bob' } },
    });
    expect(await matchCreated).toEqual({
      matchId: match, user: { id: bob, displayName: 'Bob' }, eventId: publishedMatch.id,
    });
    expect((await ack(first, 'chat:message', {
      matchId: match, text: 'https://example.com', clientId: 'bad-link',
    })).error.code).toBe('UNSAFE_LINK');

    const typing = socketEvent(second, 'chat:typing');
    await ack(first, 'chat:typing', { matchId: match });
    expect(await typing).toEqual({ matchId: match, userId: alice });

    const live = socketEvent(second, 'chat:message');
    const notify = socketEvent(second, 'notify');
    const payload = { matchId: match, text: 'Welcome!', clientId: 'same-id' };
    const attempts = await Promise.all([ack(first, 'chat:message', payload), ack(first, 'chat:message', payload)]);
    expect(attempts.map((result) => result.data.duplicate).sort()).toEqual([false, true]);
    const received = await live;
    const notice = await notify;
    expect(received.text).toBe(payload.text);
    expect(received.id).toBe(attempts[1].data.message.id);
    expect(notice.payload.messageId).toBe(received.id);
    expect(await models.Message.countDocuments()).toBe(1);
    expect(await models.Notification.countDocuments({ type: 'CHAT_MESSAGE' })).toBe(1);

    const overview = await http('get', '/api/v1/chat/conversations', bob).expect(200);
    expect(overview.body.data.items[0]).toMatchObject({ unreadCount: 1, lastMessage: { id: received.id } });
    const receipt = socketEvent(first, 'chat:read');
    await ack(second, 'chat:read', { matchId: match, upToMessageId: received.id });
    expect(await receipt).toMatchObject({ userId: bob, upToMessageId: received.id });

    await http('patch', '/api/v1/notifications/' + notice.id + '/read', outsider).expect(404);
    await http('patch', '/api/v1/notifications/' + notice.id + '/read', bob).expect(200);
    await http('patch', '/api/v1/notifications/read-all', bob).expect(200);
    const firstPage = await http('get', '/api/v1/matches/' + match + '/messages', bob).expect(200);
    expect(firstPage.body.data.items[0].readBy).toContain(bob);

    // Force a transport outage. Bob’s connection manager automatically reconnects.
    const reconnected = socketEvent(second, 'connect');
    second.io.engine.close();
    const missedPayload = { matchId: match, text: 'Available after reconnect', clientId: 'missed-id' };
    expect((await ack(first, 'chat:message', missedPayload)).success).toBe(true);
    await reconnected;
    await ack(second, 'match:join', { matchId: match });
    const catchUp = await http('get', '/api/v1/matches/' + match + '/messages', bob)
      .query({ after: firstPage.body.data.newestCursor }).expect(200);
    expect(catchUp.body.data.items.map(({ text }) => text)).toEqual([missedPayload.text]);
    const paged = await http('get', '/api/v1/matches/' + match + '/messages', bob).query({ limit: 1 }).expect(200);
    const older = await http('get', '/api/v1/matches/' + match + '/messages', bob)
      .query({ before: paged.body.data.nextCursor }).expect(200);
    expect(older.body.data.items[0].id).toBe(received.id);
    const recovered = await http('get', '/api/v1/notifications', bob).expect(200);
    expect(recovered.body.data.unreadCount).toBe(1);

    const revoked = socketEvent(first, 'match:unavailable');
    await http('post', '/api/v1/blocks', bob).send({ blockedId: alice }).expect(200);
    expect(await revoked).toEqual({ matchId: match });
    await http('post', '/api/v1/blocks', bob).send({ blockedId: alice }).expect(200);
    expect(await models.Block.countDocuments()).toBe(1);
    expect(await runtime.safety.excludedIds(alice)).toEqual([bob]);
    expect(await runtime.safety.deckRevision(alice)).toBe(1);
    expect(await runtime.safety.deckRevision(bob)).toBe(1);
    expect(deckInvalidations).toContainEqual({ userId: bob, targetUserId: alice });
    expect((await ack(first, 'chat:message', { ...payload, clientId: 'blocked-id' })).error.code)
      .toBe('MATCH_UNAVAILABLE');
    expect((await ack(second, 'match:join', { matchId: match })).error.code).toBe('MATCH_UNAVAILABLE');
    await http('get', '/api/v1/chat/conversations/' + match, bob).expect(404);
    const hidden = await http('get', '/api/v1/chat/conversations', bob).expect(200);
    expect(hidden.body.data.items).toEqual([]);
    const hiddenNotifications = await http('get', '/api/v1/notifications', bob).expect(200);
    expect(hiddenNotifications.body.data.items).toEqual([]);
  });

  it('deduplicates shared events and rate limits reports without exposing report details', async () => {
    const live = await connect(outsider);
    const teamInvite = socketEvent(live, 'team:invite');
    const input = {
      recipientId: outsider, type: 'TEAM_INVITE', dedupeKey: 'invite:fixture',
      payload: { teamId: match, inviteId: match, peerId: alice, message: 'Join the team' },
    };
    const [first, second] = await Promise.all([runtime.publisher.publish(input), runtime.publisher.publish(input)]);
    expect(first.id).toBe(second.id);
    expect((await teamInvite).eventId).toBe(first.id);
    expect(await models.Notification.countDocuments({ recipientId: outsider })).toBe(1);
    const baseline = await http('get', '/api/v1/notifications', outsider).expect(200);
    live.disconnect();
    const missed = [];
    for (const type of ['INVITE_ACCEPTED', 'INVITE_REJECTED', 'TEAM_UPDATED', 'ANNOUNCEMENT']) {
      const payload = type === 'ANNOUNCEMENT' ? { eventId: match, message: 'Demo update' } : input.payload;
      const eventPayload = type === 'TEAM_UPDATED' ? { teamId: match, teamName: 'Builders' } : payload;
      const notice = await runtime.publisher.publish({
        recipientId: outsider, type, dedupeKey: 'fixture:' + type, payload: eventPayload,
      });
      missed.push(notice.id);
    }
    const caughtUp = await http('get', '/api/v1/notifications', outsider)
      .query({ after: baseline.body.data.newestCursor }).expect(200);
    expect(caughtUp.body.data.items.map(({ id }) => id)).toEqual(missed);
    expect(caughtUp.body.data.unreadCount).toBe(5);

    for (let count = 0; count < 5; count += 1) {
      const report = await http('post', '/api/v1/reports', outsider)
        .send({ reportedId: alice, reason: 'SPAM', details: 'Private' }).expect(201);
      expect(report.body.data.status).toBe('OPEN');
      expect(report.body.data.details).toBeUndefined();
    }
    await http('post', '/api/v1/reports', outsider).send({ reportedId: alice, reason: 'SPAM' }).expect(429);
  });

  it('returns a single report receipt when the client retries concurrently', async () => {
    const report = { reportedId: outsider, reason: 'SPAM', clientId: 'retry-report' };
    const [first, second] = await Promise.all([
      http('post', '/api/v1/reports', alice).send(report).expect(201),
      http('post', '/api/v1/reports', alice).send(report).expect(201),
    ]);
    expect(first.body.data.id).toBe(second.body.data.id);
    expect(await models.Report.countDocuments({ reporterId: alice, clientId: report.clientId })).toBe(1);
  });

  it('serializes a racing message and block and rejects writes after the block commits', async () => {
    const otherMatch = new ObjectId();
    await connection.collection('matches').insertOne({
      _id: otherMatch, users: [new ObjectId(bob), new ObjectId(outsider)], status: 'ACTIVE', targetType: 'USER',
      pairKey: 'fixture:' + otherMatch,
    });
    const builder = await connect(bob);
    const payload = { matchId: String(otherMatch), text: 'Racing message', clientId: 'race' };
    const [sent] = await Promise.all([
      ack(builder, 'chat:message', payload),
      http('post', '/api/v1/blocks', outsider).send({ blockedId: bob }).expect(200),
    ]);
    expect(await models.Message.countDocuments({ matchId: otherMatch })).toBe(sent.success ? 1 : 0);
    const rejected = await ack(builder, 'chat:message', { ...payload, clientId: 'after-block' });
    expect(rejected.error.code).toBe('MATCH_UNAVAILABLE');
    expect(await models.Message.countDocuments({ matchId: otherMatch, clientId: 'after-block' })).toBe(0);
  });

  it('seeds 20 matching records with chat and three reports idempotently', async () => {
    const uri = replica.getUri('teamup_seed_test');
    const demo = await connectMongo(uri);
    try {
      const accounts = Array.from({ length: 7 }, () => new ObjectId());
      await demo.connection.collection('users').insertMany(accounts.map((_id) => ({ _id })));
      const pairs = accounts.flatMap((left, index) => accounts.slice(index + 1).map((right) => ({
        users: [left, right], status: 'ACTIVE', targetType: 'USER',
      }))).slice(0, 20);
      await demo.connection.collection('matches').insertMany(pairs);
      const run = promisify(execFile);
      const script = fileURLToPath(new URL('../../scripts/seed-member4.js', import.meta.url));
      for (let attempt = 0; attempt < 2; attempt += 1) {
        await run(process.execPath, [script], {
          env: { ...process.env, NODE_ENV: 'test', MEMBER4_SEED_MONGODB_URI: uri },
        });
      }
      expect(await demo.models.Message.distinct('matchId')).toHaveLength(20);
      expect(await demo.models.Message.countDocuments()).toBe(60);
      expect(await demo.models.Report.countDocuments()).toBe(3);
    } finally {
      await demo.connection.close();
    }
  }, 20_000);

  it('connects real registration, swipes, chat, team invites and report moderation', async () => {
    async function register(name, role = 'BUILDER') {
      const registered = await request(server).post('/api/v1/auth/register').send({
        name, role, email: name.toLowerCase() + '@example.test', password: randomBytes(18).toString('hex'),
      }).expect(201);
      return registered.body.data;
    }
    const [builderA, builderB, owner] = await Promise.all([
      register('BuilderA'), register('BuilderB'), register('EventOwner', 'ORGANISER'),
    ]);
    const adminId = new ObjectId();
    await connection.collection('users').insertOne({
      _id: adminId, name: 'Test Admin', role: 'ADMIN', username: 'testadmin', email: 'admin@example.test',
    });
    const secured = (session, method, path) => request(server)[method]('/api/v1' + path)
      .set('Authorization', 'Bearer ' + session.accessToken);
    const admin = { accessToken: token(String(adminId)) };
    await secured(admin, 'patch', '/admin/users/' + owner.user.id).send({ isApproved: true }).expect(200);
    const ownerSession = { accessToken: token(owner.user.id) };
    const date = (offset) => new Date(Date.now() + offset).toISOString();
    const created = await secured(ownerSession, 'post', '/events').send({
      name: 'Realtime test hackathon', startAt: date(3_600_000), endAt: date(86_400_000),
      teamDeadline: date(7_200_000),
    }).expect(201);
    const eventId = created.body.data.event.id;
    for (const [session, role] of [[builderA, 'BACKEND'], [builderB, 'FRONTEND']]) {
      await secured(session, 'put', '/profile/me').send({
        headline: 'Building together', wantToBuild: 'An accessibility tool', roles: [role],
        interests: ['accessibility'], skills: [{ name: 'JavaScript', level: 3 }],
        experienceLevel: 2, city: 'Pune', college: 'Demo College',
        links: { portfolio: 'https://example.test/portfolio' },
      }).expect(200);
      const pending = await secured(session, 'post', '/events/' + eventId + '/join').send({}).expect(200);
      expect(pending.body.data.event.joined).toBe(false);
      expect(pending.body.data.event.joinRequestStatus).toBe('PENDING');
      await secured(session, 'post', '/events/' + eventId + '/join').send({}).expect(200);
      await secured(session, 'get', '/org/events/' + eventId + '/join-requests').expect(403);
      const requests = await secured(ownerSession, 'get', '/org/events/' + eventId + '/join-requests').expect(200);
      expect(requests.body.data.items).toHaveLength(1);
      const rid = requests.body.data.items[0].id;
      await secured(ownerSession, 'patch', '/org/events/' + eventId + '/join-requests/' + rid).send({ status: 'APPROVED' }).expect(200);
      const joined = await secured(session, 'get', '/events/' + eventId).expect(200);
      expect(joined.body.data.event.joined).toBe(true);
      const notices = await secured(session, 'get', '/notifications').expect(200);
      expect(notices.body.data.items.some(n => n.type === 'EVENT_JOIN_APPROVED')).toBe(true);
    }
    const deck = await secured(builderA, 'get', '/events/' + eventId + '/deck').expect(200);
    expect(deck.body.data.items.map((item) => item.id)).toContain(builderB.user.id);
    const [socketA, socketB] = await Promise.all([
      connect(builderA.user.id, builderA.accessToken), connect(builderB.user.id, builderB.accessToken),
    ]);
    const matchForA = socketEvent(socketA, 'match:new');
    const matchForB = socketEvent(socketB, 'match:new');
    await secured(builderA, 'post', '/events/' + eventId + '/swipes').send({
      targetId: builderB.user.id, action: 'LIKE',
    }).expect(200);
    const liked = await secured(builderB, 'post', '/events/' + eventId + '/swipes').send({
      targetId: builderA.user.id, action: 'LIKE',
    }).expect(201);
    const matchId = liked.body.data.matchId;
    expect((await matchForA).matchId).toBe(matchId);
    expect((await matchForB).matchId).toBe(matchId);
    expect(await connection.collection('matches').countDocuments({ eventId: new ObjectId(eventId) })).toBe(1);
    const peerProfile = '/users/' + builderB.user.id;
    const contact = await secured(builderA, 'get', peerProfile).expect(200);
    expect(contact.body.data.profile.links.portfolio).toBe('https://example.test/portfolio');
    expect((await ack(socketB, 'match:join', { matchId })).success).toBe(true);
    const delivered = socketEvent(socketB, 'chat:message');
    expect((await ack(socketA, 'chat:message', {
      matchId, text: 'Ready to build?', clientId: 'workflow-message',
    })).success).toBe(true);
    const message = await delivered;
    expect((await ack(socketB, 'chat:read', { matchId, upToMessageId: message.id })).data.updatedCount).toBe(1);
    const team = await secured(builderA, 'post', '/teams').send({
      eventId, name: 'Workflow Team', role: 'BACKEND', openRoles: ['FRONTEND'],
    }).expect(201);
    const teamId = team.body.data.team.id;
    const invite = socketEvent(socketB, 'team:invite');
    await secured(builderA, 'post', '/teams/' + teamId + '/invites').send({
      userId: builderB.user.id, role: 'FRONTEND',
    }).expect(201);
    const update = socketEvent(socketA, 'team:updated');
    await secured(builderB, 'post', '/invites/' + (await invite).inviteId + '/respond')
      .send({ action: 'ACCEPT' }).expect(200);
    expect((await update).teamId).toBe(teamId);
    const stats = await secured(ownerSession, 'get', '/org/events/' + eventId + '/stats').expect(200);
    expect(stats.body.data.teams).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: teamId, memberCount: 2 }),
    ]));
    const report = await secured(builderB, 'post', '/reports').send({
      reportedId: builderA.user.id, reason: 'SPAM',
    }).expect(201);
    const reportPath = '/admin/reports/' + report.body.data.id;
    await secured(builderA, 'patch', reportPath).send({ status: 'RESOLVED' }).expect(403);
    await secured(admin, 'patch', reportPath).send({ status: 'RESOLVED' }).expect(200);
    await secured(builderB, 'post', '/blocks').send({ blockedId: builderA.user.id }).expect(200);
    await secured(builderA, 'get', peerProfile).expect(404);
    const blocked = await ack(socketA, 'chat:message', { matchId, text: 'Blocked', clientId: 'later' });
    expect(blocked.error.code).toBe('MATCH_UNAVAILABLE');
  }, 20_000);
});
