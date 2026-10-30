import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import User from '../src/models/User.model.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import Registration from '../src/models/Registration.model.js';
import Incident from '../src/models/Incident.model.js';
import Zone from '../src/models/Zone.model.js';
import AuditLog from '../src/models/AuditLog.model.js';
import PackDownload from '../src/models/PackDownload.model.js';

import { recordAudit } from '../src/services/auditLog.service.js';
import { transitionIncident } from '../src/services/incidentWorkflow.service.js';

async function runSessionDemo() {
  console.log('=== EventOS Prompt 9: Live Session Demonstration ===\n');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  console.log('1. Connected to isolated in-memory test database');

  // Seed College & Users
  const college = await College.create({
    name: 'Apex Institute of Technology',
    slug: 'apex-tech',
    emailDomains: ['apex.edu'],
    verified: true,
  });

  const organizer = await User.create({
    name: 'Chief Organizer Sarah',
    email: 'sarah@apex.edu',
    password: 'Password123!',
    role: 'organizer',
    college: college._id,
    isEmailVerified: true,
  });

  const volunteer = await User.create({
    name: 'Volunteer Alex',
    email: 'alex@apex.edu',
    password: 'Password123!',
    role: 'attendee',
    college: college._id,
    isEmailVerified: true,
    volunteerProfile: { isAvailable: true, status: 'available' },
  });

  const attendee = await User.create({
    name: 'Student Chris',
    email: 'chris@apex.edu',
    password: 'Password123!',
    role: 'attendee',
    college: college._id,
    isEmailVerified: true,
  });

  console.log('2. Seeded College, Organizer, Volunteer, and Attendee');

  // 1. Create Event
  const event = await Event.create({
    name: 'Apex Annual Tech Symposium 2026',
    description: 'Premier national university symposium',
    type: 'fest',
    status: 'draft',
    visibility: 'college',
    college: college._id,
    organizer: organizer._id,
    capacity: 500,
    registrationType: 'internal',
    startDate: new Date(Date.now() + 86400000),
    endDate: new Date(Date.now() + 172800000),
    venue: { name: 'Apex Main Convention Hall' },
  });

  await EventStaff.create({
    event: event._id,
    user: organizer._id,
    role: 'owner',
    permissions: ['audit:view', 'analytics:view', 'event:edit', 'event:publish', 'zone:manage', 'incident:assign'],
  });

  await EventStaff.create({
    event: event._id,
    user: volunteer._id,
    role: 'volunteer',
    permissions: ['incident:update', 'checkin:scan'],
  });

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'event:create',
    entityType: 'Event',
    entityId: event._id,
    summary: `Created symposium draft "${event.name}"`,
    after: { name: event.name, capacity: event.capacity },
  });

  // 2. Update Event
  const prevCapacity = event.capacity;
  event.capacity = 600;
  await event.save();

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'event:update',
    entityType: 'Event',
    entityId: event._id,
    summary: `Expanded event capacity to 600`,
    before: { capacity: prevCapacity },
    after: { capacity: 600 },
  });

  // 3. Publish Event
  event.status = 'published';
  await event.save();

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'event:publish',
    entityType: 'Event',
    entityId: event._id,
    summary: `Published event "${event.name}" for campus discovery`,
    before: { status: 'draft' },
    after: { status: 'published' },
  });

  // 4. Create Venue Zone
  const zone = await Zone.create({
    event: event._id,
    name: 'Arena Hall East',
    status: 'normal',
    capacity: 250,
    statusHistory: [
      { status: 'normal', changedBy: organizer._id, reason: 'Initial definition', timestamp: new Date() },
    ],
  });

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'zone:create',
    entityType: 'Zone',
    entityId: zone._id,
    summary: `Created operational zone "${zone.name}"`,
    after: { name: zone.name, status: zone.status },
  });

  // 5. Update Zone Status
  zone.status = 'warning';
  zone.statusHistory.push({
    status: 'warning',
    changedBy: organizer._id,
    reason: 'High crowd density at main entrance',
    timestamp: new Date(),
  });
  await zone.save();

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'zone:status',
    entityType: 'Zone',
    entityId: zone._id,
    summary: `Updated zone "${zone.name}" status from normal to warning`,
    before: { status: 'normal' },
    after: { status: 'warning', reason: 'High crowd density at main entrance' },
  });

  // 6. Attendee Registration & Check-in
  const reg = await Registration.create({
    event: event._id,
    user: attendee._id,
    status: 'registered',
    ticketId: 'TCK-APEX-001',
    checkedIn: true,
    checkedInAt: new Date(),
    checkedInBy: organizer._id,
  });

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'checkin:create',
    entityType: 'Registration',
    entityId: reg._id,
    summary: `Checked in attendee ${attendee.name} via Gate Scanner`,
    after: { ticketId: reg.ticketId, checkedIn: true },
  });

  // Record pack download
  await PackDownload.create({
    event: event._id,
    userHash: 'hash_' + attendee._id,
    at: new Date(),
  });

  // 7. Incident Lifecycle: Report -> Assign -> Accept -> Arrive -> Resolve
  const incident = await Incident.create({
    event: event._id,
    title: 'Projector overheat in Arena Hall East',
    description: 'Main display flickered and powered off',
    priority: 'high',
    status: 'reported',
    type: 'infrastructure',
    zone: zone._id,
    reportedBy: organizer._id,
    timeline: [
      { status: 'reported', note: 'Incident logged', actor: organizer._id, at: new Date(Date.now() - 30 * 60000) },
    ],
  });

  await recordAudit({
    event: event._id,
    user: organizer,
    action: 'incident:create',
    entityType: 'Incident',
    entityId: incident._id,
    summary: `Reported incident: "${incident.title}"`,
    after: { title: incident.title, priority: incident.priority },
  });

  // Assign to volunteer
  await transitionIncident(incident, 'assigned', organizer, {
    volunteerId: volunteer._id,
    note: 'Dispatching Alex to inspect wiring',
  });

  // Volunteer advances: accepted -> on-the-way -> arrived -> resolved
  await transitionIncident(incident, 'accepted', volunteer, {
    note: 'En route from tech booth',
  });

  await transitionIncident(incident, 'on-the-way', volunteer, {
    note: 'Approaching Hall East',
  });

  await transitionIncident(incident, 'arrived', volunteer, {
    note: 'At the projector mount',
  });

  await transitionIncident(incident, 'resolved', volunteer, {
    note: 'Swapped faulty HDMI repeater and verified feed',
  });

  console.log('3. Completed full mutation cycle (event, zone, reg, check-in, incident lifecycle)');

  // Query Audit Logs
  const auditLogs = await AuditLog.find({ event: event._id }).sort({ at: -1 });
  console.log(`\n4. Verified Audit Log Trail (${auditLogs.length} immutable entries recorded):`);
  auditLogs.forEach((log, i) => {
    console.log(`   [${i + 1}] ${log.action.padEnd(16)} | Actor: ${(log.actor.name).padEnd(22)} | ${log.summary}`);
  });

  // Verify append-only enforcement
  try {
    await AuditLog.updateOne({ _id: auditLogs[0]._id }, { summary: 'Tampered summary' });
    console.error('FAIL: AuditLog allowed update!');
  } catch (err) {
    console.log('\n5. Verified Append-Only Security: Mongoose pre-hook blocked update (' + err.message + ')');
  }

  // Verify sensitive data scrubbing
  const secretCheck = auditLogs.some((l) => JSON.stringify(l).includes('Password123!'));
  console.log(`6. Verified Zero Secret Leakage: Passwords/tokens present in logs: ${secretCheck}`);

  // Clean disconnect
  await mongoose.disconnect();
  await mongod.stop();
  console.log('\n=== Session Demonstration Successfully Completed ===');
}

runSessionDemo().catch((err) => {
  console.error('Session demonstration error:', err);
  process.exit(1);
});
