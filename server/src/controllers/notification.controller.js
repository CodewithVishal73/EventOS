import Notification from '../models/Notification.model.js';
import UserNotification from '../models/UserNotification.model.js';
import NotificationPreference from '../models/NotificationPreference.model.js';
import PushSubscription from '../models/PushSubscription.model.js';
import Event from '../models/Event.model.js';
import notificationService from '../services/notification.service.js';
import auditLog from '../services/auditLog.service.js';
import { canViewEvent } from '../services/eventAccess.service.js';

// Clean plain-text sanitization (strips HTML tags and excessive whitespace)
function sanitizeText(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>?/gm, '').trim();
}

// Validate internal link safety
function isValidInternalLink(link) {
  if (!link || typeof link !== 'object') return true;
  if (link.url) {
    if (typeof link.url !== 'string') return false;
    const trimmed = link.url.trim();
    // Must be a relative path starting with '/' and not protocol-relative '//'
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
    // Disallow javascript:, data:, etc.
    if (trimmed.toLowerCase().includes('javascript:') || trimmed.toLowerCase().includes('data:')) {
      return false;
    }
  }
  return true;
}

// ==========================================
// ATTENDEE CONTROLLERS (/api/me/notifications)
// ==========================================

/**
 * GET /api/me/notifications
 * Cursor pagination with unread and event filters
 */
