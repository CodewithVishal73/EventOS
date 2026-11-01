import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import Event from '../models/Event.model.js';
import SubEvent from '../models/SubEvent.model.js';
import Faq from '../models/Faq.model.js';
import Announcement from '../models/Announcement.model.js';
import Contact from '../models/Contact.model.js';
import EventDocument from '../models/EventDocument.model.js';
import EventUpdate from '../models/EventUpdate.model.js';
import Registration from '../models/Registration.model.js';
import Zone from '../models/Zone.model.js';
import PackDownload from '../models/PackDownload.model.js';
import Place from '../models/Place.model.js';
import MapNode from '../models/MapNode.model.js';
import MapEdge from '../models/MapEdge.model.js';
import MapOverlay from '../models/MapOverlay.model.js';
import UserAgendaItem from '../models/UserAgendaItem.model.js';
import { canViewEvent, canManageEvent, toPublicEventDTO } from '../services/eventAccess.service.js';
import { recordEventContentChange } from '../services/eventUpdate.service.js';
import { recordAudit } from '../services/auditLog.service.js';
import { STORAGE_DIR, sanitizeFileName, deleteStoredFile } from '../services/storage.service.js';
import { io } from '../socket/io.js';
import { sign, getPublicKey, getKeyId } from '../services/signing.service.js';
import notificationService from '../services/notification.service.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

export function canonicalJsonStringify(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalJsonStringify).join(',') + ']';
  }
  const sortedKeys = Object.keys(obj).sort();
  const entries = sortedKeys.map((key) => `${JSON.stringify(key)}:${canonicalJsonStringify(obj[key])}`);
  return '{' + entries.join(',') + '}';
}

async function isUserRegistered(user, eventId) {
  if (!user) return false;
  return Boolean(
    await Registration.exists({
      event: eventId,
      user: user._id,
      status: 'registered',
    })
  );
}

function validateSubEventTimes(event, startTime, endTime, allowOutOfRange = false) {
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    const err = new Error('Invalid start or end time format');
    err.statusCode = 400;
    throw err;
  }
  if (end <= start) {
    const err = new Error('End time must be after start time');
    err.statusCode = 400;
    throw err;
  }
  if (!allowOutOfRange) {
    if (event.startDate && start < new Date(event.startDate)) {
      const err = new Error('Sub-event start time is before the parent event start date');
      err.statusCode = 400;
      throw err;
    }
  }
}

// ── Sub-Events ───────────────────────────────────────────────────────────────

/**
 * GET /api/events/:id/sub-events
 * Public / attendee readable. 404 when hidden.
 */
