import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import request from 'supertest';
import { startDb, stopDb } from './helpers/setup.js';
import User from '../src/models/User.model.js';
import Event from '../src/models/Event.model.js';
import { createUser } from './helpers/factories.js';

let app;
beforeAll(async () => {
  await startDb();
  ({ app } = await import('../src/app.js'));
});
afterAll(stopDb);

it('lets a new attendee confirm and register for a public event', async () => {
  const organizer = await createUser({ role: 'organizer' });
  const event = await Event.create({
    name: 'Demo', venue: { name: 'Hall' }, organizer: organizer._id,
    startDate: new Date(Date.now() + 86400000), endDate: new Date(Date.now() + 90000000),
    status: 'published', visibility: 'public', registration: { mode: 'internal' },
  });
  const signup = await request(app).post('/api/auth/register').send({
    name: 'Demo attendee', email: 'demo@example.com', password: 'password123',
  }).expect(201);
  const auth = { Authorization: 'Bearer ' + signup.body.token };
  const registration = () => request(app).post('/api/events/' + event._id + '/register').set(auth).send({});
  await registration().expect(403);
  const result = await request(app).post('/api/auth/verify-direct').set(auth).expect(200);
  expect(result.body.user.attendeeConfirmed).toBe(true);
  expect(result.body.user.emailVerifiedAt).toBeFalsy();
  await registration().expect(201);
});

it('lets an approved organizer confirm and create an event without mailbox verification', async () => {
  vi.stubEnv('ORGANIZER_SIGNUP_MODE', 'approval');
  const credentials = { email: 'demo-organizer@gmail.example', password: 'password123' };
  try {
    const signup = await request(app).post('/api/organizer/auth/register').send({
      ...credentials, name: 'Demo Organizer',
    }).expect(201);
    expect(signup.body.pendingApproval).toBe(true);
    await request(app).post('/api/organizer/auth/login').send(credentials).expect(403);
    await User.updateOne({ email: credentials.email }, { organizerStatus: 'approved', emailVerifiedAt: null });
    const login = await request(app).post('/api/organizer/auth/login').send(credentials).expect(200);
    const auth = { Authorization: 'Bearer ' + login.body.token };
    const result = await request(app).post('/api/organizer/auth/verify-direct').set(auth).expect(200);
    expect(result.body.user.organizerConfirmed).toBe(true);
    expect(result.body.user.emailVerifiedAt).toBeNull();
    await request(app).post('/api/organizer/events').set(auth).send({
      name: 'Demo Organizer Event', visibility: 'public', eventType: 'hackathon',
      startDate: new Date(Date.now() + 86400000), endDate: new Date(Date.now() + 172800000),
      venue: { name: 'Main Campus Hall' },
    }).expect(201);
  } finally {
    vi.unstubAllEnvs();
  }
});
