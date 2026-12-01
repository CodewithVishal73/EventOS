import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, tokenFor } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import PlatformSettings from '../src/models/PlatformSettings.model.js';
import jwt from 'jsonwebtoken';

let app;

describe('Paid Events, Stripe Integration & Organizer Event Visibility Suite', () => {
  let college;
  let adminUser;
  let organizerUser;
  let attendeeUser;
  let adminToken;
  let organizerToken;
  let attendeeToken;

  beforeAll(async () => {
    await startDb();
    const mod = await import('../src/app.js');
    app = mod.app;
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await clearDb();

    college = await College.create({
      name: 'Pinnacle Institute of Technology',
      slug: 'pinnacle',
      emailDomains: ['pinnacle.edu'],
      status: 'active',
      isVerified: true,
    });

    adminUser = await createUser({
      name: 'System Admin',
      email: 'admin@pinnacle.edu',
      password: 'Password123!',
      role: 'admin',
      college: college._id,
      emailVerifiedAt: new Date(),
    });

    organizerUser = await createUser({
      name: 'Campus Organizer',
      email: 'organizer@pinnacle.edu',
      password: 'Password123!',
      role: 'organizer',
      organizerStatus: 'approved',
      college: college._id,
      emailVerifiedAt: new Date(),
    });

    attendeeUser = await createUser({
      name: 'Student Attendee',
      email: 'student@pinnacle.edu',
      password: 'Password123!',
      role: 'attendee',
      college: college._id,
      emailVerifiedAt: new Date(),
    });

    adminToken = jwt.sign(
      { id: adminUser._id, role: 'admin', aud: 'organizer', tokenVersion: 0 },
      process.env.JWT_SECRET
    );

    organizerToken = jwt.sign(
      { id: organizerUser._id, role: 'organizer', aud: 'organizer', tokenVersion: 0 },
      process.env.JWT_SECRET
    );

    attendeeToken = jwt.sign(
      { id: attendeeUser._id, role: 'attendee', aud: 'attendee', tokenVersion: 0 },
      process.env.JWT_SECRET
    );
  });

  it('1. Organizer event creation defaults to published and shows in public listing immediately', async () => {
    const createRes = await request(app)
      .post('/api/organizer/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        name: 'Spring AI Hackathon 2026',
        description: 'Annual competitive hackathon for engineering teams',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 172800000).toISOString(),
        venue: { name: 'Main Campus Hall', address: 'Tech Quad' },
        visibility: 'public',
        eventType: 'hackathon',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.status).toBe('published');

    const eventId = createRes.body.data._id;

    // Verify public events list shows the event
    const publicListRes = await request(app).get('/api/events');
    expect(publicListRes.status).toBe(200);
    expect(publicListRes.body.success).toBe(true);
    const found = publicListRes.body.data.find((e) => e._id === eventId);
    expect(found).toBeDefined();
    expect(found.name).toBe('Spring AI Hackathon 2026');
  });

  it('2. Organizer can create a paid event with price and currency', async () => {
    const createRes = await request(app)
      .post('/api/organizer/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        name: 'National Robotics Conference 2026',
        description: 'Industry conference with keynote speakers',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 172800000).toISOString(),
        venue: { name: 'Auditorium A' },
        visibility: 'public',
        eventType: 'conference',
        isPaid: true,
        price: 35,
        currency: 'USD',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isPaid).toBe(true);
    expect(createRes.body.data.price).toBe(35);
    expect(createRes.body.data.currency).toBe('USD');

    // Public DTO returns isPaid and price
    const getRes = await request(app).get(`/api/events/${createRes.body.data._id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.isPaid).toBe(true);
    expect(getRes.body.data.price).toBe(35);
    expect(getRes.body.data.currency).toBe('USD');
  });

  it('3. POST /api/events/:id/create-payment-intent creates unique payment order ID', async () => {
    const paidEvent = await Event.create({
      name: 'Cybersecurity Masterclass',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Lab 3' },
      organizer: organizerUser._id,
      college: college._id,
      status: 'published',
      visibility: 'public',
      isPaid: true,
      price: 25,
      currency: 'USD',
      registration: { mode: 'internal', maxAttendees: 100 },
    });

    const intentRes = await request(app)
      .post(`/api/events/${paidEvent._id}/create-payment-intent`)
      .set('Authorization', `Bearer ${attendeeToken}`);

    expect(intentRes.status).toBe(200);
    expect(intentRes.body.success).toBe(true);
    expect(intentRes.body.paymentId).toMatch(/^PAY-EVT-/);
    expect(intentRes.body.amount).toBe(25);
    expect(intentRes.body.currency).toBe('USD');
  });

  it('4. Free event rejects payment intent creation', async () => {
    const freeEvent = await Event.create({
      name: 'Open Campus Orientation',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Quad' },
      organizer: organizerUser._id,
      college: college._id,
      status: 'published',
      visibility: 'public',
      isPaid: false,
      price: 0,
      registration: { mode: 'internal', maxAttendees: 500 },
    });

    const intentRes = await request(app)
      .post(`/api/events/${freeEvent._id}/create-payment-intent`)
      .set('Authorization', `Bearer ${attendeeToken}`);

    expect(intentRes.status).toBe(400);
    expect(intentRes.body.message).toMatch(/free/i);
  });

  it('5. Registration on paid event records paymentStatus, paymentId and amountPaid', async () => {
    const paidEvent = await Event.create({
      name: 'FinTech Summit 2026',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Hall B' },
      organizer: organizerUser._id,
      college: college._id,
      status: 'published',
      visibility: 'public',
      isPaid: true,
      price: 40,
      currency: 'USD',
      registration: { mode: 'internal', maxAttendees: 100 },
    });

    // Exercise the configured-provider branch using isolated Stripe responses.
    vi.stubEnv('STRIPE_SECRET_KEY', 'test-fixture');
    const intent = {
      id: 'pi_fixture', currency: 'usd', amount: 4000,
      metadata: { eventId: String(paidEvent._id), userId: String(attendeeUser._id) },
    };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ id: intent.id, client_secret: 'fixture-secret' }))
      .mockResolvedValueOnce(Response.json({ ...intent, status: 'processing', amount_received: 0 }))
      .mockResolvedValueOnce(Response.json({ ...intent, status: 'succeeded', amount_received: 4000 }));
    vi.stubGlobal('fetch', fetch);
    try {
      const started = await request(app).post('/api/events/' + paidEvent._id + '/create-payment-intent')
        .set('Authorization', 'Bearer ' + attendeeToken);
      expect(started.body.paymentId).toBe(intent.id);
      const params = fetch.mock.calls[0][1].body;
      expect(params.get('automatic_payment_methods[enabled]')).toBe('true');
      expect(params.get('automatic_payment_methods[allow_redirects]')).toBe('never');
      expect(params.has('payment_method_types[]')).toBe(false);
      const register = () => request(app).post('/api/events/' + paidEvent._id + '/register')
        .set('Authorization', 'Bearer ' + attendeeToken).send({ paymentId: intent.id });
      expect((await register()).status).toBe(400);
      expect(await Registration.countDocuments({ event: paidEvent._id })).toBe(0);
      const completed = await register();
      expect(completed.status).toBe(201);
      expect(completed.body.registration).toMatchObject({
        paymentStatus: 'completed', paymentId: intent.id, amountPaid: 40,
      });
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it('6. Admin can retrieve and update platform Stripe credentials', async () => {
    // Get credentials
    const getRes = await request(app)
      .get('/api/admin/settings/stripe')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);

    // Update credentials
    const putRes = await request(app)
      .put('/api/admin/settings/stripe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        publishableKey: 'pk_live_custom_key_test_123',
        secretKey: 'sk_live_custom_secret_key_456',
        currency: 'EUR',
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.success).toBe(true);
    expect(putRes.body.data.publishableKey).toBe('pk_live_custom_key_test_123');
    expect(putRes.body.data.currency).toBe('EUR');
    expect(putRes.body.data.isConfigured).toBe(true);

    // Verify secret key is masked on subsequent get
    const verifyGet = await request(app)
      .get('/api/admin/settings/stripe')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(verifyGet.body.data.publishableKey).toBe('pk_live_custom_key_test_123');
    expect(verifyGet.body.data.hasSecretKey).toBe(true);
    expect(verifyGet.body.data.secretKeyMasked).toBe('••••••••••••••••');
  });

  it('7. GET /api/admin/overview returns unified platform statistics', async () => {
    const overviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.success).toBe(true);
    expect(overviewRes.body.data.metrics).toBeDefined();
    expect(overviewRes.body.data.metrics.totalUsers).toBeGreaterThanOrEqual(3);
    expect(overviewRes.body.data.services).toBeDefined();
  });

  it('8. GET /api/events/platform-config returns public stripe key and currency', async () => {
    const configRes = await request(app).get('/api/events/platform-config');
    expect(configRes.status).toBe(200);
    expect(configRes.body.success).toBe(true);
    expect(configRes.body.data.currency).toBeDefined();
  });
});

