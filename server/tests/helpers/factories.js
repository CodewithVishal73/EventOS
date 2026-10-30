/**
 * server/tests/helpers/factories.js
 * Factory helpers for creating test data.
 */
import User from '../../src/models/User.model.js';
import jwt from 'jsonwebtoken';

export async function createUser(overrides = {}) {
  const defaults = {
    name: 'Test User',
    email: `test-${Date.now()}@example.com`,
    password: 'password123',
    role: 'attendee',
  };
  return User.create({ ...defaults, ...overrides });
}

export function tokenFor(user, aud) {
  const resolvedAud = aud || (user.role === 'organizer' || user.role === 'admin' ? 'organizer' : 'attendee');
  return jwt.sign(
    { id: user._id, aud: resolvedAud, tokenVersion: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

export function authHeader(user, aud) {
  return { Authorization: `Bearer ${tokenFor(user, aud)}` };
}

