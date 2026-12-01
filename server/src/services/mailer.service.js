import nodemailer from 'nodemailer';
import PlatformSettings from '../models/PlatformSettings.model.js';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

export const getBaseUrl = () => {
  const raw = process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:5173';
  const firstOrigin = String(raw)
    .split(',')
    .map((s) => s.trim())
    .find(Boolean);
  return (firstOrigin || 'http://localhost:5173').replace(/\/+$/, '');
};

function parseSender(config) {
  const envSenderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const envSenderName = process.env.BREVO_SENDER_NAME?.trim();

  let fallbackName = config?.fromName || 'EventOS';
  let fallbackEmail = config?.fromEmail || 'no-reply@eventos.io';

  const match = String(fallbackEmail).match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    fallbackName = match[1].trim() || fallbackName;
    fallbackEmail = match[2].trim();
  }

  return {
    name: envSenderName || fallbackName,
    email: envSenderEmail || fallbackEmail,
  };
}

let cachedTransporter = null;
let lastLoadedConfig = null;

/**
 * Interpolates {{key}} placeholders in string templates
 */
export function renderTemplate(templateStr, vars = {}) {
  if (!templateStr) return '';
  return templateStr.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    return vars[key] != null ? vars[key] : match;
  });
}

/**
 * Retrieves the effective SMTP configuration:
 * Checks MongoDB PlatformSettings first, then falls back to environment variables.
 */
export async function getEffectiveSmtpConfig() {
  try {
    const settings = await PlatformSettings.findOne({ key: 'system_settings' });
    if (settings?.smtp?.host && settings?.smtp?.user && settings?.smtp?.pass) {
      let fromEmail = settings.smtp.fromEmail;
      // Zoho Mail strictly requires the From address to match the authenticated user or alias
      if (settings.smtp.host.toLowerCase().includes('zoho')) {
        if (!fromEmail || fromEmail === 'no-reply@eventos.io' || !fromEmail.includes('@') || (settings.smtp.user.includes('@') && fromEmail.split('@')[1] !== settings.smtp.user.split('@')[1])) {
          fromEmail = settings.smtp.user;
        }
      }
      return {
        source: 'database',
        host: settings.smtp.host,
        port: Number(settings.smtp.port) || 587,
        secure: Boolean(settings.smtp.secure),
        user: settings.smtp.user,
        pass: settings.smtp.pass,
        fromName: settings.smtp.fromName || 'EventOS',
        fromEmail: fromEmail || settings.smtp.user || 'no-reply@eventos.io',
        isConfigured: true,
        templates: settings.templates,
      };
    }
  } catch (err) {
    // Database lookup might fail if running before DB connect or in offline test
  }

  // Fallback to Brevo HTTPS API or SMTP in process.env
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    let fromEmail = process.env.MAIL_FROM;
    if ((!fromEmail || fromEmail === 'no-reply@eventos.io') && process.env.SMTP_HOST.toLowerCase().includes('zoho')) {
      fromEmail = process.env.SMTP_USER;
    }
    return {
      source: brevoApiKey ? 'brevo+environment' : 'environment',
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
      fromName: process.env.BREVO_SENDER_NAME?.trim() || 'EventOS',
      fromEmail: process.env.BREVO_SENDER_EMAIL?.trim() || fromEmail || process.env.SMTP_USER || 'no-reply@eventos.io',
      isConfigured: true,
      brevoConfigured: Boolean(brevoApiKey),
      templates: null,
    };
  }

  if (brevoApiKey) {
    return {
      source: 'brevo',
      host: 'api.brevo.com',
      port: 443,
      secure: true,
      user: '',
      pass: '',
      fromName: process.env.BREVO_SENDER_NAME?.trim() || 'EventOS',
      fromEmail: process.env.BREVO_SENDER_EMAIL?.trim() || process.env.MAIL_FROM || 'no-reply@eventos.io',
      isConfigured: true,
      brevoConfigured: true,
      templates: null,
    };
  }

  return {
    source: 'none',
    host: '',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    fromName: 'EventOS',
    fromEmail: 'no-reply@eventos.io',
    isConfigured: false,
    brevoConfigured: false,
    templates: null,
  };
}

/**
 * Creates or returns the cached nodemailer transporter
 */
