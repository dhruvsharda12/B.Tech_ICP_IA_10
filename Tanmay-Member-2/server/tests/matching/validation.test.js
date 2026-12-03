import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

describe('Matching Request Input Validation Middleware', () => {
  const app = createApp();
  const validUserId = new mongoose.Types.ObjectId().toString();
  const validEventId = new mongoose.Types.ObjectId().toString();

  it('rejects invalid event ObjectId on GET /events/:id/deck', async () => {
    const res = await request(app)
      .get('/api/v1/events/not-an-id/deck')
      .set('x-user-id', validUserId);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects out-of-range limit and invalid targetType on GET /events/:id/deck', async () => {
    const badLimit = await request(app)
      .get(`/api/v1/events/${validEventId}/deck?limit=200`)
      .set('x-user-id', validUserId);
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe('VALIDATION_ERROR');

    const badType = await request(app)
      .get(`/api/v1/events/${validEventId}/deck?targetType=INVALID`)
      .set('x-user-id', validUserId);
    expect(badType.status).toBe(400);
    expect(badType.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects invalid swipe payload fields on POST /events/:id/swipes', async () => {
    const badTarget = await request(app)
      .post(`/api/v1/events/${validEventId}/swipes`)
      .set('x-user-id', validUserId)
      .send({ targetType: 'USER', targetId: 'bad-id', action: 'LIKE' });
    expect(badTarget.status).toBe(400);
    expect(badTarget.body.error.code).toBe('VALIDATION_ERROR');

    const badAction = await request(app)
      .post(`/api/v1/events/${validEventId}/swipes`)
      .set('x-user-id', validUserId)
      .send({ targetType: 'USER', targetId: validUserId, action: 'BLOCK' });
    expect(badAction.status).toBe(400);
    expect(badAction.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects invalid eventId on POST /swipes/undo and invalid matchId on GET /matches/:id', async () => {
    const badUndo = await request(app)
      .post('/api/v1/swipes/undo')
      .set('x-user-id', validUserId)
      .send({ eventId: '123' });
    expect(badUndo.status).toBe(400);

    const badMatch = await request(app)
      .get('/api/v1/matches/xyz')
      .set('x-user-id', validUserId);
    expect(badMatch.status).toBe(400);
  });
});
