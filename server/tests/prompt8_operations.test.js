/**
 * server/tests/prompt8_operations.test.js
 * Prompt 8: Incident lifecycle, volunteer assignments & availability,
 * suggestions engine, venue zone status, and Socket.IO real-time security.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { createServer } from 'http';
import { io as ClientIo } from 'socket.io-client';
import { Server as SocketIoServer } from 'socket.io';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader, tokenFor } from './helpers/factories.js';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import Incident from '../src/models/Incident.model.js';
import Volunteer from '../src/models/Volunteer.model.js';
import Zone from '../src/models/Zone.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import { setupSocketHandlers } from '../src/socket/socketHandlers.js';
import { setIo } from '../src/socket/io.js';

let app;
let httpServer;
let socketServer;
let serverPort;

beforeAll(async () => {
  await startDb();
  const mod = await import('../src/app.js');
  app = mod.app;

  // Spin up test HTTP + Socket.IO server for integration tests
  httpServer = createServer(app);
  socketServer = new SocketIoServer(httpServer, {
    cors: { origin: '*' },
  });
  setIo(socketServer);
  setupSocketHandlers(socketServer);

  await new Promise((resolve) => {
    httpServer.listen(0, () => {
      serverPort = httpServer.address().port;
      resolve();
    });
  });
});

afterEach(clearDb);

afterAll(async () => {
  if (socketServer) await socketServer.close();
  if (httpServer) await httpServer.close();
  await stopDb();
});

describe('1. Incident Reporting, Validation & Rate Limiting', () => {
  it('creates incident with sanitized text and initial timeline entry', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'reporter@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-inc@test.com' });
    const event = await Event.create({
      name: 'Operations Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Main Hall' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await Registration.create({
      event: event._id,
      user: attendee._id,
      ticketId: 'tkt_rep_1',
      status: 'registered',
    });

    const res = await request(app)
      .post('/api/incidents')
      .set(authHeader(attendee))
      .send({
        event: String(event._id),
        type: 'infrastructure',
        priority: 'high',
        title: 'Broken Glass <script>alert(1)</script>',
        description: 'Near entrance <b>danger</b>',
        location: 'Hall B Corridor',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Broken Glass'); // HTML stripped
    expect(res.body.data.description).toBe('Near entrance danger');
    expect(res.body.data.status).toBe('reported');
    expect(res.body.data.source).toBe('online');
    expect(res.body.data.timeline.length).toBe(1);
    expect(res.body.data.timeline[0].status).toBe('reported');
  });

  it('rejects unregistered attendee incident report with 403', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'unregistered@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-inc2@test.com' });
    const event = await Event.create({
      name: 'Unregistered Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Main Hall' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const res = await request(app)
      .post('/api/incidents')
      .set(authHeader(attendee))
      .send({
        event: String(event._id),
        title: 'Lost Bag',
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('must be registered');
  });

  it('rate limits excessive incident reports from the same user for an event', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'spammer@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-inc3@test.com' });
    const event = await Event.create({
      name: 'Rate Limit Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Main Hall' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await Registration.create({
      event: event._id,
      user: attendee._id,
      ticketId: 'tkt_spam',
      status: 'registered',
    });

    // Send 20 requests
    for (let i = 0; i < 20; i++) {
      await request(app)
        .post('/api/incidents')
        .set(authHeader(attendee))
        .send({
          event: String(event._id),
          title: `Report #${i}`,
        });
    }

    // 21st request should be rate-limited
    const res = await request(app)
      .post('/api/incidents')
      .set(authHeader(attendee))
      .send({
        event: String(event._id),
        title: 'Report #21',
      });

    expect(res.status).toBe(429);
  });
});

describe('2. Incident Workflow State Machine & 409 Conflict Handling', () => {
  it('advances through valid lifecycle: reported -> assigned -> accepted -> on-the-way -> arrived -> resolved', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-flow@test.com' });
    const volunteerUser = await createUser({ role: 'attendee', name: 'Bob Volunteer', email: 'vol-flow@test.com' });
    const event = await Event.create({
      name: 'Workflow Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Gate 2' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    // Register volunteer as EventStaff + Volunteer
    await EventStaff.create({ event: event._id, user: volunteerUser._id, role: 'volunteer' });
    const volRecord = await Volunteer.create({
      event: event._id,
      user: volunteerUser._id,
      availability: 'available',
    });

    const incident = await Incident.create({
      event: event._id,
      title: 'Power Trip',
      reportedBy: organizer._id,
      status: 'reported',
    });

    // 1. Assign (by organizer)
    const res1 = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(organizer, 'organizer'))
      .send({ volunteerId: String(volunteerUser._id), note: 'Dispatched volunteer' });

    expect(res1.status).toBe(200);
    expect(res1.body.data.status).toBe('assigned');
    expect(res1.body.data.assignedTo._id).toBe(String(volunteerUser._id));

    // Volunteer availability should now be 'busy'
    const updatedVol = await Volunteer.findById(volRecord._id);
    expect(updatedVol.availability).toBe('busy');
    expect(String(updatedVol.currentIncident)).toBe(String(incident._id));

    // 2. Accept (by volunteer)
    const res2 = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser))
      .send({ status: 'accepted', note: 'Accepted task' });

    expect(res2.status).toBe(200);
    expect(res2.body.data.status).toBe('accepted');

    // 3. On-the-way (by volunteer)
    const res3 = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser))
      .send({ status: 'on-the-way' });

    expect(res3.status).toBe(200);
    expect(res3.body.data.status).toBe('on-the-way');

    // 4. Arrived (by volunteer)
    const res4 = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser))
      .send({ status: 'arrived' });

    expect(res4.status).toBe(200);
    expect(res4.body.data.status).toBe('arrived');

    // 5. Resolve requires resolution note! If note missing: 400
    const failRes = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser))
      .send({ status: 'resolved' });

    expect(failRes.status).toBe(400);
    expect(failRes.body.message).toContain('resolution note is required');

    // 6. Resolve with note (by volunteer)
    const res5 = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(volunteerUser))
      .send({ status: 'resolved', note: 'Replaced fuse in Panel B' });

    expect(res5.status).toBe(200);
    expect(res5.body.data.status).toBe('resolved');
    expect(res5.body.data.resolvedAt).toBeDefined();
    expect(res5.body.data.resolutionNote).toBe('Replaced fuse in Panel B');

    // Volunteer should now be freed ('available')
    const freedVol = await Volunteer.findById(volRecord._id);
    expect(freedVol.availability).toBe('available');
    expect(freedVol.currentIncident).toBeNull();
  });

  it('returns 409 with allowedStates on invalid status skip', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-invalid@test.com' });
    const event = await Event.create({
      name: 'Invalid Step Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Hall' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const incident = await Incident.create({
      event: event._id,
      title: 'Spill',
      reportedBy: organizer._id,
      status: 'reported',
    });

    // Try to jump straight from 'reported' to 'resolved'
    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({ status: 'resolved', note: 'Skip to resolved' });

    expect(res.status).toBe(409);
    expect(res.body.currentStatus).toBe('reported');
    expect(res.body.allowedStates).toEqual(['assigned', 'cancelled']);
    expect(res.body.message).toContain("Cannot transition incident from 'reported' to 'resolved'");
  });

  it('allows organizer override of volunteer status progression with an explicit reason', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-override@test.com' });
    const volunteerUser = await createUser({ role: 'attendee', name: 'Charlie', email: 'vol-char@test.com' });
    const event = await Event.create({
      name: 'Override Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Stage' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await EventStaff.create({ event: event._id, user: volunteerUser._id, role: 'volunteer' });
    await Volunteer.create({ event: event._id, user: volunteerUser._id, availability: 'busy' });

    const incident = await Incident.create({
      event: event._id,
      title: 'Crowd Surge',
      reportedBy: organizer._id,
      assignedTo: volunteerUser._id,
      status: 'assigned',
    });

    // Organizer without override reason gets 400
    const failRes = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({ status: 'accepted' });

    expect(failRes.status).toBe(400);
    expect(failRes.body.message).toContain('explicit reason is required');

    // Organizer with explicit overrideReason succeeds and records override in timeline
    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        status: 'accepted',
        overrideReason: 'Radio confirmed acceptance; volunteer phone battery died',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('accepted');

    const lastEntry = res.body.data.timeline[res.body.data.timeline.length - 1];
    expect(lastEntry.override).toBe(true);
    expect(lastEntry.reason).toContain('Radio confirmed acceptance');
  });

  it('rejects another non-assigned volunteer from updating incident status with 403', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-other@test.com' });
    const assignee = await createUser({ role: 'attendee', email: 'vol-assignee@test.com' });
    const otherVolunteer = await createUser({ role: 'attendee', email: 'vol-other@test.com' });
    const event = await Event.create({
      name: 'Auth Test Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Stage' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await EventStaff.create({ event: event._id, user: assignee._id, role: 'volunteer' });
    await EventStaff.create({ event: event._id, user: otherVolunteer._id, role: 'volunteer' });

    const incident = await Incident.create({
      event: event._id,
      title: 'Equipment Malfunction',
      reportedBy: organizer._id,
      assignedTo: assignee._id,
      status: 'assigned',
    });

    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(otherVolunteer))
      .send({ status: 'accepted' });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('Only the assigned volunteer can advance');
  });
});

describe('3. Reassignment & Cancellation Workflows', () => {
  it('reassigns only from assigned status, requires a reason, and frees previous volunteer', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-reassign@test.com' });
    const vol1 = await createUser({ role: 'attendee', name: 'Vol 1', email: 'vol1@test.com' });
    const vol2 = await createUser({ role: 'attendee', name: 'Vol 2', email: 'vol2@test.com' });
    const event = await Event.create({
      name: 'Reassignment Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Gate 1' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await EventStaff.create({ event: event._id, user: vol1._id, role: 'volunteer' });
    await EventStaff.create({ event: event._id, user: vol2._id, role: 'volunteer' });

    const vol1Record = await Volunteer.create({ event: event._id, user: vol1._id, availability: 'busy' });
    const vol2Record = await Volunteer.create({ event: event._id, user: vol2._id, availability: 'available' });

    const incident = await Incident.create({
      event: event._id,
      title: 'First Aid Needed',
      reportedBy: organizer._id,
      assignedTo: vol1._id,
      status: 'assigned',
    });

    // Missing reason returns 400
    const failRes = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(organizer, 'organizer'))
      .send({ volunteerId: String(vol2._id) });

    expect(failRes.status).toBe(400);
    expect(failRes.body.message).toContain('reason is required to reassign');

    // Reassignment with reason
    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/assign`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        volunteerId: String(vol2._id),
        reason: 'Vol 1 was called to medical tent',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.assignedTo._id).toBe(String(vol2._id));

    // Vol 1 is now available
    const freshVol1 = await Volunteer.findById(vol1Record._id);
    expect(freshVol1.availability).toBe('available');
    expect(freshVol1.currentIncident).toBeNull();

    // Vol 2 is now busy
    const freshVol2 = await Volunteer.findById(vol2Record._id);
    expect(freshVol2.availability).toBe('busy');
    expect(String(freshVol2.currentIncident)).toBe(String(incident._id));
  });

  it('cancel is allowed from reported, assigned, or accepted; frees assigned volunteer', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-cancel@test.com' });
    const volunteer = await createUser({ role: 'attendee', email: 'vol-cancel@test.com' });
    const event = await Event.create({
      name: 'Cancellation Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Gate 1' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await EventStaff.create({ event: event._id, user: volunteer._id, role: 'volunteer' });
    const volRec = await Volunteer.create({ event: event._id, user: volunteer._id, availability: 'busy' });

    const incident = await Incident.create({
      event: event._id,
      title: 'False Alarm',
      reportedBy: organizer._id,
      assignedTo: volunteer._id,
      status: 'accepted',
    });

    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({ status: 'cancelled', overrideReason: 'Reporter confirmed false alarm' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');

    const freshVol = await Volunteer.findById(volRec._id);
    expect(freshVol.availability).toBe('available');
    expect(freshVol.currentIncident).toBeNull();

    // Cannot cancel from on-the-way
    const incidentOTW = await Incident.create({
      event: event._id,
      title: 'Active Issue',
      reportedBy: organizer._id,
      assignedTo: volunteer._id,
      status: 'on-the-way',
    });

    const otwCancel = await request(app)
      .patch(`/api/incidents/${incidentOTW._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({ status: 'cancelled', overrideReason: 'Cancel OTW' });

    expect(otwCancel.status).toBe(409);
    expect(otwCancel.body.allowedStates).toEqual(['arrived']);
  });
});

describe('4. Volunteer Suggestions & Live Availability', () => {
  it('ranks available volunteers in the same zone higher than other zones or busy volunteers', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-sugg@test.com' });
    const event = await Event.create({
      name: 'Suggestion Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const zoneNorth = await Zone.create({ event: event._id, name: 'North Zone' });
    const zoneSouth = await Zone.create({ event: event._id, name: 'South Zone' });

    const vSameZone = await createUser({ role: 'attendee', name: 'Alice North', email: 'alice-n@test.com' });
    const vDiffZone = await createUser({ role: 'attendee', name: 'Bob South', email: 'bob-s@test.com' });
    const vBusySameZone = await createUser({ role: 'attendee', name: 'Charlie Busy', email: 'charlie-b@test.com' });
    const vOffline = await createUser({ role: 'attendee', name: 'Diana Offline', email: 'diana-o@test.com' });

    await EventStaff.create({ event: event._id, user: vSameZone._id, role: 'volunteer' });
    await EventStaff.create({ event: event._id, user: vDiffZone._id, role: 'volunteer' });
    await EventStaff.create({ event: event._id, user: vBusySameZone._id, role: 'volunteer' });
    await EventStaff.create({ event: event._id, user: vOffline._id, role: 'volunteer' });

    await Volunteer.create({ event: event._id, user: vSameZone._id, zone: zoneNorth._id, availability: 'available' });
    await Volunteer.create({ event: event._id, user: vDiffZone._id, zone: zoneSouth._id, availability: 'available' });
    await Volunteer.create({ event: event._id, user: vBusySameZone._id, zone: zoneNorth._id, availability: 'busy' });
    await Volunteer.create({ event: event._id, user: vOffline._id, zone: zoneNorth._id, availability: 'offline' });

    const incident = await Incident.create({
      event: event._id,
      title: 'Leak in North Corridor',
      zone: zoneNorth._id,
      reportedBy: organizer._id,
      status: 'reported',
    });

    const res = await request(app)
      .get(`/api/organizer/events/${event._id}/incidents/${incident._id}/suggestions`)
      .set(authHeader(organizer, 'organizer'));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const ranked = res.body.data;
    expect(ranked.length).toBe(4);
    // #1 should be available same zone (Alice North)
    expect(ranked[0].user._id).toBe(String(vSameZone._id));
    expect(ranked[0].isSameZone).toBe(true);
    expect(ranked[0].availability).toBe('available');

    // #2 should be available in other zone (Bob South)
    expect(ranked[1].user._id).toBe(String(vDiffZone._id));

    // #3 should be busy (Charlie Busy)
    expect(ranked[2].user._id).toBe(String(vBusySameZone._id));

    // #4 should be offline (Diana Offline)
    expect(ranked[3].user._id).toBe(String(vOffline._id));
  });

  it('allows volunteer to update their own availability and optional zone', async () => {
    const volUser = await createUser({ role: 'attendee', email: 'vol-self@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-vself@test.com' });
    const event = await Event.create({
      name: 'Volunteer Self Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const zone = await Zone.create({ event: event._id, name: 'Registration Desk' });
    const volDoc = await Volunteer.create({
      event: event._id,
      user: volUser._id,
      availability: 'offline',
    });

    const res = await request(app)
      .patch(`/api/volunteers/${volDoc._id}/availability`)
      .set(authHeader(volUser))
      .send({
        availability: 'available',
        zone: String(zone._id),
      });

    expect(res.status).toBe(200);
    expect(res.body.data.availability).toBe('available');
    expect(res.body.data.zoneName).toBe('Registration Desk');
  });
});

describe('5. Personal Endpoints & Attendee Privacy (/api/me/*)', () => {
  it('GET /api/me/incidents returns only user reports with volunteer phone hidden unless enabled', async () => {
    const attendee = await createUser({ role: 'attendee', email: 'attendee-me@test.com' });
    const volunteer = await createUser({ role: 'attendee', name: 'Private Volunteer', phone: '+919876543210', email: 'priv@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-me@test.com' });
    const event = await Event.create({
      name: 'Privacy Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    // Incident without shareVolunteerPhone
    await Incident.create({
      event: event._id,
      title: 'Water Issue',
      reportedBy: attendee._id,
      assignedTo: volunteer._id,
      shareVolunteerPhone: false,
    });

    const res = await request(app)
      .get('/api/me/incidents')
      .set(authHeader(attendee));

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].assignedTo.name).toBe('Private Volunteer');
    // Phone must be stripped
    expect(res.body.data[0].assignedTo.phone).toBeUndefined();

    // Incident detail GET /api/incidents/:id also strips phone for non-staff attendee
    const detailRes = await request(app)
      .get(`/api/incidents/${res.body.data[0]._id}`)
      .set(authHeader(attendee));

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.assignedTo.phone).toBeUndefined();
  });

  it('rejects non-staff attendee from reading another attendee incident with 403', async () => {
    const attendeeA = await createUser({ role: 'attendee', email: 'person-a@test.com' });
    const attendeeB = await createUser({ role: 'attendee', email: 'person-b@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-iso@test.com' });
    const event = await Event.create({
      name: 'Isolation Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const incA = await Incident.create({
      event: event._id,
      title: 'Personal Incident A',
      reportedBy: attendeeA._id,
    });

    const res = await request(app)
      .get(`/api/incidents/${incA._id}`)
      .set(authHeader(attendeeB));

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('Not authorized to view this incident');
  });

  it('GET /api/me/assignments returns incidents assigned to the volunteer', async () => {
    const volunteer = await createUser({ role: 'attendee', email: 'vol-myassign@test.com' });
    const organizer = await createUser({ role: 'organizer', email: 'org-myassign@test.com' });
    const event = await Event.create({
      name: 'Assignment Fetch Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    await Incident.create({
      event: event._id,
      title: 'Escort VIP',
      reportedBy: organizer._id,
      assignedTo: volunteer._id,
      status: 'assigned',
    });

    const res = await request(app)
      .get('/api/me/assignments')
      .set(authHeader(volunteer));

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].title).toBe('Escort VIP');
  });
});

describe('6. Venue Zone Status & Realtime Events', () => {
  it('updates zone status, records history, and requires zone:manage permission', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-zone@test.com' });
    const nonStaff = await createUser({ role: 'attendee', email: 'nonstaff-zone@test.com' });
    const event = await Event.create({
      name: 'Zone Test Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const zone = await Zone.create({
      event: event._id,
      name: 'Food Court',
      status: 'normal',
    });

    // Non-staff gets 403
    const failRes = await request(app)
      .patch(`/api/zones/${zone._id}/status`)
      .set(authHeader(nonStaff))
      .send({ status: 'warning', reason: 'High congestion' });

    expect(failRes.status).toBe(403);

    // Organizer with zone:manage succeeds
    const res = await request(app)
      .patch(`/api/zones/${zone._id}/status`)
      .set(authHeader(organizer, 'organizer'))
      .send({ status: 'warning', reason: 'High congestion at Food Court' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('warning');

    const updatedZone = await Zone.findById(zone._id);
    expect(updatedZone.status).toBe('warning');
    expect(updatedZone.statusHistory.length).toBeGreaterThanOrEqual(1);
    const lastHist = updatedZone.statusHistory[updatedZone.statusHistory.length - 1];
    expect(lastHist.status).toBe('warning');
    expect(lastHist.reason).toBe('High congestion at Food Court');
  });
});

describe('7. Socket.IO Authorization & Room Isolation Integration', () => {
  it('allows staff into event ops room and rejects unauthorized attendees', async () => {
    const organizer = await createUser({ role: 'organizer', email: 'org-sock@test.com' });
    const attendee = await createUser({ role: 'attendee', email: 'att-sock@test.com' });
    const event = await Event.create({
      name: 'Socket Room Fest',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-03'),
      venue: { name: 'Campus' },
      visibility: 'public',
      status: 'published',
      organizer: organizer._id,
      createdBy: organizer._id,
    });

    const orgToken = tokenFor(organizer, 'organizer');
    const attToken = tokenFor(attendee, 'attendee');

    const orgClient = ClientIo(`http://localhost:${serverPort}`, {
      auth: { token: orgToken },
      transports: ['websocket'],
    });

    const attClient = ClientIo(`http://localhost:${serverPort}`, {
      auth: { token: attToken },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise((res) => orgClient.on('connect', res)),
      new Promise((res) => attClient.on('connect', res)),
    ]);

    // 1. Organizer joins ops room -> succeeds
    const orgJoinedPromise = new Promise((resolve) => {
      orgClient.on('joined:ops', (data) => resolve(data));
    });
    orgClient.emit('join:event:ops', String(event._id));
    const orgResult = await orgJoinedPromise;
    expect(orgResult.room).toBe(`event:${event._id}:ops`);

    // 2. Regular attendee attempts to join ops room -> rejected with join:ops:error
    const attRejectPromise = new Promise((resolve) => {
      attClient.on('join:ops:error', (data) => resolve(data));
    });
    attClient.emit('join:event:ops', String(event._id));
    const attResult = await attRejectPromise;
    expect(attResult.message).toContain('Not authorized for ops room');

    orgClient.disconnect();
    attClient.disconnect();
  });
});