export async function getTransporter(overrideConfig = null) {
  if (overrideConfig) {
    const isPort465 = Number(overrideConfig.port) === 465;
    const isSecure = isPort465 || Boolean(overrideConfig.secure);
    return nodemailer.createTransport({
      host: overrideConfig.host,
      port: Number(overrideConfig.port) || 587,
      secure: isSecure,
      auth: {
        user: overrideConfig.user,
        pass: overrideConfig.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      requireTLS: !isSecure,
    });
  }

  const config = await getEffectiveSmtpConfig();
  if (!config.isConfigured) {
    return null;
  }

  // Invalidate cache if credentials or host changed
  const isPort465 = Number(config.port) === 465;
  const isSecure = isPort465 || Boolean(config.secure);
  const configHash = `${config.host}:${config.port}:${config.user}:${config.pass}:${isSecure}`;
  if (!cachedTransporter || lastLoadedConfig !== configHash) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: isSecure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      requireTLS: !isSecure,
    });
    lastLoadedConfig = configHash;
  }

  return cachedTransporter;
}

/**
 * Invalidate cached transporter when admin updates settings
 */
export function invalidateTransporterCache() {
  cachedTransporter = null;
  lastLoadedConfig = null;
}

/**
 * Send transactional email via Brevo HTTPS API (POST /v3/smtp/email).
 * Works on Render free tier where outbound SMTP ports (25/465/587) are blocked.
 */
export async function sendViaBrevoApi({ to, subject, html, text, sender }) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  const plainText = text || html?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || subject;

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: sender.name,
        email: sender.email,
      },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: plainText,
    }),
    signal: AbortSignal.timeout(10000),
  });

  const rawBody = await response.text();
  let parsedBody = null;
  try {
    parsedBody = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const errMsg = parsedBody?.message || parsedBody?.code || rawBody || `HTTP ${response.status}`;
    throw new Error(`Brevo API error (${response.status}): ${errMsg}`);
  }

  console.log(`[Brevo] Accepted email to ${to} (messageId: ${parsedBody?.messageId || 'n/a'})`);
  return {
    provider: 'brevo',
    accepted: true,
    messageId: parsedBody?.messageId || null,
    to,
  };
}

/**
 * Helper to dispatch email via Brevo HTTPS API, SMTP transporter, or dev fallback
 */
function senderAddress(config) {
  const address = config.fromEmail || config.user;
  return address.includes('<') ? address : { name: config.fromName || 'EventOS', address };
}

async function dispatchEmail({ to, subject, html, text, verifyUrl = null }) {
  const config = await getEffectiveSmtpConfig();
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();

  // 1. Prefer Brevo HTTPS API when configured (safe on Render free plan)
  if (brevoApiKey) {
    const sender = parseSender(config);
    return sendViaBrevoApi({ to, subject, html, text, sender });
  }

  // 2. Fallback to configured SMTP transporter (local or paid host)
  const transporter = await getTransporter();

  if (!transporter) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('No email transport configured (set BREVO_API_KEY or SMTP settings)');
    }
    if (process.env.NODE_ENV !== 'test') {
      console.log(`\n========================================================`);
      console.log(`✉️  [DEV MAIL FALLBACK - NO EMAIL TRANSPORT CONFIGURED]`);
      console.log(`   To: ${to}`);
      console.log(`   Subject: ${subject}`);
      if (verifyUrl) {
        console.log(`   🔗 Clickable Link: ${verifyUrl}`);
      }
      console.log(`   Content: ${text || html?.replace(/<[^>]+>/g, '').slice(0, 250)}...`);
      console.log(`========================================================\n`);
    }
    return { dev: true, to, subject, verifyUrl };
  }

  const from = senderAddress(config);
  return transporter.sendMail({
    from,
    to,
    subject,
    text: text || html?.replace(/<[^>]+>/g, ''),
    html,
  });
}

/**
 * Send attendee verification email with single-use verification link.
 */
