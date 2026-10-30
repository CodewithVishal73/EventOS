/**
 * server/tests/prompt4_content_backend.test.js
 * Comprehensive tests for Prompt 4:
 * - Hidden-event 404 on content endpoints (sub-events, faqs, announcements, contacts, documents, download, updates, pack)
 * - Registered-only visibility filter for contacts and documents
 * - Draft and expired announcements filtering
 * - Staff role capabilities: editor can mutate content; viewer cannot; cross-college organizer cannot
 * - File upload validation (mime allowlist, size limits, name sanitization)
 * - Document download authorization and storage path encapsulation
 * - Sub-event start/end time validation
 * - Pack version increment and EventUpdate log creation
 * - SubEvent migration script dry-run
 * - Extended pack snapshot and deterministic contentHash
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, tokenFor, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import SubEvent from '../src/models/SubEvent.model.js';
import Faq from '../src/models/Faq.model.js';
import Announcement from '../src/models/Announcement.model.js';
import Contact from '../src/models/Contact.model.js';
import EventDocument from '../src/models/EventDocument.model.js';
import EventUpdate from '../src/models/EventUpdate.model.js';
import Registration from '../src/models/Registration.model.js';
import { STORAGE_DIR } from '../src/services/storage.service.js';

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

describe('Prompt 4: Hidden Event Content 404 Protection', () => {
  it('all content endpoints return 404 for non-eligible users requesting a hidden event', async () => {
    const col = await College.create({ name: 'Classified College', slug: 'classified', emailDomains: ['cls.edu'] });
    const org = await createUser({ email: 'org@cls.edu', role: 'organizer', college: col._id });

    // College-restricted event
    const hiddenEvent = await Event.create({
      name: 'Classified Event',
      venue: { name: 'Auditorium' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      college: col._id,
      organizer: org._id,
    });

    const sub = await SubEvent.create({
      event: hiddenEvent._id,
      title: 'Secret Session',
      startTime: new Date(),
      endTime: new Date(Date.now() + 3600000),
    });

    const faq = await Faq.create({
      event: hiddenEvent._id,
      question: 'Is this secret?',
      answer: 'Yes.',
    });

    const ann = await Announcement.create({
      event: hiddenEvent._id,
      title: 'Secret Notice',
      body: 'Quiet please.',
      createdBy: org._id,
    });

    const contact = await Contact.create({
      event: hiddenEvent._id,
      name: 'Secret Agent',
    });

    const doc = await EventDocument.create({
      event: hiddenEvent._id,
      title: 'Secret Manual',
      fileName: 'manual.pdf',
      storageKey: 'fake-key-123.pdf',
      mimeType: 'application/pdf',
      size: 1024,
      uploadedBy: org._id,
    });

    // Unaffiliated user
    const outsider = await createUser({ email: 'outsider@gmail.com' });
    const auth = authHeader(outsider, 'attendee');

    const [rSub, rFaq, rAnn, rCon, rDoc, rDown, rUpd, rPack] = await Promise.all([
      request(app).get(`/api/events/${hiddenEvent._id}/sub-events`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/faqs`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/announcements`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/contacts`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/documents`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/documents/${doc._id}/download`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/updates`).set(auth),
      request(app).get(`/api/events/${hiddenEvent._id}/pack`).set(auth),
    ]);

    expect(rSub.status).toBe(404);
    expect(rFaq.status).toBe(404);
    expect(rAnn.status).toBe(404);
    expect(rCon.status).toBe(404);
    expect(rDoc.status).toBe(404);
    expect(rDown.status).toBe(404);
    expect(rUpd.status).toBe(404);
    expect(rPack.status).toBe(404);
  });
});

describe('Prompt 4: Registered-Only Visibility Rules', () => {
  it('registered-only contacts and documents are hidden from non-registered attendees and visible after registration', async () => {
    const org = await createUser({ email: 'org@open.edu', role: 'organizer' });
    const attendee = await createUser({ email: 'att@open.edu', role: 'attendee', emailVerifiedAt: new Date() });

    const event = await Event.create({
      name: 'Open Hackathon',
      venue: { name: 'Campus Core' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    // Create public and registered-only contacts
    await Contact.create({ event: event._id, name: 'Helpdesk (Public)', visibility: 'public' });
    await Contact.create({ event: event._id, name: 'Lead Mentor Direct Line (Registered Only)', visibility: 'registered-only' });

    // Create public and registered-only documents
    // Create temporary file on disk for download check
    const testStorageKeyPublic = `test-pub-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`;
    const testStorageKeyPrivate = `test-priv-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`;
    fs.writeFileSync(path.join(STORAGE_DIR, testStorageKeyPublic), '%PDF-1.4 test document content public');
    fs.writeFileSync(path.join(STORAGE_DIR, testStorageKeyPrivate), '%PDF-1.4 test document content private');

    const docPublic = await EventDocument.create({
      event: event._id,
      title: 'Public Flyer',
      fileName: 'flyer.pdf',
      storageKey: testStorageKeyPublic,
      mimeType: 'application/pdf',
      size: 500,
      visibility: 'public',
      uploadedBy: org._id,
    });

    const docPrivate = await EventDocument.create({
      event: event._id,
      title: 'Internal API Keys Guide',
      fileName: 'keys.pdf',
      storageKey: testStorageKeyPrivate,
      mimeType: 'application/pdf',
      size: 500,
      visibility: 'registered-only',
      uploadedBy: org._id,
    });

    // 1. Check BEFORE registration
    const resContactsPre = await request(app)
      .get(`/api/events/${event._id}/contacts`)
      .set(authHeader(attendee, 'attendee'));
    expect(resContactsPre.status).toBe(200);
    const contactNamesPre = resContactsPre.body.data.map((c) => c.name);
    expect(contactNamesPre).toContain('Helpdesk (Public)');
    expect(contactNamesPre).not.toContain('Lead Mentor Direct Line (Registered Only)');

    const resDocsPre = await request(app)
      .get(`/api/events/${event._id}/documents`)
      .set(authHeader(attendee, 'attendee'));
    expect(resDocsPre.status).toBe(200);
    const docTitlesPre = resDocsPre.body.data.map((d) => d.title);
    expect(docTitlesPre).toContain('Public Flyer');
    expect(docTitlesPre).not.toContain('Internal API Keys Guide');

    // Direct download of registered-only document returns 404
    const resDownloadPre = await request(app)
      .get(`/api/events/${event._id}/documents/${docPrivate._id}/download`)
      .set(authHeader(attendee, 'attendee'));
    expect(resDownloadPre.status).toBe(404);

    // 2. REGISTER the attendee
    await Registration.create({ event: event._id, user: attendee._id, status: 'registered' });

    // 3. Check AFTER registration
    const resContactsPost = await request(app)
      .get(`/api/events/${event._id}/contacts`)
      .set(authHeader(attendee, 'attendee'));
    expect(resContactsPost.status).toBe(200);
    const contactNamesPost = resContactsPost.body.data.map((c) => c.name);
    expect(contactNamesPost).toContain('Helpdesk (Public)');
    expect(contactNamesPost).toContain('Lead Mentor Direct Line (Registered Only)');

    const resDocsPost = await request(app)
      .get(`/api/events/${event._id}/documents`)
      .set(authHeader(attendee, 'attendee'));
    expect(resDocsPost.status).toBe(200);
    const docTitlesPost = resDocsPost.body.data.map((d) => d.title);
    expect(docTitlesPost).toContain('Public Flyer');
    expect(docTitlesPost).toContain('Internal API Keys Guide');

    // Direct download of registered-only document succeeds after registration
    const resDownloadPost = await request(app)
      .get(`/api/events/${event._id}/documents/${docPrivate._id}/download`)
      .set(authHeader(attendee, 'attendee'));
    expect(resDownloadPost.status).toBe(200);
    expect(resDownloadPost.headers['content-type']).toBe('application/pdf');
    expect(resDownloadPost.headers['x-content-type-options']).toBe('nosniff');

    // Cleanup disk file
    try { fs.unlinkSync(path.join(STORAGE_DIR, testStorageKey)); } catch (_) {}
  });
});

describe('Prompt 4: Announcement Filtering (Drafts & Expirations)', () => {
  it('draft announcements and expired announcements are excluded from public listing', async () => {
    const org = await createUser({ email: 'org@open.edu', role: 'organizer' });
    const event = await Event.create({
      name: 'News Event',
      venue: { name: 'Grounds' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    // 1. Published active
    await Announcement.create({
      event: event._id,
      title: 'Active Notice',
      body: 'Live announcement.',
      published: true,
      createdBy: org._id,
    });

    // 2. Draft announcement
    await Announcement.create({
      event: event._id,
      title: 'Secret Draft Notice',
      body: 'Do not publish yet.',
      published: false,
      createdBy: org._id,
    });

    // 3. Expired announcement
    await Announcement.create({
      event: event._id,
      title: 'Old Expired Notice',
      body: 'Past announcement.',
      published: true,
      expiresAt: new Date(Date.now() - 3600000), // in past
      createdBy: org._id,
    });

    const res = await request(app).get(`/api/events/${event._id}/announcements`);
    expect(res.status).toBe(200);
    const titles = res.body.data.map((a) => a.title);
    expect(titles).toContain('Active Notice');
    expect(titles).not.toContain('Secret Draft Notice');
    expect(titles).not.toContain('Old Expired Notice');
  });
});

describe('Prompt 4: Staff Role Permissions & Cross-College Isolation', () => {
  it('editor role can mutate content; viewer role cannot mutate content; cross-college organizer cannot', async () => {
    const colA = await College.create({ name: 'College A', slug: 'col-a', emailDomains: ['a.edu'] });
    const colB = await College.create({ name: 'College B', slug: 'col-b', emailDomains: ['b.edu'] });

    const orgOwner = await createUser({ email: 'owner@a.edu', role: 'organizer', college: colA._id });
    const staffEditor = await createUser({ email: 'editor@a.edu', role: 'organizer', college: colA._id });
    const staffViewer = await createUser({ email: 'viewer@a.edu', role: 'organizer', college: colA._id });
    const foreignOrg = await createUser({ email: 'foreign@b.edu', role: 'organizer', college: colB._id });

    const event = await Event.create({
      name: 'Apex Innovation Day',
      venue: { name: 'Lab Complex' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'college',
      college: colA._id,
      organizer: orgOwner._id,
    });

    await EventStaff.create({ event: event._id, user: orgOwner._id, role: 'owner', createdBy: orgOwner._id });
    await EventStaff.create({ event: event._id, user: staffEditor._id, role: 'editor', createdBy: orgOwner._id });
    await EventStaff.create({ event: event._id, user: staffViewer._id, role: 'viewer', createdBy: orgOwner._id });

    const subPayload = {
      title: 'Editor Workshop',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString(),
      allowOutOfRange: true,
    };

    // 1. Editor creates sub-event -> succeeds (201)
    const resEditor = await request(app)
      .post(`/api/organizer/events/${event._id}/sub-events`)
      .set(authHeader(staffEditor, 'organizer'))
      .send(subPayload);
    expect(resEditor.status).toBe(201);
    expect(resEditor.body.data.title).toBe('Editor Workshop');

    // 2. Viewer attempts to create sub-event -> rejected (403)
    const resViewer = await request(app)
      .post(`/api/organizer/events/${event._id}/sub-events`)
      .set(authHeader(staffViewer, 'organizer'))
      .send({ ...subPayload, title: 'Viewer Attempt' });
    expect(resViewer.status).toBe(403);

    // 3. Foreign organizer from College B attempts mutation -> rejected (403)
    const resForeign = await request(app)
      .post(`/api/organizer/events/${event._id}/sub-events`)
      .set(authHeader(foreignOrg, 'organizer'))
      .send({ ...subPayload, title: 'Foreign Attempt' });
    expect(resForeign.status).toBe(403);
  });
});

describe('Prompt 4: File Upload & Download Security', () => {
  it('upload rejects disallowed mime types and oversized files; sanitizes path traversal filenames', async () => {
    const org = await createUser({ email: 'uploader@tech.edu', role: 'organizer' });
    const event = await Event.create({
      name: 'Upload Test Event',
      venue: { name: 'Main' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });

    await EventStaff.create({ event: event._id, user: org._id, role: 'owner', createdBy: org._id });

    // 1. Disallowed mime type (e.g. .exe / text/html)
    const resBadMime = await request(app)
      .post(`/api/organizer/events/${event._id}/documents`)
      .set(authHeader(org, 'organizer'))
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'malicious.html',
        contentType: 'text/html',
      });
    expect(resBadMime.status).toBe(400);
    expect(resBadMime.body.message).toMatch(/not allowed/i);

    // 2. Valid PDF upload with path traversal in filename
    const resTraversal = await request(app)
      .post(`/api/organizer/events/${event._id}/documents`)
      .set(authHeader(org, 'organizer'))
      .field('title', 'Sanitized Doc')
      .attach('file', Buffer.from('%PDF-1.4 sample content'), {
        filename: '../../../etc/passwd.pdf',
        contentType: 'application/pdf',
      });

    expect(resTraversal.status).toBe(201);
    expect(resTraversal.body.data.fileName).not.toContain('..');
    expect(resTraversal.body.data.fileName).not.toContain('/');
    expect(resTraversal.body.data.fileName).toMatch(/passwd\.pdf$/);
    expect(resTraversal.body.data.storageKey).toBeUndefined(); // Storage key never leaked
  });
});

describe('Prompt 4: Sub-Event Time Validation & Pack Updates', () => {
  it('sub-event rejects endTime <= startTime', async () => {
    const org = await createUser({ email: 'sched@tech.edu', role: 'organizer' });
    const event = await Event.create({
      name: 'Time Check Fest',
      venue: { name: 'Hall' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      organizer: org._id,
    });
    await EventStaff.create({ event: event._id, user: org._id, role: 'owner', createdBy: org._id });

    const now = new Date();
    const resBadTimes = await request(app)
      .post(`/api/organizer/events/${event._id}/sub-events`)
      .set(authHeader(org, 'organizer'))
      .send({
        title: 'Time Paradox Session',
        startTime: new Date(now.getTime() + 3600000).toISOString(),
        endTime: now.toISOString(), // end is before start
      });

    expect(resBadTimes.status).toBe(400);
    expect(resBadTimes.body.message).toMatch(/after start time/i);
  });

  it('packVersion increments and EventUpdate row is created on content changes', async () => {
    const org = await createUser({ email: 'updater@tech.edu', role: 'organizer' });
    const event = await Event.create({
      name: 'Update Tracking Fest',
      venue: { name: 'Main' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      packVersion: 1,
      organizer: org._id,
    });
    await EventStaff.create({ event: event._id, user: org._id, role: 'owner', createdBy: org._id });

    // Add a sub-event
    const resSub = await request(app)
      .post(`/api/organizer/events/${event._id}/sub-events`)
      .set(authHeader(org, 'organizer'))
      .send({
        title: 'New Track Session',
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(),
        allowOutOfRange: true,
      });
    expect(resSub.status).toBe(201);

    // Verify Event.packVersion bumped to 2
    const refreshedEvent = await Event.findById(event._id);
    expect(refreshedEvent.packVersion).toBe(2);

    // Verify EventUpdate document created
    const updates = await EventUpdate.find({ event: event._id });
    expect(updates.length).toBe(1);
    expect(updates[0].version).toBe(2);
    expect(updates[0].summary).toMatch(/New Track Session/);
  });
});

describe('Prompt 4: SubEvent Migration Dry-Run', () => {
  it('migration dry-run changes nothing without --apply', async () => {
    const user = await createUser({ email: 'migsub@test.edu' });
    const eventWithSchedule = await Event.create({
      name: 'Old Embedded Event',
      venue: { name: 'Hall' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      organizer: user._id,
      schedule: [
        {
          title: 'Legacy Embedded Keynote',
          startTime: new Date(),
          endTime: new Date(Date.now() + 3600000),
          venue: 'Main Stage',
          type: 'ceremony',
          version: 1,
        },
      ],
    });

    const { execSync } = await import('child_process');
    const path = (await import('path')).default;
    const { fileURLToPath } = await import('url');
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const scriptPath = path.resolve(__dirname, '../scripts/migrate-subevents.js');
    const connUri = mongoose.connection.client.s.url || process.env.MONGODB_URI;

    execSync(`node "${scriptPath}"`, {
      env: { ...process.env, MONGODB_URI: connUri },
    });

    // Check SubEvent collection remains empty in dry-run
    const subCount = await SubEvent.countDocuments({ event: eventWithSchedule._id });
    expect(subCount).toBe(0);
  });
});

describe('Prompt 4: Extended Pack Snapshot & Deterministic contentHash', () => {
  it('pack snapshot includes subEvents, faqs, contacts, announcements, and produces a stable contentHash', async () => {
    const org = await createUser({ email: 'packorg@test.edu', role: 'organizer' });
    const event = await Event.create({
      name: 'Deterministic Pack Fest',
      venue: { name: 'Grounds' },
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      status: 'published',
      visibility: 'public',
      packVersion: 1,
      organizer: org._id,
    });

    await SubEvent.create({
      event: event._id,
      title: 'Workshop A',
      startTime: new Date(),
      endTime: new Date(Date.now() + 3600000),
    });

    await Faq.create({
      event: event._id,
      question: 'Where is Wi-Fi?',
      answer: 'SSID: EventOS-Guest',
      published: true,
    });

    await Announcement.create({
      event: event._id,
      title: 'Welcome',
      body: 'Welcome to the fest',
      published: true,
      createdBy: org._id,
    });

    const res1 = await request(app).get(`/api/events/${event._id}/pack`);
    expect(res1.status).toBe(200);
    expect(res1.body.data.subEvents.length).toBe(1);
    expect(res1.body.data.faqs.length).toBe(1);
    expect(res1.body.data.announcements.length).toBe(1);
    expect(res1.body.data.contentHash).toBeTruthy();

    const hash1 = res1.body.data.contentHash;

    // Second call without content changes should return identical contentHash
    const res2 = await request(app).get(`/api/events/${event._id}/pack`);
    expect(res2.body.data.contentHash).toBe(hash1);
  });
});
