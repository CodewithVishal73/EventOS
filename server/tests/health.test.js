/**
 * server/tests/health.test.js
 * Basic health and sanity checks.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { startDb, stopDb } from './helpers/setup.js';

// Import the app AFTER env vars are set (startDb sets them)
let app;

beforeAll(async () => {
  await startDb();
  // Dynamic import so validateEnv() runs after env vars are set
  const mod = await import('../src/app.js');
  app = mod.app;
});

afterAll(async () => {
  await stopDb();
});

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body.dbState).toBe(1); // 1 = connected
  });
});