export async function sendVerificationEmail(to, token, name = 'Attendee') {
  const verifyUrl = `${getBaseUrl()}/verify-email?token=${token}`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.verification;


  const vars = {
    name,
    verifyUrl,
    appName: config.fromName || 'EventOS',
  };

  const subject = renderTemplate(tpl?.subject || 'Verify your EventOS account', vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>Welcome to EventOS</h2>
<p>Hello {{name}},</p>
<p>Verify your email address to unlock your college affiliation and event tickets:</p>
<p><a href="{{verifyUrl}}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Verify Email Address</a></p>
<p><small>Or copy this link: {{verifyUrl}}</small></p>
<p>This verification link expires in 24 hours.</p>`,
    vars
  );

  return dispatchEmail({ to, subject, html, verifyUrl });
}

/**
 * Send password reset email with secure one-time reset link.
 */
export async function sendPasswordResetEmail(to, token, name = 'Attendee') {
  const resetUrl = `${getBaseUrl()}/reset-password?token=${token}`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.passwordReset;


  const vars = {
    name,
    resetUrl,
    appName: config.fromName || 'EventOS',
  };

  const subject = renderTemplate(tpl?.subject || 'Reset your EventOS password', vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>Password Reset Request</h2>
<p>Hello {{name}},</p>
<p>We received a request to reset your EventOS account password. Click the button below to choose a new password:</p>
<p><a href="{{resetUrl}}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a></p>
<p><small>Or copy this link: {{resetUrl}}</small></p>
<p>This password reset link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>`,
    vars
  );

  return dispatchEmail({ to, subject, html, verifyUrl: resetUrl });
}

/**
 * Send organizer invite email.
 */
export async function sendOrganizerInviteEmail(to, token, collegeName = 'your college', eventName = null) {
  const inviteUrl = `${getBaseUrl()}/organizer/accept-invite?token=${token}`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.organizerInvite;

  const eventText = eventName ? ` for event "${eventName}"` : '';
  const vars = {
    inviteUrl,
    collegeName,
    eventText,
    eventName: eventName || '',
    appName: config.fromName || 'EventOS',
  };

  const subject = renderTemplate(tpl?.subject || "You've been invited as an EventOS Organizer", vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>EventOS Organizer Invitation</h2>
<p>Hello,</p>
<p>You have been invited to join EventOS as an event organizer representing <strong>{{collegeName}}</strong>{{eventText}}.</p>
<p><a href="{{inviteUrl}}" style="display:inline-block;padding:10px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Accept Organizer Invite</a></p>
<p><small>Or copy this link: {{inviteUrl}}</small></p>
<p>This invite expires in 7 days.</p>`,
    vars
  );

  return dispatchEmail({ to, subject, html, verifyUrl: inviteUrl });
}

/**
 * Send ticket confirmation email upon successful registration.
 */
export async function sendTicketConfirmationEmail(to, event, registration, user) {
  const ticketUrl = `${getBaseUrl()}/events/${event._id}/ticket`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.ticketConfirmation;

  const venueName = typeof event.venue === 'object' ? event.venue?.name || 'Main Venue' : event.venue || 'Main Venue';
  const startDate = event.startDate ? new Date(event.startDate).toLocaleDateString() : 'TBD';

  const vars = {
    name: user?.name || 'Attendee',
    eventName: event.name || 'Event',
    ticketId: registration.ticketId || '',
    venueName,
    startDate,
    ticketUrl,
  };

  const subject = renderTemplate(tpl?.subject || 'Your Ticket Confirmation for {{eventName}}', vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>🎉 Registration Confirmed!</h2>
<p>Hello {{name}},</p>
<p>You are officially registered for <strong>{{eventName}}</strong>.</p>
<div style="background:#f1f5f9;border-left:4px solid #2563eb;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:4px 0;"><strong>Ticket ID:</strong> <code>{{ticketId}}</code></p>
  <p style="margin:4px 0;"><strong>Venue:</strong> {{venueName}}</p>
  <p style="margin:4px 0;"><strong>Date:</strong> {{startDate}}</p>
</div>
<p><a href="{{ticketUrl}}" style="display:inline-block;padding:10px 20px;background:#059669;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">View Digital Ticket & QR Pass</a></p>
<p>Have this ticket QR ready at check-in for expedited entry.</p>`,
    vars
  );

  return dispatchEmail({ to, subject, html });
}

/**
 * Send incident alert email to safety dispatchers / operations staff.
 */
