import { afterAll, beforeAll, expect, it } from 'vitest';
import request from 'supertest';
import { startDb, stopDb } from './helpers/setup.js';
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
