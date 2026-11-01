import crypto from 'crypto';
import webpush from 'web-push';
import Notification from '../models/Notification.model.js';
import UserNotification from '../models/UserNotification.model.js';
import NotificationPreference from '../models/NotificationPreference.model.js';
import PushSubscription from '../models/PushSubscription.model.js';
import Registration from '../models/Registration.model.js';
import EventStaff from '../models/EventStaff.model.js';
import UserAgendaItem from '../models/UserAgendaItem.model.js';
import User from '../models/User.model.js';
import Event from '../models/Event.model.js';
import SubEvent from '../models/SubEvent.model.js';
import { canViewEvent } from './eventAccess.service.js';
import { io } from '../socket/io.js';
import auditLog from './auditLog.service.js';

// Maximum recipients cap per single notification dispatch
export const MAX_RECIPIENTS_PER_SEND = 10000;

// In-memory tokens for 2-step emergency broadcast confirmation (token -> { eventId, userId, payload, expiresAt })
const emergencyConfirmTokens = new Map();

// Emergency broadcast rate limiting state (eventId -> array of timestamps)
const emergencyHistory = new Map();

let workerIntervalId = null;

/**
 * Configure Web Push VAPID credentials
 */
export function initWebPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';

  if (!publicKey || !privateKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'VAPID credentials missing in production! Please configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.'
      );
    }
    // In dev / test, push is clearly flagged as disabled
    return {
      enabled: false,
      reason: 'VAPID keys not configured (run npm run gen:vapid to enable push)',
    };
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return { enabled: true, publicKey };
  } catch (err) {
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }
    return { enabled: false, reason: err.message };
  }
}

/**
 * Check if the current time falls inside quiet hours for a user
 * @param {object} quietHours { enabled, from: '22:00', to: '08:00', tz: 'UTC' }
 * @param {Date} date
 */
export function isInQuietHours(quietHours, date = new Date()) {
  if (!quietHours || !quietHours.enabled || !quietHours.from || !quietHours.to) {
    return false;
  }

  try {
    const tz = quietHours.tz || 'UTC';
    // Format current time into HH:mm in target timezone
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const currentTimeStr = formatter.format(date); // "22:15"

    const [fromH, fromM] = quietHours.from.split(':').map(Number);
    const [toH, toM] = quietHours.to.split(':').map(Number);
    const [curH, curM] = currentTimeStr.split(':').map(Number);

    const fromMinutes = fromH * 60 + fromM;
    const toMinutes = toH * 60 + toM;
    const curMinutes = curH * 60 + curM;

    if (fromMinutes <= toMinutes) {
      // Same-day range (e.g. 13:00 to 15:00)
      return curMinutes >= fromMinutes && curMinutes < toMinutes;
    } else {
      // Overnight range (e.g. 22:00 to 08:00)
      return curMinutes >= fromMinutes || curMinutes < toMinutes;
    }
  } catch {
    return false;
  }
}

/**
 * Resolve target audience user IDs strictly among users eligible to view the event
 * @param {object} event Event document
 * @param {object} audience { type, subEventId, userIds }
 * @returns {Promise<string[]>} Array of User ID strings
 */
