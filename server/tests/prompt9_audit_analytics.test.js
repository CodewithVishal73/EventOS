/**
 * server/tests/prompt9_audit_analytics.test.js
 * Prompt 9: Persistent Audit Logging & Event Analytics Aggregation Pipelines
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import Incident from '../src/models/Incident.model.js';
import Zone from '../src/models/Zone.model.js';
import Volunteer from '../src/models/Volunteer.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import Announcement from '../src/models/Announcement.model.js';
import PackDownload from '../src/models/PackDownload.model.js';
import AuditLog from '../src/models/AuditLog.model.js';
import College from '../src/models/College.model.js';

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

describe('Prompt 9: Audit Log Persistence, Sanitization & Append-Only Rules', () => {
  it('creates audit entries on mutations and never leaks passwords or secrets', async () => {
    const admin = await createUser({ role: 'admin', email: 'admin-audit@campus.edu' });
    const organizer = await createUser({ role: 'organizer', email: 'org-audit@campus.edu' });

    // 1. Event creation generates audit log
    const createRes = await request(app)
      .post('/api/organizer/events')
      .set(authHeader(organizer, 'organizer'))
      .send({
        name: 'Audit Fest',
        startDate: '2026-11-10T10:00:00.000Z',
        endDate: '2026-11-12T18:00:00.000Z',
        venue: { name: 'Audit Arena' },
        registration: { maxAttendees: 400 },
      });

    expect(createRes.status).toBe(201);
    const eventId = createRes.body.data._id;

    const eventLog = await AuditLog.findOne({ event: eventId, action: 'event:create' });
    expect(eventLog).not.toBeNull();
    expect(eventLog.actor.user.toString()).toBe(organizer._id.toString());
    expect(eventLog.summary).toContain('Audit Fest');

    // 2. Publish event generates audit log
    const pubRes = await request(app)
      .post(`/api/organizer/events/${eventId}/publish`)
      .set(authHeader(organizer, 'organizer'));

    expect(pubRes.status).toBe(200);

    const pubLog = await AuditLog.findOne({ event: eventId, action: 'event:publish' });
    expect(pubLog).not.toBeNull();
    expect(pubLog.before.status).toBe('draft');
    expect(pubLog.after.status).toBe('published');

    // 3. Platform College creation by admin generates platform audit log
    const colRes = await request(app)
      .post('/api/admin/colleges')
      .set(authHeader(admin, 'organizer'))
      .send({
        name: 'Audit Institute',
        slug: 'audit-inst',
        emailDomains: ['audit.edu'],
      });

    expect(colRes.status).toBe(201);

    const colLog = await AuditLog.findOne({ action: 'college:create' });
    expect(colLog).not.toBeNull();
    expect(colLog.summary).toContain('Audit Institute');
    expect(colLog.after.slug).toBe('audit-inst');

    // 4. Verification that no log contains secret tokens or passwords
    const allLogs = await AuditLog.find().lean();
    for (const log of allLogs) {
      const serialized = JSON.stringify(log).toLowerCase();
      expect(serialized).not.toContain('passwordhash');
      expect(serialized).not.toContain('jwt_secret');
      expect(serialized).not.toContain('event_signing_private_key');
      expect(log.ip).not.toContain('password');
    }
  });

  it('strictly enforces append-only rules via HTTP 405 and Mongoose schema blocks', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-apponly@campus.edu' });
    const event = await Event.create({
      name: 'Immutable Fest',
      startDate: new Date('2026-11-10'),
      endDate: new Date('2026-11-12'),
      venue: { name: 'Main Hall' },
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const logEntry = await AuditLog.create({
      event: event._id,
      action: 'event:create',
      summary: 'Created test event',
      at: new Date(),
    });

    // HTTP rejection: PATCH and DELETE on audit endpoint return 405
    const patchRes = await request(app)
      .patch(`/api/organizer/events/${event._id}/audit`)
      .set(authHeader(organizer, 'organizer'))
      .send({ summary: 'Tampered summary' });

    expect(patchRes.status).toBe(405);

    const deleteRes = await request(app)
      .delete(`/api/organizer/events/${event._id}/audit`)
      .set(authHeader(organizer, 'organizer'));

    expect(deleteRes.status).toBe(405);

    // Mongoose schema level block: updateOne and deleteOne must throw
    await expect(
      AuditLog.updateOne({ _id: logEntry._id }, { summary: 'Mongoose Tampered' })
    ).rejects.toThrow(/append-only/i);

    await expect(AuditLog.deleteOne({ _id: logEntry._id })).rejects.toThrow(/append-only/i);
  });

  it('enforces audit:view permission and cross-event isolation', async () => {
    const orgA = await createUser({ role: 'organizer', email: 'orgA-audit@campus.edu' });
    const orgB = await createUser({ role: 'organizer', email: 'orgB-audit@campus.edu' });

    const eventA = await Event.create({
      name: 'Event A',
      startDate: new Date('2026-11-10'),
      endDate: new Date('2026-11-12'),
      venue: { name: 'Hall A' },
      organizer: orgA._id,
      createdBy: orgA._id,
    });

    const eventB = await Event.create({
      name: 'Event B',
      startDate: new Date('2026-11-10'),
      endDate: new Date('2026-11-12'),
      venue: { name: 'Hall B' },
      organizer: orgB._id,
      createdBy: orgB._id,
    });

    await AuditLog.create({
      event: eventA._id,
      action: 'event:update',
      summary: 'Event A update log',
      at: new Date(),
    });

    await AuditLog.create({
      event: eventB._id,
      action: 'event:update',
      summary: 'Event B update log',
      at: new Date(),
    });

    // Org A reading Event A audit logs succeeds and receives ONLY Event A logs
    const resA = await request(app)
      .get(`/api/organizer/events/${eventA._id}/audit`)
      .set(authHeader(orgA, 'organizer'));

    expect(resA.status).toBe(200);
    expect(resA.body.data.logs.length).toBe(1);
    expect(resA.body.data.logs[0].summary).toBe('Event A update log');

    // Org A reading Event B audit logs is refused with 403
    const resForbidden = await request(app)
      .get(`/api/organizer/events/${eventB._id}/audit`)
      .set(authHeader(orgA, 'organizer'));

    expect(resForbidden.status).toBe(403);
  });
});

describe('Prompt 9: Analytics Aggregation Engine & Fixture Accuracy', () => {
  it('returns zeros for empty events without throwing errors', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-empty@campus.edu' });
    const event = await Event.create({
      name: 'Fresh Empty Event',
      startDate: new Date('2026-11-10'),
      endDate: new Date('2026-11-12'),
      venue: { name: 'Main Hall' },
      registration: { maxAttendees: 500 },
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const res = await request(app)
      .get(`/api/organizer/events/${event._id}/analytics`)
      .set(authHeader(organizer, 'organizer'));

    expect(res.status).toBe(200);
    const data = res.body.data;

    expect(data.registrations.total).toBe(0);
    expect(data.registrations.capacity).toBe(500);
    expect(data.registrations.capacityUtilization).toBe(0);
    expect(data.checkins.total).toBe(0);
    expect(data.checkins.checkInRate).toBe(0);
    expect(data.incidents.total).toBe(0);
    expect(data.incidents.unresolvedCount).toBe(0);
    expect(data.incidents.timing.avgTimeToAssignMinutes).toBe(0);
    expect(data.incidents.timing.medianTimeToAssignMinutes).toBe(0);
    expect(data.incidents.timing.avgTimeToResolveMinutes).toBe(0);
    expect(data.incidents.timing.medianTimeToResolveMinutes).toBe(0);
    expect(data.packDownloads.total).toBe(0);
  });

  it('analytics calculations match the fixture dataset exactly', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-fixture@campus.edu' });
    const volUser = await createUser({ role: 'attendee', name: 'Volunteer Alice', email: 'valice@campus.edu' });

    const event = await Event.create({
      name: 'Analytics Fest 2026',
      startDate: new Date('2026-11-10T09:00:00Z'),
      endDate: new Date('2026-11-10T18:00:00Z'),
      venue: { name: 'Grand Arena' },
      registration: { maxAttendees: 500 },
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const zoneA = await Zone.create({
      name: 'Main Stage',
      event: event._id,
      status: 'normal',
      statusHistory: [
        {
          status: 'warning',
          changedBy: organizer._id,
          reason: 'Congestion test',
          timestamp: new Date('2026-11-10T10:00:00Z'),
        },
      ],
    });

    await Volunteer.create({
      event: event._id,
      user: volUser._id,
      availability: 'available',
      zone: zoneA._id,
    });

    // 1. Fixture: 4 Registrations, 2 Checked in
    const attendees = [];
    for (let i = 1; i <= 4; i++) {
      const u = await createUser({ email: `att${i}@campus.edu` });
      attendees.push(u);
      await Registration.create({
        event: event._id,
        user: u._id,
        status: 'registered',
        ticketId: `tkt_fix_${i}`,
        checkedInAt: i <= 2 ? new Date(`2026-11-10T10:0${i}:00Z`) : null,
      });
    }

    // 2. Fixture: 2 Incidents
    // Incident 1: Reported at 10:00, Assigned at 10:10 (diff 10m), Arrived at 10:20 (diff 10m), Resolved at 10:30 (diff 30m)
    const t0 = new Date('2026-11-10T10:00:00Z');
    const tAssign1 = new Date('2026-11-10T10:10:00Z');
    const tArrive1 = new Date('2026-11-10T10:20:00Z');
    const tResolve1 = new Date('2026-11-10T10:30:00Z');

    await Incident.create({
      event: event._id,
      type: 'medical',
      priority: 'critical',
      title: 'Sprained Ankle',
      status: 'resolved',
      source: 'online',
      zone: zoneA._id,
      reportedBy: organizer._id,
      assignedTo: volUser._id,
      createdAt: t0,
      resolvedAt: tResolve1,
      timeline: [
        { status: 'reported', at: t0, note: 'Reported' },
        { status: 'assigned', at: tAssign1, note: 'Assigned' },
        { status: 'on-the-way', at: new Date('2026-11-10T10:15:00Z') },
        { status: 'arrived', at: tArrive1, note: 'Arrived' },
        { status: 'resolved', at: tResolve1, note: 'Resolved' },
      ],
    });

    // Incident 2: Reported at 11:00, Assigned at 11:20 (diff 20m), Arrived at 11:40 (diff 20m), Resolved at 11:50 (diff 50m)
    const t0_2 = new Date('2026-11-10T11:00:00Z');
    const tAssign2 = new Date('2026-11-10T11:20:00Z');
    const tArrive2 = new Date('2026-11-10T11:40:00Z');
    const tResolve2 = new Date('2026-11-10T11:50:00Z');

    await Incident.create({
      event: event._id,
      type: 'infrastructure',
      priority: 'high',
      title: 'Mic Feedback',
      status: 'resolved',
      source: 'offline-sync',
      zone: zoneA._id,
      reportedBy: organizer._id,
      assignedTo: volUser._id,
      createdAt: t0_2,
      resolvedAt: tResolve2,
      timeline: [
        { status: 'reported', at: t0_2, note: 'Reported' },
        { status: 'assigned', at: tAssign2, note: 'Assigned' },
        { status: 'on-the-way', at: new Date('2026-11-10T11:30:00Z') },
        { status: 'arrived', at: tArrive2, note: 'Arrived' },
        { status: 'resolved', at: tResolve2, note: 'Resolved' },
      ],
    });

    // 3. Fixture: 1 Announcement & 3 Pack Downloads
    await Announcement.create({
      event: event._id,
      title: 'Welcome Session Starting',
      body: 'Head to main hall',
      published: true,
      kind: 'info',
      createdBy: organizer._id,
    });

    for (let k = 1; k <= 3; k++) {
      await PackDownload.create({
        event: event._id,
        userHash: `hash_user_${k}`,
        at: new Date(),
      });
    }

    // Execute Analytics Query
    const res = await request(app)
      .get(`/api/organizer/events/${event._id}/analytics`)
      .set(authHeader(organizer, 'organizer'));

    expect(res.status).toBe(200);
    const data = res.body.data;

    // Registrations & Check-ins verification
    expect(data.registrations.total).toBe(4);
    expect(data.registrations.capacity).toBe(500);
    expect(data.registrations.capacityUtilization).toBe(1); // 4 / 500 = 0.8% -> 1%
    expect(data.checkins.total).toBe(2);
    expect(data.checkins.checkInRate).toBe(50); // 2 / 4 = 50%

    // Incidents verification
    expect(data.incidents.total).toBe(2);
    expect(data.incidents.unresolvedCount).toBe(0);
    expect(data.incidents.byType.medical).toBe(1);
    expect(data.incidents.byType.infrastructure).toBe(1);
    expect(data.incidents.byPriority.critical).toBe(1);
    expect(data.incidents.byPriority.high).toBe(1);
    expect(data.incidents.offlineSyncShare).toBe(50); // 1 offline-sync / 2 = 50%

    // Timing averages and medians:
    // Assign: [10, 20] -> avg = 15, median = 15
    expect(data.incidents.timing.avgTimeToAssignMinutes).toBe(15);
    expect(data.incidents.timing.medianTimeToAssignMinutes).toBe(15);

    // Arrive: [10, 20] -> avg = 15, median = 15
    expect(data.incidents.timing.avgTimeToArriveMinutes).toBe(15);
    expect(data.incidents.timing.medianTimeToArriveMinutes).toBe(15);

    // Resolve: [30, 50] -> avg = 40, median = 40
    expect(data.incidents.timing.avgTimeToResolveMinutes).toBe(40);
    expect(data.incidents.timing.medianTimeToResolveMinutes).toBe(40);

    // Volunteer workload
    expect(data.volunteerWorkload.length).toBe(1);
    expect(data.volunteerWorkload[0].name).toBe('Volunteer Alice');
    expect(data.volunteerWorkload[0].incidentsHandled).toBe(2);
    expect(data.volunteerWorkload[0].avgResolutionMinutes).toBe(40);

    // Pack downloads
    expect(data.packDownloads.total).toBe(3);

    // Zone status history present
    expect(data.zoneStatusHistory.length).toBeGreaterThanOrEqual(1);
    expect(data.zoneStatusHistory[0].zoneName).toBe('Main Stage');
  });

  it('rejects attendees and unauthorized viewers from fetching event analytics', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'att-noana@campus.edu' });
    const organizer = await createUser({ role: 'organizer', email: 'org-owned@campus.edu' });

    const event = await Event.create({
      name: 'Restricted Analytics Fest',
      startDate: new Date('2026-11-10'),
      endDate: new Date('2026-11-12'),
      venue: { name: 'Main Hall' },
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    // Attendee is refused with 401 or 403
    const res = await request(app)
      .get(`/api/organizer/events/${event._id}/analytics`)
      .set(authHeader(attendee, 'attendee'));

    expect([401, 403]).toContain(res.status);
  });
});
