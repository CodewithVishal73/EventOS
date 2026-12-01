/**
 * server/src/config/env.js
 * Validates required environment variables at startup.
 * Fails fast with a clear message — never logs the values themselves.
 */

const REQUIRED = ['JWT_SECRET', 'MONGODB_URI'];
const SMTP_REQUIRED = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];

export function validateEnv() {
  if (process.env.NODE_ENV === 'test') return;
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`\n❌ Missing required environment variables: ${missing.join(', ')}`);
    console.error('   Copy server/.env.example to server/.env and set the missing values.\n');
    process.exit(1);
  }

  // Warn about placeholder JWT_SECRET or insufficient secret length
  if (process.env.JWT_SECRET === 'your_super_secret_jwt_key_change_in_production') {
    if (process.env.NODE_ENV === 'production') {
      console.error('\n❌ JWT_SECRET is still the example placeholder — refusing to start in production.\n');
      process.exit(1);
    } else {
      console.warn('\n⚠️  WARNING: JWT_SECRET is still the placeholder value. Set a real secret before production use.\n');
    }
  } else if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      console.error('\n❌ JWT_SECRET must be at least 32 characters in production.\n');
      process.exit(1);
    } else {
      console.warn('\n⚠️  WARNING: JWT_SECRET length is less than 32 characters. Use a strong secret in production.\n');
    }
  }

  // In production, check email transport (Brevo HTTPS API preferred on Render, or SMTP)
  if (process.env.NODE_ENV === 'production') {
    const hasBrevo = Boolean(process.env.BREVO_API_KEY?.trim());
    const missingSmtp = SMTP_REQUIRED.filter((key) => !process.env[key]);
    if (!hasBrevo && missingSmtp.length > 0) {
      console.warn(`\n⚠️  WARNING: BREVO_API_KEY is not set and SMTP variables are missing (${missingSmtp.join(', ')}).`);
      console.warn('   Configure BREVO_API_KEY (+ BREVO_SENDER_EMAIL) for production email delivery.\n');
    }
  }
}