export async function resolveAudience(event, audience = {}) {
  const audienceType = audience.type || 'all-registered';
  let candidateUserIds = [];

  switch (audienceType) {
    case 'all-registered': {
      const regs = await Registration.find({
        event: event._id,
        status: { $in: ['registered', 'checked-in'] },
      }).distinct('user');
      candidateUserIds = regs.map(String);
      break;
    }

    case 'college': {
      if (event.college) {
        const users = await User.find({
          college: event.college,
          isEmailVerified: true,
          isActive: true,
        }).distinct('_id');
        candidateUserIds = users.map(String);
      }
      break;
    }

    case 'agenda-subscribers': {
      if (audience.subEventId) {
        const agendaItems = await UserAgendaItem.find({
          event: event._id,
          subEvent: audience.subEventId,
        }).distinct('user');
        candidateUserIds = agendaItems.map(String);
      }
      break;
    }

    case 'volunteers': {
      const volunteers = await EventStaff.find({
        event: event._id,
        role: 'volunteer',
      }).distinct('user');
      candidateUserIds = volunteers.map(String);
      break;
    }

    case 'staff': {
      const staffMembers = await EventStaff.find({
        event: event._id,
      }).distinct('user');
      candidateUserIds = staffMembers.map(String);
      break;
    }

    case 'specific-users': {
      if (Array.isArray(audience.userIds)) {
        candidateUserIds = audience.userIds.map(String);
      }
      break;
    }

    default:
      candidateUserIds = [];
  }

  if (candidateUserIds.length === 0) {
    return [];
  }

  // De-duplicate candidate IDs
  const uniqueCandidateIds = Array.from(new Set(candidateUserIds));

  // Retrieve user records and enforce strict canViewEvent security check
  const candidateUsers = await User.find({
    _id: { $in: uniqueCandidateIds },
    isActive: true,
  }).populate('college');

  const verifiedUserIds = [];
  for (const u of candidateUsers) {
    const isVisible = await canViewEvent(u, event);
    if (isVisible) {
      verifiedUserIds.push(String(u._id));
    }
  }

  return verifiedUserIds;
}

/**
 * Check whether a user should receive a notification based on preferences and quiet hours
 * @param {string} userId
 * @param {object} event
 * @param {object} notification
 * @returns {Promise<{ allowInApp: boolean, allowPush: boolean }>}
 */
export async function checkUserPreferences(userId, event, notification) {
  // Urgent notifications ignore mutes and quiet hours completely
  if (notification.priority === 'urgent') {
    return { allowInApp: true, allowPush: true };
  }

  // Check event-specific preference first, then fallback to global preference
  let pref = await NotificationPreference.findOne({ user: userId, event: event._id });
  if (!pref) {
    pref = await NotificationPreference.findOne({ user: userId, event: null });
  }

  if (!pref) {
    return { allowInApp: true, allowPush: true };
  }

  // Check category mute
  if (pref.categories) {
    const isCategoryMuted =
      pref.categories instanceof Map
        ? pref.categories.get(notification.kind) === false
        : pref.categories[notification.kind] === false;

    if (isCategoryMuted) {
      return { allowInApp: false, allowPush: false };
    }
  }

  // Check quiet hours
  if (isInQuietHours(pref.quietHours)) {
    return { allowInApp: false, allowPush: false };
  }

  const allowPush = pref.pushEnabled !== false;
  return { allowInApp: true, allowPush };
}

/**
 * Dispatch Web Push to a user's subscriptions
 * @param {string} userId
 * @param {object} payload { title, body, url, tag, notificationId, priority, kind }
 * @param {object} options { TTL, urgency }
 */
export async function sendWebPush(userId, payload, options = {}) {
  const subscriptions = await PushSubscription.find({ user: userId });
  if (subscriptions.length === 0) {
    return { status: 'skipped', attempts: 0 };
  }

  let anySent = false;
  let lastError = null;

  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        JSON.stringify(payload),
        options
      );
      anySent = true;
      sub.lastUsedAt = new Date();
      await sub.save();
    } catch (err) {
      lastError = err.message || 'Push error';
      // 404 Not Found or 410 Gone means the subscription has expired or unsubscribed
      if (err.statusCode === 404 || err.statusCode === 410) {
        await PushSubscription.deleteOne({ _id: sub._id });
      }
    }
  }

  if (anySent) {
    return { status: 'sent', attempts: subscriptions.length };
  } else {
    return { status: 'failed', attempts: subscriptions.length, lastError };
  }
}

/**
 * Core notification dispatch pipeline
 * @param {object} params Notification creation parameters
 * @returns {Promise<object>} The created and dispatched Notification
 */
