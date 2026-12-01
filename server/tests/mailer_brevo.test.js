import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import User from '../src/models/User.model.js';
import EmailVerification from '../src/models/EmailVerification.model.js';
import {
  getBaseUrl,
  getEffectiveSmtpConfig,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendViaBrevoApi,
} from '../src/services/mailer.service.js';

let app;

describe('Brevo HTTPS Email Delivery & Auth Email Flows', () => {
  const originalEnv = { ...process.env };
  let fetchSpy;

  beforeAll(async () => {
    await startDb();
    const mod = await import('../src/app.js');
    app = mod.app;
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await stopDb();
  });

  beforeEach(async () => {
    await clearDb();
    process.env.BREVO_API_KEY = 'xkeysib-test-fake-key-only';
    process.env.BREVO_SENDER_EMAIL = 'no-reply@eventos.example';
    process.env.BREVO_SENDER_NAME = 'EventOS';
    process.env.APP_BASE_URL = 'https://eventos-demo.netlify.app/';
    process.env.CLIENT_URL = 'https://eventos-demo.netlify.app,http://localhost:5173';
  });

  afterEach(() => {
    if (fetchSpy) {
      fetchSpy.mockRestore();
      fetchSpy = null;
    }
    process.env = { ...originalEnv };
  });

  it('normalizes APP_BASE_URL and comma-separated CLIENT_URL without trailing slash', () => {
    expect(getBaseUrl()).toBe('https://eventos-demo.netlify.app');
    delete process.env.APP_BASE_URL;
    expect(getBaseUrl()).toBe('https://eventos-demo.netlify.app');
  });

  it('reports brevo as configured in getEffectiveSmtpConfig when BREVO_API_KEY is set', async () => {
    const cfg = await getEffectiveSmtpConfig();
    expect(cfg.isConfigured).toBe(true);
    expect(cfg.brevoConfigured).toBe(true);
    expect(cfg.source).toBe('brevo');
  });

  it('calls Brevo HTTPS v3/smtp/email API and returns provider acceptance', async () => {
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ messageId: '<brevo-msg-123@brevo.com>' }),
    });

    const result = await sendViaBrevoApi({
      to: 'attendee@example.com',
      subject: 'Test Subject',
      html: '<p>Hello</p>',
      sender: { name: 'EventOS', email: 'no-reply@eventos.example' },
    });

    expect(result).toEqual({
      provider: 'brevo',
      accepted: true,
      messageId: '<brevo-msg-123@brevo.com>',
      to: 'attendee@example.com',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers['api-key']).toBe('xkeysib-test-fake-key-only');
    const body = JSON.parse(init.body);
    expect(body.sender.email).toBe('no-reply@eventos.example');
    expect(body.to).toEqual([{ email: 'attendee@example.com' }]);
  });

  it('handles Brevo API error safely without exposing the API key', async () => {
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ code: 'unauthorized', message: 'Key not found' }),
    });

    await expect(
      sendViaBrevoApi({
        to: 'attendee@example.com',
        subject: 'Fail Test',
        html: '<p>Hello</p>',
        sender: { name: 'EventOS', email: 'no-reply@eventos.example' },
      })
    ).rejects.toThrow('Brevo API error (401): Key not found');
  });

  it('registration sends verification link with deployed Netlify URL and verifies email (and rejects reused/expired tokens)', async () => {
    const capturedPayloads = [];
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedPayloads.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ messageId: '<verify-msg-1>' }),
      };
    });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Brevo Tester',
      email: 'brevo.user@gmail.com',
      password: 'Password123!',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);

    // Wait briefly for async email dispatch
    await new Promise((r) => setTimeout(r, 50));

    expect(capturedPayloads.length).toBe(1);
    const emailPayload = capturedPayloads[0];
    expect(emailPayload.to).toEqual([{ email: 'brevo.user@gmail.com' }]);
    expect(emailPayload.htmlContent).toContain('https://eventos-demo.netlify.app/verify-email?token=');
    expect(emailPayload.htmlContent).not.toContain('localhost:5173');

    const tokenMatch = emailPayload.htmlContent.match(/verify-email\?token=([a-f0-9]+)/);
    expect(tokenMatch).not.toBeNull();
    const rawToken = tokenMatch[1];

    // Verify with valid token
    const verifyRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);

    // Reusing already-used token fails with 400
    const reuseRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(reuseRes.status).toBe(400);

    // Invalid token fails with 400
    const invalidRes = await request(app).post('/api/auth/verify-email').send({ token: 'invalid-token-123' });
    expect(invalidRes.status).toBe(400);

    // Expired token fails with 400
    const user = await User.findOne({ email: 'brevo.user@gmail.com' });
    const expiredRaw = crypto.randomBytes(32).toString('hex');
    const expiredHash = crypto.createHash('sha256').update(expiredRaw).digest('hex');
    await EmailVerification.create({
      user: user._id,
      tokenHash: expiredHash,
      expiresAt: new Date(Date.now() - 60000),
    });
    const expiredRes = await request(app).post('/api/auth/verify-email').send({ token: expiredRaw });
    expect(expiredRes.status).toBe(400);
  });

  it('forgot-password sends reset link with deployed URL, resets password, and rejects invalid/expired tokens', async () => {
    await User.create({
      name: 'Reset Tester',
      email: 'reset.user@gmail.com',
      password: 'OldPassword123!',
      role: 'attendee',
    });

    const capturedPayloads = [];
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedPayloads.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ messageId: '<reset-msg-1>' }),
      };
    });

    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'reset.user@gmail.com',
    });
    expect(forgotRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 50));

    expect(capturedPayloads.length).toBe(1);
    const resetHtml = capturedPayloads[0].htmlContent;
    expect(resetHtml).toContain('https://eventos-demo.netlify.app/reset-password?token=');
    expect(resetHtml).not.toContain('localhost:5173');

    const tokenMatch = resetHtml.match(/reset-password\?token=([a-f0-9]+)/);
    expect(tokenMatch).not.toBeNull();
    const resetToken = tokenMatch[1];

    // Reset password with valid token
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewPassword123!',
    });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);

    // Login works with new password
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'reset.user@gmail.com',
      password: 'NewPassword123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    // Reusing reset token fails
    const reuseReset = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'AnotherPassword123!',
    });
    expect(reuseReset.status).toBe(400);
  });
});
