import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import express from 'express';

import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { requireRole } from '../src/middleware/role.middleware.js';
import {
  attachSocketServer,
  emitSocketEvent,
  getSocketServer,
  resetSocketServer,
} from '../src/socket/socketManager.js';
import { SOCKET_EVENTS, SOCKET_ROOMS } from '../src/constants/socketEvents.js';
import { INVITE_EXPIRY_HOURS, INVITE_EXPIRY_MS } from '../src/constants/statuses.js';
import { TeamModel } from '../src/models/Team.js';
import { MembershipModel } from '../src/models/Membership.js';
import { InviteModel } from '../src/models/Invite.js';
import { JoinRequestModel } from '../src/models/JoinRequest.js';

describe('Milestone 1 — Environment & Production Security Guards', () => {
  it('rejects ENABLE_DEV_AUTH=true when NODE_ENV=production', () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: 'production',
          ENABLE_DEV_AUTH: 'true',
          JWT_SECRET: 'a-very-secure-production-secret-32-chars',
        }),
      /ENABLE_DEV_AUTH=true is strictly forbidden/
    );
  });

  it('rejects missing or short JWT_SECRET when NODE_ENV=production', () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: 'production',
          ENABLE_DEV_AUTH: 'false',
          JWT_SECRET: 'short',
        }),
      /JWT_SECRET/
    );
  });

  it('allows valid production configuration when dev auth is disabled', () => {
    const cfg = loadEnv({
      NODE_ENV: 'production',
      ENABLE_DEV_AUTH: 'false',
      JWT_SECRET: 'super-secure-production-jwt-secret-key-2026',
    });
    assert.equal(cfg.NODE_ENV, 'production');
    assert.equal(cfg.ENABLE_DEV_AUTH, false);
  });
});

describe('Milestone 1 — Auth, RBAC & Health Endpoint', () => {
  it('returns 503 on /api/v1/health when database is not connected', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 503);
    assert.equal(res.body.database.connected, false);
    assert.equal(res.body.database.transactionsReady, false);
  });

  it('enforces JWT authentication and role-based access control', async () => {
    const testApp = express();
    testApp.get('/protected', authenticate, requireRole('organiser', 'admin'), (req, res) => {
      res.json({ ok: true, user: req.user });
    });

    const unauth = await request(testApp).get('/protected');
    assert.equal(unauth.status, 401);

    const secret = loadEnv().JWT_SECRET;
    const participantToken = jwt.sign(
      { id: 'user-1', role: 'participant', email: 'p@test.com' },
      secret
    );
    const forbidden = await request(testApp)
      .get('/protected')
      .set('Authorization', `Bearer ${participantToken}`);
    assert.equal(forbidden.status, 403);

    const organiserToken = jwt.sign(
      { id: 'user-2', role: 'organiser', email: 'o@test.com' },
      secret
    );
    const allowed = await request(testApp)
      .get('/protected')
      .set('Authorization', `Bearer ${organiserToken}`);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.user.role, 'organiser');
  });
});

describe('Milestone 1 — Socket.io Integration Interface', () => {
  afterEach(() => {
    resetSocketServer();
  });

  it('safely no-ops when Socket.io is not attached in standalone mode', () => {
    assert.equal(getSocketServer(), null);
    const emitted = emitSocketEvent(SOCKET_EVENTS.TEAM_UPDATED, { teamId: 't1' }, [
      SOCKET_ROOMS.team('t1'),
    ]);
    assert.equal(emitted, false);
  });

  it('attaches an external Socket.io instance and emits to target rooms', () => {
    const emittedCalls = [];
    const mockIo = {
      to(room) {
        return {
          emit(event, payload) {
            emittedCalls.push({ room, event, payload });
          },
        };
      },
    };

    attachSocketServer(mockIo);
    const ok = emitSocketEvent(
      SOCKET_EVENTS.TEAM_INVITE_RECEIVED,
      { inviteId: 'inv-1' },
      [SOCKET_ROOMS.user('u-1')]
    );

    assert.equal(ok, true);
    assert.equal(emittedCalls.length, 1);
    assert.deepEqual(emittedCalls[0], {
      room: 'user:u-1',
      event: 'team:invite_received',
      payload: { inviteId: 'inv-1' },
    });
  });
});

describe('Milestone 1 — Mongoose Schemas, Indexes & 48h Expiry', () => {
  it('defines required unique compound indexes on Team, Membership, Invite, and JoinRequest', () => {
    const membershipIndexes = MembershipModel.schema.indexes();
    const hasOneTeamPerEvent = membershipIndexes.some(
      ([fields, opts]) =>
        fields.eventId === 1 &&
        fields.userId === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.status === 'active'
    );
    assert.equal(hasOneTeamPerEvent, true);

    const teamIndexes = TeamModel.schema.indexes();
    const hasUniqueTeamNamePerEvent = teamIndexes.some(
      ([fields, opts]) => fields.eventId === 1 && fields.name === 1 && opts.unique === true
    );
    assert.equal(hasUniqueTeamNamePerEvent, true);

    const inviteIndexes = InviteModel.schema.indexes();
    const hasUniquePendingInvite = inviteIndexes.some(
      ([fields, opts]) =>
        fields.teamId === 1 &&
        fields.inviteeId === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.status === 'pending'
    );
    assert.equal(hasUniquePendingInvite, true);

    const joinReqIndexes = JoinRequestModel.schema.indexes();
    const hasUniquePendingJoinReq = joinReqIndexes.some(
      ([fields, opts]) =>
        fields.teamId === 1 &&
        fields.applicantId === 1 &&
        opts.unique === true &&
        opts.partialFilterExpression?.status === 'pending'
    );
    assert.equal(hasUniquePendingJoinReq, true);
  });

  it('sets InviteModel default expiresAt to exactly 48 hours after creation', () => {
    assert.equal(INVITE_EXPIRY_HOURS, 48);
    const before = Date.now();
    const invite = new InviteModel({
      teamId: '507f1f77bcf86cd799439011',
      eventId: '507f1f77bcf86cd799439012',
      invitedBy: '507f1f77bcf86cd799439013',
      inviteeId: '507f1f77bcf86cd799439014',
    });
    const after = Date.now();
    const expiresMs = invite.expiresAt.getTime();
    assert.ok(expiresMs >= before + INVITE_EXPIRY_MS - 50);
    assert.ok(expiresMs <= after + INVITE_EXPIRY_MS + 50);
  });
});
