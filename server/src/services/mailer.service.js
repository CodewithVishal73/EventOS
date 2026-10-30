import nodemailer from 'nodemailer';

const getBaseUrl = () => process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:5173';

function createTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return null;
}

const transporter = createTransporter();

/**
 * Send attendee verification email with single-use verification link.
 * If SMTP is unconfigured in development, logs the link to console.
 */
export async function sendVerificationEmail(to, token) {
  const verifyUrl = `${getBaseUrl()}/verify-email?token=${token}`;

  if (!transporter) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      console.log('\n✉️  [DEV MAIL] Verification Link for', to);
      console.log('   🔗', verifyUrl, '\n');
    }
    return { dev: true, verifyUrl };
  }

  const from = process.env.MAIL_FROM || 'EventOS <no-reply@eventos.io>';
  return transporter.sendMail({
    from,
    to,
    subject: 'Verify your EventOS account',
    text: `Welcome to EventOS! Verify your email address to unlock college affiliation and registration:\n\n${verifyUrl}\n\nThis link expires in 24 hours.`,
    html: `
      <h2>Welcome to EventOS</h2>
      <p>Verify your email address to unlock college affiliation and event passes:</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Verify Email Address</a></p>
      <p><small>Or copy this link: ${verifyUrl}</small></p>
      <p>This link expires in 24 hours.</p>
    `,
  });
}

/**
 * Send organizer invite email.
 */
export async function sendOrganizerInviteEmail(to, token, collegeName = 'your college', eventName = null) {
  const inviteUrl = `${getBaseUrl()}/organizer/accept-invite?token=${token}`;

  if (!transporter) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      console.log('\n✉️  [DEV MAIL] Organizer Invite Link for', to);
      console.log('   🔗', inviteUrl, '\n');
    }
    return { dev: true, inviteUrl };
  }

  const from = process.env.MAIL_FROM || 'EventOS <no-reply@eventos.io>';
  const eventText = eventName ? ` for event "${eventName}"` : '';

  return transporter.sendMail({
    from,
    to,
    subject: `You've been invited as an EventOS Organizer`,
    text: `You have been invited to join EventOS as an organizer representing ${collegeName}${eventText}.\n\nAccept your invite here:\n${inviteUrl}\n\nThis invite expires in 7 days.`,
    html: `
      <h2>EventOS Organizer Invitation</h2>
      <p>You have been invited to join EventOS as an organizer representing <strong>${collegeName}</strong>${eventText}.</p>
      <p><a href="${inviteUrl}" style="display:inline-block;padding:10px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Accept Organizer Invite</a></p>
      <p><small>Or copy this link: ${inviteUrl}</small></p>
      <p>This invite expires in 7 days.</p>
    `,
  });
}

