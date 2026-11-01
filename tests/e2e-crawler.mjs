/**
 * tests/e2e-crawler.mjs
 * Automated persona-based crawler and route verification suite.
 * Enforces G4: Runs exclusively against mongodb-memory-server, stripping MONGODB_URI.
 */
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Strip MONGODB_URI immediately
delete process.env.MONGODB_URI;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-e2e-secret-key-min-32-chars-long-secure!';

import { MongoMemoryServer } from '../server/node_modules/mongodb-memory-server/index.js';
import mongoose from '../server/node_modules/mongoose/index.js';
import bcrypt from '../server/node_modules/bcryptjs/index.js';
import jwt from '../server/node_modules/jsonwebtoken/index.js';
import { app, httpServer } from '../server/src/app.js';
import User from '../server/src/models/User.model.js';
import College from '../server/src/models/College.model.js';
import Event from '../server/src/models/Event.model.js';
import EventStaff from '../server/src/models/EventStaff.model.js';

const PORT = 5099;
const BASE_URL = `http://localhost:${PORT}`;

async function main() {
  console.log('='.repeat(60));
  console.log('EventOS Persona-Based E2E Crawler & Route Verification');
  console.log('='.repeat(60));

  const localMongodPath = path.join(
    os.homedir(),
    '.cache',
    'mongodb-binaries',
    'mongodb-win32-x86_64-windows-7.0.14',
    'bin',
    'mongod.exe'
  );

  console.log('📦 Starting in-memory MongoDB server...');
  const mongod = await MongoMemoryServer.create({
    binary: {
      version: '7.0.14',
      systemBinary: localMongodPath,
    },
  });

  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('✅ In-memory database connected.');

  // Start HTTP server
  await new Promise((resolve) => httpServer.listen(PORT, resolve));
  console.log(`🌐 Server listening on ${BASE_URL}`);

  // Create Organizations & Fixture Data
  const orgApex = await College.create({
    name: 'Apex Organization',
    slug: 'apex',
    emailDomains: ['apex.org', 'apex.example'],
    status: 'active',
  });

  const hashedPassword = await bcrypt.hash('SecurePassword123!', 10);

  // ── Persona Setup ────────────────────────────────────────────────────────
  console.log('\n👥 Bootstrapping 9 personas...');

  // 1. Anonymous (no token)
  // 2. Unverified Attendee
  const userUnverified = await User.create({
    name: 'Unverified Attendee',
    email: 'unverified@example.com',
    password: hashedPassword,
    role: 'attendee',
    isActive: true,
  });

  // 3. Verified Attendee with Organization
  const userVerifiedOrg = await User.create({
    name: 'Verified Org Attendee',
    email: 'member@apex.org',
    password: hashedPassword,
    role: 'attendee',
    college: orgApex._id,
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 4. Verified Attendee without Organization
  const userVerifiedIndep = await User.create({
    name: 'Independent Attendee',
    email: 'indep@gmail.example',
    password: hashedPassword,
    role: 'attendee',
    college: null,
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 5. Organizer with Organization
  const userOrganizerOrg = await User.create({
    name: 'Apex Lead Organizer',
    email: 'lead@apex.org',
    password: hashedPassword,
    role: 'organizer',
    college: orgApex._id,
    organizerStatus: 'approved',
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 6. Independent Organizer
  const userOrganizerIndep = await User.create({
    name: 'Independent Event Lead',
    email: 'producer@gmail.example',
    password: hashedPassword,
    role: 'organizer',
    college: null,
    organizerStatus: 'approved',
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 7. Organizer Pending Approval
  const userOrganizerPending = await User.create({
    name: 'Pending Organizer',
    email: 'applicant@newcorp.example',
    password: hashedPassword,
    role: 'organizer',
    college: null,
    organizerStatus: 'pending',
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 8. Platform Administrator
  const userAdmin = await User.create({
    name: 'System Administrator',
    email: 'admin@eventos.local',
    password: hashedPassword,
    role: 'admin',
    organizerStatus: 'approved',
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // 9. Event Staff / Volunteer
  const userStaff = await User.create({
    name: 'Event Field Volunteer',
    email: 'staff@apex.org',
    password: hashedPassword,
    role: 'organizer',
    college: orgApex._id,
    organizerStatus: 'approved',
    emailVerifiedAt: new Date(),
    isActive: true,
  });

  // Create an active public event and an active organization-only event
  const publicEvent = await Event.create({
    name: 'Annual Developer Summit 2026',
    slug: 'annual-dev-summit-2026',
    organizer: userOrganizerOrg._id,
    college: orgApex._id,
    status: 'published',
    visibility: 'public',
    eventType: 'conference',
    startDate: new Date(Date.now() + 86400000),
    endDate: new Date(Date.now() + 172800000),
    venue: { name: 'Convention Hall A' },
  });

  const orgOnlyEvent = await Event.create({
    name: 'Apex Internal Hackathon 2026',
    slug: 'apex-hackathon-2026',
    organizer: userOrganizerOrg._id,
    college: orgApex._id,
    status: 'published',
    visibility: 'college',
    eventType: 'hackathon',
    startDate: new Date(Date.now() + 86400000),
    endDate: new Date(Date.now() + 172800000),
    venue: { name: 'Main Campus Lab' },
  });

  await EventStaff.create({
    event: publicEvent._id,
    user: userStaff._id,
    role: 'volunteer',
    permissions: ['incident:view', 'incident:update', 'checkin:scan'],
  });

  // Helper to generate tokens per portal audience
  function makeToken(user, aud = 'attendee') {
    if (!user) return null;
    return jwt.sign(
      { id: user._id, role: user.role, aud, tokenVersion: user.tokenVersion || 0 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  }

  const personas = [
    { name: 'Anonymous Visitor', token: null, isOrgPortal: false },
    { name: 'Unverified Attendee', token: makeToken(userUnverified, 'attendee'), isOrgPortal: false },
    { name: 'Verified Attendee (Organization Member)', token: makeToken(userVerifiedOrg, 'attendee'), isOrgPortal: false },
    { name: 'Verified Attendee (Independent)', token: makeToken(userVerifiedIndep, 'attendee'), isOrgPortal: false },
    { name: 'Organizer (with Organization)', token: makeToken(userOrganizerOrg, 'organizer'), isOrgPortal: true },
    { name: 'Independent Organizer', token: makeToken(userOrganizerIndep, 'organizer'), isOrgPortal: true },
    { name: 'Organizer Pending Approval', token: makeToken(userOrganizerPending, 'organizer'), isOrgPortal: true },
    { name: 'Platform Administrator', token: makeToken(userAdmin, 'organizer'), isOrgPortal: true },
    { name: 'Event Staff / Volunteer', token: makeToken(userStaff, 'organizer'), isOrgPortal: true },
  ];

  console.log(`✅ ${personas.length} personas configured.`);

  // ── Route & API Crawl Definitions ──────────────────────────────────────────
  const testEndpoints = [
    { method: 'GET', path: '/health', expectedMin: 200, expectedMax: 299 },
    { method: 'GET', path: '/ready', expectedMin: 200, expectedMax: 299 },
    { method: 'GET', path: '/api/health', expectedMin: 200, expectedMax: 299 },
    { method: 'GET', path: '/api/ready', expectedMin: 200, expectedMax: 299 },
    { method: 'GET', path: '/api/events', expectedMin: 200, expectedMax: 299 },
    { method: 'GET', path: `/api/events/${publicEvent._id}`, expectedMin: 200, expectedMax: 299 },
  ];

  let passedChecks = 0;
  let failedChecks = 0;

  console.log('\n🔍 Crawling core endpoints across all personas...');

  for (const p of personas) {
    for (const ep of testEndpoints) {
      const headers = {};
      if (p.token) headers['Authorization'] = `Bearer ${p.token}`;

      const res = await fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers,
      });

      const ok = res.status >= ep.expectedMin && res.status <= ep.expectedMax;
      if (ok) {
        passedChecks++;
      } else {
        console.error(`❌ [${p.name}] ${ep.method} ${ep.path} -> Expected ${ep.expectedMin}-${ep.expectedMax}, got ${res.status}`);
        failedChecks++;
      }
    }

    // Persona-specific checks
    if (p.name === 'Anonymous Visitor') {
      // Must receive 401 when calling protected attendee me endpoint
      const res = await fetch(`${BASE_URL}/api/me/registrations`);
      if (res.status === 401) passedChecks++;
      else {
        console.error(`❌ Anonymous not blocked on /api/me/registrations: got ${res.status}`);
        failedChecks++;
      }
    }

    if (p.name === 'Platform Administrator') {
      // Admin should access /api/admin/colleges
      const res = await fetch(`${BASE_URL}/api/admin/colleges`, {
        headers: { Authorization: `Bearer ${p.token}` },
      });
      if (res.status === 200) passedChecks++;
      else {
        console.error(`❌ Admin failed to access /api/admin/colleges: got ${res.status}`);
        failedChecks++;
      }
    }

    if (p.name === 'Verified Attendee (Independent)') {
      // Must receive 404 for organization-only event (hidden event privacy)
      const res = await fetch(`${BASE_URL}/api/events/${orgOnlyEvent._id}`, {
        headers: { Authorization: `Bearer ${p.token}` },
      });
      if (res.status === 404) passedChecks++;
      else {
        console.error(`❌ Hidden event did not return 404 for unaffiliated attendee: got ${res.status}`);
        failedChecks++;
      }
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log(`Crawl Results: ${passedChecks} checks passed, ${failedChecks} failed.`);
  console.log('='.repeat(60));

  // Cleanup
  await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();

  if (failedChecks > 0) {
    console.error('❌ E2E Crawler reported failures.');
    process.exit(1);
  } else {
    console.log('🎉 E2E Crawler passed all route and persona verification checks.');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('❌ Crawler Fatal Error:', err);
  process.exit(1);
});

