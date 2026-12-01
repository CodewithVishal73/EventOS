import { afterEach, expect, it, vi } from 'vitest';
import { verifyDirect } from '../src/controllers/auth.controller.js';
import User from '../src/models/User.model.js';
vi.mock('../src/services/collegeResolver.service.js', () => ({ resolveCollegeAffiliation: vi.fn().mockResolvedValue(null) }));
vi.mock('../src/services/auditLog.service.js', () => ({ recordAudit: vi.fn() }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it.each([true, false])('checks that Google verified the signed-in mailbox (matches: %s)', async matches => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'test-client');
  const email = 'member@example.com';
  const user = { _id: 'fixture', email, save: vi.fn(), populate: vi.fn(), toJSON() { return { emailVerifiedAt: this.emailVerifiedAt }; } };
  vi.spyOn(User, 'findById').mockReturnValue({ populate: async () => user });
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ aud: 'test-client' }))
    .mockResolvedValueOnce(Response.json({ sub: 'test', email_verified: true, email: matches ? email : 'other@example.com' })));
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await verifyDirect({ user, body: { access_token: 'fixture' } }, res);
  if (matches) {
    expect(user.save).toHaveBeenCalledOnce();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, user: { emailVerifiedAt: expect.any(Date) } }));
  } else {
    expect(res.status).toHaveBeenCalledWith(403);
    expect(user.save).not.toHaveBeenCalled();
  }
});

it('verifies the configured demo attendee without external credentials', async () => {
  vi.stubEnv('DEMO_ATTENDEE_ID', 'fixture');
  vi.stubEnv('GOOGLE_CLIENT_ID', '');
  const user = { _id: 'fixture', role: 'attendee', email: 'demo@example.test', save: vi.fn(), populate: vi.fn(), toJSON: () => ({}) };
  vi.spyOn(User, 'findById').mockReturnValue({ populate: async () => user });
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await verifyDirect({ user, body: {} }, res);
  expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  expect(user.save).toHaveBeenCalledOnce();
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
});
