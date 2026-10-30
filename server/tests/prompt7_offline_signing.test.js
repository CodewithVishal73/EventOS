/**
 * server/tests/prompt7_offline_signing.test.js
 * Prompt 7 tests: ECDSA P-256 signing, Event Pack integrity, QR ticket/update generation,
 * Gate roster access, and offline sync queue idempotency/conflict handling.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import Incident from '../src/models/Incident.model.js';
import {
  sign,
  verify,
  canonicalJsonStringify,
  getPublicKey,
  getKeyId,
} from '../src/services/signing.service.js';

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

describe('1. Cryptographic Signing Service (ECDSA P-256 / IEEE-P1363)', () => {
  it('canonicalJsonStringify produces identical JSON regardless of key ordering', () => {
    const objA = { z: 1, a: 2, m: { y: 10, b: 20 } };
    const objB = { a: 2, m: { b: 20, y: 10 }, z: 1 };
    expect(canonicalJsonStringify(objA)).toBe(canonicalJsonStringify(objB));
    expect(canonicalJsonStringify(objA)).toBe('{"a":2,"m":{"b":20,"y":10},"z":1}');
  });

  it('sign() and verify() round-trip succeeds on arbitrary payload', () => {
    const payload = { eventId: 'event-123', version: 1, action: 'test' };
    const sig = sign(payload);
    expect(typeof sig).toBe('string');
    // base64url encoded 64-byte raw signature is 86 characters
    expect(sig.length).toBe(86);

    const valid = verify(payload, sig);
    expect(valid).toBe(true);
  });

  it('verify() rejects modified or tampered payloads', () => {
    const original = { eventId: 'event-123', amount: 100 };
    const sig = sign(original);

    const tampered = { eventId: 'event-123', amount: 200 };
    expect(verify(tampered, sig)).toBe(false);
  });

  it('verify() can verify using explicit public key PEM', () => {
    const payload = { test: true };
    const sig = sign(payload);
    const pubKey = getPublicKey();
    expect(verify(payload, sig, pubKey)).toBe(true);
  });
});

describe('2. Signed Event Pack (GET /api/events/:id/pack)', () => {
  it('returns valid manifest, contentHash, ECDSA signature and publicKey', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-pack@test.com' });
    const event = await Event.create({
      name: 'PWA Offline Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Main Campus', address: 'Block A' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
      packVersion: 2,
    });

    const res = await request(app).get(`/api/events/${event._id}/pack`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { manifest, signature, publicKey, data } = res.body;
    expect(manifest).toBeDefined();
    expect(manifest.eventId).toBe(String(event._id));
    expect(manifest.packVersion).toBe(2);
    expect(manifest.keyId).toBe(getKeyId());
    expect(signature).toBeDefined();
    expect(publicKey).toContain('BEGIN PUBLIC KEY');

    // Verify SHA-256 contentHash matches canonical data
    const payloadToHash = { ...data };
    delete payloadToHash.contentHash;
    const expectedHash = crypto.createHash('sha256').update(canonicalJsonStringify(payloadToHash)).digest('hex');
    expect(manifest.contentHash).toBe(expectedHash);

    // Verify signature over manifest
    const isManifestValid = verify(manifest, signature, publicKey);
    expect(isManifestValid).toBe(true);
  });
});

describe('3. Compact QR Tickets & QR Updates', () => {
  it('fails ticket QR generation if user has no registration', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'no-reg@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-ticket@test.com' });
    const event = await Event.create({
      name: 'Hackathon 2026',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Lab 1' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const res = await request(app)
      .post('/api/qr/ticket')
      .set(authHeader(attendee))
      .send({ eventId: event._id });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('generates compact signed ticket QR (< 350 chars) for registered user', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'registered@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-reg@test.com' });
    const event = await Event.create({
      name: 'Hackathon 2026',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Lab 1' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const reg = await Registration.create({
      event: event._id,
      user: attendee._id,
      ticketId: 'tkt_safe_random_12345',
      status: 'registered',
    });

    const res = await request(app)
      .post('/api/qr/ticket')
      .set(authHeader(attendee))
      .send({ eventId: event._id });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { payload, ticketId } = res.body.data;
    expect(ticketId).toBe(reg.ticketId);
    expect(payload).toContain('.');
    // Ensure compact payload length is well below 900 characters
    expect(payload.length).toBeLessThan(350);

    // Validate using POST /api/qr/validate
    const valRes = await request(app)
      .post('/api/qr/validate')
      .set(authHeader(organizer, 'organizer'))
      .send({ qrPayload: payload, expectedEventId: String(event._id) });

    expect(valRes.status).toBe(200);
    expect(valRes.body.valid).toBe(true);
    expect(valRes.body.ticketId).toBe(reg.ticketId);
  });

  it('rejects update QR payload if serialized change exceeds 400 bytes', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-oversize@test.com' });
    const event = await Event.create({
      name: 'Workshop',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Room 101' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const hugeText = 'A'.repeat(500);
    const res = await request(app)
      .post('/api/qr/update')
      .set(authHeader(organizer, 'organizer'))
      .send({
        eventId: event._id,
        baseVersion: 1,
        newVersion: 2,
        change: { announcement: { title: 'Big Announcement', text: hugeText } },
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('exceeds 400 byte QR limit');
  });

  it('generates valid compact update QR for changes under 400 bytes', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-valid-update@test.com' });
    const event = await Event.create({
      name: 'Workshop',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Room 101' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const res = await request(app)
      .post('/api/qr/update')
      .set(authHeader(organizer, 'organizer'))
      .send({
        eventId: event._id,
        baseVersion: 1,
        newVersion: 2,
        change: { announcement: { title: 'Room changed to 102' } },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.payload).toContain('.');
    expect(res.body.data.payload.length).toBeLessThan(600);
  });
});

describe('4. Gate Roster (GET /api/organizer/events/:id/roster)', () => {
  it('returns roster with attendees for authorized organizer', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-roster@test.com' });
    const attendee = await createUser({ role: 'attendee', name: 'Alice Bob', email: 'alice@test.com' });
    const event = await Event.create({
      name: 'Annual Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Auditorium' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await Registration.create({
      event: event._id,
      user: attendee._id,
      ticketId: 'tkt_roster_1',
      status: 'registered',
    });

    const res = await request(app)
      .get(`/api/organizer/events/${event._id}/roster`)
      .set(authHeader(organizer, 'organizer'));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.eventId).toBe(String(event._id));
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.roster[0].ticketId).toBe('tkt_roster_1');
    expect(res.body.data.roster[0].attendeeName).toBe('Alice Bob');
  });
});

describe('5. Offline Sync Controller (/api/sync)', () => {
  it('is idempotent: resending an operation returns applied with idempotent=true', async () => {
    const user = await createUser({ role: 'attendee', email: 'sync-idem@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-sync@test.com' });
    const event = await Event.create({
      name: 'Sync Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Grounds' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    // User must be registered to report incident
    await Registration.create({
      event: event._id,
      user: user._id,
      ticketId: 'tkt_user_sync',
      status: 'registered',
    });

    const op = {
      operationId: 'op-incident-create-1',
      entity: 'incident',
      action: 'create',
      eventId: String(event._id),
      payload: {
        title: 'Water Leak',
        description: 'Near booth 3',
        type: 'infrastructure',
        priority: 'medium',
      },
      clientTimestamp: new Date().toISOString(),
    };

    // First attempt
    const res1 = await request(app)
      .post('/api/sync')
      .set(authHeader(user))
      .send({ operations: [op] });

    expect(res1.status).toBe(200);
    expect(res1.body.results[0].status).toBe('applied');

    const incidentCount = await Incident.countDocuments({ title: 'Water Leak' });
    expect(incidentCount).toBe(1);

    // Second attempt (same operationId)
    const res2 = await request(app)
      .post('/api/sync')
      .set(authHeader(user))
      .send({ operations: [op] });

    expect(res2.status).toBe(200);
    expect(res2.body.results[0].status).toBe('applied');
    expect(res2.body.results[0].idempotent).toBe(true);

    // Ensure zero duplicate DB side-effects
    const incidentCountAfter = await Incident.countDocuments({ title: 'Water Leak' });
    expect(incidentCountAfter).toBe(1);
  });

  it('detects conflict on incident status update if incident is already resolved', async () => {
    const user = await createUser({ role: 'attendee', email: 'vol-conflict@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-conflict@test.com' });
    const event = await Event.create({
      name: 'Conflict Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Grounds' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const incident = await Incident.create({
      event: event._id,
      title: 'Power Outage',
      type: 'infrastructure',
      priority: 'high',
      status: 'resolved',
      resolvedAt: new Date(),
      reportedBy: user._id,
      assignedTo: user._id,
    });

    const op = {
      operationId: 'op-incident-status-conflict',
      entity: 'incident',
      action: 'status',
      entityId: String(incident._id),
      payload: { incidentId: String(incident._id), status: 'on-the-way' },
      clientTimestamp: new Date().toISOString(),
    };

    const res = await request(app)
      .post('/api/sync')
      .set(authHeader(user))
      .send({ operations: [op] });

    expect(res.status).toBe(200);
    expect(res.body.results[0].status).toBe('conflict');
    expect(res.body.results[0].reason).toContain('already resolved');
    expect(res.body.results[0].serverState.status).toBe('resolved');
  });

  it('applies checkin:create and detects duplicate check-in as conflict', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-checkin@test.com' });
    const attendee = await createUser({ role: 'attendee', email: 'attendee-chk@test.com' });
    const event = await Event.create({
      name: 'Gate Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Gate 1' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const reg = await Registration.create({
      event: event._id,
      user: attendee._id,
      ticketId: 'tkt_sync_chk_123',
      status: 'registered',
    });

    const op1 = {
      operationId: 'op-checkin-1',
      entity: 'checkin',
      action: 'create',
      eventId: String(event._id),
      payload: { ticketId: reg.ticketId, eventId: String(event._id) },
      clientTimestamp: new Date().toISOString(),
    };

    // First check-in
    const res1 = await request(app)
      .post('/api/sync')
      .set(authHeader(organizer, 'organizer'))
      .send({ operations: [op1] });

    expect(res1.status).toBe(200);
    expect(res1.body.results[0].status).toBe('applied');

    const updatedReg = await Registration.findOne({ ticketId: reg.ticketId });
    expect(updatedReg.checkedInAt).toBeDefined();

    // Another volunteer attempts to sync another check-in operation for same ticket
    const op2 = {
      operationId: 'op-checkin-2-dup',
      entity: 'checkin',
      action: 'create',
      eventId: String(event._id),
      payload: { ticketId: reg.ticketId, eventId: String(event._id) },
      clientTimestamp: new Date().toISOString(),
    };

    const res2 = await request(app)
      .post('/api/sync')
      .set(authHeader(organizer, 'organizer'))
      .send({ operations: [op2] });

    expect(res2.status).toBe(200);
    expect(res2.body.results[0].status).toBe('conflict');
    expect(res2.body.results[0].reason).toContain('already checked in');
  });
});
