/**
 * server/tests/prompt3_events_visibility.test.js
 * Comprehensive tests for Prompt 3:
 * - College-aware visibility & isolation matrix (College A vs B vs public vs private vs drafts)
 * - Anonymous & unverified restrictions
 * - 404 on hidden event, pack, schedule, zones
 * - Private event invite resolution (verified vs unverified email)
 * - Cross-college organizer authorization barriers (edit, publish, incidents, zones)
 * - Incident permissions (attendee listing own, volunteer advancing own, invalid transitions)
 * - Registration capacity & unique constraint
 * - QR ticket requires active registration
 * - Mass assignment prevention
 * - Migration dry-run test
 */
import mongoose from 'mongoose';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, tokenFor, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import User from '../src/models/User.model.js';
import Event from '../src/models/Event.model.js';
import Zone from '../src/models/Zone.model.js';
import Registration from '../src/models/Registration.model.js';
import EventAccess from '../src/models/EventAccess.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import Incident from '../src/models/Incident.model.js';
import Volunteer from '../src/models/Volunteer.model.js';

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

describe('Prompt 3: College-Aware Visibility Matrix', () => {
  it('College A user sees A-college and public events, NOT B-college events or drafts', async () => {
    const colA = await College.create({ name: 'College A', slug: 'col-a', emailDomains: ['a.edu'] });
    const colB = await College.create({ name: 'College B', slug: 'col-b', emailDomains: ['b.edu'] });

    const orgA = await createUser({ email: 'orgA@a.edu', role: 'organizer', college: colA._id });
    const userA = await createUser({ email: 'student@a.edu', role: 'attendee', college: colA._id, emailVerifiedAt: new Date() });

    // Events
    const publicEvent = await Event.create({
      name: 'Public Open Fest',
      venue: { name: 'Main Grounds' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: orgA._id,
      college: colA._id,
    });

    const colAEvent = await Event.create({
      name: 'College A Exclusive',
      venue: { name: 'Hall A' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      organizer: orgA._id,
      college: colA._id,
    });

    const colBEvent = await Event.create({
      name: 'College B Exclusive',
      venue: { name: 'Hall B' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      organizer: orgA._id,
      college: colB._id,
    });

    const draftEvent = await Event.create({
      name: 'Unpublished Draft Event',
      venue: { name: 'Draft Room' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'draft',
      visibility: 'public',
      organizer: orgA._id,
      college: colA._id,
    });

    const res = await request(app)
      .get('/api/events')
      .set(authHeader(userA, 'attendee'));

    expect(res.status).toBe(200);
    const eventNames = res.body.data.map((e) => e.name);
    expect(eventNames).toContain('Public Open Fest');
    expect(eventNames).toContain('College A Exclusive');
    expect(eventNames).not.toContain('College B Exclusive');
    expect(eventNames).not.toContain('Unpublished Draft Event');
  });

  it('unaffiliated and anonymous users see public events only', async () => {
    const colA = await College.create({ name: 'College A', slug: 'col-a', emailDomains: ['a.edu'] });
    const org = await createUser({ email: 'org@a.edu', role: 'organizer', college: colA._id });

    await Event.create({
      name: 'Public Event',
      venue: { name: 'Field' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    await Event.create({
      name: 'College Restricted Event',
      venue: { name: 'Auditorium' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      college: colA._id,
      organizer: org._id,
    });

    // Anonymous request
    const resAnon = await request(app).get('/api/events');
    expect(resAnon.status).toBe(200);
    const anonNames = resAnon.body.data.map((e) => e.name);
    expect(anonNames).toContain('Public Event');
    expect(anonNames).not.toContain('College Restricted Event');

    // Unaffiliated verified user (e.g. personal gmail)
    const personalUser = await createUser({
      email: 'user@gmail.com',
      college: null,
      emailVerifiedAt: new Date(),
    });

    const resPersonal = await request(app)
      .get('/api/events')
      .set(authHeader(personalUser, 'attendee'));
    const personalNames = resPersonal.body.data.map((e) => e.name);
    expect(personalNames).toContain('Public Event');
    expect(personalNames).not.toContain('College Restricted Event');
  });

  it('unverified user sees public events only and cannot register (403)', async () => {
    const col = await College.create({ name: 'Tech College', slug: 'tech', emailDomains: ['tech.edu'] });
    const org = await createUser({ email: 'org@tech.edu', role: 'organizer', college: col._id });
    const unverified = await createUser({
      email: 'student@tech.edu',
      college: null,
      emailVerifiedAt: null,
    });

    const pubEvent = await Event.create({
      name: 'Open Coding Meetup',
      venue: { name: 'Lab 1' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    // Attempt registration
    const resReg = await request(app)
      .post(`/api/events/${pubEvent._id}/register`)
      .set(authHeader(unverified, 'attendee'));

    expect(resReg.status).toBe(403);
    expect(resReg.body.message).toMatch(/verification required/i);
  });

  it('direct GET of a hidden event, its pack, schedule, and zones returns 404', async () => {
    const col = await College.create({ name: 'Secret College', slug: 'sec', emailDomains: ['sec.edu'] });
    const org = await createUser({ email: 'org@sec.edu', role: 'organizer', college: col._id });

    const hiddenEvent = await Event.create({
      name: 'Secret College Only',
      venue: { name: 'Vault' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      college: col._id,
      organizer: org._id,
      schedule: [{ title: 'Secret Keynote', startTime: new Date(), endTime: new Date(Date.now() + 3600000) }],
    });

    await Zone.create({ event: hiddenEvent._id, name: 'Vault Zone' });

    // Anonymous visitor
    const resEvent = await request(app).get(`/api/events/${hiddenEvent._id}`);
    expect(resEvent.status).toBe(404);

    const resPack = await request(app).get(`/api/events/${hiddenEvent._id}/pack`);
    expect(resPack.status).toBe(404);

    const resSched = await request(app).get(`/api/events/${hiddenEvent._id}/schedule`);
    expect(resSched.status).toBe(404);

    const resZones = await request(app).get(`/api/zones?eventId=${hiddenEvent._id}`);
    expect(resZones.status).toBe(404);
  });

  it('private event is visible only to staff and invitees; invited email works only after verification', async () => {
    const col = await College.create({ name: 'Elite Academy', slug: 'elite', emailDomains: ['elite.edu'] });
    const org = await createUser({ email: 'org@elite.edu', role: 'organizer', college: col._id });

    const privEvent = await Event.create({
      name: 'Private Board Meeting',
      venue: { name: 'Room 101' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'private',
      college: col._id,
      organizer: org._id,
    });

    // Uninvited attendee
    const uninvited = await createUser({ email: 'uninvited@elite.edu', college: col._id, emailVerifiedAt: new Date() });
    const resUninvited = await request(app).get(`/api/events/${privEvent._id}`).set(authHeader(uninvited, 'attendee'));
    expect(resUninvited.status).toBe(404);

    // Invite by email
    const inviteeEmail = 'guest@external.com';
    await EventAccess.create({
      event: privEvent._id,
      email: inviteeEmail,
      invitedBy: org._id,
    });

    // User exists with that email but is UNVERIFIED
    const unverifiedInvitee = await createUser({ email: inviteeEmail, emailVerifiedAt: null });
    const resUnverified = await request(app).get(`/api/events/${privEvent._id}`).set(authHeader(unverifiedInvitee, 'attendee'));
    expect(resUnverified.status).toBe(404);

    // Now verify the email
    unverifiedInvitee.emailVerifiedAt = new Date();
    await unverifiedInvitee.save();

    const resVerified = await request(app).get(`/api/events/${privEvent._id}`).set(authHeader(unverifiedInvitee, 'attendee'));
    expect(resVerified.status).toBe(200);
    expect(resVerified.body.data.name).toBe('Private Board Meeting');
  });
});

describe('Prompt 3: Cross-College Authorization & Ownership', () => {
  it('organizer of College A cannot edit, publish, read incidents of, or modify zones of College B event', async () => {
    const colA = await College.create({ name: 'College A', slug: 'col-a', emailDomains: ['a.edu'] });
    const colB = await College.create({ name: 'College B', slug: 'col-b', emailDomains: ['b.edu'] });

    const orgA = await createUser({ email: 'orgA@a.edu', role: 'organizer', college: colA._id });
    const orgB = await createUser({ email: 'orgB@b.edu', role: 'organizer', college: colB._id });

    const eventB = await Event.create({
      name: 'Beacon Fest B',
      venue: { name: 'Ground B' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'draft',
      visibility: 'college',
      college: colB._id,
      organizer: orgB._id,
      createdBy: orgB._id,
    });

    await EventStaff.create({ event: eventB._id, user: orgB._id, role: 'owner', createdBy: orgB._id });
    const zoneB = await Zone.create({ event: eventB._id, name: 'Zone B Main' });

    // Org A attempts PUT /api/organizer/events/:id
    const resEdit = await request(app)
      .put(`/api/organizer/events/${eventB._id}`)
      .set(authHeader(orgA, 'organizer'))
      .send({ name: 'Hacked Name' });
    expect(resEdit.status).toBe(403);

    // Org A attempts publish
    const resPublish = await request(app)
      .post(`/api/organizer/events/${eventB._id}/publish`)
      .set(authHeader(orgA, 'organizer'));
    expect(resPublish.status).toBe(403);

    // Org A attempts to view incidents
    const resInc = await request(app)
      .get(`/api/incidents?eventId=${eventB._id}`)
      .set(authHeader(orgA, 'organizer'));
    // Draft event is not visible to non-staff orgA -> 404
    expect(resInc.status).toBe(404);

    // Org A attempts to modify zone
    const resZone = await request(app)
      .put(`/api/zones/${zoneB._id}`)
      .set(authHeader(orgA, 'organizer'))
      .send({ name: 'Renamed Zone' });
    expect(resZone.status).toBe(403);
  });
});

describe('Prompt 3: Incident Lifecycle & Volunteer Workflow', () => {
  it('attendee cannot list others incidents; only their own reported incidents', async () => {
    const col = await College.create({ name: 'Campus', slug: 'campus', emailDomains: ['campus.edu'] });
    const org = await createUser({ email: 'org@campus.edu', role: 'organizer', college: col._id });
    const att1 = await createUser({ email: 'att1@campus.edu', role: 'attendee', college: col._id, emailVerifiedAt: new Date() });
    const att2 = await createUser({ email: 'att2@campus.edu', role: 'attendee', college: col._id, emailVerifiedAt: new Date() });

    const event = await Event.create({
      name: 'Public Open Hack',
      venue: { name: 'Hall' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'live',
      visibility: 'public',
      organizer: org._id,
    });

    await Registration.create({ event: event._id, user: att1._id });
    await Registration.create({ event: event._id, user: att2._id });

    // Create incidents
    await Incident.create({ event: event._id, title: 'Att1 Broken Chair', reportedBy: att1._id, status: 'reported' });
    await Incident.create({ event: event._id, title: 'Att2 Power Loss', reportedBy: att2._id, status: 'reported' });

    // Att1 lists incidents
    const resAtt1 = await request(app)
      .get(`/api/incidents?eventId=${event._id}`)
      .set(authHeader(att1, 'attendee'));

    expect(resAtt1.status).toBe(200);
    const titles = resAtt1.body.data.map((i) => i.title);
    expect(titles).toContain('Att1 Broken Chair');
    expect(titles).not.toContain('Att2 Power Loss');
  });

  it('volunteer can advance only their own assigned incident; non-volunteer cannot be assigned', async () => {
    const col = await College.create({ name: 'Campus', slug: 'campus', emailDomains: ['campus.edu'] });
    const org = await createUser({ email: 'org@campus.edu', role: 'organizer', college: col._id });
    const volunteerUser = await createUser({ email: 'vol@campus.edu', role: 'attendee', college: col._id, emailVerifiedAt: new Date() });
    const normalUser = await createUser({ email: 'normal@campus.edu', role: 'attendee', college: col._id, emailVerifiedAt: new Date() });

    const event = await Event.create({
      name: 'Live Festival',
      venue: { name: 'Main' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'live',
      visibility: 'public',
      organizer: org._id,
    });

    await EventStaff.create({ event: event._id, user: org._id, role: 'owner', createdBy: org._id });
    await EventStaff.create({ event: event._id, user: volunteerUser._id, role: 'volunteer', createdBy: org._id });

    const incident = await Incident.create({
      event: event._id,
      title: 'Water Leak',
      reportedBy: normalUser._id,
      status: 'reported',
    });

    // 1. Attempt to assign non-volunteer
    const resAssignInvalid = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(org, 'organizer'))
      .send({ volunteerId: normalUser._id });
    expect(resAssignInvalid.status).toBe(400);

    // 2. Assign valid volunteer
    const resAssignValid = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(org, 'organizer'))
      .send({ volunteerId: volunteerUser._id });
    expect(resAssignValid.status).toBe(200);
    expect(resAssignValid.body.data.status).toBe('assigned');

    // 3. Normal user attempts to advance incident -> 403
    const resNormalAdvance = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(normalUser, 'attendee'))
      .send({ status: 'accepted' });
    expect(resNormalAdvance.status).toBe(403);

    // 4. Assigned volunteer advances to accepted
    const resVolAdvance = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser, 'attendee'))
      .send({ status: 'accepted' });
    expect(resVolAdvance.status).toBe(200);
    expect(resVolAdvance.body.data.status).toBe('accepted');
  });

  it('assign cannot move a resolved incident', async () => {
    const col = await College.create({ name: 'Campus', slug: 'campus', emailDomains: ['campus.edu'] });
    const org = await createUser({ email: 'org@campus.edu', role: 'organizer', college: col._id });
    const vol = await createUser({ email: 'vol@campus.edu', role: 'attendee', college: col._id });

    const event = await Event.create({
      name: 'Resolved Event',
      venue: { name: 'Hall' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'live',
      visibility: 'public',
      organizer: org._id,
    });

    await EventStaff.create({ event: event._id, user: org._id, role: 'owner', createdBy: org._id });
    await EventStaff.create({ event: event._id, user: vol._id, role: 'volunteer', createdBy: org._id });

    const incident = await Incident.create({
      event: event._id,
      title: 'Old Leak',
      reportedBy: org._id,
      status: 'resolved',
      resolvedAt: new Date(),
    });

    const resAssign = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(org, 'organizer'))
      .send({ volunteerId: vol._id });

    expect([400, 409]).toContain(resAssign.status);
    expect(resAssign.body.message).toMatch(/cannot transition/i);
  });
});

describe('Prompt 3: Registration, Capacity & QR Ticket Verification', () => {
  it('registration respects capacity and enforces unique index per user', async () => {
    const col = await College.create({ name: 'Campus', slug: 'campus', emailDomains: ['campus.edu'] });
    const org = await createUser({ email: 'org@campus.edu', role: 'organizer', college: col._id });
    const user1 = await createUser({ email: 'user1@campus.edu', college: col._id, emailVerifiedAt: new Date() });
    const user2 = await createUser({ email: 'user2@campus.edu', college: col._id, emailVerifiedAt: new Date() });

    const event = await Event.create({
      name: 'Limited Cap Workshop',
      venue: { name: 'Lab 10' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
      registration: { mode: 'internal', maxAttendees: 1 },
    });

    // User 1 registers successfully
    const res1 = await request(app)
      .post(`/api/events/${event._id}/register`)
      .set(authHeader(user1, 'attendee'));
    expect(res1.status).toBe(201);
    expect(res1.body.registration.ticketId).toBeTruthy();

    // User 1 duplicate registration
    const resDup = await request(app)
      .post(`/api/events/${event._id}/register`)
      .set(authHeader(user1, 'attendee'));
    expect(resDup.status).toBe(400);
    expect(resDup.body.message).toMatch(/already registered/i);

    // User 2 registration fails due to capacity
    const res2 = await request(app)
      .post(`/api/events/${event._id}/register`)
      .set(authHeader(user2, 'attendee'));
    expect(res2.status).toBe(400);
    expect(res2.body.message).toMatch(/full/i);
  });

  it('QR ticket is denied without active registration', async () => {
    const col = await College.create({ name: 'Campus', slug: 'campus', emailDomains: ['campus.edu'] });
    const org = await createUser({ email: 'org@campus.edu', role: 'organizer', college: col._id });
    const user = await createUser({ email: 'guest@campus.edu', college: col._id, emailVerifiedAt: new Date() });

    const event = await Event.create({
      name: 'Ticketed Summit',
      venue: { name: 'Main Hall' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    // Attempt ticket generation before registering -> 400
    const resNoReg = await request(app)
      .post('/api/qr/ticket')
      .set(authHeader(user, 'attendee'))
      .send({ eventId: event._id });
    expect(resNoReg.status).toBe(400);
    expect(resNoReg.body.message).toMatch(/registered/i);

    // Register user
    await Registration.create({ event: event._id, user: user._id, status: 'registered' });

    // Now ticket QR succeeds
    const resWithReg = await request(app)
      .post('/api/qr/ticket')
      .set(authHeader(user, 'attendee'))
      .send({ eventId: event._id });
    expect(resWithReg.status).toBe(200);
    expect(resWithReg.body.data.qr).toBeTruthy();
  });
});

describe('Prompt 3: Mass Assignment & Validation Protection', () => {
  it('mass-assignment attempts (organizer, college, registrations, status, packVersion) are stripped', async () => {
    const colA = await College.create({ name: 'College A', slug: 'col-a', emailDomains: ['a.edu'] });
    const colB = await College.create({ name: 'College B', slug: 'col-b', emailDomains: ['b.edu'] });

    const org = await createUser({ email: 'org@a.edu', role: 'organizer', college: colA._id });
    const victimUser = await createUser({ email: 'victim@a.edu' });

    const res = await request(app)
      .post('/api/organizer/events')
      .set(authHeader(org, 'organizer'))
      .send({
        name: 'Target Event',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 86400000).toISOString(),
        venue: 'Main Grounds',
        organizer: victimUser._id.toString(), // mass assignment
        college: colB._id.toString(), // mass assignment (non-admin)
        status: 'live', // mass assignment
        packVersion: 999, // mass assignment
        registrations: [victimUser._id.toString()], // mass assignment
      });

    expect(res.status).toBe(201);
    expect(res.body.data.organizer.toString()).toBe(org._id.toString());
    expect(res.body.data.college._id.toString()).toBe(colA._id.toString());
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.packVersion).toBe(1);
  });
});

describe('Prompt 3: Migration Dry-Run', () => {
  it('migration dry-run changes nothing without --apply', async () => {
    const col = await College.create({ name: 'Migrate Col', slug: 'mig-col', emailDomains: ['m.edu'] });
    const user = await createUser({ email: 'mig@m.edu' });

    const legacyEvent = await Event.create({
      name: 'Legacy Event',
      venue: { name: 'Auditorium' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      organizer: user._id,
      isPublic: false,
      college: col._id,
      registrations: [user._id],
    });

    const { execSync } = await import('child_process');
    const path = (await import('path')).default;
    const { fileURLToPath } = await import('url');
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const scriptPath = path.resolve(__dirname, '../scripts/migrate-visibility.js');
    const connUri = mongoose.connection.client.s.url || process.env.MONGODB_URI;
    execSync(`node "${scriptPath}"`, {
      env: { ...process.env, MONGODB_URI: connUri },
    });

    // Check database state remains untouched
    const freshEvent = await Event.findById(legacyEvent._id);
    expect(freshEvent.visibility).toBe('public');
    const regCount = await Registration.countDocuments({ event: legacyEvent._id });
    expect(regCount).toBe(0);
  });
});
