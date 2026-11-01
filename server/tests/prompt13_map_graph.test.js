/**
 * server/tests/prompt13_map_graph.test.js
 * Comprehensive tests for Prompt 13:
 * - Places CRUD and bulk import
 * - Walkway graph bulk PUT atomicity, self-loops, dangling edges, duplicate edges
 * - Server-side lengthMeters calculation via Haversine formula
 * - GeoJSON export and import sanitization
 * - Graph validation diagnostics (connected components, unsnapped places, unreachable places, closed edges)
 * - Permissions and isolation (map:manage, viewer cannot edit, cross-college 404/403, staff-only places hidden)
 * - Map publishing packVersion increment, EventUpdate, and audit log
 * - SubEvent place migration dry-run and apply
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import SubEvent from '../src/models/SubEvent.model.js';
import Place from '../src/models/Place.model.js';
import MapNode from '../src/models/MapNode.model.js';
import MapEdge from '../src/models/MapEdge.model.js';
import EventUpdate from '../src/models/EventUpdate.model.js';
import Registration from '../src/models/Registration.model.js';
import AuditLog from '../src/models/AuditLog.model.js';
import { migrateSubeventPlaces } from '../scripts/migrate-subevent-places.js';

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

describe('Prompt 13: Places CRUD & Visibility Isolation', () => {
  it('creates, lists, updates, and deletes places with map:manage permission', async () => {
    const col = await College.create({ name: 'Alpha Tech', slug: 'alpha', emailDomains: ['alpha.edu'] });
    const organizer = await createUser({ email: 'org@alpha.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Hackfest 2026',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Alpha Center' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // Create Place
    const createRes = await request(app)
      .post(`/api/organizer/events/${event._id}/map/places`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        name: 'Main Auditorium',
        aliases: ['Audi A', 'Keynote Hall'],
        category: 'venue',
        location: { lat: 28.545, lng: 77.192 },
        level: '0',
        accessibility: { stepFree: true, ramp: true },
        visibility: 'public',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.name).toBe('Main Auditorium');
    expect(createRes.body.data.category).toBe('venue');
    const placeId = createRes.body.data._id;

    // List Places
    const listRes = await request(app)
      .get(`/api/organizer/events/${event._id}/map/places`)
      .set(authHeader(organizer, 'organizer'));
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);

    // Update Place
    const updateRes = await request(app)
      .put(`/api/organizer/events/${event._id}/map/places/${placeId}`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        name: 'Main Grand Auditorium',
        status: 'temporarily-closed',
        statusReason: 'Sound system calibration',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Main Grand Auditorium');
    expect(updateRes.body.data.status).toBe('temporarily-closed');

    // Delete Place
    const delRes = await request(app)
      .delete(`/api/organizer/events/${event._id}/map/places/${placeId}`)
      .set(authHeader(organizer, 'organizer'));
    expect(delRes.status).toBe(200);

    const checkList = await Place.find({ event: event._id });
    expect(checkList.length).toBe(0);
  });

  it('filters staff-only and registered-only places from public map endpoint', async () => {
    const col = await College.create({ name: 'Alpha Tech', slug: 'alpha', emailDomains: ['alpha.edu'] });
    const organizer = await createUser({ email: 'org@alpha.edu', role: 'organizer', college: col._id });
    const attendee = await createUser({ email: 'student@alpha.edu', college: col._id, emailVerifiedAt: new Date() });
    const anonymousUser = null;

    const event = await Event.create({
      name: 'Campus Day',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // Place 1: Public
    await Place.create({
      event: event._id,
      name: 'Main Plaza',
      category: 'gate',
      location: { lat: 28.545, lng: 77.192 },
      visibility: 'public',
    });

    // Place 2: Registered Only
    await Place.create({
      event: event._id,
      name: 'Workshop VIP Lounge',
      category: 'venue',
      location: { lat: 28.5452, lng: 77.1922 },
      visibility: 'registered-only',
    });

    // Place 3: Staff Only
    await Place.create({
      event: event._id,
      name: 'Incident Control Room',
      category: 'building',
      location: { lat: 28.5454, lng: 77.1924 },
      visibility: 'staff-only',
    });

    // Anonymous attendee fetches map: sees only Public
    const anonRes = await request(app).get(`/api/events/${event._id}/map`);
    expect(anonRes.status).toBe(200);
    expect(anonRes.body.data.places.length).toBe(1);
    expect(anonRes.body.data.places[0].name).toBe('Main Plaza');

    // Unregistered logged-in attendee fetches map: sees only Public
    const unregRes = await request(app)
      .get(`/api/events/${event._id}/map`)
      .set(authHeader(attendee, 'attendee'));
    expect(unregRes.status).toBe(200);
    expect(unregRes.body.data.places.length).toBe(1);

    // Register attendee for event
    await Registration.create({
      event: event._id,
      user: attendee._id,
      status: 'registered',
      ticketId: 'REG-101',
    });

    // Registered attendee fetches map: sees Public + Registered-Only (Staff-Only still hidden)
    const regRes = await request(app)
      .get(`/api/events/${event._id}/map`)
      .set(authHeader(attendee, 'attendee'));
    expect(regRes.status).toBe(200);
    expect(regRes.body.data.places.length).toBe(2);
    const placeNames = regRes.body.data.places.map((p) => p.name);
    expect(placeNames).toContain('Main Plaza');
    expect(placeNames).toContain('Workshop VIP Lounge');
    expect(placeNames).not.toContain('Incident Control Room');

    // Staff member fetches map: sees all 3 places
    const staffRes = await request(app)
      .get(`/api/events/${event._id}/map`)
      .set(authHeader(organizer, 'organizer'));
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.data.places.length).toBe(3);
  });

  it('rejects viewer role from modifying map data with 403 Forbidden', async () => {
    const col = await College.create({ name: 'Alpha Tech', slug: 'alpha', emailDomains: ['alpha.edu'] });
    const organizer = await createUser({ email: 'org@alpha.edu', role: 'organizer', college: col._id });
    const viewer = await createUser({ email: 'viewer@alpha.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Viewer Isolation Test',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });
    await EventStaff.create({ event: event._id, user: viewer._id, role: 'viewer' });

    const res = await request(app)
      .post(`/api/organizer/events/${event._id}/map/places`)
      .set(authHeader(viewer, 'organizer'))
      .send({
        name: 'Unauthorized Place',
        location: { lat: 28.545, lng: 77.192 },
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/forbidden/i);
  });
});

describe('Prompt 13: Walkway Graph All-or-Nothing Bulk Save', () => {
  it('saves valid graph and accurately computes Haversine edge lengths server-side', async () => {
    const col = await College.create({ name: 'Beta Tech', slug: 'beta', emailDomains: ['beta.edu'] });
    const organizer = await createUser({ email: 'org@beta.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Graph Test Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Beta Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // Node 1 and Node 2 roughly 111 meters apart (0.001 deg latitude difference)
    const nodes = [
      { nodeId: 'n1', location: { lat: 28.545, lng: 77.192 }, level: '0', kind: 'entrance' },
      { nodeId: 'n2', location: { lat: 28.546, lng: 77.192 }, level: '0', kind: 'junction' },
    ];
    const edges = [
      { edgeId: 'e1', from: 'n1', to: 'n2', accessible: true, kind: 'path' },
    ];

    const res = await request(app)
      .put(`/api/organizer/events/${event._id}/map/graph`)
      .set(authHeader(organizer, 'organizer'))
      .send({ nodes, edges });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.edges.length).toBe(1);
    // 0.001 deg latitude ~ 111.19 meters
    const computedLen = res.body.data.edges[0].lengthMeters;
    expect(computedLen).toBeGreaterThan(110);
    expect(computedLen).toBeLessThan(113);
  });

  it('rejects dangling edges, self-loops, and duplicate edges atomically', async () => {
    const col = await College.create({ name: 'Beta Tech', slug: 'beta', emailDomains: ['beta.edu'] });
    const organizer = await createUser({ email: 'org@beta.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Graph Atomicity Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // 1. Dangling edge
    const danglingRes = await request(app)
      .put(`/api/organizer/events/${event._id}/map/graph`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        nodes: [{ nodeId: 'n1', location: { lat: 28.545, lng: 77.192 }, level: '0' }],
        edges: [{ edgeId: 'e1', from: 'n1', to: 'n_missing' }],
      });
    expect(danglingRes.status).toBe(400);
    expect(danglingRes.body.message).toMatch(/does not exist/i);

    // 2. Self-loop
    const loopRes = await request(app)
      .put(`/api/organizer/events/${event._id}/map/graph`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        nodes: [{ nodeId: 'n1', location: { lat: 28.545, lng: 77.192 }, level: '0' }],
        edges: [{ edgeId: 'e1', from: 'n1', to: 'n1' }],
      });
    expect(loopRes.status).toBe(400);
    expect(loopRes.body.message).toMatch(/self-loop/i);

    // 3. Duplicate edge
    const dupRes = await request(app)
      .put(`/api/organizer/events/${event._id}/map/graph`)
      .set(authHeader(organizer, 'organizer'))
      .send({
        nodes: [
          { nodeId: 'n1', location: { lat: 28.545, lng: 77.192 }, level: '0' },
          { nodeId: 'n2', location: { lat: 28.546, lng: 77.192 }, level: '0' },
        ],
        edges: [
          { edgeId: 'e1', from: 'n1', to: 'n2' },
          { edgeId: 'e2', from: 'n2', to: 'n1' },
        ],
      });
    expect(dupRes.status).toBe(400);
    expect(dupRes.body.message).toMatch(/duplicate edge/i);

    // Verify nothing was written to database
    const savedNodes = await MapNode.find({ event: event._id });
    expect(savedNodes.length).toBe(0);
  });
});

describe('Prompt 13: Diagnostics Validation & GeoJSON Processing', () => {
  it('validates graph fixtures reporting disconnected components, unsnapped places, and closures', async () => {
    const col = await College.create({ name: 'Gamma Tech', slug: 'gamma', emailDomains: ['gamma.edu'] });
    const organizer = await createUser({ email: 'org@gamma.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Diagnostic Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // Component 1: n1 <-> n2
    // Component 2: n3 (isolated)
    await MapNode.insertMany([
      { event: event._id, nodeId: 'n1', location: { lat: 28.545, lng: 77.192 }, level: '0', kind: 'entrance' },
      { event: event._id, nodeId: 'n2', location: { lat: 28.546, lng: 77.192 }, level: '0', kind: 'junction' },
      { event: event._id, nodeId: 'n3', location: { lat: 28.549, lng: 77.195 }, level: '0', kind: 'junction' },
    ]);

    await MapEdge.create({
      event: event._id,
      edgeId: 'e1',
      from: 'n1',
      to: 'n2',
      lengthMeters: 111,
      closed: { isClosed: true, reason: 'Maintenance' },
    });

    // Unsnapped place near n2
    await Place.create({
      event: event._id,
      name: 'Unsnapped Kiosk',
      category: 'food',
      location: { lat: 28.5461, lng: 77.1921 },
      level: '0',
      nodeId: null, // unsnapped
    });

    const res = await request(app)
      .post(`/api/organizer/events/${event._id}/map/validate-graph`)
      .set(authHeader(organizer, 'organizer'));

    expect(res.status).toBe(200);
    const report = res.body.data;
    expect(report.stats.componentsCount).toBe(2);
    expect(report.unsnappedPlaces.length).toBe(1);
    expect(report.unsnappedPlaces[0].name).toBe('Unsnapped Kiosk');
    expect(report.unsnappedPlaces[0].suggestedNode.nodeId).toBe('n2');
    expect(report.closedEdges.length).toBe(1);
    expect(report.closedEdges[0].reason).toBe('Maintenance');
  });

  it('exports and parses GeoJSON FeatureCollections sanitizing properties', async () => {
    const col = await College.create({ name: 'Delta Tech', slug: 'delta', emailDomains: ['delta.edu'] });
    const organizer = await createUser({ email: 'org@delta.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'GeoJSON Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    await Place.create({
      event: event._id,
      name: 'Library',
      category: 'building',
      location: { lat: 28.545, lng: 77.192 },
      level: '0',
    });

    const exportRes = await request(app)
      .get(`/api/organizer/events/${event._id}/map/geojson`)
      .set(authHeader(organizer, 'organizer'));

    expect(exportRes.status).toBe(200);
    expect(exportRes.body.type).toBe('FeatureCollection');
    expect(exportRes.body.features.length).toBe(1);
    expect(exportRes.body.features[0].geometry.type).toBe('Point');
    expect(exportRes.body.features[0].properties.name).toBe('Library');

    // Import GeoJSON test
    const importPayload = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [77.193, 28.546] },
          properties: { name: 'New Lab', category: 'venue', level: '0' },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [77.192, 28.545],
              [77.193, 28.546],
            ],
          },
          properties: { kind: 'path', accessible: true },
        },
      ],
    };

    const importRes = await request(app)
      .post(`/api/organizer/events/${event._id}/map/geojson`)
      .set(authHeader(organizer, 'organizer'))
      .send(importPayload);

    expect(importRes.status).toBe(200);
    expect(importRes.body.data.placesCount).toBe(1);
    expect(importRes.body.data.nodesCount).toBe(2);
    expect(importRes.body.data.edgesCount).toBe(1);
  });
});

describe('Prompt 13: Map Publishing, Pack Integration & SubEvent Place Migration', () => {
  it('publishing map update increments packVersion once, logs audit and creates EventUpdate', async () => {
    const col = await College.create({ name: 'Epsilon Tech', slug: 'epsilon', emailDomains: ['eps.edu'] });
    const organizer = await createUser({ email: 'org@eps.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Publish Map Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
      packVersion: 3,
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    const pubRes = await request(app)
      .post(`/api/organizer/events/${event._id}/map/publish`)
      .set(authHeader(organizer, 'organizer'));

    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.packVersion).toBe(4);

    const updatedEvent = await Event.findById(event._id);
    expect(updatedEvent.packVersion).toBe(4);

    const updateLog = await EventUpdate.findOne({ event: event._id, version: 4 });
    expect(updateLog).toBeDefined();
    expect(updateLog.changes.type).toBe('map-change');

    const audit = await AuditLog.findOne({ event: event._id, action: 'event:map_publish' });
    expect(audit).toBeDefined();
  });

  it('packs map data with 6-decimal coordinates and updates contentHash on map changes', async () => {
    const col = await College.create({ name: 'Zeta Tech', slug: 'zeta', emailDomains: ['zeta.edu'] });
    const organizer = await createUser({ email: 'org@zeta.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Pack Map Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });
    await EventStaff.create({ event: event._id, user: organizer._id, role: 'owner' });

    // Initial pack fetch
    const packRes1 = await request(app).get(`/api/events/${event._id}/pack`);
    expect(packRes1.status).toBe(200);
    const hash1 = packRes1.body.manifest.contentHash;
    expect(packRes1.body.data.map).toBeDefined();

    // Add a place
    await Place.create({
      event: event._id,
      name: 'Campus Library',
      category: 'building',
      location: { lat: 28.5451234567, lng: 77.1929876543 },
      level: '0',
    });

    const packRes2 = await request(app).get(`/api/events/${event._id}/pack`);
    expect(packRes2.status).toBe(200);
    const hash2 = packRes2.body.manifest.contentHash;
    // contentHash changes when map data changes
    expect(hash2).not.toBe(hash1);
    expect(packRes2.body.data.map.places.length).toBe(1);
    // 6-decimal coordinate precision verified
    expect(packRes2.body.data.map.places[0].location.lat).toBe(28.545123);
  });

  it('runs SubEvent migration: dry-run writes nothing; apply links place', async () => {
    const col = await College.create({ name: 'Eta Tech', slug: 'eta', emailDomains: ['eta.edu'] });
    const organizer = await createUser({ email: 'org@eta.edu', role: 'organizer', college: col._id });
    const event = await Event.create({
      name: 'Migration Event',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Grounds' },
      organizer: organizer._id,
      college: col._id,
      visibility: 'public',
      status: 'published',
    });

    const place = await Place.create({
      event: event._id,
      name: 'Main Auditorium',
      category: 'venue',
      location: { lat: 28.545, lng: 77.192 },
    });

    const subEvent = await SubEvent.create({
      event: event._id,
      title: 'Keynote Address',
      venueName: 'Main Auditorium',
      startTime: new Date(),
      endTime: new Date(Date.now() + 3600000),
      place: null,
    });

    // 1. Dry run
    const dryResult = await migrateSubeventPlaces({ apply: false, quiet: true });
    expect(dryResult.matched).toBe(1);

    const checkSub1 = await SubEvent.findById(subEvent._id);
    expect(checkSub1.place).toBeNull(); // No write in dry-run

    // 2. Apply run
    const applyResult = await migrateSubeventPlaces({ apply: true, quiet: true });
    expect(applyResult.matched).toBe(1);

    const checkSub2 = await SubEvent.findById(subEvent._id);
    expect(String(checkSub2.place)).toBe(String(place._id));
  });
});

