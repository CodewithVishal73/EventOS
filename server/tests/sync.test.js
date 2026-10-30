/**
 * server/tests/sync.test.js
 * Tests: sync controller security and idempotency rules.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import mongoose from 'mongoose';

let app;
let user;

beforeAll(async () => {
  await startDb();
  const mod = await import('../src/app.js');
  app = mod.app;
  user = await createUser();
});

afterEach(clearDb);

afterAll(async () => {
  await stopDb();
});

describe('POST /api/sync — unsupported entityType', () => {
  it('returns rejected (not applied) for schedule operations', async () => {
    // Recreate user after clearDb
    const u = await createUser({ email: 'sync1@example.com' });
    const res = await request(app)
      .post('/api/sync')
      .set(authHeader(u))
      .send({
        operations: [{
          operationId: 'op-schedule-1',
          entityType: 'schedule',
          action: 'update',
          payload: { title: 'New Title' },
          clientTimestamp: new Date().toISOString(),
        }],
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.results[0].status).toBe('rejected');
    expect(res.body.results[0].operationId).toBe('op-schedule-1');
  });

  it('returns rejected for zone operations', async () => {
    const u = await createUser({ email: 'sync2@example.com' });
    const res = await request(app)
      .post('/api/sync')
      .set(authHeader(u))
      .send({
        operations: [{
          operationId: 'op-zone-1',
          entityType: 'zone',
          action: 'create',
          payload: { name: 'Zone X' },
          clientTimestamp: new Date().toISOString(),
        }],
      });
    expect(res.body.results[0].status).toBe('rejected');
  });
});

describe('POST /api/sync — idempotency per user', () => {
  it('returns same status on duplicate operationId for same user', async () => {
    const u = await createUser({ email: 'idem@example.com' });
    // Need a valid event ObjectId for incident creation
    const fakeEventId = new mongoose.Types.ObjectId().toString();

    const op = {
      operationId: 'op-idem-1',
      entityType: 'incident',
      action: 'create',
      payload: {
        event: fakeEventId,
        type: 'other',
        priority: 'low',
        title: 'Test incident',
        description: 'Offline incident',
        location: 'Gate 1',
      },
      clientTimestamp: new Date().toISOString(),
    };

    // First submit — may fail (event doesn't exist) but we get a result
    const res1 = await request(app)
      .post('/api/sync')
      .set(authHeader(u))
      .send({ operations: [op] });
    expect(res1.body.results[0].operationId).toBe('op-idem-1');
    const firstStatus = res1.body.results[0].status;

    // Second submit with same operationId for same user → idempotent
    const res2 = await request(app)
      .post('/api/sync')
      .set(authHeader(u))
      .send({ operations: [op] });
    expect(res2.body.results[0].status).toBe(firstStatus);
    expect(res2.body.results[0].note).toBe('Already processed');
  });

  it('two different users can use the same operationId independently', async () => {
    const u1 = await createUser({ email: 'userA@example.com' });
    const u2 = await createUser({ email: 'userB@example.com' });
    const sharedOpId = 'op-shared-across-users';

    const op = {
      operationId: sharedOpId,
      entityType: 'schedule', // will be rejected, but that's fine — we're testing idempotency key scope
      action: 'update',
      payload: {},
      clientTimestamp: new Date().toISOString(),
    };

    const res1 = await request(app)
      .post('/api/sync').set(authHeader(u1)).send({ operations: [op] });
    const res2 = await request(app)
      .post('/api/sync').set(authHeader(u2)).send({ operations: [op] });

    // Both should get a result (not a duplicate-key error)
    expect(res1.body.results[0].operationId).toBe(sharedOpId);
    expect(res2.body.results[0].operationId).toBe(sharedOpId);
  });
});

describe('POST /api/sync — unauthenticated', () => {
  it('returns 401 with no token', async () => {
    const res = await request(app)
      .post('/api/sync')
      .send({ operations: [] });
    expect(res.status).toBe(401);
  });
});