export async function sendNotification({
  event: eventParam,
  kind,
  title,
  body,
  link = { type: 'none' },
  audience = { type: 'all-registered' },
  priority = 'normal',
  scheduledAt = null,
  expiresAt = null,
  createdBy = null,
  source = { type: 'manual' },
  dedupeKey = null,
}) {
  const event = typeof eventParam === 'object' ? eventParam : await Event.findById(eventParam);
  if (!event) throw new Error('Event not found');

  // Deduplication check: if dedupeKey exists, return existing notification
  if (dedupeKey) {
    const existing = await Notification.findOne({ dedupeKey });
    if (existing) {
      return existing;
    }
  }

  // 1. Resolve audience
  const recipientUserIds = await resolveAudience(event, audience);

  // Apply maximum recipient cap
  const cappedRecipients = recipientUserIds.slice(0, MAX_RECIPIENTS_PER_SEND);

  const isScheduled = scheduledAt && new Date(scheduledAt) > new Date();

  // 2. Create the notification record
  const notification = await Notification.create({
    event: event._id,
    kind,
    title,
    body,
    link,
    audience,
    priority,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
    sentAt: isScheduled ? null : new Date(),
    status: isScheduled ? 'scheduled' : 'sending',
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    createdBy,
    source,
    dedupeKey: dedupeKey || undefined,
    stats: {
      recipients: cappedRecipients.length,
      deliveredInApp: 0,
      read: 0,
      pushSent: 0,
      pushFailed: 0,
    },
  });

  // If scheduled for future execution, store and return immediately
  if (isScheduled) {
    return notification;
  }

  // 3. Immediate Fan-out
  await executeFanOut(notification, event, cappedRecipients);

  return notification;
}

/**
 * Execute fan-out across socket, database user-notifications, and Web Push
 * @param {object} notification
 * @param {object} event
 * @param {string[]} recipientUserIds
 */
export async function executeFanOut(notification, event, recipientUserIds) {
  notification.status = 'sending';
  await notification.save();

  let deliveredInAppCount = 0;
  let pushSentCount = 0;
  let pushFailedCount = 0;

  // TTL and urgency configuration by notification kind
  const isUrgent = notification.priority === 'urgent';
  const pushOptions = {
    TTL: isUrgent ? 86400 : notification.kind === 'reminder' ? 3600 : 43200,
    urgency: isUrgent ? 'high' : 'normal',
  };

  const pushPayload = {
    title: notification.title,
    body: notification.body,
    url: notification.link?.url || (notification.link?.id ? `/events/${event._id}` : `/events/${event._id}`),
    tag: `eventos-${event._id}-${notification._id}`,
    notificationId: String(notification._id),
    priority: notification.priority,
    kind: notification.kind,
  };

  for (const userId of recipientUserIds) {
    try {
      const { allowInApp, allowPush } = await checkUserPreferences(userId, event, notification);
      if (!allowInApp) continue;

      // Create UserNotification entry
      let userNotif = null;
      try {
        userNotif = await UserNotification.create({
          user: userId,
          notification: notification._id,
          event: event._id,
          readAt: null,
          deliveredInApp: true,
          push: { status: allowPush ? 'pending' : 'skipped', attempts: 0 },
        });
        deliveredInAppCount++;
      } catch {
        // Unique constraint catch (already delivered)
        continue;
      }

      // Realtime Socket Emission to personal user room
      io.to(`user:${userId}`).emit('notification:new', {
        _id: userNotif._id,
        notification: {
          _id: notification._id,
          title: notification.title,
          body: notification.body,
          kind: notification.kind,
          link: notification.link,
          priority: notification.priority,
          createdAt: notification.createdAt,
        },
        event: event._id,
        readAt: null,
        createdAt: userNotif.createdAt,
      });

      // Web Push dispatch
      if (allowPush) {
        const pushRes = await sendWebPush(userId, pushPayload, pushOptions);
        userNotif.push = pushRes;
        await userNotif.save();

        if (pushRes.status === 'sent') pushSentCount++;
        else if (pushRes.status === 'failed') pushFailedCount++;
      }
    } catch {
      // Individual delivery failures do not abort whole fan-out
    }
  }

  // Update Notification stats and mark sent
  notification.stats = {
    recipients: recipientUserIds.length,
    deliveredInApp: deliveredInAppCount,
    read: 0,
    pushSent: pushSentCount,
    pushFailed: pushFailedCount,
  };
  notification.status = 'sent';
  notification.sentAt = new Date();
  await notification.save();
}