export async function getMyNotifications(req, res) {
  try {
    const userId = req.user._id;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const cursor = req.query.cursor;
    const unreadOnly = req.query.unread === 'true';
    const eventId = req.query.eventId;

    const query = { user: userId };

    if (cursor) {
      query._id = { $lt: cursor };
    }

    if (unreadOnly) {
      query.readAt = null;
    }

    if (eventId) {
      query.event = eventId;
    }

    const items = await UserNotification.find(query)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .populate({
        path: 'notification',
        select: 'title body kind link priority scheduledAt sentAt createdAt',
      })
      .populate('event', 'name bannerImage startDate endDate venue');

    const hasNextPage = items.length > limit;
    const results = hasNextPage ? items.slice(0, limit) : items;
    const nextCursor = hasNextPage && results.length > 0 ? results[results.length - 1]._id : null;

    res.json({
      success: true,
      data: results,
      pagination: {
        hasNextPage,
        nextCursor,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/me/notifications/unread-count
 */
export async function getUnreadCount(req, res) {
  try {
    const userId = req.user._id;
    const eventId = req.query.eventId;

    const query = { user: userId, readAt: null };
    if (eventId) query.event = eventId;

    const unreadCount = await UserNotification.countDocuments(query);
    res.json({ success: true, data: { unreadCount } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/me/notifications/:id/read
 */
export async function markRead(req, res) {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const item = await UserNotification.findOneAndUpdate(
      { _id: id, user: userId },
      { $set: { readAt: new Date() } },
      { new: true }
    );

    if (!item) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    // Increment read counter on parent notification
    await Notification.updateOne(
      { _id: item.notification },
      { $inc: { 'stats.read': 1 } }
    );

    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/me/notifications/read-all
 */
export async function markAllRead(req, res) {
  try {
    const userId = req.user._id;
    const eventId = req.body.eventId;

    const query = { user: userId, readAt: null };
    if (eventId) query.event = eventId;

    const updated = await UserNotification.updateMany(
      query,
      { $set: { readAt: new Date() } }
    );

    res.json({
      success: true,
      data: { modifiedCount: updated.modifiedCount },
      message: 'All notifications marked as read',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/me/notifications/preferences
 */
export async function getPreferences(req, res) {
  try {
    const userId = req.user._id;
    const eventId = req.query.eventId || null;

    let pref = await NotificationPreference.findOne({ user: userId, event: eventId });
    if (!pref && eventId) {
      // Fallback to global preference if event preference not set
      pref = await NotificationPreference.findOne({ user: userId, event: null });
    }

    if (!pref) {
      pref = new NotificationPreference({
        user: userId,
        event: eventId,
      });
    }

    res.json({ success: true, data: pref });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * PUT /api/me/notifications/preferences
 */
export async function updatePreferences(req, res) {
  try {
    const userId = req.user._id;
    const eventId = req.body.eventId || null;
    const { categories, quietHours, pushEnabled } = req.body;

    const update = {};
    if (categories && typeof categories === 'object') {
      update.categories = categories;
    }
    if (quietHours && typeof quietHours === 'object') {
      update.quietHours = {
        enabled: Boolean(quietHours.enabled),
        from: quietHours.from || '22:00',
        to: quietHours.to || '08:00',
        tz: quietHours.tz || 'UTC',
      };
    }
    if (typeof pushEnabled === 'boolean') {
      update.pushEnabled = pushEnabled;
    }

    const pref = await NotificationPreference.findOneAndUpdate(
      { user: userId, event: eventId },
      { $set: update },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: pref });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/me/notifications/vapid-public-key
 */
export async function getVapidPublicKey(req, res) {
  res.json({
    success: true,
    data: {
      publicKey: process.env.VAPID_PUBLIC_KEY || null,
      enabled: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    },
  });
}

/**
 * POST /api/me/notifications/push-subscription
 */
export async function savePushSubscription(req, res) {
  try {
    const userId = req.user._id;
    const { endpoint, keys, userAgent } = req.body;

    if (!endpoint || typeof endpoint !== 'string' || !endpoint.startsWith('https://')) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription endpoint: must be a valid HTTPS URL',
      });
    }

    if (!keys || !keys.p256dh || !keys.auth) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription keys: p256dh and auth are required',
      });
    }

    const sub = await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          user: userId,
          keys: {
            p256dh: keys.p256dh,
            auth: keys.auth,
          },
          userAgent: userAgent || req.headers['user-agent'] || '',
          lastUsedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * DELETE /api/me/notifications/push-subscription
 */
export async function deletePushSubscription(req, res) {
  try {
    const { endpoint } = req.body;
    if (!endpoint) {
      return res.status(400).json({ success: false, message: 'Endpoint is required' });
    }

    await PushSubscription.deleteOne({ endpoint, user: req.user._id });
    res.json({ success: true, message: 'Push subscription removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// ORGANIZER CONTROLLERS (/api/organizer/events/:id/notifications)
// ==========================================

/**
 * POST /api/organizer/events/:id/notifications
 * Compose and send or schedule a notification (requires notify:send)
 */
export async function createNotification(req, res) {
  try {
    const { id: eventId } = req.params;
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const title = sanitizeText(req.body.title);
    const body = sanitizeText(req.body.body);
    const kind = req.body.kind || 'announcement';
    const link = req.body.link || { type: 'none' };
    const audience = req.body.audience || { type: 'all-registered' };
    const priority = req.body.priority === 'urgent' ? 'urgent' : 'normal';
    const scheduledAt = req.body.scheduledAt ? new Date(req.body.scheduledAt) : null;

    if (!title || title.length > 150) {
      return res.status(400).json({
        success: false,
        message: 'Notification title is required and cannot exceed 150 characters',
      });
    }

    if (!body || body.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Notification body is required and cannot exceed 1000 characters',
      });
    }

    if (!isValidInternalLink(link)) {
      return res.status(400).json({
        success: false,
        message: 'Links must be relative internal application routes starting with /',
      });
    }

    const notification = await notificationService.sendNotification({
      event,
      kind,
      title,
      body,
      link,
      audience,
      priority,
      scheduledAt,
      createdBy: req.user._id,
      source: { type: 'manual' },
    });

    // Record Audit Log Entry
    await auditLog.record({
      event: event._id,
      user: req.user,
      action: 'notify:send',
      entityType: 'Notification',
      entityId: notification._id,
      summary: `Dispatched notification "${title}" to ${audience.type} (${notification.stats.recipients} recipients)`,
      after: {
        title,
        kind,
        priority,
        audienceType: audience.type,
        recipients: notification.stats.recipients,
      },
      req,
    });

    res.status(201).json({ success: true, data: notification });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/organizer/events/:id/notifications
 * Delivery stats and notification history
 */
export async function getOrganizerNotifications(req, res) {
  try {
    const { id: eventId } = req.params;
    const notifications = await Notification.find({ event: eventId })
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email role');

    res.json({ success: true, data: notifications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/organizer/events/:id/notifications/:notificationId/cancel
 */
export async function cancelScheduledNotification(req, res) {
  try {
    const { id: eventId, notificationId } = req.params;

    const notification = await Notification.findOne({
      _id: notificationId,
      event: eventId,
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.status !== 'scheduled') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel notification with status "${notification.status}". Only scheduled notifications can be cancelled.`,
      });
    }

    notification.status = 'cancelled';
    await notification.save();

    await auditLog.record({
      event: eventId,
      user: req.user,
      action: 'notify:cancel',
      entityType: 'Notification',
      entityId: notification._id,
      summary: `Cancelled scheduled notification "${notification.title}"`,
      req,
    });

    res.json({ success: true, data: notification, message: 'Notification cancelled' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/organizer/events/:id/notifications/preview-audience
 */
export async function previewAudience(req, res) {
  try {
    const { id: eventId } = req.params;
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const audience = req.body.audience || { type: 'all-registered' };
    const recipientUserIds = await notificationService.resolveAudience(event, audience);

    let explanation = '';
    switch (audience.type) {
      case 'all-registered':
        explanation = `Delivers to all active, registered participants of ${event.name}.`;
        break;
      case 'college':
        explanation = `Delivers to all verified attendees affiliated with the event host college.`;
        break;
      case 'agenda-subscribers':
        explanation = `Delivers exclusively to participants who saved this specific session to their My Day agenda.`;
        break;
      case 'volunteers':
        explanation = `Delivers to assigned operational volunteers for this event.`;
        break;
      case 'staff':
        explanation = `Delivers to event organizers, editors, and ops team members.`;
        break;
      default:
        explanation = `Delivers to selected target recipient list.`;
    }

    res.json({
      success: true,
      data: {
        count: recipientUserIds.length,
        explanation,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/organizer/events/:id/notifications/templates
 */
export async function getTemplates(req, res) {
  const templates = [
    {
      id: 'schedule-change',
      kind: 'schedule-change',
      title: 'Schedule Update: [Session Title]',
      body: 'The timing for [Session Title] has been updated. Please check the updated agenda.',
      link: { type: 'schedule' },
    },
    {
      id: 'venue-change',
      kind: 'venue-change',
      title: 'Venue Change: [Session Title]',
      body: '[Session Title] has moved to [New Location]. Follow the campus map for directions.',
      link: { type: 'place' },
    },
    {
      id: 'rain-delay',
      kind: 'urgent',
      title: 'Weather Notice: Outdoor Sessions Relocated',
      body: 'Due to weather conditions, outdoor track activities are temporarily paused or moved inside.',
      link: { type: 'schedule' },
    },
    {
      id: 'lunch-break',
      kind: 'announcement',
      title: 'Lunch & Refreshments Open',
      body: 'Food courts and lunch counters in Dining Hall B are now open for all attendees.',
      link: { type: 'place' },
    },
    {
      id: 'lost-and-found',
      kind: 'system',
      title: 'Lost & Found Notice',
      body: 'An item was found near Central Auditorium. Please inquire at the Help Desk.',
      link: { type: 'place' },
    },
  ];

  res.json({ success: true, data: templates });
}

/**
 * POST /api/organizer/events/:id/notifications/emergency
 * Step 1: Request 2-Step Confirmation Token OR Step 2: Confirm Broadcast
 */
export async function handleEmergencyBroadcast(req, res) {
  try {
    const { id: eventId } = req.params;
    const { confirmToken, title, body } = req.body;

    // Step 2: Confirmation Token provided -> Dispatch broadcast immediately
    if (confirmToken) {
      const notification = await notificationService.confirmEmergencyBroadcast(
        eventId,
        req.user,
        confirmToken,
        req
      );
      return res.status(201).json({
        success: true,
        data: notification,
        message: 'Emergency broadcast dispatched successfully with urgent priority.',
      });
    }

    // Step 1: Request confirmation token
    const sanitizedTitle = sanitizeText(title || 'EMERGENCY BROADCAST');
    const sanitizedBody = sanitizeText(body || '');

    if (!sanitizedBody) {
      return res.status(400).json({
        success: false,
        message: 'Emergency broadcast message body is required',
      });
    }

    const confirmation = await notificationService.requestEmergencyConfirmation(
      eventId,
      req.user,
      {
        title: sanitizedTitle,
        body: sanitizedBody,
      }
    );

    res.json({
      success: true,
      data: confirmation,
      message: 'Confirmation required. Submit this token to dispatch emergency broadcast.',
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

