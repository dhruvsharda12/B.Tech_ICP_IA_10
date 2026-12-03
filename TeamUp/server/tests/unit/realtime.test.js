import { describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { createAccessAuth } from '../../src/realtime/socketAuth.js';
import { createEventPublisher } from '../../src/realtime/eventPublisher.js';
import { enforceMessagePolicy, filterLanguage } from '../../src/modules/safety/contentPolicy.js';
import { decodeCursor, encodeCursor } from '../../src/shared/utils/cursor.js';

const userId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const secret = 'unit-test-' + 'z'.repeat(32);

describe('access tokens', () => {
  it('checks algorithm, expiry, subject, and current ban status', async () => {
    const findAccount = vi.fn().mockResolvedValue({ isBanned: false });
    const auth = createAccessAuth({ secret, findAccount });
    const token = jwt.sign({ sub: userId }, secret, { expiresIn: '5m' });
    const identity = await auth.authenticate(token);
    expect(identity.id).toBe(userId);
    await expect(auth.authenticate(jwt.sign({ sub: userId }, secret, { expiresIn: '-1s' })))
      .rejects.toMatchObject({ code: 'TOKEN_EXPIRED' });
    await expect(auth.authenticate(jwt.sign({ sub: userId }, secret, { algorithm: 'HS384', expiresIn: '5m' })))
      .rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    await expect(auth.authenticate(jwt.sign({ sub: 'invalid' }, secret, { expiresIn: '5m' })))
      .rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    findAccount.mockResolvedValue({ isBanned: true });
    await expect(auth.recheck(identity)).rejects.toMatchObject({ code: 'ACCOUNT_BANNED' });
  });
});

describe('shared contracts', () => {
  it('records before delivering and uses the persisted ID in both events', async () => {
    const deliver = vi.fn();
    const record = vi.fn(async (payload) => {
      expect(deliver).not.toHaveBeenCalled();
      return { ...payload, id: 'notification-id' };
    });
    const publisher = createEventPublisher({ record }, deliver);
    await publisher.publish({
      recipientId: userId, type: 'MATCH_NEW',
      dedupeKey: 'match:1', payload: { matchId: userId, user: { id: userId } },
    });
    expect(deliver).toHaveBeenNthCalledWith(1, userId, 'match:new', expect.objectContaining({ eventId: 'notification-id' }));
    expect(deliver).toHaveBeenNthCalledWith(2, userId, 'notify', expect.objectContaining({ eventId: 'notification-id' }));
  });

  it('round trips a timestamp with an ID and rejects malformed cursors', () => {
    const row = { _id: userId, createdAt: new Date('2026-01-01T00:00:00Z') };
    expect(decodeCursor(encodeCursor(row))).toEqual(row);
    expect(() => decodeCursor('bad')).toThrow('Invalid pagination cursor');
  });

  it('filters profanity and guards first-message links and shorteners', () => {
    expect(filterLanguage('Stop that shit.')).toBe('Stop that ****.');
    expect(() => enforceMessagePolicy('Try HTTPS://example.com', true)).toThrow('Links are restricted');
    expect(() => enforceMessagePolicy('bit.\u200bly/demo', false)).toThrow('Links are restricted');
    expect(enforceMessagePolicy('Try https://example.com', false)).toBe('Try https://example.com');
  });
});