/**
 * Atomically claim and process scheduled notifications
 */
export async function claimAndDispatchScheduledNotifications() {
  const now = new Date();

  // Atomic findOneAndUpdate claims a pending job preventing multi-instance concurrency collisions
  const claimed = await Notification.findOneAndUpdate(
    {
      status: 'scheduled',
      scheduledAt: { $lte: now },
    },
    {
      $set: { status: 'sending' },
    },
    { new: true }
  );

  if (!claimed) return null;

  try {
    const event = await Event.findById(claimed.event);
    if (!event) {
      claimed.status = 'failed';
      await claimed.save();
      return claimed;
    }

    const recipientUserIds = await resolveAudience(event, claimed.audience);
    const capped = recipientUserIds.slice(0, MAX_RECIPIENTS_PER_SEND);
    await executeFanOut(claimed, event, capped);
    return claimed;
  } catch (err) {
    claimed.status = 'failed';
    await claimed.save();
    return claimed;
  }
}

/**
 * Scan upcoming sessions and trigger scheduled reminders for agenda subscribers
 * @param {number} reminderMinutes Window ahead of session start (default 15)
 */
export async function checkAndScheduleSessionReminders(reminderMinutes = 15) {
  const now = new Date();
  const windowStart = new Date(now.getTime() + (reminderMinutes - 2) * 60 * 1000);
  const windowEnd = new Date(now.getTime() + (reminderMinutes + 2) * 60 * 1000);

  // Find sub-events starting in this reminder window that are not cancelled
  const upcomingSubEvents = await SubEvent.find({
    startTime: { $gte: windowStart, $lte: windowEnd },
    status: { $ne: 'cancelled' },
  }).populate('event');

  for (const sub of upcomingSubEvents) {
    if (!sub.event) continue;

    const dedupeKey = `reminder:${sub.event._id}:${sub._id}:${new Date(sub.startTime).toISOString()}`;

    // Check if reminder was already sent
    const exists = await Notification.findOne({ dedupeKey });
    if (exists) continue;

    const locationName = sub.venueName || 'scheduled room';
    await sendNotification({
      event: sub.event,
      kind: 'reminder',
      title: `Reminder: ${sub.title}`,
      body: `Starts in ${reminderMinutes} min at ${locationName}. Tap for directions.`,
      link: {
        type: 'sub-event',
        id: String(sub._id),
      },
      audience: {
        type: 'agenda-subscribers',
        subEventId: sub._id,
      },
      priority: 'normal',
      source: {
        type: 'reminder',
        id: String(sub._id),
      },
      dedupeKey,
    });
  }
}

/**
 * Cancel or retract pending scheduled reminders when a SubEvent is cancelled or updated
 * @param {string} subEventId
 */
export async function retractRemindersForSubEvent(subEventId) {
  await Notification.updateMany(
    {
      'source.type': 'reminder',
      'source.id': String(subEventId),
      status: 'scheduled',
    },
    {
      $set: { status: 'cancelled' },
    }
  );
}

/**
 * Start the background worker for processing scheduled notifications and reminders
 * @param {number} intervalMs Poll interval (default 30 seconds)
 */
export function startNotificationWorker(intervalMs = 30000) {
  if (workerIntervalId) return;

  workerIntervalId = setInterval(async () => {
    try {
      await claimAndDispatchScheduledNotifications();
      await checkAndScheduleSessionReminders(15);
    } catch (err) {
      console.error('[Notification Worker Error]:', err.message);
    }
  }, intervalMs);
}

/**
 * Stop background worker
 */
export function stopNotificationWorker() {
  if (workerIntervalId) {
    clearInterval(workerIntervalId);
    workerIntervalId = null;
  }
}

/**
 * Step 1: Request 2-Step Emergency Broadcast Confirmation Token
 * @param {string} eventId
 * @param {object} user Requesting organizer
 * @param {object} payload { title, body }
 * @returns {Promise<{ confirmToken, expiresAt, summary, recipientCount }>}
 */