export const getSubEvents = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    // Retrieve sub-events; also check embedded schedule for backward compat
    let subEvents = await SubEvent.find({ event: event._id })
      .populate('zone', 'name')
      .populate('place', 'name category location level')
      .populate('contactIds', 'name role phone email')
      .sort({ order: 1, startTime: 1 });

    if (subEvents.length === 0 && Array.isArray(event.schedule) && event.schedule.length > 0) {
      subEvents = event.schedule.map((item, idx) => ({
        _id: item._id,
        event: event._id,
        title: item.title,
        description: item.description || '',
        type: item.type || 'session',
        startTime: item.startTime,
        endTime: item.endTime,
        venueName: item.venue || '',
        status: 'scheduled',
        order: idx,
        version: item.version || 1,
      }));
    }

    res.json({ success: true, data: subEvents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/sub-events
 * Create sub-event (permission: schedule:manage or content:manage).
 */
export const createSubEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage =
      (await canManageEvent(req.user, event, 'schedule:manage')) ||
      (await canManageEvent(req.user, event, 'content:manage'));
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage schedule' });

    validateSubEventTimes(event, req.body.startTime, req.body.endTime, req.body.allowOutOfRange);

    const subEvent = await SubEvent.create({
      ...req.body,
      event: event._id,
    });

    await recordEventContentChange(
      event,
      req.user,
      `Added sub-event "${subEvent.title}"`,
      { subEventId: subEvent._id, title: subEvent.title, startTime: subEvent.startTime },
      req
    );

    res.status(201).json({ success: true, data: subEvent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/sub-events/:subId
 */
export const updateSubEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage =
      (await canManageEvent(req.user, event, 'schedule:manage')) ||
      (await canManageEvent(req.user, event, 'content:manage'));
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage schedule' });

    const subEvent = await SubEvent.findOne({ _id: req.params.subId, event: event._id });
    if (!subEvent) return res.status(404).json({ success: false, message: 'Sub-event not found' });

    const oldStartTime = subEvent.startTime;
    const oldEndTime = subEvent.endTime;
    const oldVenueName = subEvent.venueName;
    const oldStatus = subEvent.status;

    const startTime = req.body.startTime || subEvent.startTime;
    const endTime = req.body.endTime || subEvent.endTime;
    validateSubEventTimes(event, startTime, endTime, req.body.allowOutOfRange);

    Object.assign(subEvent, req.body);
    subEvent.version = (subEvent.version || 1) + 1;
    await subEvent.save();

    await recordEventContentChange(
      event,
      req.user,
      `Updated sub-event "${subEvent.title}"`,
      { subEventId: subEvent._id, changes: req.body },
      req
    );

    // Automatic Notification Triggers for agenda subscribers (Prompt 16)
    const timeChanged = req.body.startTime && new Date(req.body.startTime).getTime() !== new Date(oldStartTime).getTime();
    const venueChanged = req.body.venueName && req.body.venueName !== oldVenueName;
    const cancelled = subEvent.status === 'cancelled' && oldStatus !== 'cancelled';

    if (cancelled) {
      notificationService.retractRemindersForSubEvent(subEvent._id).catch(() => {});
      notificationService.sendNotification({
        event,
        kind: 'cancellation',
        title: `Cancelled: ${subEvent.title}`,
        body: `${subEvent.title} has been cancelled. Please check your schedule.`,
        link: { type: 'schedule' },
        audience: { type: 'agenda-subscribers', subEventId: subEvent._id },
        priority: 'urgent',
        source: { type: 'event-update', id: String(subEvent._id) },
        createdBy: req.user._id,
      }).catch((e) => console.error('[Notification Trigger Error]:', e.message));
    } else if (timeChanged) {
      notificationService.retractRemindersForSubEvent(subEvent._id).catch(() => {});
      const formatTime = (d) => {
        try {
          return new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch {
          return String(d);
        }
      };
      notificationService.sendNotification({
        event,
        kind: 'schedule-change',
        title: `Schedule Changed: ${subEvent.title}`,
        body: `Time updated from ${formatTime(oldStartTime)} to ${formatTime(subEvent.startTime)}. Tap for schedule details.`,
        link: { type: 'sub-event', id: String(subEvent._id) },
        audience: { type: 'agenda-subscribers', subEventId: subEvent._id },
        priority: 'normal',
        source: { type: 'event-update', id: String(subEvent._id) },
        createdBy: req.user._id,
      }).catch((e) => console.error('[Notification Trigger Error]:', e.message));
    } else if (venueChanged) {
      notificationService.sendNotification({
        event,
        kind: 'venue-change',
        title: `Venue Changed: ${subEvent.title}`,
        body: `Location moved from "${oldVenueName || 'unspecified'}" to "${subEvent.venueName}". Tap for directions.`,
        link: { type: 'sub-event', id: String(subEvent._id) },
        audience: { type: 'agenda-subscribers', subEventId: subEvent._id },
        priority: 'normal',
        source: { type: 'event-update', id: String(subEvent._id) },
        createdBy: req.user._id,
      }).catch((e) => console.error('[Notification Trigger Error]:', e.message));
    }

    res.json({ success: true, data: subEvent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/sub-events/:subId
 */
export const deleteSubEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage =
      (await canManageEvent(req.user, event, 'schedule:manage')) ||
      (await canManageEvent(req.user, event, 'content:manage'));
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage schedule' });

    const subEvent = await SubEvent.findOneAndDelete({ _id: req.params.subId, event: event._id });
    if (!subEvent) return res.status(404).json({ success: false, message: 'Sub-event not found' });

    await recordEventContentChange(
      event,
      req.user,
      `Deleted sub-event "${subEvent.title}"`,
      { subEventId: subEvent._id },
      req
    );

    res.json({ success: true, message: 'Sub-event deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/sub-events/reorder
 */
export const reorderSubEvents = async (req, res) => {
  try {
    const { items } = req.body;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage =
      (await canManageEvent(req.user, event, 'schedule:manage')) ||
      (await canManageEvent(req.user, event, 'content:manage'));
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const bulkOps = items.map((item) => ({
      updateOne: {
        filter: { _id: item.id, event: event._id },
        update: { $set: { order: item.order } },
      },
    }));

    await SubEvent.bulkWrite(bulkOps);

    await recordEventContentChange(
      event,
      req.user,
      'Reordered schedule sub-events',
      { reorderCount: items.length },
      req
    );

    res.json({ success: true, message: 'Sub-events reordered' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── FAQs ─────────────────────────────────────────────────────────────────────

/**
 * GET /api/events/:id/faqs
 */
export const getFaqs = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const faqs = await Faq.find({ event: event._id, published: true }).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: faqs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/faqs
 */
export const getOrganizerFaqs = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const faqs = await Faq.find({ event: event._id }).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: faqs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/faqs
 */
export const createFaq = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const faq = await Faq.create({ ...req.body, event: event._id });

    await recordEventContentChange(
      event,
      req.user,
      `Added FAQ: "${faq.question}"`,
      { faqId: faq._id },
      req
    );

    res.status(201).json({ success: true, data: faq });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/faqs/:faqId
 */
export const updateFaq = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const faq = await Faq.findOneAndUpdate({ _id: req.params.faqId, event: event._id }, req.body, { new: true });
    if (!faq) return res.status(404).json({ success: false, message: 'FAQ not found' });

    await recordEventContentChange(
      event,
      req.user,
      `Updated FAQ: "${faq.question}"`,
      { faqId: faq._id },
      req
    );

    res.json({ success: true, data: faq });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/faqs/:faqId
 */
export const deleteFaq = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const faq = await Faq.findOneAndDelete({ _id: req.params.faqId, event: event._id });
    if (!faq) return res.status(404).json({ success: false, message: 'FAQ not found' });

    await recordEventContentChange(
      event,
      req.user,
      `Deleted FAQ: "${faq.question}"`,
      { faqId: faq._id },
      req
    );

    res.json({ success: true, message: 'FAQ deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Announcements ────────────────────────────────────────────────────────────

/**
 * GET /api/events/:id/announcements
 * Public: returns published and non-expired announcements.
 */
export const getAnnouncements = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const now = new Date();
    const announcements = await Announcement.find({
      event: event._id,
      published: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .populate('createdBy', 'name')
      .populate('relatedSubEvent', 'title startTime venueName')
      .sort({ pinned: -1, publishedAt: -1 });

    res.json({ success: true, data: announcements });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/announcements
 */
export const getOrganizerAnnouncements = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const announcements = await Announcement.find({ event: event._id })
      .populate('createdBy', 'name')
      .populate('relatedSubEvent', 'title startTime')
      .sort({ pinned: -1, publishedAt: -1 });

    res.json({ success: true, data: announcements });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/announcements
 */
export const createAnnouncement = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const announcement = await Announcement.create({
      ...req.body,
      event: event._id,
      createdBy: req.user._id,
      publishedAt: req.body.publishedAt || new Date(),
    });

    if (announcement.published) {
      await recordEventContentChange(
        event,
        req.user,
        `Announcement: ${announcement.title}`,
        { announcementId: announcement._id, kind: announcement.kind },
        req
      );

      // Emit real-time announcement to public room
      io.to(`event:${event._id}`).emit('announcement', {
        _id: announcement._id,
        title: announcement.title,
        body: announcement.body,
        kind: announcement.kind,
        pinned: announcement.pinned,
        publishedAt: announcement.publishedAt,
        sentBy: req.user.name,
      });

      // Automatic Notification Trigger (Prompt 16)
      const notifyKinds = ['schedule-change', 'venue-change', 'cancellation', 'urgent'];
      const shouldNotify =
        req.body.notify === true ||
        (req.body.notify !== false && notifyKinds.includes(announcement.kind));

      if (shouldNotify) {
        notificationService.sendNotification({
          event,
          kind: announcement.kind === 'urgent' ? 'urgent' : announcement.kind || 'announcement',
          title: announcement.title,
          body: announcement.body,
          priority: announcement.kind === 'urgent' ? 'urgent' : 'normal',
          link: {
            type: announcement.relatedSubEvent ? 'sub-event' : 'announcement',
            id: String(announcement.relatedSubEvent || announcement._id),
          },
          audience: { type: 'all-registered' },
          source: { type: 'announcement', id: String(announcement._id) },
          createdBy: req.user._id,
        }).catch((e) => console.error('[Notification Trigger Error]:', e.message));
      }
    }

    res.status(201).json({ success: true, data: announcement });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/announcements/:annId
 */
export const updateAnnouncement = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const announcement = await Announcement.findOneAndUpdate(
      { _id: req.params.annId, event: event._id },
      req.body,
      { new: true }
    );
    if (!announcement) return res.status(404).json({ success: false, message: 'Announcement not found' });

    if (announcement.published) {
      await recordEventContentChange(
        event,
        req.user,
        `Updated announcement: ${announcement.title}`,
        { announcementId: announcement._id },
        req
      );
    }

    res.json({ success: true, data: announcement });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/announcements/:annId
 */
export const deleteAnnouncement = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const announcement = await Announcement.findOneAndDelete({ _id: req.params.annId, event: event._id });
    if (!announcement) return res.status(404).json({ success: false, message: 'Announcement not found' });

    res.json({ success: true, message: 'Announcement deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Contacts ─────────────────────────────────────────────────────────────────

/**
 * GET /api/events/:id/contacts
 * Public: strips registered-only contacts unless requester is registered or staff.
 */
export const getContacts = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const registered = await isUserRegistered(req.user, event._id);
    const isStaff = await canManageEvent(req.user, event, 'content:manage');

    const filter = { event: event._id };
    if (!registered && !isStaff) {
      filter.visibility = 'public';
    }

    const contacts = await Contact.find(filter).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/contacts
 */
export const getOrganizerContacts = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const contacts = await Contact.find({ event: event._id }).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/contacts
 */
export const createContact = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const contact = await Contact.create({ ...req.body, event: event._id });
    res.status(201).json({ success: true, data: contact });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/contacts/:contactId
 */
export const updateContact = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const contact = await Contact.findOneAndUpdate(
      { _id: req.params.contactId, event: event._id },
      req.body,
      { new: true }
    );
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });

    res.json({ success: true, data: contact });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/contacts/:contactId
 */
export const deleteContact = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const contact = await Contact.findOneAndDelete({ _id: req.params.contactId, event: event._id });
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });

    res.json({ success: true, message: 'Contact deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Event Documents ──────────────────────────────────────────────────────────

/**
 * GET /api/events/:id/documents
 * Public metadata only.
 */
export const getDocuments = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const registered = await isUserRegistered(req.user, event._id);
    const isStaff = await canManageEvent(req.user, event, 'content:manage');

    const filter = { event: event._id };
    if (!registered && !isStaff) {
      filter.visibility = 'public';
    }

    const docs = await EventDocument.find(filter)
      .select('-storageKey')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: docs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/documents
 * File upload via multer.
 */
export const uploadDocument = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) {
      if (req.file) deleteStoredFile(req.file.filename);
      return res.status(403).json({ success: false, message: 'Not authorized to upload documents' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const title = req.body.title || req.file.originalname;
    const kind = req.body.kind || 'other';
    const visibility = req.body.visibility || 'public';

    const doc = await EventDocument.create({
      event: event._id,
      title,
      kind,
      fileName: sanitizeFileName(req.file.originalname),
      storageKey: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      visibility,
      uploadedBy: req.user._id,
    });

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'document:upload',
      targetType: 'EventDocument',
      targetId: doc._id,
      details: { title: doc.title, fileName: doc.fileName },
      req,
    });

    res.status(201).json({
      success: true,
      data: {
        _id: doc._id,
        title: doc.title,
        kind: doc.kind,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        size: doc.size,
        visibility: doc.visibility,
        createdAt: doc.createdAt,
      },
    });
  } catch (err) {
    if (req.file) deleteStoredFile(req.file.filename);
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/documents/:docId/download
 * Re-checks visibility, sets Content-Disposition and security headers.
 */
export const downloadDocument = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const doc = await EventDocument.findOne({ _id: req.params.docId, event: event._id });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (doc.visibility === 'registered-only') {
      const registered = await isUserRegistered(req.user, event._id);
      const isStaff = await canManageEvent(req.user, event, 'content:manage');
      if (!registered && !isStaff) {
        return res.status(404).json({ success: false, message: 'Document not found' });
      }
    }

    const filePath = path.join(STORAGE_DIR, path.basename(doc.storageKey));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Document file missing from storage' });
    }

    // Set strict security and disposition headers
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.fileName)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/documents/:docId
 */
export const deleteDocument = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    const doc = await EventDocument.findOneAndDelete({ _id: req.params.docId, event: event._id });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    deleteStoredFile(doc.storageKey);

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'document:delete',
      targetType: 'EventDocument',
      targetId: doc._id,
      details: { title: doc.title },
      req,
    });

    res.json({ success: true, message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Updates & Pack Snapshot ──────────────────────────────────────────────────

/**
 * GET /api/events/:id/updates?since=version
 */
export const getEventUpdates = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const sinceVersion = parseInt(req.query.since, 10) || 0;

    const updates = await EventUpdate.find({
      event: event._id,
      version: { $gt: sinceVersion },
    }).sort({ version: 1 });

    res.json({ success: true, data: updates });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/pack
 * Extended offline pack snapshot with contentHash (SHA-256 of canonical JSON).
 */
export const getEventPackExtended = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('organizer', 'name')
      .populate('college', 'name slug');

    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const registered = await isUserRegistered(req.user, event._id);
    const isStaff = await canManageEvent(req.user, event, 'content:manage');

    const now = new Date();

    // Track pack download if fetched by a registered user (storing only SHA-256 hashed ID for privacy)
    if (registered && req.user?._id) {
      const userHash = crypto.createHash('sha256').update(String(req.user._id)).digest('hex');
      PackDownload.create({
        event: event._id,
        userHash,
        at: now,
      }).catch((err) => console.error('PackDownload tracking error:', err.message));
    }

    // Parallel fetch of content items
    const placeFilter = { event: event._id };
    if (!isStaff) {
      if (registered) {
        placeFilter.visibility = { $in: ['public', 'registered-only'] };
      } else {
        placeFilter.visibility = 'public';
      }
    }

    const [subEvents, zones, faqs, contacts, announcements, documents, rawPlaces, rawNodes, rawEdges, rawOverlays] = await Promise.all([
      SubEvent.find({ event: event._id }).lean().sort({ order: 1, startTime: 1 }),
      Zone.find({ event: event._id }).lean(),
      Faq.find({ event: event._id, published: true }).lean().sort({ order: 1 }),
      Contact.find({
        event: event._id,
        ...(registered || isStaff ? {} : { visibility: 'public' }),
      }).lean().sort({ order: 1 }),
      Announcement.find({
        event: event._id,
        published: true,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      }).lean().sort({ pinned: -1, publishedAt: -1 }),
      EventDocument.find({
        event: event._id,
        ...(registered || isStaff ? {} : { visibility: 'public' }),
      }).select('-storageKey').lean().sort({ createdAt: -1 }),
      Place.find(placeFilter).lean().sort({ level: 1, order: 1, name: 1 }),
      MapNode.find({ event: event._id }).lean().sort({ level: 1, nodeId: 1 }),
      MapEdge.find({ event: event._id }).lean(),
      MapOverlay.find({ event: event._id }).lean().sort({ level: 1 }),
    ]);

    const compactPlaces = rawPlaces.map((p) => ({
      _id: String(p._id),
      name: p.name,
      aliases: p.aliases || [],
      category: p.category,
      level: p.level || '0',
      description: p.description || '',
      location: {
        lat: Number(p.location.lat.toFixed(6)),
        lng: Number(p.location.lng.toFixed(6)),
      },
      nodeId: p.nodeId || null,
      parentPlace: p.parentPlace ? String(p.parentPlace) : null,
      openingHours: p.openingHours || {},
      accessibility: p.accessibility || {},
      status: p.status || 'open',
      statusReason: p.statusReason || '',
      visibility: p.visibility || 'public',
      linkedZone: p.linkedZone ? String(p.linkedZone) : null,
      order: p.order || 0,
    }));

    const compactNodes = rawNodes.map((n) => ({
      nodeId: n.nodeId,
      location: {
        lat: Number(n.location.lat.toFixed(6)),
        lng: Number(n.location.lng.toFixed(6)),
      },
      level: n.level || '0',
      kind: n.kind || 'junction',
      name: n.name || '',
      connectorGroup: n.connectorGroup || null,
    }));

    const compactEdges = rawEdges.map((e) => ({
      edgeId: e.edgeId,
      from: e.from,
      to: e.to,
      lengthMeters: Math.round(e.lengthMeters * 100) / 100,
      bidirectional: e.bidirectional !== false,
      accessible: e.accessible !== false,
      kind: e.kind || 'path',
      indoor: Boolean(e.indoor),
      closed: e.closed || { isClosed: false, reason: '', until: null },
    }));

    const compactOverlays = rawOverlays.map((o) => ({
      _id: String(o._id),
      name: o.name,
      level: o.level || '0',
      bounds: o.bounds,
      opacity: o.opacity || 0.7,
      imageUrl: `/api/events/${event._id}/map/overlays/${o._id}/image`,
    }));

    const mapData = {
      config: event.map || {
        center: { lat: 28.545, lng: 77.192 },
        zoom: 17,
        levels: [{ key: '0', label: 'Ground Floor', order: 0 }],
        defaultLevel: '0',
      },
      places: compactPlaces,
      nodes: compactNodes,
      edges: compactEdges,
      overlays: compactOverlays,
    };

    const userAgenda = req.user?._id
      ? (await UserAgendaItem.find({ user: req.user._id, event: event._id }).select('subEvent').lean()).map((a) => String(a.subEvent))
      : [];

    // Construct canonical pack payload normalized to plain JSON primitives
    const rawPayload = {
      event: toPublicEventDTO(event, req.user, registered),
      subEvents,
      zones,
      faqs,
      contacts,
      announcements,
      documents,
      map: mapData,
      agenda: userAgenda,
      packVersion: event.packVersion || 1,
    };
    const canonicalPayload = JSON.parse(JSON.stringify(rawPayload));

    // Calculate deterministic SHA-256 contentHash over canonical JSON
    const canonicalJson = canonicalJsonStringify(canonicalPayload);
    const contentHash = crypto.createHash('sha256').update(canonicalJson).digest('hex');

    const manifest = {
      contentHash,
      eventId: event._id.toString(),
      generatedAt: now.toISOString(),
      keyId: getKeyId(),
      packVersion: event.packVersion || 1,
    };

    const signature = sign(manifest);
    const publicKey = getPublicKey();

    const dataPayload = {
      ...canonicalPayload,
      contentHash,
    };

    res.json({
      success: true,
      manifest,
      signature,
      publicKey,
      data: dataPayload,
      event: canonicalPayload.event,
      subEvents,
      zones,
      faqs,
      contacts,
      announcements,
      documents,
      map: canonicalPayload.map,
      packVersion: manifest.packVersion,
      contentHash,
      generatedAt: manifest.generatedAt,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

