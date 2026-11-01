/**
 * server/tests/phase1_characterization.test.js
 * Characterization test suite (Guardrail G6) locking existing working functionality.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { startDb, stopDb } from './helpers/setup.js';
import User from '../src/models/User.model.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

describe('Phase 1 Characterization & Baseline Locking', () => {
  let attendeeUser;
  let organizerUser;
  let collegeDoc;
  let publicEvent;
  let orgEvent;
  let attendeeToken;
  let organizerToken;

  beforeAll(async () => {
    await startDb();

    collegeDoc = await College.create({
      name: 'Apex Institute',
      slug: 'apex-inst',
      emailDomains: ['apex.org'],
      status: 'active',
    });

    const hashedPw = await bcrypt.hash('Password123!', 10);

    attendeeUser = await User.create({
      name: 'Test Attendee',
      email: 'student@apex.org',
      password: hashedPw,
      role: 'attendee',
      college: collegeDoc._id,
      emailVerifiedAt: new Date(),
      isActive: true,
    });

    organizerUser = await User.create({
      name: 'Test Organizer',
      email: 'lead@apex.org',
      password: hashedPw,
      role: 'organizer',
      college: collegeDoc._id,
      organizerStatus: 'approved',
      emailVerifiedAt: new Date(),
      isActive: true,
    });

    publicEvent = await Event.create({
      name: 'Public Tech Expo',
      slug: 'public-expo',
      organizer: organizerUser._id,
      college: collegeDoc._id,
      status: 'published',
      visibility: 'public',
      eventType: 'exhibition',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Main Hall' },
    });

    orgEvent = await Event.create({
      name: 'Internal Hackathon',
      slug: 'internal-hack',
      organizer: organizerUser._id,
      college: collegeDoc._id,
      status: 'published',
      visibility: 'college',
      eventType: 'hackathon',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Lab 1' },
    });

    attendeeToken = jwt.sign(
      { id: attendeeUser._id, role: attendeeUser.role, aud: 'attendee', tokenVersion: 0 },
      process.env.JWT_SECRET
    );

    organizerToken = jwt.sign(
      { id: organizerUser._id, role: organizerUser.role, aud: 'organizer', tokenVersion: 0 },
      process.env.JWT_SECRET
    );
  });

  afterAll(async () => {
    await stopDb();
  });

  it('1. GET /health and /ready endpoints return 200 with status ok/ready', async () => {
    const resHealth = await request(app).get('/health');
    expect(resHealth.status).toBe(200);
    expect(resHealth.body.status).toBe('ok');

    const resReady = await request(app).get('/ready');
    expect(resReady.status).toBe(200);
    expect(resReady.body.status).toBe('ready');
  });

  it('2. Dual-portal audience isolation rejects cross-portal token usage with 401', async () => {
    // Attendee token rejected on organizer endpoint
    const orgRes = await request(app)
      .get('/api/organizer/events')
      .set('Authorization', `Bearer ${attendeeToken}`);
    expect(orgRes.status).toBe(401);
    expect(orgRes.body.message).toContain('Invalid token audience');

    // Organizer token rejected on attendee endpoint
    const attRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(attRes.status).toBe(401);
    expect(attRes.body.message).toContain('Invalid token audience');
  });

  it('3. Public event is discoverable without authentication', async () => {
    const res = await request(app).get(`/api/events/${publicEvent._id}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Public Tech Expo');
  });

  it('4. Organization-only event returns 404 for unauthenticated visitors', async () => {
    const res = await request(app).get(`/api/events/${orgEvent._id}`);
    expect(res.status).toBe(404);
  });

  it('5. Organization-only event returns 200 for member of the organization', async () => {
    const res = await request(app)
      .get(`/api/events/${orgEvent._id}`)
      .set('Authorization', `Bearer ${attendeeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Internal Hackathon');
  });

  it('6. Free registration allows attendee to register without charge', async () => {
    const res = await request(app)
      .post(`/api/events/${publicEvent._id}/register`)
      .set('Authorization', `Bearer ${attendeeToken}`)
      .send({ answers: [] });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.registration.status).toBe('registered');
  });
});
