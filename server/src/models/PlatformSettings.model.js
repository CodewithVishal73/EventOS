import mongoose from 'mongoose';

const EmailTemplateSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true },
    body: { type: String, required: true },
  },
  { _id: false }
);

const PlatformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'system_settings',
    },
    smtp: {
      host: { type: String, default: '' },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, default: '' },
      pass: { type: String, default: '' },
      fromName: { type: String, default: 'EventOS' },
      fromEmail: { type: String, default: 'no-reply@eventos.io' },
      isConfigured: { type: Boolean, default: false },
    },
    stripe: {
      publishableKey: { type: String, default: '' },
      secretKey: { type: String, default: '' },
      webhookSecret: { type: String, default: '' },
      currency: { type: String, default: 'USD' },
      isConfigured: { type: Boolean, default: false },
    },
    templates: {
      verification: {
        subject: {
          type: String,
          default: 'Verify your EventOS account',
        },
        body: {
          type: String,
          default: `<h2>Welcome to EventOS</h2>
<p>Hello {{name}},</p>
<p>Verify your email address to unlock your college affiliation and event tickets:</p>
<p><a href="{{verifyUrl}}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Verify Email Address</a></p>
<p><small>Or copy this link: {{verifyUrl}}</small></p>
<p>This verification link expires in 24 hours.</p>`,
        },
      },
      passwordReset: {
        subject: {
          type: String,
          default: 'Reset your EventOS password',
        },
        body: {
          type: String,
          default: `<h2>Password Reset Request</h2>
<p>Hello {{name}},</p>
<p>We received a request to reset your EventOS account password. Click the button below to choose a new password:</p>
<p><a href="{{resetUrl}}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a></p>
<p><small>Or copy this link: {{resetUrl}}</small></p>
<p>This password reset link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>`,
        },
      },
      organizerInvite: {
        subject: {
          type: String,
          default: "You've been invited as an EventOS Organizer",
        },
        body: {
          type: String,
          default: `<h2>EventOS Organizer Invitation</h2>
<p>Hello,</p>
<p>You have been invited to join EventOS as an event organizer representing <strong>{{collegeName}}</strong>{{eventText}}.</p>
<p><a href="{{inviteUrl}}" style="display:inline-block;padding:10px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Accept Organizer Invite</a></p>
<p><small>Or copy this link: {{inviteUrl}}</small></p>
<p>This invite expires in 7 days.</p>`,
        },
      },
      ticketConfirmation: {
        subject: {
          type: String,
          default: 'Your Ticket Confirmation for {{eventName}}',
        },
        body: {
          type: String,
          default: `<h2>🎉 Registration Confirmed!</h2>
<p>Hello {{name}},</p>
<p>You are officially registered for <strong>{{eventName}}</strong>.</p>
<div style="background:#f1f5f9;border-left:4px solid #2563eb;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:4px 0;"><strong>Ticket ID:</strong> <code>{{ticketId}}</code></p>
  <p style="margin:4px 0;"><strong>Venue:</strong> {{venueName}}</p>
  <p style="margin:4px 0;"><strong>Date:</strong> {{startDate}}</p>
</div>
<p><a href="{{ticketUrl}}" style="display:inline-block;padding:10px 20px;background:#059669;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">View Digital Ticket & QR Pass</a></p>
<p>Have this ticket QR ready at check-in for expedited entry.</p>`,
        },
      },
      incidentAlert: {
        subject: {
          type: String,
          default: '⚠️ Incident Alert: {{title}} ({{priority}})',
        },
        body: {
          type: String,
          default: `<h2>🚨 Event Operations Incident Alert</h2>
<p>A new incident report has been flagged:</p>
<div style="background:#fee2e2;border-left:4px solid #dc2626;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:4px 0;"><strong>Incident:</strong> {{title}}</p>
  <p style="margin:4px 0;"><strong>Priority:</strong> <span style="text-transform:uppercase;color:#dc2626;font-weight:bold;">{{priority}}</span></p>
  <p style="margin:4px 0;"><strong>Location:</strong> {{location}}</p>
  <p style="margin:4px 0;"><strong>Status:</strong> {{status}}</p>
</div>
<p>{{description}}</p>
<p><a href="{{opsUrl}}" style="display:inline-block;padding:8px 16px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Open Operations Dashboard</a></p>`,
        },
      },
      announcement: {
        subject: {
          type: String,
          default: '📢 Announcement: {{eventName}}',
        },
        body: {
          type: String,
          default: `<h2>📢 {{title}}</h2>
<p>An official update was posted for <strong>{{eventName}}</strong>:</p>
<div style="background:#eff6ff;border-left:4px solid #2563eb;padding:12px;margin:16px 0;border-radius:4px;">
  <p style="margin:0;font-size:1.05rem;">{{message}}</p>
</div>
<p><a href="{{eventUrl}}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">View Event Details</a></p>`,
        },
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('PlatformSettings', PlatformSettingsSchema);

