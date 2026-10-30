/**
 * server/src/controllers/qr.controller.js
 * Cryptographic QR pass and update generation & verification engine.
 * - Algorithm: ECDSA P-256 (SHA-256), IEEE P1363 raw signature encoding.
 * - Encoding: Compact base64url(payload) + '.' + base64url(sig), < 900 chars.
 * - Roster: Offline gate roster download for authorized scanners (checkin:scan).
 */
import QRCode from 'qrcode';
import Event from '../models/Event.model.js';
import Registration from '../models/Registration.model.js';
import EventUpdate from '../models/EventUpdate.model.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';
import { signCompact, verifyCompact } from '../services/signing.service.js';

// Maximum size allowed for the 'change' payload inside a QR update (bytes)
const MAX_QR_CHANGE_BYTES = 400;

/**
 * POST /api/qr/ticket
 * Generates an ECDSA-signed compact QR entry ticket for an attendee.
 * Payload: { v: 1, t: 'ticket', tid: ticketId, eventId, iat, exp? }
 */
export const generateTicketQR = async (req, res) => {
  try {
    const { eventId } = req.body;
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Verify event is visible to user
    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    // Verify active registration
    const registration = await Registration.findOne({
      event: eventId,
      user: req.user._id,
      status: 'registered',
    });

    if (!registration) {
      return res.status(400).json({
        success: false,
        message: 'Must be actively registered for the event to generate a ticket QR',
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = event.endDate
      ? Math.floor(new Date(event.endDate).getTime() / 1000) + 7 * 86400
      : nowSec + 30 * 86400;

    const ticketPayload = {
      v: 1,
      t: 'ticket',
      tid: registration.ticketId,
      eventId: String(event._id),
      iat: nowSec,
      exp: expSec,
    };

    // Compact signed format: base64url(json) + '.' + base64url(sig)
    const compactString = signCompact(ticketPayload);

    // Generate high-contrast QR code
    const qrDataUrl = await QRCode.toDataURL(compactString, {
      errorCorrectionLevel: 'M',
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    res.json({
      success: true,
      data: {
        qr: qrDataUrl,
        payload: compactString,
        ticketId: registration.ticketId,
        eventId: String(event._id),
        eventName: event.name,
        attendeeName: req.user.name,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/qr/update
 * Generates an ECDSA-signed compact QR update for an event.
 * Organizers with content:manage create it from an EventUpdate.
 * Payload: { v: 1, t: 'update', eventId, updateId, baseVersion, newVersion, issuedAt, expiresAt, change }
 */
export const generateUpdateQR = async (req, res) => {
  try {
    const { eventId, updateId, baseVersion, newVersion, change } = req.body;
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'content:manage');
    if (!canManage) {
      return res.status(403).json({ success: false, message: 'Not authorized to generate QR updates' });
    }

    let resolvedChange = change;
    let resolvedUpdateId = updateId;
    let resolvedBaseVersion = baseVersion !== undefined ? Number(baseVersion) : Math.max(0, (event.packVersion || 1) - 1);
    let resolvedNewVersion = newVersion !== undefined ? Number(newVersion) : (event.packVersion || 1);

    // If updateId is supplied, populate from EventUpdate
    if (updateId) {
      const updateDoc = await EventUpdate.findOne({ _id: updateId, event: event._id });
      if (updateDoc) {
        resolvedChange = updateDoc.changes || { summary: updateDoc.summary };
        resolvedNewVersion = updateDoc.version;
        resolvedBaseVersion = Math.max(0, updateDoc.version - 1);
      }
    }

    if (!resolvedChange) {
      return res.status(400).json({ success: false, message: 'Change payload or valid updateId is required' });
    }

    // Size limit check on change payload
    const changeJson = JSON.stringify(resolvedChange);
    const changeByteLength = Buffer.byteLength(changeJson, 'utf8');

    if (changeByteLength > MAX_QR_CHANGE_BYTES) {
      return res.status(400).json({
        success: false,
        oversized: true,
        size: changeByteLength,
        maxSize: MAX_QR_CHANGE_BYTES,
        message: `Change payload is ${changeByteLength} bytes (exceeds ${MAX_QR_CHANGE_BYTES} byte QR limit). Please instruct attendees to refresh the Event Pack instead.`,
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAtSec = nowSec + 7 * 86400; // QR valid for 7 days

    const updatePayload = {
      v: 1,
      t: 'update',
      eventId: String(event._id),
      updateId: String(resolvedUpdateId || `upd-${Date.now()}`),
      baseVersion: resolvedBaseVersion,
      newVersion: resolvedNewVersion,
      issuedAt: nowSec,
      expiresAt: expiresAtSec,
      change: resolvedChange,
    };

    const compactString = signCompact(updatePayload);

    // Keep under 900 characters
    if (compactString.length > 900) {
      return res.status(400).json({
        success: false,
        oversized: true,
        length: compactString.length,
        message: 'Compact QR string exceeds 900 character limit. Instruct attendees to refresh the Event Pack.',
      });
    }

    const qrDataUrl = await QRCode.toDataURL(compactString, {
      errorCorrectionLevel: 'H',
      margin: 2,
      color: { dark: '#0f3460', light: '#ffffff' },
    });

    res.json({
      success: true,
      data: {
        qr: qrDataUrl,
        payload: compactString,
        updateVersion: `v${resolvedNewVersion}`,
        eventId: String(event._id),
        length: compactString.length,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/qr/validate
 * Authenticated server-side verification of a scanned QR string.
 * Never trusts client claim; validates signature and queries source record.
 */
export const validateQR = async (req, res) => {
  try {
    const payload = req.body.payload || req.body.qrPayload;
    const eventId = req.body.eventId || req.body.expectedEventId;
    if (!payload || typeof payload !== 'string') {
      return res.status(400).json({ success: false, message: 'QR payload string is required' });
    }

    // Cryptographic verification
    const verification = verifyCompact(payload);
    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        valid: false,
        reason: verification.reason || 'Cryptographic verification failed',
      });
    }

    const data = verification.payload;

    // Optional event ID guard
    if (eventId && data.eventId && String(data.eventId) !== String(eventId)) {
      return res.status(400).json({
        success: false,
        valid: false,
        reason: `QR belongs to event ${data.eventId}, not current event ${eventId}`,
      });
    }

    // Expiry check
    if (data.exp && data.exp < Math.floor(Date.now() / 1000)) {
      return res.status(400).json({
        success: false,
        valid: false,
        reason: 'QR pass has expired',
      });
    }

    if (data.t === 'ticket') {
      const registration = await Registration.findOne({ ticketId: data.tid, event: data.eventId })
        .populate('user', 'name email college')
        .populate('event', 'name startDate endDate venue');

      if (!registration) {
        return res.status(404).json({
          success: false,
          valid: false,
          reason: 'Ticket not found in event registration registry',
        });
      }

      return res.json({
        success: true,
        valid: true,
        type: 'ticket',
        ticketId: registration.ticketId,
        data,
        registration: {
          ticketId: registration.ticketId,
          status: registration.status,
          checkedInAt: registration.checkedInAt,
          attendeeName: registration.user?.name,
          eventName: registration.event?.name,
        },
      });
    }

    if (data.t === 'update') {
      const event = await Event.findById(data.eventId);
      return res.json({
        success: true,
        valid: true,
        type: 'update',
        data,
        currentPackVersion: event?.packVersion || 1,
      });
    }

    res.json({ success: true, valid: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/roster
 * Downloads a gate roster for offline verification (permission checkin:scan).
 * Returns ticket IDs and attendee display names only for that event.
 */
export const getGateRoster = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canScan = await canManageEvent(req.user, event, 'checkin:scan');
    if (!canScan) {
      return res.status(403).json({ success: false, message: 'Not authorized for gate check-ins' });
    }

    const registrations = await Registration.find({
      event: event._id,
      status: 'registered',
    })
      .populate('user', 'name')
      .select('ticketId user status checkedInAt createdAt');

    const roster = registrations.map((r) => ({
      ticketId: r.ticketId,
      attendeeName: r.user?.name || 'Attendee',
      status: r.status,
      checkedInAt: r.checkedInAt,
    }));

    res.json({
      success: true,
      data: {
        eventId: String(event._id),
        eventName: event.name,
        packVersion: event.packVersion || 1,
        downloadedAt: new Date().toISOString(),
        count: roster.length,
        roster,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
