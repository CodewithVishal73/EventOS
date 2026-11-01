import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import SubEvent from '../src/models/SubEvent.model.js';
import Place from '../src/models/Place.model.js';
import UserAgendaItem from '../src/models/UserAgendaItem.model.js';

let app;

describe('Prompt 15: Navigation & Personal Agenda ("My Day") Backend Suite', () => {
  let college;
  let userA, tokenA;
  let userB, tokenB;
  let event;
  let subEvent1, subEvent2;
  let place1;

  beforeAll(async () => {
    await startDb();
    const mod = await import('../src/app.js');
    app = mod.app;
  });

  afterAll(stopDb);

  beforeEach(async () => {
    await clearDb();

    // Create test college
    college = await College.create({
      name: 'Navigation Test Tech',
      slug: `nav-tech-${Date.now()}`,
      emailDomains: ['navtech.edu'],
      isVerified: true,
      status: 'active',
    });

    // Create test users
    userA = await createUser({
      name: 'Agenda User A',
      email: `userA-${Date.now()}@navtech.edu`,
      role: 'attendee',
      college: college._id,
      emailVerifiedAt: new Date(),
    });
    tokenA = authHeader(userA).Authorization.split(' ')[1];

    userB = await createUser({
      name: 'Agenda User B',
      email: `userB-${Date.now()}@navtech.edu`,
      role: 'attendee',
      college: college._id,
      emailVerifiedAt: new Date(),
    });
    tokenB = authHeader(userB).Authorization.split(' ')[1];

    // Create test event
    event = await Event.create({
      name: 'Nav & Agenda Hackathon 2026',
      slug: `nav-hackathon-${Date.now()}`,
      college: college._id,
      organizer: userA._id,
      venue: { name: 'Engineering Campus Hall' },
      status: 'published',
      visibility: 'public',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      packVersion: 1,
      map: {
        center: { lat: 28.545, lng: 77.192 },
        zoom: 17,
        levels: [{ key: '0', label: 'Ground Floor', order: 0 }],
        defaultLevel: '0',
      },
    });

    // Create Place
    place1 = await Place.create({
      event: event._id,
      name: 'Main Turing Hall',
      category: 'venue',
      location: { lat: 28.5452, lng: 77.1925 },
      level: '0',
      status: 'open',
      visibility: 'public',
    });

    // Create SubEvents
    subEvent1 = await SubEvent.create({
      event: event._id,
      title: 'Keynote & AI Architecture',
      startTime: new Date(Date.now() + 3600000),
      endTime: new Date(Date.now() + 7200000),
      type: 'session',
      place: place1._id,
      venueName: place1.name,
    });

    subEvent2 = await SubEvent.create({
      event: event._id,
      title: 'Algorithmic Hack Sprint',
      startTime: new Date(Date.now() + 7500000),
      endTime: new Date(Date.now() + 10800000),
      type: 'competition',
      place: place1._id,
      venueName: place1.name,
    });
  });

  describe('1. Personal Agenda Endpoints (/api/me/events/:id/agenda)', () => {
    it('requires authentication to access agenda', async () => {
      const res = await request(app).get(`/api/me/events/${event._id}/agenda`);
      expect(res.status).toBe(401);
    });

    it('adds a session to personal agenda (POST /api/me/events/:id/agenda)', async () => {
      const res = await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
      const subId = res.body.data.subEvent._id || res.body.data.subEvent;
      expect(String(subId)).toBe(String(subEvent1._id));
    });

    it('is idempotent when adding the same session again', async () => {
      await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      const res = await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const subId = res.body.data.subEvent._id || res.body.data.subEvent;
      expect(String(subId)).toBe(String(subEvent1._id));
    });

    it('fetches user personal agenda with populated subEvent and venue', async () => {
      await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      const res = await request(app)
        .get(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].subEvent.title).toBe('Keynote & AI Architecture');
    });

    it('maintains strict user isolation: User B does not see User A agenda items', async () => {
      await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      const res = await request(app)
        .get(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenB}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(0);
    });

    it('removes a session from personal agenda (DELETE /api/me/events/:id/agenda/:subEventId)', async () => {
      await request(app)
        .post(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ subEventId: subEvent1._id });

      const res = await request(app)
        .delete(`/api/me/events/${event._id}/agenda/${subEvent1._id}`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const checkRes = await request(app)
        .get(`/api/me/events/${event._id}/agenda`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(checkRes.body.data.length).toBe(0);
    });
  });

  describe('2. Offline Sync Queue Agenda Handling (POST /api/sync)', () => {
    it('applies agenda:add offline operation idempotently', async () => {
      const opId = `sync-agenda-add-${Date.now()}`;
      const res = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          operations: [
            {
              operationId: opId,
              entityType: 'agenda',
              action: 'add',
              payload: {
                eventId: event._id,
                subEventId: subEvent2._id,
              },
              queuedAt: new Date().toISOString(),
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.results[0].status).toBe('applied');

      // Verify item exists
      const item = await UserAgendaItem.findOne({ user: userA._id, subEvent: subEvent2._id });
      expect(item).not.toBeNull();

      // Resending same operation returns applied with idempotent=true
      const res2 = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          operations: [
            {
              operationId: opId,
              entityType: 'agenda',
              action: 'add',
              payload: {
                eventId: event._id,
                subEventId: subEvent2._id,
              },
              queuedAt: new Date().toISOString(),
            },
          ],
        });

      expect(res2.status).toBe(200);
      expect(res2.body.results[0].status).toBe('applied');
      expect(res2.body.results[0].idempotent).toBe(true);
    });

    it('applies agenda:remove offline operation idempotently', async () => {
      // First add the item
      await UserAgendaItem.create({
        user: userA._id,
        event: event._id,
        subEvent: subEvent2._id,
      });

      const opId = `sync-agenda-rm-${Date.now()}`;
      const res = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          operations: [
            {
              operationId: opId,
              entityType: 'agenda',
              action: 'remove',
              payload: {
                eventId: event._id,
                subEventId: subEvent2._id,
              },
              queuedAt: new Date().toISOString(),
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.results[0].status).toBe('applied');

      // Verify item removed
      const item = await UserAgendaItem.findOne({ user: userA._id, subEvent: subEvent2._id });
      expect(item).toBeNull();
    });
  });
});
