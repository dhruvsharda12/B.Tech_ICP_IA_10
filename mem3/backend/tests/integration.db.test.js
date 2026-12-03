import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { UserModel } from '../src/models/external/User.stub.js';
import { EventModel } from '../src/models/external/Event.stub.js';
import { TeamModel } from '../src/models/Team.js';
import { MembershipModel } from '../src/models/Membership.js';
import { InviteModel } from '../src/models/Invite.js';
import { JoinRequestModel } from '../src/models/JoinRequest.js';
import * as teamService from '../src/services/team.service.js';
import * as inviteService from '../src/services/invite.service.js';
import * as joinRequestService from '../src/services/joinRequest.service.js';
import { attachSocketServer, resetSocketServer } from '../src/socket/socketManager.js';

const RUN_LIVE_DB = process.env.RUN_LIVE_DB_TESTS === 'true';

describe('TeamUp Member 3 — Live MongoDB Replica Set Integration Tests', { skip: !RUN_LIVE_DB }, () => {
  let users = [];
  let openEvent;
  let lockedEvent;

  before(async () => {
    await connectDB(process.env.MONGO_URI);
  });

  after(async () => {
    resetSocketServer();
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      EventModel.deleteMany({}),
      TeamModel.deleteMany({}),
      MembershipModel.deleteMany({}),
      InviteModel.deleteMany({}),
      JoinRequestModel.deleteMany({}),
    ]);

    users = await UserModel.insertMany([
      { name: 'Alice', email: 'alice@test.dev', role: 'participant' },
      { name: 'Bob', email: 'bob@test.dev', role: 'participant' },
      { name: 'Clara', email: 'clara@test.dev', role: 'participant' },
      { name: 'Organiser', email: 'org@test.dev', role: 'organiser' },
    ]);

    openEvent = await EventModel.create({
      title: 'Open Hackathon',
      organiserId: users[3]._id,
      minTeamSize: 1,
      maxTeamSize: 2,
      teamLockDeadline: new Date(Date.now() + 86400000),
    });

    lockedEvent = await EventModel.create({
      title: 'Locked Hackathon',
      organiserId: users[3]._id,
      minTeamSize: 1,
      maxTeamSize: 2,
      teamLockDeadline: new Date(Date.now() - 86400000),
    });
  });

  it('creates team and captain membership atomically, and enforces one team per user per event', async () => {
    const { team } = await teamService.createTeam({
      userId: users[0]._id,
      eventId: openEvent._id,
      name: 'Alpha',
      maxSize: 2,
    });
    assert.equal(team.currentSize, 1);

    await assert.rejects(
      () =>
        teamService.createTeam({
          userId: users[0]._id,
          eventId: openEvent._id,
          name: 'Beta',
          maxSize: 2,
        }),
      /already a member/
    );
  });

  it('handles concurrent invite acceptance safely without exceeding maxSize', async () => {
    const { team } = await teamService.createTeam({
      userId: users[0]._id,
      eventId: openEvent._id,
      name: 'CapacityTest',
      maxSize: 2,
    });

    const inv1 = await inviteService.sendInvite({
      teamId: team._id,
      captainId: users[0]._id,
      inviteeId: users[1]._id,
    });
    const inv2 = await inviteService.sendInvite({
      teamId: team._id,
      captainId: users[0]._id,
      inviteeId: users[2]._id,
    });

    const results = await Promise.allSettled([
      inviteService.acceptInvite(inv1._id, users[1]._id),
      inviteService.acceptInvite(inv2._id, users[2]._id),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);

    const refreshed = await TeamModel.findById(team._id);
    assert.equal(refreshed.currentSize, 2);
  });

  it('rejects expired invitations (48h) and enforces deadline locking', async () => {
    const { team } = await teamService.createTeam({
      userId: users[0]._id,
      eventId: openEvent._id,
      name: 'ExpiryTeam',
      maxSize: 2,
    });

    const inv = await inviteService.sendInvite({
      teamId: team._id,
      captainId: users[0]._id,
      inviteeId: users[1]._id,
    });
    await InviteModel.updateOne(
      { _id: inv._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    await assert.rejects(
      () => inviteService.acceptInvite(inv._id, users[1]._id),
      /expired/
    );

    await assert.rejects(
      () =>
        teamService.createTeam({
          userId: users[1]._id,
          eventId: lockedEvent._id,
          name: 'TooLate',
          maxSize: 2,
        }),
      /locked/
    );
  });

  it('supports captain transfer and leaving team while maintaining currentSize', async () => {
    const { team } = await teamService.createTeam({
      userId: users[0]._id,
      eventId: openEvent._id,
      name: 'TransferTeam',
      maxSize: 2,
    });
    const inv = await inviteService.sendInvite({
      teamId: team._id,
      captainId: users[0]._id,
      inviteeId: users[1]._id,
    });
    await inviteService.acceptInvite(inv._id, users[1]._id);

    // Captain cannot leave before transferring
    await assert.rejects(() => teamService.leaveTeam(team._id, users[0]._id), /transfer captaincy/);

    await teamService.transferCaptaincy(team._id, users[0]._id, users[1]._id);
    const res = await teamService.leaveTeam(team._id, users[0]._id);
    assert.equal(res.team.currentSize, 1);
    assert.equal(String(res.team.captainId), String(users[1]._id));
  });

  it('emits socket events only after successful DB operations', async () => {
    const events = [];
    attachSocketServer({
      to: () => ({ to: () => ({ emit: (e, p) => events.push({ e, p }) }), emit: (e, p) => events.push({ e, p }) }),
      emit: (e, p) => events.push({ e, p }),
    });

    await assert.rejects(
      () =>
        teamService.createTeam({
          userId: users[0]._id,
          eventId: lockedEvent._id,
          name: 'FailEmit',
          maxSize: 2,
        }),
      /locked/
    );
    assert.equal(events.length, 0);

    await teamService.createTeam({
      userId: users[0]._id,
      eventId: openEvent._id,
      name: 'SuccessEmit',
      maxSize: 2,
    });
    assert.equal(events.length, 1);
  });
});
