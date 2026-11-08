import Event from '../models/Event.model.js';
import EventStaff from '../models/EventStaff.model.js';
import EventAccess from '../models/EventAccess.model.js';
import { hasPermission } from '../config/permissions.js';

const PUBLIC_STATUSES = ['published', 'live', 'completed'];

/**
 * Builds the MongoDB query filter for events viewable by a given user.
 * @param {object|null} user The authenticated user or null
 * @returns {Promise<object>} MongoDB filter query
 */
export async function buildEventVisibilityFilter(user) {
  // 1. Admin sees everything in all statuses
  if (user && user.role === 'admin') {
    return {};
  }

  const clauses = [];

  // 2. Events where user is an assigned staff member (staff sees all statuses)
  let staffEventIds = [];
  if (user) {
    const staffRecords = await EventStaff.find({ user: user._id }).select('event');
    staffEventIds = staffRecords.map((s) => s.event);
    if (staffEventIds.length > 0) {
      clauses.push({ _id: { $in: staffEventIds } });
    }
  }

  // 3. Public events in published/live/completed status
  clauses.push({
    visibility: 'public',
    status: { $in: PUBLIC_STATUSES },
  });

  // 4. College-restricted events for verified users affiliated with that college
  if (user && user.college) {
    const collegeId = user.college._id || user.college;
    clauses.push({
      visibility: 'college',
      college: collegeId,
      status: { $in: PUBLIC_STATUSES },
    });
  }

  // 5. Private events explicitly invited to
  if (user) {
    const accessOr = [{ user: user._id }];
    if (user.emailVerifiedAt && user.email) {
      accessOr.push({ email: user.email.toLowerCase() });
    }

    const accessRecords = await EventAccess.find({ $or: accessOr }).select('event');
    const invitedEventIds = accessRecords.map((a) => a.event);
    if (invitedEventIds.length > 0) {
      clauses.push({
        _id: { $in: invitedEventIds },
        visibility: 'private',
        status: { $in: PUBLIC_STATUSES },
      });
    }
  }

  if (clauses.length === 1) {
    return clauses[0];
  }

  return { $or: clauses };
}

/**
 * Check if a specific user can view a specific event.
 * Staff & admin see all statuses. Others see only public/college/private per rules in published/live/completed.
 * @param {object|null} user User object
 * @param {object} event Event document
 * @returns {Promise<boolean>}
 */
export async function canViewEvent(user, event) {
  if (!event) return false;

  // Admin bypass
  if (user && user.role === 'admin') {
    return true;
  }

  // Staff bypass (all statuses)
  if (user) {
    const isStaff = await EventStaff.exists({ event: event._id, user: user._id });
    if (isStaff) return true;

    // Check if user is organizer/creator
    if (
      (event.organizer && String(event.organizer._id || event.organizer) === String(user._id)) ||
      (event.createdBy && String(event.createdBy._id || event.createdBy) === String(user._id))
    ) {
      return true;
    }
  }

  // Non-staff cannot view drafts or cancelled events
  if (!PUBLIC_STATUSES.includes(event.status)) {
    return false;
  }

  // Public events
  if (event.visibility === 'public') {
    return true;
  }

  // College-restricted events
  if (event.visibility === 'college') {
    if (!user || !user.college) {
      return false;
    }
    const userCollegeId = String(user.college._id || user.college);
    const eventCollegeId = String(event.college?._id || event.college);
    return userCollegeId === eventCollegeId;
  }

  // Private events
  if (event.visibility === 'private') {
    if (!user) return false;

    const accessOr = [{ user: user._id }];
    if (user.emailVerifiedAt && user.email) {
      accessOr.push({ email: user.email.toLowerCase() });
    }

    const hasAccess = await EventAccess.exists({
      event: event._id,
      $or: accessOr,
    });
    return Boolean(hasAccess);
  }

  return false;
}

/**
 * Check if a user has a specific permission for an event.
 * @param {object} user User object
 * @param {object} event Event document
 * @param {string} permission Permission key
 * @returns {Promise<boolean>}
 */
export async function canManageEvent(user, event, permission) {
  if (!user) return false;
  if (user.role === 'admin') return true;

  const eventId = event._id || event;
  const staff = await EventStaff.findOne({ event: eventId, user: user._id });
  if (staff && hasPermission(staff.role, permission)) {
    return true;
  }

  // Creator / Organizer fallback (owner permission)
  let eventDoc = event;
  if (!eventDoc.organizer && !eventDoc.createdBy) {
    eventDoc = await Event.findById(eventId).select('organizer createdBy');
  }

  if (eventDoc) {
    if (
      (eventDoc.organizer && String(eventDoc.organizer._id || eventDoc.organizer) === String(user._id)) ||
      (eventDoc.createdBy && String(eventDoc.createdBy._id || eventDoc.createdBy) === String(user._id))
    ) {
      return hasPermission('owner', permission);
    }
  }

  return false;
}

/**
 * Retrieve an event for a user. Returns null if hidden (to render 404).
 * @param {object|null} user User object
 * @param {string} eventId Event ID
 * @returns {Promise<object|null>}
 */
export async function getEventForUser(user, eventId) {
  const event = await Event.findById(eventId).populate('college', 'name slug');
  if (!event) return null;

  const allowed = await canViewEvent(user, event);
  if (!allowed) return null;

  return event;
}

/**
 * Formats an event document into a secure Public DTO.
 * Strips internal fields, registrations list, and sensitive contact info.
 */
export function toPublicEventDTO(event, user = null, isRegistered = false) {
  const e = event.toObject ? event.toObject() : event;

  return {
    _id: e._id,
    name: e.name,
    tagline: e.tagline || '',
    description: e.description || '',
    startDate: e.startDate,
    endDate: e.endDate,
    venue: e.venue || { name: '', address: '', lat: null, lng: null, mapUrl: '' },
    bannerUrl: e.bannerUrl || '',
    status: e.status,
    visibility: e.visibility,
    college: e.college || null,
    eventType: e.eventType || 'fest',
    isPaid: Boolean(e.isPaid || e.registration?.isPaid),
    price: Number(e.price ?? e.registration?.price ?? 0),
    currency: (e.currency || e.registration?.currency || 'USD').toUpperCase(),
    tags: e.tags || [],
    schedule: e.schedule || [],
    contacts: e.contacts || [],
    rules: e.rules || [],
    registration: e.registration || {
      mode: 'internal',
      externalUrl: '',
      opensAt: null,
      closesAt: null,
      eligibility: '',
      maxAttendees: e.maxAttendees || 1000,
      waitlistEnabled: false,
      approvalRequired: false,
      questions: [],
    },
    enabledSections: e.enabledSections || {
      schedule: true,
      map: true,
      rules: true,
      faqs: false,
      documents: false,
      contacts: true,
      announcements: true,
      incidents: true,
      volunteers: true,
    },
    packVersion: e.packVersion || 1,
    isRegistered: Boolean(isRegistered),
    organizer: e.organizer && typeof e.organizer === 'object'
      ? { _id: e.organizer._id, name: e.organizer.name }
      : null,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

