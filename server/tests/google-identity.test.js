import { afterEach, expect, it, vi } from 'vitest';
import { extractGoogleProfile } from '../src/controllers/auth.controller.js';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('uses the Google-verified identity for a token issued to this app', async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'eventos-client');
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ aud: 'eventos-client' }))
    .mockResolvedValueOnce(Response.json({ sub: '123', email: 'member@example.com', email_verified: true }));
  vi.stubGlobal('fetch', fetch);
  const profile = await extractGoogleProfile({ body: { access_token: 'test-token', profile: { email: 'other@example.com' } } });
  expect(profile.email).toBe('member@example.com');
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('requires the configured Google client audience', async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'eventos-client');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ aud: 'different-client' })));
  expect(await extractGoogleProfile({ body: { access_token: 'test-token' } })).toBeNull();
});
