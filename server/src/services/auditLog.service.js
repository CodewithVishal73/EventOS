import crypto from 'crypto';
import AuditLog from '../models/AuditLog.model.js';

// Sensitive keys that must never appear in audit logs
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'refreshtoken',
  'secret',
  'jwt',
  'jwt_secret',
  'privatekey',
  'publickey',
  'authorization',
  'cookie',
  'ticketid',
  'tokenversion',
  'event_signing_private_key',
]);

/**
 * Deep-clean an object or primitive, stripping passwords, tokens, and secrets.
 */
export function scrubSensitiveData(data) {
  if (data === null || data === undefined) return null;
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map((item) => scrubSensitiveData(item));
  }

  const clean = {};
  for (const [key, val] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_KEYS.has(lowerKey)) {
      continue;
    }
    if (val && typeof val === 'object') {
      if (val instanceof Date) {
        clean[key] = val;
      } else if (val._bsontype === 'ObjectID' || val.constructor?.name === 'ObjectId') {
        clean[key] = String(val);
      } else {
        clean[key] = scrubSensitiveData(val);
      }
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

/**
 * Anonymize or truncate IP address for attendee & actor privacy.
 */
export function anonymizeIp(ip) {
  if (!ip) return null;
  const str = String(ip).trim();
  // Hash IP to 16 hex characters for privacy-preserving correlation
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16);
}

/**
 * Truncate User-Agent string to reasonable length.
 */
export function truncateUserAgent(ua) {
  if (!ua) return null;
  return String(ua).slice(0, 150);
}

/**
 * Compute small whitelisted diff between before and after states.
 */
export function computeDiff(beforeObj = {}, afterObj = {}) {
  const beforeScrubbed = scrubSensitiveData(beforeObj) || {};
  const afterScrubbed = scrubSensitiveData(afterObj) || {};

  const beforeDiff = {};
  const afterDiff = {};

  const allKeys = new Set([...Object.keys(beforeScrubbed), ...Object.keys(afterScrubbed)]);
  for (const key of allKeys) {
    const bVal = beforeScrubbed[key];
    const aVal = afterScrubbed[key];

    const bStr = JSON.stringify(bVal);
    const aStr = JSON.stringify(aVal);

    if (bStr !== aStr) {
      if (bVal !== undefined) beforeDiff[key] = bVal;
      if (aVal !== undefined) afterDiff[key] = aVal;
    }
  }

  return {
    before: Object.keys(beforeDiff).length > 0 ? beforeDiff : null,
    after: Object.keys(afterDiff).length > 0 ? afterDiff : null,
  };
}

/**
 * Record an audit log entry.
 * Non-blocking: Failures to write audit entries must not break the request but must be logged.
 *
 * @param {object} params
 * @param {string|object} [params.event] Event ID or object
 * @param {object} [params.user] User object performing the action
 * @param {string} params.action Action identifier (e.g. 'event:publish', 'incident:assign')
 * @param {string} [params.entityType] Affected model name ('Event', 'Incident', etc.)
 * @param {string|object} [params.entityId] Affected entity ID
 * @param {string} params.summary Human-readable summary
 * @param {object} [params.before] State before mutation
 * @param {object} [params.after] State after mutation
 * @param {object} [params.diff] Pre-computed diff
 * @param {object} [params.req] Express request object for IP and User-Agent capture
 * @returns {Promise<object|null>} The created AuditLog document or null
 */
export async function recordAudit({
  event = null,
  user = null,
  action,
  entityType = '',
  entityId = null,
  summary = '',
  before = null,
  after = null,
  diff = null,
  req = null,
}) {
  try {
    const rawIp = req?.ip || req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress;
    const rawUa = req?.headers?.['user-agent'];

    const actorUser = user || req?.user || null;
    const actor = {
      user: actorUser?._id || null,
      name: actorUser?.name || 'System',
      role: actorUser?.role || 'system',
    };

    let cleanBefore = null;
    let cleanAfter = null;

    if (diff) {
      cleanBefore = scrubSensitiveData(diff.before);
      cleanAfter = scrubSensitiveData(diff.after);
    } else {
      cleanBefore = scrubSensitiveData(before);
      cleanAfter = scrubSensitiveData(after);
    }

    const resolvedEventId = event?._id || event || null;
    const resolvedEntityId = entityId?._id || entityId || null;

    const logEntry = await AuditLog.create({
      actor,
      event: resolvedEventId,
      action,
      entityType,
      entityId: resolvedEntityId,
      summary: summary || `${action} on ${entityType || 'entity'}`,
      before: cleanBefore,
      after: cleanAfter,
      ip: anonymizeIp(rawIp),
      userAgent: truncateUserAgent(rawUa),
      at: new Date(),
    });

    return logEntry;
  } catch (err) {
    // Failures to write audit entries must not break the request
    console.error('AuditLog record failed:', err.message);
    return null;
  }
}

// In-memory rate limiting tracker for organizer login failure logs
const loginFailureRateLimit = new Map();

/**
 * Record rate-limited organizer login failures in the audit log.
 */
export async function recordLoginFailure({ email, role = 'organizer', req = null, reason = 'invalid_credentials' }) {
  try {
    const key = `${email}:${role}`;
    const now = Date.now();
    const last = loginFailureRateLimit.get(key) || 0;

    // Rate limit login failure audit logs to 1 per 30 seconds per email/role
    if (now - last < 30000) {
      return;
    }
    loginFailureRateLimit.set(key, now);

    await recordAudit({
      event: null,
      user: null,
      action: 'auth:login_failure',
      entityType: 'User',
      summary: `Failed login attempt for ${role} account: ${email} (${reason})`,
      before: null,
      after: { email, role, reason },
      req,
    });
  } catch (err) {
    console.error('Failed to log login failure audit:', err.message);
  }
}

export default {
  record: recordAudit,
  recordAudit,
  recordLoginFailure,
  computeDiff,
  scrubSensitiveData,
};
