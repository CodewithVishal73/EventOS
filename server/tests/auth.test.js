/**
 * server/tests/auth.test.js
 * Tests: register, login, protect middleware.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';

let app;

beforeAll(async () => {
  await startDb();
  const mod = await import('../src/app.js');
  app = mod.app;
});

afterEach(clearDb);

afterAll(async () => {
  await stopDb();
});

describe('POST /api/auth/register', () => {
  it('creates an attendee and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('attendee');
  });

  it('cannot self-assign organizer role via register', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Eve', email: 'eve@example.com', password: 'password123', role: 'organizer' });
    expect(res.status).toBe(201);
    // role must be downgraded to attendee
    expect(res.body.user.role).toBe('attendee');
  });

  it('rejects duplicate email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'password123' });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob2', email: 'bob@example.com', password: 'password123' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Carol', email: 'carol@example.com', password: 'password123' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'carol@example.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('rejects wrong password with 401', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Dave', email: 'dave@example.com', password: 'password123' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'dave@example.com', password: 'wrongpassword' });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/auth/me (protect middleware)', () => {
  it('returns 401 with no token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 with invalid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-valid-token');
    expect(res.status).toBe(401);
  });

  it('returns the user when token is valid', async () => {
    const user = await createUser({ email: 'me@example.com' });
    const res = await request(app)
      .get('/api/auth/me')
      .set(authHeader(user));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('me@example.com');
  });
});

