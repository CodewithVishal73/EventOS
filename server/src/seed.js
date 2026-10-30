import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import User from './models/User.model.js';
import College from './models/College.model.js';
import Event from './models/Event.model.js';
import Zone from './models/Zone.model.js';
import Volunteer from './models/Volunteer.model.js';
import Incident from './models/Incident.model.js';
import EventStaff from './models/EventStaff.model.js';
import EmailVerification from './models/EmailVerification.model.js';
import OrganizerInvite from './models/OrganizerInvite.model.js';
import Registration from './models/Registration.model.js';
import EventAccess from './models/EventAccess.model.js';
import SubEvent from './models/SubEvent.model.js';
import Faq from './models/Faq.model.js';
import Announcement from './models/Announcement.model.js';
import Contact from './models/Contact.model.js';
import EventDocument from './models/EventDocument.model.js';
import EventUpdate from './models/EventUpdate.model.js';
import crypto from 'crypto';

// ── Safety guard ──────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  console.error('\n❌ seed.js refused: NODE_ENV=production. Never seed a production database.\n');
  process.exit(1);
}

const hasConfirm = process.argv.includes('--confirm');
if (!hasConfirm) {
  console.error('\n⚠️  WARNING: seed.js DELETES ALL DATA in the eventos database.');
  console.error('   Run again with the --confirm flag to proceed:');
  console.error('   node src/seed.js --confirm\n');
  process.exit(1);
}

