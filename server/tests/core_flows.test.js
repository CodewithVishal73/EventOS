import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, tokenFor } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import EmailVerification from '../src/models/EmailVerification.model.js';
import jwt from 'jsonwebtoken';

let app;

describe('Core Flows: Organizer Accounts & Enhanced Registration Suite', () => {
  let college;
  let organizerUser;
  let attendeeUser;
  let testEvent;

  let prevSignupMode;

  beforeAll(async () => {
    prevSignupMode = process.env.ORGANIZER_SIGNUP_MODE;
    process.env.ORGANIZER_SIGNUP_MODE = 'open';
    await startDb();
    const mod = await import('../src/app.js');
    app = mod.app;
  });

  afterAll(async () => {
    if (prevSignupMode === undefined) {
      delete process.env.ORGANIZER_SIGNUP_MODE;
    } else {
      process.env.ORGANIZER_SIGNUP_MODE = prevSignupMode;
    }
    await stopDb();
  });

  beforeEach(async () => {
    await clearDb();

    college = await College.create({
      name: 'Apex University',
      slug: 'apex',
      emailDomains: ['apex.example'],
      allowSubdomains: true,
      status: 'active',
      isVerified: true,
    });

    organizerUser = await createUser({
      name: 'Lead Organizer',
      email: 'organizer@apex.example',
      password: 'password123',
      role: 'organizer',
      organizerStatus: 'approved',
      college: college._id,
      emailVerifiedAt: new Date(),
    });

    attendeeUser = await createUser({
      name: 'Student Attendee',
      email: 'student@apex.example',
      password: 'password123',
      role: 'attendee',
      college: college._id,
      emailVerifiedAt: new Date(),
    });

    testEvent = await Event.create({
      name: 'Core Test Summit 2026',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 2 * 86400000),
      venue: { name: 'Main Campus Hall', address: '123 Test Rd' },
      college: college._id,
      organizer: organizerUser._id,
      visibility: 'public',
      status: 'published',
      maxAttendees: 2,
      registration: {
        mode: 'internal',
        maxAttendees: 2,
        waitlistEnabled: true,
        maxWaitlist: 5,
        approvalRequired: false,
        questions: [
          {
            id: 'q_tshirt',
            label: 'T-Shirt Size',
            type: 'select',
            required: true,
            options: ['S', 'M', 'L', 'XL'],
          },
          {
            id: 'q_note',
            label: 'Special Notes',
            type: 'text',
            required: false,
            maxLength: 100,
          },
        ],
      },
    });
  });

  describe('1. Dual-Portal Authentication', () => {
    it('strictly rejects organizer accounts from attendee portal with 403', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'organizer@apex.example', password: 'password123' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/registered as an organizer/i);
    });

    it('strictly rejects attendee accounts from organizer portal with 403', async () => {
      const res = await request(app)
        .post('/api/organizer/auth/login')
        .send({ email: 'student@apex.example', password: 'password123' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/registered as an attendee/i);
    });

    it('successfully signs in seeded organizer into organizer command center', async () => {
      const res = await request(app)
        .post('/api/organizer/auth/login')
        .send({ email: 'organizer@apex.example', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const decoded = jwt.decode(res.body.token);
      expect(decoded.aud).toBe('organizer');
    });
  });

  describe('2. Organizer Self-Registration & College Derivation', () => {
    it('auto-affiliates organizer to existing college based on email domain', async () => {
      const res = await request(app)
        .post('/api/organizer/auth/register')
        .send({
          name: 'Professor Smith',
          email: 'smith@apex.example',
          password: 'password123',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.college).toBe(college._id.toString());
      expect(res.body.user.role).toBe('organizer');
    });

    it('creates independent organizer (college: null) when using personal free-mail', async () => {
      const res = await request(app)
        .post('/api/organizer/auth/register')
        .send({
          name: 'Community Lead',
          email: 'commlead@gmail.com',
          password: 'password123',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.college).toBeNull();
      expect(res.body.user.role).toBe('organizer');
    });

    it('auto-creates unverified institution when unknown institutional domain is used', async () => {
      const res = await request(app)
        .post('/api/organizer/auth/register')
        .send({
          name: 'MIT Host',
          email: 'organizer@mit.example',
          password: 'password123',
          collegeName: 'MIT Example Institute',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      const createdCollege = await College.findOne({ emailDomains: 'mit.example' });
      expect(createdCollege).toBeDefined();
      expect(createdCollege.isVerified).toBe(false);
      expect(createdCollege.status).toBe('pending');
    });
  });

  describe('3. In-App Attendee Upgrade & Password Reset', () => {
    it('allows verified attendee to upgrade to organizer via /api/auth/become-organizer', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'student@apex.example', password: 'password123' });

      const token = loginRes.body.token;

      const upgradeRes = await request(app)
        .post('/api/auth/become-organizer')
        .set('Authorization', `Bearer ${token}`);

      expect(upgradeRes.status).toBe(200);
      expect(upgradeRes.body.success).toBe(true);
      expect(upgradeRes.body.user.role).toBe('organizer');

      // Now organizer login works for this user
      const orgLoginRes = await request(app)
        .post('/api/organizer/auth/login')
        .send({ email: 'student@apex.example', password: 'password123' });
      expect(orgLoginRes.status).toBe(200);
    });

    it('auto-approves organizers by default when ORGANIZER_SIGNUP_MODE is unset, and requires approval when set to approval', async () => {
      const saved = process.env.ORGANIZER_SIGNUP_MODE;
      delete process.env.ORGANIZER_SIGNUP_MODE;
      try {
        const autoRes = await request(app)
          .post('/api/organizer/auth/register')
          .send({
            name: 'Auto Lead',
            email: 'autolead@gmail.com',
            password: 'password123',
          });
        expect(autoRes.status).toBe(201);
        expect(autoRes.body.pendingApproval).toBeUndefined();
        expect(autoRes.body.token).toBeDefined();

        process.env.ORGANIZER_SIGNUP_MODE = 'approval';
        const regRes = await request(app)
          .post('/api/organizer/auth/register')
          .send({
            name: 'Pending Lead',
            email: 'pendinglead@gmail.com',
            password: 'password123',
          });
        expect(regRes.status).toBe(201);
        expect(regRes.body.pendingApproval).toBe(true);
        expect(regRes.body.token).toBeUndefined();

        const loginBefore = await request(app)
          .post('/api/organizer/auth/login')
          .send({ email: 'pendinglead@gmail.com', password: 'password123' });
        expect(loginBefore.status).toBe(403);
      } finally {
        process.env.ORGANIZER_SIGNUP_MODE = saved;
      }
    });

    it('executes password reset flow cleanly without leaking account existence', async () => {
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'student@apex.example' });

      expect(forgotRes.status).toBe(200);
      expect(forgotRes.body.message).toContain('password reset instructions');

      // Reset password with a temporary raw token
      const rawToken = 'test-reset-raw-token-12345';
      const crypto = await import('crypto');
      const hash = crypto.createHash('sha256').update(rawToken).digest('hex');
      await EmailVerification.create({
        purpose: 'password_reset',
        user: attendeeUser._id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + 3600000),
      });

      const resetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: rawToken, password: 'newPassword123' });

      expect(resetRes.status).toBe(200);
      expect(resetRes.body.success).toBe(true);

      // Verify sign in with new password
      const newLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'student@apex.example', password: 'newPassword123' });
      expect(newLogin.status).toBe(200);
    });
  });

  describe('4. Custom Registration Questions, Capacity & Waitlist Auto-Promotion', () => {
    it('enforces required custom questions validation', async () => {
      const token = tokenFor(attendeeUser, 'attendee');

      // Missing required q_tshirt
      const failRes = await request(app)
        .post(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token}`)
        .send({ answers: [{ questionId: 'q_note', answer: 'Hello' }] });

      expect(failRes.status).toBe(400);
      expect(failRes.body.message).toContain('Missing required field');
    });

    it('registers attendee and records custom answers', async () => {
      const token = tokenFor(attendeeUser, 'attendee');

      const regRes = await request(app)
        .post(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          answers: [
            { questionId: 'q_tshirt', answer: 'M' },
            { questionId: 'q_note', answer: 'Vegetarian preference' },
          ],
        });

      expect(regRes.status).toBe(201);
      expect(regRes.body.registration.status).toBe('registered');
      expect(regRes.body.registration.answers).toHaveLength(2);
    });

    it('places 3rd attendee on waitlist and auto-promotes on cancellation', async () => {
      const user2 = await createUser({
        name: 'User Two',
        email: 'user2@apex.example',
        password: 'password123',
        college: college._id,
        emailVerifiedAt: new Date(),
      });

      const user3 = await createUser({
        name: 'User Three',
        email: 'user3@apex.example',
        password: 'password123',
        college: college._id,
        emailVerifiedAt: new Date(),
      });

      const token1 = tokenFor(attendeeUser, 'attendee');
      const token2 = tokenFor(user2, 'attendee');
      const token3 = tokenFor(user3, 'attendee');

      // User 1 registers (spot 1/2)
      const res1 = await request(app)
        .post(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token1}`)
        .send({ answers: [{ questionId: 'q_tshirt', answer: 'L' }] });
      expect(res1.status).toBe(201);
      expect(res1.body.registration.status).toBe('registered');

      // User 2 registers (spot 2/2 - full!)
      const res2 = await request(app)
        .post(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token2}`)
        .send({ answers: [{ questionId: 'q_tshirt', answer: 'M' }] });
      expect(res2.status).toBe(201);
      expect(res2.body.registration.status).toBe('registered');

      // User 3 registers -> should be waitlisted!
      const waitlistRes = await request(app)
        .post(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token3}`)
        .send({ answers: [{ questionId: 'q_tshirt', answer: 'S' }] });

      expect(waitlistRes.status).toBe(201);
      expect(waitlistRes.body.registration.status).toBe('waitlisted');

      // Now User 1 cancels registration
      const cancelRes = await request(app)
        .delete(`/api/events/${testEvent._id}/register`)
        .set('Authorization', `Bearer ${token1}`);

      expect(cancelRes.status).toBe(200);

      // Verify User 3 was automatically promoted to 'registered'!
      const user3Reg = await Registration.findOne({ event: testEvent._id, user: user3._id });
      expect(user3Reg.status).toBe('registered');
    });

    it('sanitizes CSV formula injection characters in export', async () => {
      const evilUser = await createUser({
        name: '=SUM(1,2)',
        email: 'evil@apex.example',
        password: 'password123',
        college: college._id,
        emailVerifiedAt: new Date(),
      });

      await Registration.create({
        event: testEvent._id,
        user: evilUser._id,
        status: 'registered',
        ticketId: '@EVIL-TICKET',
        answers: [{ questionId: 'q_tshirt', answer: '+ATTACK' }],
      });

      const orgToken = tokenFor(organizerUser, 'organizer');

      const csvRes = await request(app)
        .get(`/api/organizer/events/${testEvent._id}/registrations/export`)
        .set('Authorization', `Bearer ${orgToken}`);

      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['content-type']).toContain('text/csv');
      expect(csvRes.text).toContain(`"'=SUM(1,2)"`);
      expect(csvRes.text).toContain(`"'@EVIL-TICKET"`);
      expect(csvRes.text).toContain(`"'+ATTACK"`);
    });
  });
});
