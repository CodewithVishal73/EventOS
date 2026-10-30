import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import connectDB from './config/db.js';
import College from './models/College.model.js';
import User from './models/User.model.js';
import Event from './models/Event.model.js';
import EventStaff from './models/EventStaff.model.js';
import SubEvent from './models/SubEvent.model.js';
import Zone from './models/Zone.model.js';
import Faq from './models/Faq.model.js';
import Contact from './models/Contact.model.js';
import Registration from './models/Registration.model.js';

export async function runDemoSeed() {
  if (process.env.NODE_ENV === 'production') {
    console.error('⛔ Refusing to run demo seed in production environment!');
    process.exit(1);
  }

  await connectDB();
  console.log('🌱 Starting non-destructive demo seed...');

  // 1. Colleges
  let apexCollege = await College.findOne({ slug: 'apex' });
  if (!apexCollege) {
    apexCollege = new College({
      name: 'Apex University',
      slug: 'apex',
      emailDomains: ['apex.example'],
      allowSubdomains: true,
      status: 'active',
    });
  } else {
    apexCollege.name = 'Apex University';
    apexCollege.emailDomains = ['apex.example'];
    apexCollege.allowSubdomains = true;
    apexCollege.status = 'active';
  }
  await apexCollege.save();

  let beaconCollege = await College.findOne({ slug: 'beacon' });
  if (!beaconCollege) {
    beaconCollege = new College({
      name: 'Beacon Institute of Technology',
      slug: 'beacon',
      emailDomains: ['b.example'],
      allowSubdomains: true,
      status: 'active',
    });
  } else {
    beaconCollege.name = 'Beacon Institute of Technology';
    beaconCollege.emailDomains = ['b.example'];
    beaconCollege.allowSubdomains = true;
    beaconCollege.status = 'active';
  }
  await beaconCollege.save();

  console.log('✅ Colleges upserted: Apex University, Beacon Institute');

  // Helper for User upsert ensuring password bcrypt hash
  const upsertUser = async ({ email, name, role, college, emailVerifiedAt, isActive = true }) => {
    let user = await User.findOne({ email });
    if (!user) {
      user = new User({ email, name, role, college, emailVerifiedAt, isActive });
    } else {
      user.name = name;
      user.role = role;
      user.college = college;
      user.emailVerifiedAt = emailVerifiedAt;
      user.isActive = isActive;
    }
    user.password = 'password123'; // Triggers bcrypt pre-save hook
    await user.save();
    return user;
  };

  // 2. Demo Users
  const admin = await upsertUser({
    email: 'admin@apex.example',
    name: 'Platform Administrator',
    role: 'admin',
    college: apexCollege._id,
    emailVerifiedAt: new Date(),
  });

  const organizerApex = await upsertUser({
    email: 'organizer@apex.example',
    name: 'Apex Lead Organizer',
    role: 'organizer',
    college: apexCollege._id,
    emailVerifiedAt: new Date(),
  });

  const organizerB = await upsertUser({
    email: 'organizer@b.example',
    name: 'Beacon Operations Lead',
    role: 'organizer',
    college: beaconCollege._id,
    emailVerifiedAt: new Date(),
  });

  const studentApex = await upsertUser({
    email: 'student@apex.example',
    name: 'Aarav Patel (Apex)',
    role: 'attendee',
    college: apexCollege._id,
    emailVerifiedAt: new Date(),
  });

  const studentB = await upsertUser({
    email: 'student@b.example',
    name: 'Pooja Sharma (Beacon)',
    role: 'attendee',
    college: beaconCollege._id,
    emailVerifiedAt: new Date(),
  });

  const personalUser = await upsertUser({
    email: 'personal@gmail.example',
    name: 'Rohan Verma (Personal)',
    role: 'attendee',
    college: null,
    emailVerifiedAt: new Date(),
  });

  const unverifiedUser = await upsertUser({
    email: 'unverified@apex.example',
    name: 'Neha Gupta (Unverified)',
    role: 'attendee',
    college: null,
    emailVerifiedAt: null,
  });

  console.log('✅ Demo Users upserted (password: password123)');

  // 3. Demo Events
  const now = new Date();
  const nextWeekStart = new Date(now.getTime() + 7 * 86400000);
  const nextWeekEnd = new Date(now.getTime() + 9 * 86400000);
  const pastStart = new Date(now.getTime() - 30 * 86400000);
  const pastEnd = new Date(now.getTime() - 28 * 86400000);

  // Helper for Event upsert
  const upsertEvent = async (filter, data) => {
    return Event.findOneAndUpdate(filter, { $set: data }, { upsert: true, new: true, runValidators: true });
  };

  // Apex Public Hackathon
  const apexHackathon = await upsertEvent(
    { name: 'Apex Hackathon & Tech Summit 2026' },
    {
      name: 'Apex Hackathon & Tech Summit 2026',
      tagline: '36 Hours of Code, Circuitry, and Real-World Impact',
      description: 'The flagship inter-college hackathon hosted at Apex University Main Campus. Features tracks in AI/ML, Decentralized Systems, and Offline IoT.',
      startDate: nextWeekStart,
      endDate: nextWeekEnd,
      venue: {
        name: 'Apex Innovation Complex, Hall A',
        address: '100 Campus Drive, Apex City',
        lat: 12.9716,
        lng: 77.5946,
      },
      college: apexCollege._id,
      organizer: organizerApex._id,
      createdBy: organizerApex._id,
      visibility: 'public',
      status: 'published',
      eventType: 'hackathon',
      tags: ['hackathon', 'ai', 'iot', 'offline-first'],
      registration: {
        mode: 'internal',
        maxAttendees: 500,
        opensAt: new Date(now.getTime() - 5 * 86400000),
        closesAt: new Date(now.getTime() + 5 * 86400000),
        eligibility: 'Open to all registered college students and engineers.',
        questions: [
          {
            id: 'q_tshirt',
            label: 'T-Shirt Size',
            type: 'select',
            required: true,
            options: ['S', 'M', 'L', 'XL', 'XXL'],
          },
          {
            id: 'q_github',
            label: 'GitHub Profile or Portfolio URL',
            type: 'text',
            required: false,
            maxLength: 150,
          },
          {
            id: 'q_diet',
            label: 'Dietary Preference',
            type: 'select',
            required: true,
            options: ['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Jain'],
          },
        ],
      },
      enabledSections: {
        schedule: true,
        map: true,
        rules: true,
        faqs: true,
        documents: true,
        contacts: true,
        announcements: true,
        incidents: true,
        volunteers: true,
      },
      rules: [
        'All team members must check in with physical or EventOS signed QR passes.',
        'Code written prior to opening ceremony is strictly prohibited.',
        'Maintain academic integrity and adhere to the Campus Code of Conduct.',
      ],
    }
  );

  // Apex College-Only Robotics Cup
  await upsertEvent(
    { name: 'Apex Intra-College Robotics Cup 2026' },
    {
      name: 'Apex Intra-College Robotics Cup 2026',
      tagline: 'Autonomous line followers, robowars, and drone obstacle runs',
      description: 'Exclusive competition for Apex University enrolled students across all engineering branches.',
      startDate: new Date(now.getTime() + 14 * 86400000),
      endDate: new Date(now.getTime() + 15 * 86400000),
      venue: {
        name: 'Apex Mechanical Engineering Arena',
        address: 'Apex North Gate, Bldg 4',
        lat: 12.972,
        lng: 77.595,
      },
      college: apexCollege._id,
      organizer: organizerApex._id,
      createdBy: organizerApex._id,
      visibility: 'college',
      status: 'published',
      eventType: 'workshop',
      tags: ['robotics', 'apex-only', 'engineering'],
      registration: {
        mode: 'internal',
        maxAttendees: 150,
        opensAt: new Date(now.getTime() - 2 * 86400000),
        closesAt: new Date(now.getTime() + 12 * 86400000),
        eligibility: 'Apex University Students with valid student ID only.',
      },
    }
  );

  // Apex Draft Event
  await upsertEvent(
    { name: 'Apex Annual Cultural Fest (Planning)' },
    {
      name: 'Apex Annual Cultural Fest (Planning)',
      tagline: 'Under Planning & Budget Review',
      description: 'Three-day cultural festival featuring music, arts, and theater.',
      startDate: new Date(now.getTime() + 45 * 86400000),
      endDate: new Date(now.getTime() + 48 * 86400000),
      venue: { name: 'Main Amphitheater' },
      college: apexCollege._id,
      organizer: organizerApex._id,
      createdBy: organizerApex._id,
      visibility: 'public',
      status: 'draft',
      eventType: 'fest',
    }
  );

  // Apex Past Event
  await upsertEvent(
    { name: 'Apex Alumni Meet 2025' },
    {
      name: 'Apex Alumni Meet 2025',
      tagline: 'Reconnecting Generations of Engineers & Leaders',
      description: 'Annual gathering of Apex University graduates from the past three decades.',
      startDate: pastStart,
      endDate: pastEnd,
      venue: { name: 'Apex Heritage Hall' },
      college: apexCollege._id,
      organizer: organizerApex._id,
      createdBy: organizerApex._id,
      visibility: 'public',
      status: 'completed',
      eventType: 'fest',
    }
  );

  // Beacon College Events
  await upsertEvent(
    { name: 'Beacon Open AI Symposium 2026' },
    {
      name: 'Beacon Open AI Symposium 2026',
      tagline: 'Frontiers of Foundation Models & Real-Time Edge Inference',
      description: 'Open symposium hosted by Beacon Institute featuring keynote speakers and workshops.',
      startDate: new Date(now.getTime() + 10 * 86400000),
      endDate: new Date(now.getTime() + 11 * 86400000),
      venue: {
        name: 'Beacon Auditorium B',
        address: '42 Beacon Way, Tech City',
        lat: 13.0827,
        lng: 80.2707,
      },
      college: beaconCollege._id,
      organizer: organizerB._id,
      createdBy: organizerB._id,
      visibility: 'public',
      status: 'published',
      eventType: 'conference',
      tags: ['ai', 'symposium', 'beacon'],
      registration: {
        mode: 'internal',
        maxAttendees: 300,
        opensAt: new Date(now.getTime() - 3 * 86400000),
        closesAt: new Date(now.getTime() + 8 * 86400000),
        eligibility: 'Open to the public and all higher education institutions.',
      },
    }
  );

  console.log('✅ Demo Events upserted (Public, College-only, Draft, Past)');

  // 4. Event Staff
  await EventStaff.findOneAndUpdate(
    { event: apexHackathon._id, user: organizerApex._id },
    { $set: { role: 'owner', createdBy: admin._id } },
    { upsert: true, new: true }
  );

  // 5. Zones for Apex Hackathon
  const mainStageZone = await Zone.findOneAndUpdate(
    { event: apexHackathon._id, name: 'Main Auditorium' },
    {
      $set: {
        description: 'Keynotes, opening ceremonies, and general presentations',
        color: '#4f46e5',
        status: 'normal',
        capacity: 400,
        currentOccupancy: 85,
        position: { x: 50, y: 50, width: 200, height: 150 },
      },
    },
    { upsert: true, new: true }
  );

  const labZone = await Zone.findOneAndUpdate(
    { event: apexHackathon._id, name: 'Hacking Arena & Lab' },
    {
      $set: {
        description: 'Power pods, high-speed Wi-Fi, and team work desks',
        color: '#10b981',
        status: 'normal',
        capacity: 350,
        currentOccupancy: 120,
        position: { x: 280, y: 50, width: 300, height: 200 },
      },
    },
    { upsert: true, new: true }
  );

  // 6. SubEvents for Apex Hackathon
  await SubEvent.findOneAndUpdate(
    { event: apexHackathon._id, title: 'Opening Ceremony & Keynote' },
    {
      $set: {
        description: 'Welcome address by Vice Chancellor and announcement of sponsor challenges.',
        type: 'ceremony',
        startTime: nextWeekStart,
        endTime: new Date(nextWeekStart.getTime() + 2 * 3600000),
        venueName: 'Main Auditorium',
        zone: mainStageZone._id,
        capacity: 400,
        isPublished: true,
      },
    },
    { upsert: true, new: true }
  );

  await SubEvent.findOneAndUpdate(
    { event: apexHackathon._id, title: 'Edge AI Workshop' },
    {
      $set: {
        description: 'Hands-on session deploying lightweight neural networks to microcontrollers.',
        type: 'workshop',
        startTime: new Date(nextWeekStart.getTime() + 3 * 3600000),
        endTime: new Date(nextWeekStart.getTime() + 5 * 3600000),
        venueName: 'Hacking Arena & Lab',
        zone: labZone._id,
        capacity: 100,
        isPublished: true,
      },
    },
    { upsert: true, new: true }
  );

  // 7. FAQs
  await Faq.findOneAndUpdate(
    { event: apexHackathon._id, question: 'What hardware should I bring?' },
    {
      $set: {
        answer: 'Bring your laptop, charger, valid student ID, and any IoT development boards or hardware sensors you wish to build with. Power strips are provided at every bench.',
        category: 'Logistics',
        order: 1,
        published: true,
      },
    },
    { upsert: true, new: true }
  );

  await Faq.findOneAndUpdate(
    { event: apexHackathon._id, question: 'Does the venue have offline fallback?' },
    {
      $set: {
        answer: 'Yes! EventOS provides complete offline pack synchronization and QR entry verification even if campus fiber is interrupted.',
        category: 'Technology',
        order: 2,
        published: true,
      },
    },
    { upsert: true, new: true }
  );

  // 8. Contacts
  await Contact.findOneAndUpdate(
    { event: apexHackathon._id, email: 'help@apex.example' },
    {
      $set: {
        name: 'Operations Command Desk',
        role: 'General Inquiries & Logistics',
        committee: 'Core Organizing Committee',
        phone: '+1 555 019 2831',
        visibility: 'public',
        order: 1,
      },
    },
    { upsert: true, new: true }
  );

  await Contact.findOneAndUpdate(
    { event: apexHackathon._id, email: 'medical@apex.example' },
    {
      $set: {
        name: 'Apex Campus Medical Response',
        role: 'Emergency First Aid',
        committee: 'Health & Safety',
        phone: '+1 555 019 9999',
        visibility: 'registered-only',
        order: 2,
      },
    },
    { upsert: true, new: true }
  );

  // 9. Confirmed Registration for Demo Attendee
  await Registration.findOneAndUpdate(
    { event: apexHackathon._id, user: studentApex._id },
    {
      $set: {
        status: 'registered',
        ticketId: 'APEX-DEMO-TICKET-001',
        answers: [
          { questionId: 'q_tshirt', questionLabel: 'T-Shirt Size', answer: 'L' },
          { questionId: 'q_github', questionLabel: 'GitHub Profile or Portfolio URL', answer: 'https://github.com/aarav-patel' },
          { questionId: 'q_diet', questionLabel: 'Dietary Preference', answer: 'Vegetarian' },
        ],
      },
    },
    { upsert: true, new: true }
  );

  console.log('✅ Demo SubEvents, Zones, FAQs, Contacts, and Registration upserted.');
  console.log('\n============================================================');
  console.log('🎉 DEMO SEED COMPLETED SUCCESSFULLY');
  console.log('============================================================');
  console.log('All demo credentials password: "password123"\n');
  console.log('👑 Admin:      admin@apex.example');
  console.log('🎯 Organizer:  organizer@apex.example (Apex University)');
  console.log('🎯 Organizer:  organizer@b.example (Beacon Institute)');
  console.log('🎟️ Attendee:   student@apex.example (Verified, Apex)');
  console.log('🎟️ Attendee:   student@b.example (Verified, Beacon)');
  console.log('🎟️ Attendee:   personal@gmail.example (Verified, Independent)');
  console.log('⚠️ Attendee:   unverified@apex.example (Unverified)');
  console.log('============================================================\n');

  return { apexCollege, beaconCollege, organizerApex, organizerB, studentApex };
}

// Auto-run if executed directly
if (process.argv[1] && process.argv[1].endsWith('seedDemo.js')) {
  runDemoSeed()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Demo seed failed:', err);
      process.exit(1);
    });
}
