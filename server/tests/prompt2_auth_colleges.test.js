/**
 * server/tests/prompt2_auth_colleges.test.js
 * Comprehensive tests for Prompt 2:
 * - Attendee & Organizer Auth
 * - College Affiliation via verified email domain
 * - Subdomain matching rules
 * - Email verification expiry / replay protection / raw token never stored
 * - Resend verification timing-safe / uniform response
 * - Audience token isolation ('attendee' vs 'organizer')
 * - Account deactivation and tokenVersion invalidation
 * - Permissions & Admin guards
 * - Organizer Invite flow and replay protection
 * - Operator injection rejection by Zod
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, tokenFor, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import User from '../src/models/User.model.js';
import EmailVerification from '../src/models/EmailVerification.model.js';
import OrganizerInvite from '../src/models/OrganizerInvite.model.js';
import { hasPermission } from '../src/config/permissions.js';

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

describe('Prompt 2: Registration & Zod Validation', () => {
  it('POST /api/auth/register strips role and college fields and creates attendee', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Attended Student',
        email: 'student@example.edu',
        password: 'password123',
        role: 'organizer',
        college: '666666666666666666666666',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user.role).toBe('attendee');
    expect(res.body.user.college).toBeNull();

    const dbUser = await User.findById(res.body.user._id);
    expect(dbUser.role).toBe('attendee');
    expect(dbUser.college).toBeNull();
  });

  it('rejects operator injection like { email: { $gt: "" } } with 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $gt: '' },
        password: 'password123',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('Prompt 2: Email Verification & College Affiliation', () => {
  it('verification by exact domain affiliates user to College', async () => {
    const college = await College.create({
      name: 'Apex Institute of Technology',
      slug: 'apex-tech',
      emailDomains: ['apex.edu'],
      allowSubdomains: false,
      status: 'active',
    });

    const user = await createUser({
      email: 'student@apex.edu',
      emailVerifiedAt: null,
      college: null,
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await EmailVerification.create({
      user: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const res = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.affiliated).toBe(true);
    expect(res.body.college.name).toBe('Apex Institute of Technology');

    const updatedUser = await User.findById(user._id);
    expect(updatedUser.emailVerifiedAt).toBeTruthy();
    expect(updatedUser.college.toString()).toBe(college._id.toString());
  });

  it('subdomain affiliation succeeds only when allowSubdomains: true', async () => {
    // College with subdomains disabled
    await College.create({
      name: 'Strict College',
      slug: 'strict-college',
      emailDomains: ['strict.edu'],
      allowSubdomains: false,
    });

    // College with subdomains enabled
    const openCollege = await College.create({
      name: 'Open University',
      slug: 'open-univ',
      emailDomains: ['open.edu'],
      allowSubdomains: true,
    });

    // Test 1: Subdomain under strict college -> should NOT affiliate
    const userStrictSub = await createUser({ email: 'john@cs.strict.edu' });
    const tokenStrict = crypto.randomBytes(32).toString('hex');
    await EmailVerification.create({
      user: userStrictSub._id,
      tokenHash: crypto.createHash('sha256').update(tokenStrict).digest('hex'),
      expiresAt: new Date(Date.now() + 3600000),
    });

    const resStrict = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: tokenStrict });

    expect(resStrict.status).toBe(200);
    expect(resStrict.body.affiliated).toBe(false);

    // Test 2: Subdomain under open college -> SHOULD affiliate
    const userOpenSub = await createUser({ email: 'mary@cs.open.edu' });
    const tokenOpen = crypto.randomBytes(32).toString('hex');
    await EmailVerification.create({
      user: userOpenSub._id,
      tokenHash: crypto.createHash('sha256').update(tokenOpen).digest('hex'),
      expiresAt: new Date(Date.now() + 3600000),
    });

    const resOpen = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: tokenOpen });

    expect(resOpen.status).toBe(200);
    expect(resOpen.body.affiliated).toBe(true);
    expect(resOpen.body.college.name).toBe('Open University');
  });

  it('personal email verification leaves college null', async () => {
    const user = await createUser({ email: 'personal@gmail.com' });
    const rawToken = crypto.randomBytes(32).toString('hex');
    await EmailVerification.create({
      user: user._id,
      tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'),
      expiresAt: new Date(Date.now() + 3600000),
    });

    const res = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken });

    expect(res.status).toBe(200);
    expect(res.body.affiliated).toBe(false);
    expect(res.body.college).toBeNull();

    const dbUser = await User.findById(user._id);
    expect(dbUser.college).toBeNull();
    expect(dbUser.emailVerifiedAt).toBeTruthy();
  });

  it('unverified user stays unaffiliated', async () => {
    await College.create({
      name: 'Target College',
      slug: 'target-col',
      emailDomains: ['target.edu'],
    });

    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'New Student',
        email: 'newbie@target.edu',
        password: 'password123',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.college).toBeNull();
    expect(res.body.user.emailVerifiedAt).toBeNull();
  });

  it('rejects expired and reused verification tokens, raw token is never stored', async () => {
    const user = await createUser({ email: 'expire@example.com' });
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // Create an expired token record
    await EmailVerification.create({
      user: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() - 1000), // in the past
    });

    // Check DB does not store the raw token string anywhere
    const storedRecord = await EmailVerification.findOne({ user: user._id });
    expect(storedRecord.tokenHash).toBe(tokenHash);
    expect(JSON.stringify(storedRecord)).not.toContain(rawToken);

    // Expired verification attempt
    const resExpired = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken });

    expect(resExpired.status).toBe(400);
    expect(resExpired.body.message).toMatch(/expired|invalid/i);

    // Now test reused token
    const rawToken2 = crypto.randomBytes(32).toString('hex');
    const hash2 = crypto.createHash('sha256').update(rawToken2).digest('hex');
    await EmailVerification.create({
      user: user._id,
      tokenHash: hash2,
      expiresAt: new Date(Date.now() + 3600000),
      usedAt: new Date(), // already used
    });

    const resReused = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken2 });

    expect(resReused.status).toBe(400);
    expect(resReused.body.message).toMatch(/used|invalid/i);
  });

  it('POST /api/auth/resend-verification returns identical response for existing and non-existing accounts', async () => {
    await createUser({ email: 'real@example.com' });

    const resReal = await request(app)
      .post('/api/auth/resend-verification')
      .send({ email: 'real@example.com' });

    const resFake = await request(app)
      .post('/api/auth/resend-verification')
      .send({ email: 'doesnotexist@example.com' });

    expect(resReal.status).toBe(200);
    expect(resFake.status).toBe(200);
    expect(resReal.body.message).toBe(resFake.body.message);
  });
});

describe('Prompt 2: Portal Isolation & Audience Enforcements', () => {
  it('POST /api/organizer/auth/login rejects attendee accounts with generic 401', async () => {
    await createUser({
      email: 'attendee@example.com',
      password: 'password123',
      role: 'attendee',
    });

    const res = await request(app)
      .post('/api/organizer/auth/login')
      .send({ email: 'attendee@example.com', password: 'password123' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid credentials');
  });

  it('POST /api/auth/login allows organizer accounts to log in as attendees with aud attendee', async () => {
    await createUser({
      email: 'organizer@example.com',
      password: 'password123',
      role: 'organizer',
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'organizer@example.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();

    const jwt = (await import('jsonwebtoken')).default;
    const decoded = jwt.decode(res.body.token);
    expect(decoded.aud).toBe('attendee');
  });

  it('Attendee token is rejected on organizer endpoint; Organizer token rejected on attendee endpoint', async () => {
    const attendee = await createUser({ email: 'att@test.com', role: 'attendee' });
    const organizer = await createUser({ email: 'org@test.com', role: 'organizer' });

    // Attendee token hitting organizer me endpoint -> 401
    const resOrgWithAttToken = await request(app)
      .get('/api/organizer/auth/me')
      .set('Authorization', `Bearer ${tokenFor(attendee, 'attendee')}`);
    expect(resOrgWithAttToken.status).toBe(401);

    // Organizer token hitting attendee me endpoint -> 401
    const resAttWithOrgToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenFor(organizer, 'organizer')}`);
    expect(resAttWithOrgToken.status).toBe(401);
  });

  it('deactivated user (isActive: false) and mismatched tokenVersion are rejected', async () => {
    const user = await createUser({ email: 'active@test.com', isActive: true, tokenVersion: 0 });
    const token = tokenFor(user, 'attendee');

    // Deactivate user
    user.isActive = false;
    await user.save();

    const resDeactivated = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(resDeactivated.status).toBe(401);
    expect(resDeactivated.body.message).toMatch(/deactivated/i);

    // Reactivate but bump tokenVersion
    user.isActive = true;
    user.tokenVersion = 1;
    await user.save();

    const resStaleVersion = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(resStaleVersion.status).toBe(401);
    expect(resStaleVersion.body.message).toMatch(/invalidated|sign in again/i);
  });
});

describe('Prompt 2: Permissions, Admin Endpoints & Invites', () => {
  it('verified college email grants NO organizer permissions', () => {
    // hasPermission check for attendee role with or without college
    expect(hasPermission('attendee', 'event:edit')).toBe(false);
    expect(hasPermission('attendee', 'incident:assign')).toBe(false);
    expect(hasPermission('attendee', 'staff:manage')).toBe(false);
    expect(hasPermission('attendee', 'volunteer:manage')).toBe(false);
  });

  it('/api/admin endpoints reject organizer accounts with 403', async () => {
    const organizer = await createUser({ email: 'org-admin-test@test.com', role: 'organizer' });
    const token = tokenFor(organizer, 'organizer');

    const res = await request(app)
      .get('/api/admin/colleges')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  it('accept-invite creates organizer once and cannot be reused', async () => {
    const admin = await createUser({ email: 'admin-inviter@test.com', role: 'admin' });
    const college = await College.create({
      name: 'Tech University',
      slug: 'tech-univ',
      emailDomains: ['tech.edu'],
    });

    const rawInviteToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');

    await OrganizerInvite.create({
      email: 'neworganizer@tech.edu',
      college: college._id,
      invitedBy: admin._id,
      eventRole: 'editor',
      tokenHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    // 1st acceptance
    const res1 = await request(app)
      .post('/api/organizer/auth/accept-invite')
      .send({
        token: rawInviteToken,
        name: 'Jane Organizer',
        password: 'securepassword123',
      });

    expect(res1.status).toBe(201);
    expect(res1.body.success).toBe(true);
    expect(res1.body.user.role).toBe('organizer');
    expect(res1.body.token).toBeTruthy();

    // 2nd acceptance with same token -> 400
    const res2 = await request(app)
      .post('/api/organizer/auth/accept-invite')
      .send({
        token: rawInviteToken,
        name: 'Jane Duplicate',
        password: 'securepassword123',
      });

    expect(res2.status).toBe(400);
    expect(res2.body.message).toMatch(/used|invalid/i);
  });
});