export async function sendIncidentAlertEmail(to, incident, event) {
  const opsUrl = `${getBaseUrl()}/organizer/events/${event?._id || incident.event}/operations`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.incidentAlert;

  const vars = {
    title: incident.title || 'Untitled Incident',
    priority: String(incident.priority || 'medium').toUpperCase(),
    location: incident.location || 'Venue',
    status: String(incident.status || 'reported').toUpperCase(),
    description: incident.description || 'No description provided.',
    opsUrl,
  };

  const subject = renderTemplate(tpl?.subject || '⚠️ Incident Alert: {{title}} ({{priority}})', vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>🚨 Event Operations Incident Alert</h2>
<p>A new incident report has been flagged:</p>
<div style="background:#fee2e2;border-left:4px solid #dc2626;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:4px 0;"><strong>Incident:</strong> {{title}}</p>
  <p style="margin:4px 0;"><strong>Priority:</strong> <span style="text-transform:uppercase;color:#dc2626;font-weight:bold;">{{priority}}</span></p>
  <p style="margin:4px 0;"><strong>Location:</strong> {{location}}</p>
  <p style="margin:4px 0;"><strong>Status:</strong> {{status}}</p>
</div>
<p>{{description}}</p>
<p><a href="{{opsUrl}}" style="display:inline-block;padding:8px 16px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Open Operations Dashboard</a></p>`,
    vars
  );

  return dispatchEmail({ to, subject, html });
}

/**
 * Send announcement email to registered attendees.
 */
export async function sendAnnouncementEmail(to, event, title, message) {
  const eventUrl = `${getBaseUrl()}/events/${event._id}`;
  const config = await getEffectiveSmtpConfig();
  const tpl = config.templates?.announcement;

  const vars = {
    eventName: event.name || 'Event',
    title: title || 'Announcement',
    message: message || '',
    eventUrl,
  };

  const subject = renderTemplate(tpl?.subject || '📢 Announcement: {{eventName}}', vars);
  const html = renderTemplate(
    tpl?.body ||
      `<h2>📢 {{title}}</h2>
<p>An official update was posted for <strong>{{eventName}}</strong>:</p>
<div style="background:#eff6ff;border-left:4px solid #2563eb;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:0;font-size:1.05rem;">{{message}}</p>
</div>
<p><a href="{{eventUrl}}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">View Event Details</a></p>`,
    vars
  );

  return dispatchEmail({ to, subject, html });
}

/**
 * Tests connection to an SMTP server and sends a test email
 */
export async function testSmtpConnection(customConfig, testRecipient) {
  const testTransporter = await getTransporter(customConfig);
  if (!testTransporter) {
    throw new Error('Could not create transporter with provided SMTP details');
  }

  // 1. Verify credentials and connectivity
  await testTransporter.verify();

  // 2. Send test email
  const from = senderAddress(customConfig);
  const info = await testTransporter.sendMail({
    from,
    to: testRecipient || customConfig.user,
    subject: '🧪 EventOS SMTP Connection Test Successful',
    text: `Your SMTP configuration for EventOS is functioning properly!\n\nHost: ${customConfig.host}\nPort: ${customConfig.port}\nSender: ${customConfig.fromEmail || customConfig.user}\nTimestamp: ${new Date().toISOString()}`,
    html: `
      <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #059669; margin-top: 0;">✅ SMTP Connection Test Successful</h2>
        <p>Your EventOS email server settings are verified and ready for production use.</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
          <tr><td style="padding: 6px; color: #64748b;">Host</td><td style="padding: 6px; font-weight: bold;">${customConfig.host}</td></tr>
          <tr><td style="padding: 6px; color: #64748b;">Port</td><td style="padding: 6px; font-weight: bold;">${customConfig.port} (${customConfig.secure ? 'SSL/TLS' : 'STARTTLS'})</td></tr>
          <tr><td style="padding: 6px; color: #64748b;">User</td><td style="padding: 6px; font-weight: bold;">${customConfig.user}</td></tr>
          <tr><td style="padding: 6px; color: #64748b;">Sender</td><td style="padding: 6px; font-weight: bold;">${customConfig.fromEmail || customConfig.user}</td></tr>
          <tr><td style="padding: 6px; color: #64748b;">Timestamp</td><td style="padding: 6px;">${new Date().toLocaleString()}</td></tr>
        </table>
      </div>
    `,
  });

  return info;
}
