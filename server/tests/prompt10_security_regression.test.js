import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { app } from '../src/app.js';
import User from '../src/models/User.model.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import Registration from '../src/models/Registration.model.js';
import Incident from '../src/models/Incident.model.js';
import Zone from '../src/models/Zone.model.js';
import EventDocument from '../src/models/EventDocument.model.js';
import SubEvent from '../src/models/SubEvent.model.js';

import { generateToken } from '../src/middleware/auth.middleware.js';
import { sign, verify, getPublicKey } from '../src/services/signing.service.js';

describe('Prompt 10: Security Regression & Penetration Testing Suite', () => {
  let mongod;
  let collegeA;
  let collegeB;
  let attendeeA;
  let attendeeB;
  let organizerA;
  let organizerB;
  let tokenAttendeeA;
  let tokenAttendeeB;
  let tokenOrganizerA;
  let tokenOrganizerB;
  let eventCollegeA;
  let eventCollegeB;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();

    // Setup Colleges
    collegeA = await College.create({
      name: 'College Alpha',
      slug: 'alpha',
      emailDomains: ['alpha.edu'],
      verified: true,
    });

    collegeB = await College.create({
      name: 'College Beta',
      slug: 'beta',
      emailDomains: ['beta.edu'],
      verified: true,
    });

    // Setup Users
    attendeeA = await User.create({
      name: 'Alice Alpha',
      email: 'alice@alpha.edu',
      password: 'Password123!',
      role: 'attendee',
      college: collegeA._id,
      emailVerifiedAt: new Date(),
    });

    attendeeB = await User.create({
      name: 'Bob Beta',
      email: 'bob@beta.edu',
      password: 'Password123!',
      role: 'attendee',
      college: collegeB._id,
      emailVerifiedAt: new Date(),
    });

    organizerA = await User.create({
      name: 'Org Alpha',
      email: 'org@alpha.edu',
      password: 'Password123!',
      role: 'organizer',
      college: collegeA._id,
      emailVerifiedAt: new Date(),
    });

    organizerB = await User.create({
      name: 'Org Beta',
      email: 'org@beta.edu',
      password: 'Password123!',
      role: 'organizer',
      college: collegeB._id,
      emailVerifiedAt: new Date(),
    });

    tokenAttendeeA = generateToken(attendeeA, 'attendee');
    tokenAttendeeB = generateToken(attendeeB, 'attendee');
    tokenOrganizerA = generateToken(organizerA, 'organizer');
    tokenOrganizerB = generateToken(organizerB, 'organizer');

    // Setup Events
    eventCollegeA = await Event.create({
      name: 'Alpha Fest',
      status: 'published',
      visibility: 'college',
      college: collegeA._id,
      organizer: organizerA._id,
      venue: 'Alpha Auditorium',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
    });

    eventCollegeB = await Event.create({
      name: 'Beta Hackathon',
      status: 'published',
      visibility: 'college',
      college: collegeB._id,
      organizer: organizerB._id,
      venue: 'Beta Campus Center',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
    });

    await EventStaff.create({
      event: eventCollegeA._id,
      user: organizerA._id,
      role: 'owner',
      permissions: ['event:edit', 'content:manage', 'staff:manage', 'zone:manage', 'incident:assign'],
    });

    await EventStaff.create({
      event: eventCollegeB._id,
      user: organizerB._id,
      role: 'owner',
      permissions: ['event:edit', 'content:manage', 'staff:manage', 'zone:manage', 'incident:assign'],
    });
  });

  describe('1. Privilege Escalation via Registration & Self-Assignment', () => {
    it('strips injected role and college fields; forces attendee role and null college', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Hacker Joe',
          email: 'hacker@alpha.edu',
          password: 'Password123!',
          role: 'admin',
          college: collegeA._id.toString(),
          isEmailVerified: true,
          isActive: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('attendee');
      expect(res.body.user.college).toBeNull();

      const userInDb = await User.findById(res.body.user._id);
      expect(userInDb.role).toBe('attendee');
      expect(userInDb.college).toBeNull();
      expect(userInDb.emailVerifiedAt).toBeNull();
    });

    it('rejects attendee token on organizer endpoints', async () => {
      const res = await request(app)
        .get('/api/organizer/events')
        .set('Authorization', `Bearer ${tokenAttendeeA}`);

      expect(res.status).toBe(401);
      expect(res.body.message).toMatch(/audience/i);
    });
  });

  describe('2. Cross-College Access & Hidden Event 404 Protection', () => {
    it('returns 404 when attendee from College A attempts to view College B college-scoped event', async () => {
      const res = await request(app)
        .get(`/api/events/${eventCollegeB._id}`)
        .set('Authorization', `Bearer ${tokenAttendeeA}`);

      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/not found/i);
    });

    it('rejects organizer of College A from modifying College B event with 403', async () => {
      const res = await request(app)
        .put(`/api/organizer/events/${eventCollegeB._id}`)
        .set('Authorization', `Bearer ${tokenOrganizerA}`)
        .send({ name: 'Defaced Beta Event' });

      expect(res.status).toBe(403);
    });
  });

  describe('3. IDOR (Insecure Direct Object Reference) Protection', () => {
    it('IDOR Incident: blocks attendee A from reading or modifying attendee B incident', async () => {
      const incidentB = await Incident.create({
        event: eventCollegeB._id,
        title: 'Confidential Medical Issue',
        description: 'First aid needed at gym',
        status: 'reported',
        priority: 'high',
        reportedBy: attendeeB._id,
      });

      // Attendee A tries to view B's incident
      const viewRes = await request(app)
        .get(`/api/incidents/${incidentB._id}`)
        .set('Authorization', `Bearer ${tokenAttendeeA}`);

      expect([403, 404]).toContain(viewRes.status);

      // Attendee A tries to update status
      const updateRes = await request(app)
        .patch(`/api/incidents/${incidentB._id}/status`)
        .set('Authorization', `Bearer ${tokenAttendeeA}`)
        .send({ status: 'resolved', note: 'Unauthorized closure' });

      expect([403, 404, 409]).toContain(updateRes.status);
    });

    it('IDOR Document: returns 404 for registered-only document when user is not registered', async () => {
      const doc = await EventDocument.create({
        event: eventCollegeA._id,
        title: 'Exclusive Solutions Guide',
        fileName: 'solutions.pdf',
        size: 1024,
        mimeType: 'application/pdf',
        storageKey: 'mock-solutions.pdf',
        visibility: 'registered-only',
        uploadedBy: organizerA._id,
      });

      // Attendee A is from College A but has NOT registered for the event
      const res = await request(app)
        .get(`/api/events/${eventCollegeA._id}/documents/${doc._id}/download`)
        .set('Authorization', `Bearer ${tokenAttendeeA}`);

      expect(res.status).toBe(404);
    });

    it('IDOR Zone: prevents organizer A from modifying zone of College B', async () => {
      const zoneB = await Zone.create({
        event: eventCollegeB._id,
        name: 'Zone Beta Core',
        status: 'normal',
      });

      const res = await request(app)
        .patch(`/api/zones/${zoneB._id}/status?eventId=${eventCollegeB._id}`)
        .set('Authorization', `Bearer ${tokenOrganizerA}`)
        .send({ status: 'critical', reason: 'Cross-college sabotage' });

      expect(res.status).toBe(403);
    });

    it('IDOR SubEvent: prevents organizer A from deleting sub-event of event B', async () => {
      const subB = await SubEvent.create({
        event: eventCollegeB._id,
        title: 'Keynote Beta',
        dayNumber: 1,
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
      });

      const res = await request(app)
        .delete(`/api/organizer/events/${eventCollegeB._id}/subevents/${subB._id}`)
        .set('Authorization', `Bearer ${tokenOrganizerA}`);

      expect([403, 404]).toContain(res.status);
    });
  });

  describe('4. Mass Assignment & Strict Body Scrubbing', () => {
    it('disallows modifying protected user attributes via PUT /api/auth/me', async () => {
      const res = await request(app)
        .put('/api/auth/me')
        .set('Authorization', `Bearer ${tokenAttendeeA}`)
        .send({
          name: 'Alice Verified',
          role: 'admin',
          college: collegeB._id.toString(),
          tokenVersion: 999,
          isActive: false,
        });

      // Strict zod schema strips or rejects unexpected fields
      expect([200, 400]).toContain(res.status);

      const refreshed = await User.findById(attendeeA._id);
      expect(refreshed.role).toBe('attendee');
      expect(refreshed.college.toString()).toBe(collegeA._id.toString());
      expect(refreshed.tokenVersion).toBe(0);
      expect(refreshed.isActive).toBe(true);
    });

    it('strips organizer, college, status from event update payload', async () => {
      const res = await request(app)
        .put(`/api/organizer/events/${eventCollegeA._id}`)
        .set('Authorization', `Bearer ${tokenOrganizerA}`)
        .send({
          name: 'Renamed Alpha Fest',
          organizer: attendeeA._id.toString(),
          college: collegeB._id.toString(),
          status: 'live',
        });

      expect(res.status).toBe(200);

      const refreshedEvent = await Event.findById(eventCollegeA._id);
      expect(refreshedEvent.name).toBe('Renamed Alpha Fest');
      expect(refreshedEvent.organizer.toString()).toBe(organizerA._id.toString());
      expect(refreshedEvent.college.toString()).toBe(collegeA._id.toString());
      expect(refreshedEvent.status).toBe('published'); // Cannot bypass state transition via put
    });
  });

  describe('5. NoSQL Injection Protection', () => {
    it('rejects operator injection in login credentials with 400 validation error', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: { $gt: '' },
          password: { $ne: null },
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('rejects non-hex ObjectId query parameters with 400', async () => {
      const res = await request(app)
        .get('/api/events/invalid-non-hex-id')
        .set('Authorization', `Bearer ${tokenAttendeeA}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/invalid id/i);
    });
  });

  describe('6. Payload Size & Denial of Service Protection', () => {
    it('returns 413 Payload Too Large when request body exceeds size limit', async () => {
      // 1MB + 10KB junk string
      const hugeString = 'A'.repeat(1024 * 1024 + 10240);

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@alpha.edu',
          password: hugeString,
        });

      expect([400, 413]).toContain(res.status);
    });
  });

  describe('7. QR Forgery & Cryptographic Signature Verification', () => {
    it('rejects ticket QR payload with invalid or forged signature', async () => {
      const payload = {
        v: 1,
        t: 'ticket',
        tid: 'TCK-12345678',
        eid: eventCollegeA._id.toString(),
        uid: attendeeA._id.toString(),
        iat: Math.floor(Date.now() / 1000),
      };

      const signature = sign(payload);
      const publicKey = getPublicKey();

      // Verify valid signature passes
      const isValid = verify(payload, signature, publicKey);
      expect(isValid).toBe(true);

      // Verify tampered payload fails
      const tamperedPayload = { ...payload, uid: attendeeB._id.toString() };
      const isTamperedValid = verify(tamperedPayload, signature, publicKey);
      expect(isTamperedValid).toBe(false);

      // Verify corrupted signature fails
      const corruptedSig = signature.slice(0, -6) + 'AAAAAA';
      const isCorruptedValid = verify(payload, corruptedSig, publicKey);
      expect(isCorruptedValid).toBe(false);
    });
  });
});