async function seedData() {
  await connectDB();
  console.log('🧹 Clearing old test data...');
  await Promise.all([
    User.deleteMany({}),
    College.deleteMany({}),
    Event.deleteMany({}),
    Zone.deleteMany({}),
    Volunteer.deleteMany({}),
    Incident.deleteMany({}),
    EventStaff.deleteMany({}),
    EmailVerification.deleteMany({}),
    OrganizerInvite.deleteMany({}),
    Registration.deleteMany({}),
    EventAccess.deleteMany({}),
    SubEvent.deleteMany({}),
    Faq.deleteMany({}),
    Announcement.deleteMany({}),
    Contact.deleteMany({}),
    EventDocument.deleteMany({}),
    EventUpdate.deleteMany({}),
  ]);

  console.log('🏛️ Creating colleges...');
  const collegeA = await College.create({
    name: 'College A (Apex Tech)',
    slug: 'college-a',
    emailDomains: ['a.edu.example'],
    allowSubdomains: false,
    status: 'active',
  });

  const collegeB = await College.create({
    name: 'College B (Beacon University)',
    slug: 'college-b',
    emailDomains: ['b.edu.example'],
    allowSubdomains: true,
    status: 'active',
  });

  console.log('👤 Creating accounts...');
  // Admin account
  const admin = await User.create({
    name: 'Platform Admin',
    email: 'admin@system.test',
    password: 'password123',
    role: 'admin',
    college: null,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 00000',
  });

  // Organizers per college
  const organizerA = await User.create({
    name: 'Sarah Chen (Lead Ops A)',
    email: 'organizer@a.edu.example',
    password: 'password123',
    role: 'organizer',
    college: collegeA._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 43210',
  });

  const organizerB = await User.create({
    name: 'Marcus Vance (Lead Ops B)',
    email: 'organizer@b.edu.example',
    password: 'password123',
    role: 'organizer',
    college: collegeB._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 43220',
  });

  // Additional ops staff user
  const opsUserA = await User.create({
    name: 'Kenji Sato (Ops Staff A)',
    email: 'kenji.ops@a.edu.example',
    password: 'password123',
    role: 'organizer',
    college: collegeA._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 43215',
  });

  // Attendees
  const verifiedUserA = await User.create({
    name: 'Aarav Patel (College A)',
    email: 'aarav@a.edu.example',
    password: 'password123',
    role: 'attendee',
    college: collegeA._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 11111',
  });

  const verifiedUserB = await User.create({
    name: 'Pooja Iyer (Subdomain B)',
    email: 'pooja@cs.b.edu.example',
    password: 'password123',
    role: 'attendee',
    college: collegeB._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 22222',
  });

  const personalUser = await User.create({
    name: 'Rohan Gupta (Personal Gmail)',
    email: 'rohan@gmail.example',
    password: 'password123',
    role: 'attendee',
    college: null,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 33333',
  });

  const unverifiedUser = await User.create({
    name: 'Neha Sen (Unverified)',
    email: 'neha@unverified.example',
    password: 'password123',
    role: 'attendee',
    college: null,
    emailVerifiedAt: null,
    phone: '+91 98765 44444',
  });

  // Attendees acting as volunteers
  const volunteerA = await User.create({
    name: 'Arjun Mehta (Volunteer A)',
    email: 'arjun@a.edu.example',
    password: 'password123',
    role: 'attendee',
    college: collegeA._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 43211',
  });

  const volunteerB = await User.create({
    name: 'Priya Sharma (Volunteer B)',
    email: 'priya@b.edu.example',
    password: 'password123',
    role: 'attendee',
    college: collegeB._id,
    emailVerifiedAt: new Date(),
    phone: '+91 98765 43212',
  });

  console.log('🎪 Creating event visibility matrix...');

  const now = new Date();
  const futureStart = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
  const futureEnd = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const pastStart = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const pastEnd = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000);

  // Helper to create full event lifecycle
  const createCollegeEvents = async (college, organizer, volunteer, otherAttendee) => {
    // 1. Public Live Event
    const pubEvent = await Event.create({
      name: `${college.name} - Annual Hackathon`,
      tagline: 'Innovate Without Limits',
      description: 'Major open-to-all technology hackathon with offline resilience labs.',
      venue: { name: 'Innovation Complex & Hall 1', address: 'Campus Core', lat: 12.97, lng: 77.59, mapUrl: '' },
      organizer: organizer._id,
      createdBy: organizer._id,
      college: college._id,
      startDate: futureStart,
      endDate: futureEnd,
      status: 'live',
      visibility: 'public',
      eventType: 'hackathon',
      tags: ['hackathon', 'tech', 'public'],
      packVersion: 1,
      registration: { mode: 'internal', maxAttendees: 500 },
      schedule: [
        {
          title: 'Opening Keynote',
          venue: 'Hall 1',
          startTime: futureStart,
          endTime: new Date(futureStart.getTime() + 2 * 3600000),
          type: 'ceremony',
          version: 1,
        },
      ],
    });

    // 2. College-restricted Published Event
    const colEvent = await Event.create({
      name: `${college.name} - Internal Symposium`,
      tagline: 'Exclusive Student & Faculty Forum',
      description: 'Restricted academic and research presentation symposium.',
      venue: { name: 'Main Auditorium', address: 'Central Block' },
      organizer: organizer._id,
      createdBy: organizer._id,
      college: college._id,
      startDate: futureStart,
      endDate: futureEnd,
      status: 'published',
      visibility: 'college',
      eventType: 'conference',
      tags: ['symposium', 'academic'],
      registration: { mode: 'internal', maxAttendees: 200 },
    });

    // 3. Private Published Event (Invite-only)
    const privEvent = await Event.create({
      name: `${college.name} - Leadership Summit`,
      tagline: 'Closed-door Operations & Governance',
      description: 'Private strategy summit for selected delegates.',
      venue: { name: 'Executive Council Room', address: 'Admin Wing' },
      organizer: organizer._id,
      createdBy: organizer._id,
      college: college._id,
      startDate: futureStart,
      endDate: futureEnd,
      status: 'published',
      visibility: 'private',
      eventType: 'workshop',
      tags: ['private', 'leadership'],
      registration: { mode: 'internal', maxAttendees: 50 },
    });

    // 4. Draft Event
    const draftEvent = await Event.create({
      name: `${college.name} - Upcoming Robotics Expo (Draft)`,
      tagline: 'Under Planning',
      description: 'Draft planning shell for spring robotics display.',
      venue: { name: 'Robotics Center', address: 'Tech Park' },
      organizer: organizer._id,
      createdBy: organizer._id,
      college: college._id,
      startDate: futureStart,
      endDate: futureEnd,
      status: 'draft',
      visibility: 'college',
      eventType: 'exhibition',
    });

    // 5. Completed Event
    const pastEvent = await Event.create({
      name: `${college.name} - Winter Sports Carnival`,
      tagline: 'Celebrating Athletics',
      description: 'Annual inter-department sports tournament.',
      venue: { name: 'University Stadium', address: 'East Grounds' },
      organizer: organizer._id,
      createdBy: organizer._id,
      college: college._id,
      startDate: pastStart,
      endDate: pastEnd,
      status: 'completed',
      visibility: 'public',
      eventType: 'sports',
    });

    // EventStaff assignments
    await EventStaff.create({ event: pubEvent._id, user: organizer._id, role: 'owner', createdBy: admin._id });
    await EventStaff.create({ event: pubEvent._id, user: volunteer._id, role: 'volunteer', createdBy: organizer._id });
    await EventStaff.create({ event: colEvent._id, user: organizer._id, role: 'owner', createdBy: admin._id });
    await EventStaff.create({ event: privEvent._id, user: organizer._id, role: 'owner', createdBy: admin._id });

    // Registrations
    await Registration.create({
      event: pubEvent._id,
      user: otherAttendee._id,
      status: 'registered',
      ticketId: crypto.randomBytes(16).toString('hex'),
    });

    // Private access invitation
    await EventAccess.create({
      event: privEvent._id,
      user: otherAttendee._id,
      email: otherAttendee.email,
      invitedBy: organizer._id,
    });

    // Zones for public event
    const zone1 = await Zone.create({
      event: pubEvent._id,
      name: 'Main Stage Area',
      description: 'Primary arena & presentation space',
      status: 'normal',
      assignedVolunteers: [volunteer._id],
    });

    // Volunteer availability record
    await Volunteer.create({
      user: volunteer._id,
      event: pubEvent._id,
      zone: zone1._id,
      zoneName: zone1.name,
      availability: 'available',
    });

    // Incidents in different states
    const inc1 = await Incident.create({
      event: pubEvent._id,
      reportedBy: otherAttendee._id,
      title: 'Projector display glitch in Hall 1',
      description: 'Flickering HDMI connection',
      location: 'Hall 1 Podium',
      type: 'infrastructure',
      priority: 'medium',
      status: 'reported',
      timeline: [{ status: 'reported', note: 'Reported by attendee', updatedBy: otherAttendee._id }],
    });

    const inc2 = await Incident.create({
      event: pubEvent._id,
      reportedBy: otherAttendee._id,
      assignedTo: volunteer._id,
      title: 'Power strip overload near desk 4',
      description: 'Breaker tripped on laptop table',
      location: 'Row 4 Desk',
      type: 'infrastructure',
      priority: 'high',
      status: 'assigned',
      timeline: [
        { status: 'reported', note: 'Reported', updatedBy: otherAttendee._id },
        { status: 'assigned', note: 'Assigned to volunteer', updatedBy: organizer._id },
      ],
    });

    const inc3 = await Incident.create({
      event: pubEvent._id,
      reportedBy: otherAttendee._id,
      assignedTo: volunteer._id,
      title: 'Water spill near entrance',
      description: 'Slippery floor, needs housekeeping',
      location: 'Main Entry',
      type: 'infrastructure',
      priority: 'low',
      status: 'resolved',
      resolvedAt: new Date(),
      resolutionNote: 'Floor mopped and caution sign removed',
      timeline: [
        { status: 'reported', note: 'Reported', updatedBy: otherAttendee._id },
        { status: 'assigned', note: 'Assigned', updatedBy: organizer._id },
        { status: 'accepted', note: 'Acknowledged', updatedBy: volunteer._id },
        { status: 'on-the-way', note: 'Fetching mop', updatedBy: volunteer._id },
        { status: 'arrived', note: 'Cleaning up', updatedBy: volunteer._id },
        { status: 'resolved', note: 'Resolved cleanly', updatedBy: volunteer._id },
      ],
    });

    return { pubEvent, colEvent, privEvent, draftEvent, pastEvent };
  };

  console.log('🏛️ Seeding College A event matrix...');
  await createCollegeEvents(collegeA, organizerA, volunteerA, verifiedUserA);

  console.log('🏛️ Seeding College B event matrix...');
  await createCollegeEvents(collegeB, organizerB, volunteerB, verifiedUserB);

  console.log('\n✨ Database seeding complete!');
  console.log('==================================================');
  console.log('DEMO ACCOUNTS (all passwords: password123):');
  console.log('--------------------------------------------------');
  console.log('  👑 Platform Admin:        admin@system.test');
  console.log('  🎯 Organizer (College A):  organizer@a.edu.example');
  console.log('  🎯 Organizer (College B):  organizer@b.edu.example');
  console.log('  🎟️ Verified A Attendee:   aarav@a.edu.example (College A)');
  console.log('  🎟️ Verified B Attendee:   pooja@cs.b.edu.example (College B via subdomain)');
  console.log('  🌐 Personal Attendee:     rohan@gmail.example (unaffiliated)');
  console.log('  ⏳ Unverified Attendee:   neha@unverified.example (unverified)');
  console.log('==================================================\n');

  await mongoose.disconnect();
}

seedData().catch((err) => {
  console.error('❌ Seeding error:', err);
  process.exit(1);
});
