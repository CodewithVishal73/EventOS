/**
 * server/tests/validation.test.js
 * Tests: invalid ObjectId params, invalid eventId query.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { startDb, stopDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';

let app;
let user;

beforeAll(async () => {
  await startDb();
  const mod = await import('../src/app.js');
  app = mod.app;
  user = await createUser();
});

afterAll(async () => {
  await stopDb();
});

describe('ObjectId param validation', () => {
  it('GET /api/events/:id with invalid id returns 400', async () => {
    const res = await request(app).get('/api/events/not-an-objectid');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid id/i);
  });

  it('GET /api/incidents/:id with invalid id returns 400', async () => {
    const res = await request(app)
      .get('/api/incidents/bad-id')
      .set(authHeader(user));
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('eventId query param validation', () => {
  it('GET /api/incidents?eventId=bad returns 400', async () => {
    const res = await request(app)
      .get('/api/incidents?eventId=not-valid')
      .set(authHeader(user));
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid eventid/i);
  });
});

