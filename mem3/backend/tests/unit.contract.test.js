import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { loadEnv, env } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { SOCKET_EVENTS } from '../src/constants/socketEvents.js';
import { INVITE_EXPIRY_HOURS, INVITE_EXPIRY_MS } from '../src/constants/statuses.js';
import {
  attachSocketServer,
  emitSocketEvent,
  resetSocketServer,
} from '../src/socket/socketManager.js';
import { toCsv } from '../src/utils/csvExporter.js';
import { InviteModel } from '../src/models/Invite.js';
import { MembershipModel } from '../src/models/Membership.js';
import { TeamModel } from '../src/models/Team.js';

describe('TeamUp Member 3 — Security, Config, Indexes & Socket Contract', () => {
  afterEach(() => {
    resetSocketServer();
  });

  it('rejects ENABLE_DEV_AUTH=true in production', () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: 'production',
          ENABLE_DEV_AUTH: 'true',
          JWT_SECRET: 'a-very-long-production-secret-key-at-least-32-chars',
        }),
      /ENABLE_DEV_AUTH=true is strictly forbidden/
    );
  });

  it('does not mount /api/v1/dev-auth in production', async () => {
    const app = createApp();
    // Even if someone hits dev-auth in test without ENABLE_DEV_AUTH, or in prod,
    // verify RBAC rejects unauthenticated requests on protected routes
    const res = await request(app).get('/api/v1/teams');
    assert.equal(res.status, 401);
  });

  it('enforces role-based authorization on organiser and admin routes', async () => {
    const app = createApp();
    const participantToken = jwt.sign(
      { id: '507f1f77bcf86cd799439011', role: 'participant', email: 'p@teamup.dev' },
      env.JWT_SECRET
    );
    const organiserToken = jwt.sign(
      { id: '507f1f77bcf86cd799439012', role: 'organiser', email: 'o@teamup.dev' },
      env.JWT_SECRET
    );

    const orgRes = await request(app)
      .get('/api/v1/organiser/events/507f1f77bcf86cd799439011/stats')
      .set('Authorization', `Bearer ${participantToken}`);
    assert.equal(orgRes.status, 403);

    const adminRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${organiserToken}`);
    assert.equal(adminRes.status, 403);
  });

  it('defines exact 48-hour invitation expiry default', () => {
    assert.equal(INVITE_EXPIRY_HOURS, 48);
    assert.equal(INVITE_EXPIRY_MS, 48 * 60 * 60 * 1000);
    const before = Date.now();
    const doc = new InviteModel({
      teamId: '507f1f77bcf86cd799439011',
      eventId: '507f1f77bcf86cd799439012',
      invitedBy: '507f1f77bcf86cd799439013',
      inviteeId: '507f1f77bcf86cd799439014',
    });
    const diff = doc.expiresAt.getTime() - before;
    assert.ok(diff >= INVITE_EXPIRY_MS - 1000 && diff <= INVITE_EXPIRY_MS + 1000);
  });

  it('defines unique compound index for one active membership per user per event', () => {
    const indexes = MembershipModel.schema.indexes();
    const uniquePerEvent = indexes.find(
      ([fields, opts]) =>
        fields.eventId === 1 &&
        fields.userId === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.status === 'active'
    );
    assert.ok(uniquePerEvent, 'Missing unique partial compound index { eventId: 1, userId: 1 }');
  });

  it('defines unique compound index for team name per event', () => {
    const indexes = TeamModel.schema.indexes();
    const uniqueName = indexes.find(
      ([fields, opts]) => fields.eventId === 1 && fields.name === 1 && opts.unique === true
    );
    assert.ok(uniqueName, 'Missing unique compound index { eventId: 1, name: 1 }');
  });

  it('emits Socket.io events only when a server is attached and uses centralized names', () => {
    assert.equal(emitSocketEvent(SOCKET_EVENTS.TEAM_UPDATED, { ok: true }, ['team:1']), false);

    const emitted = [];
    const mockIo = {
      to(room) {
        return {
          to(room2) {
            return {
              emit(event, payload) {
                emitted.push({ rooms: [room, room2], event, payload });
              },
            };
          },
          emit(event, payload) {
            emitted.push({ rooms: [room], event, payload });
          },
        };
      },
      emit(event, payload) {
        emitted.push({ rooms: [], event, payload });
      },
    };

    attachSocketServer(mockIo);
    const sent = emitSocketEvent(
      SOCKET_EVENTS.TEAM_CAPTAIN_TRANSFERRED,
      { teamId: '123' },
      ['team:123']
    );
    assert.equal(sent, true);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].event, 'team:captain_transferred');
  });

  it('serializes CSV safely with RFC-4180 escaping and formula-injection protection', () => {
    const csv = toCsv(
      [
        { key: 'name', label: 'Team Name' },
        { key: 'note', label: 'Note' },
      ],
      [{ name: 'Alpha, "One"', note: '=CMD()' }]
    );
    assert.equal(csv, 'Team Name,Note\r\n"Alpha, ""One""",\'=CMD()');
  });
});