export async function requestEmergencyConfirmation(eventId, user, { title, body }) {
  const event = await Event.findById(eventId);
  if (!event) throw new Error('Event not found');

  // Rate limiting check: Max 3 emergency broadcasts per hour per event
  const now = Date.now();
  const history = emergencyHistory.get(String(eventId)) || [];
  const oneHourAgo = now - 3600 * 1000;
  const recentHistory = history.filter((t) => t > oneHourAgo);
  emergencyHistory.set(String(eventId), recentHistory);

  if (recentHistory.length >= 3) {
    throw new Error('Emergency broadcast rate limit reached: maximum 3 broadcasts per hour.');
  }

  // Cooldown check: at least 2 minutes between emergency broadcasts
  const lastBroadcastTime = recentHistory[recentHistory.length - 1] || 0;
  if (now - lastBroadcastTime < 2 * 60 * 1000) {
    const waitSec = Math.ceil((2 * 60 * 1000 - (now - lastBroadcastTime)) / 1000);
    throw new Error(`Emergency broadcast cooldown in effect. Please wait ${waitSec}s.`);
  }

  // Resolve target audience count
  const recipientUserIds = await resolveAudience(event, { type: 'all-registered' });

  const confirmToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(now + 5 * 60 * 1000); // 5-minute validity

  emergencyConfirmTokens.set(confirmToken, {
    eventId: String(eventId),
    userId: String(user._id),
    title,
    body,
    recipientCount: recipientUserIds.length,
    expiresAt,
  });

  return {
    confirmToken,
    expiresAt,
    summary: `Emergency Broadcast: "${title}" will be delivered with urgent priority to ${recipientUserIds.length} registered attendees.`,
    recipientCount: recipientUserIds.length,
  };
}

/**
 * Step 2: Confirm and Dispatch Emergency Broadcast
 * @param {string} eventId
 * @param {object} user
 * @param {string} confirmToken
 * @param {object} req Express request
 */
export async function confirmEmergencyBroadcast(eventId, user, confirmToken, req = null) {
  const tokenData = emergencyConfirmTokens.get(confirmToken);
  if (!tokenData) {
    throw new Error('Invalid or expired emergency confirmation token.');
  }

  if (new Date() > new Date(tokenData.expiresAt)) {
    emergencyConfirmTokens.delete(confirmToken);
    throw new Error('Confirmation token has expired. Please initiate broadcast again.');
  }

  if (tokenData.eventId !== String(eventId)) {
    throw new Error('Token does not match target event.');
  }

  // Clean token immediately to prevent reuse
  emergencyConfirmTokens.delete(confirmToken);

  const event = await Event.findById(eventId);
  if (!event) throw new Error('Event not found');

  // Record timestamp into rate limit history
  const history = emergencyHistory.get(String(eventId)) || [];
  history.push(Date.now());
  emergencyHistory.set(String(eventId), history);

  // Dispatch urgent notification
  const notification = await sendNotification({
    event,
    kind: 'urgent',
    title: tokenData.title,
    body: tokenData.body,
    priority: 'urgent',
    audience: { type: 'all-registered' },
    source: { type: 'system', id: 'emergency-broadcast' },
    createdBy: user._id,
  });

  // Log audit entry
  await auditLog.record({
    event: event._id,
    user,
    action: 'notify:emergency',
    entityType: 'Notification',
    entityId: notification._id,
    summary: `Emergency broadcast triggered by ${user.name}: "${tokenData.title}" (${notification.stats.recipients} recipients)`,
    req,
  });

  return notification;
}

export default {
  initWebPush,
  isInQuietHours,
  resolveAudience,
  checkUserPreferences,
  sendWebPush,
  sendNotification,
  executeFanOut,
  claimAndDispatchScheduledNotifications,
  checkAndScheduleSessionReminders,
  retractRemindersForSubEvent,
  startNotificationWorker,
  stopNotificationWorker,
  requestEmergencyConfirmation,
  confirmEmergencyBroadcast,
  MAX_RECIPIENTS_PER_SEND,
};

