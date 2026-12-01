import crypto from 'crypto';
import Event from '../models/Event.model.js';
import Registration from '../models/Registration.model.js';
import EventStaff from '../models/EventStaff.model.js';
import EventAccess from '../models/EventAccess.model.js';
import OrganizerInvite from '../models/OrganizerInvite.model.js';
import User from '../models/User.model.js';
import Zone from '../models/Zone.model.js';
import PlatformSettings from '../models/PlatformSettings.model.js';
import {
  buildEventVisibilityFilter,
  canViewEvent,
  canManageEvent,
  toPublicEventDTO,
} from '../services/eventAccess.service.js';
import { ROLE_PERMISSIONS, ALL_PERMISSIONS } from '../config/permissions.js';
import { recordAudit, computeDiff } from '../services/auditLog.service.js';
import notificationService from '../services/notification.service.js';
import { io } from '../socket/io.js';
import { sendTicketConfirmationEmail } from '../services/mailer.service.js';

// ── Public / Attendee Endpoints ──────────────────────────────────────────────

/**
 * GET /api/events
 * List visible events with search, filtering, and pagination.
 */
export const getEvents = async (req, res) => {
  try {
    const {
      q,
      type,
      tag,
      from,
      to,
      status,
      page = 1,
      limit = 20,
    } = req.query;

    const baseVisibilityFilter = await buildEventVisibilityFilter(req.user);

    const conditions = [baseVisibilityFilter];

    if (q) {
      conditions.push({
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { description: { $regex: q, $options: 'i' } },
          { 'venue.name': { $regex: q, $options: 'i' } },
          { tags: { $in: [new RegExp(q, 'i')] } },
        ],
      });
    }

    if (type) {
      conditions.push({ eventType: type });
    }

    if (tag) {
      conditions.push({ tags: tag });
    }

    if (status) {
      conditions.push({ status });
    }

    if (from || to) {
      const dateFilter = {};
      if (from) dateFilter.$gte = new Date(from);
      if (to) dateFilter.$lte = new Date(to);
      conditions.push({ startDate: dateFilter });
    }

    const finalQuery = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [events, total] = await Promise.all([
      Event.find(finalQuery)
        .populate('organizer', 'name')
        .populate('college', 'name slug')
        .sort({ startDate: 1 })
        .skip(skip)
        .limit(limitNum),
      Event.countDocuments(finalQuery),
    ]);

    // Check user registrations if authenticated
    let userRegisteredEventIds = new Set();
    if (req.user) {
      const userRegs = await Registration.find({
        user: req.user._id,
        event: { $in: events.map((e) => e._id) },
        status: 'registered',
      }).select('event');
      userRegisteredEventIds = new Set(userRegs.map((r) => String(r.event)));
    }

    const dtos = events.map((e) =>
      toPublicEventDTO(e, req.user, userRegisteredEventIds.has(String(e._id)))
    );

    res.json({
      success: true,
      data: dtos,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id
 * Retrieve a single visible event public DTO. Returns 404 when hidden.
 */
export const getEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('organizer', 'name')
      .populate('college', 'name slug');

    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const visible = await canViewEvent(req.user, event);
    if (!visible) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    let isRegistered = false;
    if (req.user) {
      const reg = await Registration.exists({
        event: event._id,
        user: req.user._id,
        status: 'registered',
      });
      isRegistered = Boolean(reg);
    }

    res.json({
      success: true,
      data: toPublicEventDTO(event, req.user, isRegistered),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/schedule
 * Retrieve schedule of a visible event. 404 when not visible.
 */
export const getEventSchedule = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    res.json({
      success: true,
      data: event.schedule || [],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/pack
 * Retrieve offline pack snapshot for a visible event. 404 when not visible.
 */
export const getEventPack = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('organizer', 'name')
      .populate('college', 'name slug');

    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const zones = await Zone.find({ event: req.params.id });

    const pack = {
      packVersion: event.packVersion,
      downloadedAt: new Date().toISOString(),
      event: toPublicEventDTO(event, req.user),
      zones,
    };

    res.json({ success: true, data: pack });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/events/:id/register
 * Attendee self-registration with custom answers, waitlist, and approval support.
 */
export const registerForEvent = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const visible = await canViewEvent(user, event);
    if (!visible) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    if (!user.emailVerifiedAt && !(user.attendeeConfirmed && event.visibility === 'public')) {
      return res.status(403).json({
        success: false,
        message: 'Email verification required before registering for events',
      });
    }

    // Check registration configuration
    const regConfig = event.registration || {};
    if (regConfig.mode === 'none') {
      return res.status(400).json({ success: false, message: 'Registration is closed for this event' });
    }
    if (regConfig.mode === 'external') {
      return res.status(400).json({
        success: false,
        message: `External registration required: ${regConfig.externalUrl || ''}`,
        externalUrl: regConfig.externalUrl,
      });
    }

    const now = new Date();
    if (regConfig.opensAt && new Date(regConfig.opensAt) > now) {
      return res.status(400).json({ success: false, message: 'Registration has not opened yet' });
    }
    if (regConfig.closesAt && new Date(regConfig.closesAt) < now) {
      return res.status(400).json({ success: false, message: 'Registration has closed' });
    }

    // Validate custom questions if any
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const questions = Array.isArray(regConfig.questions) ? regConfig.questions : [];
    const formattedAnswers = [];

    for (const q of questions) {
      const submitted = rawAnswers.find((a) => a.questionId === q.id);
      const val = submitted ? submitted.answer : undefined;

      if (q.required && (val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0))) {
        return res.status(400).json({
          success: false,
          message: `Missing required field: ${q.label}`,
        });
      }

      if (val !== undefined && val !== null && val !== '') {
        if (q.type === 'select' && Array.isArray(q.options) && q.options.length > 0) {
          if (!q.options.includes(val)) {
            return res.status(400).json({
              success: false,
              message: `Invalid option for ${q.label}: must be one of [${q.options.join(', ')}]`,
            });
          }
        }
        if ((q.type === 'text' || q.type === 'textarea') && typeof val === 'string') {
          const maxLen = q.maxLength || 500;
          if (val.length > maxLen) {
            return res.status(400).json({
              success: false,
              message: `${q.label} exceeds maximum allowed length of ${maxLen} characters`,
            });
          }
        }
        formattedAnswers.push({
          questionId: q.id,
          questionLabel: q.label,
          answer: val,
        });
      }
    }

    const maxCapacity = regConfig.maxAttendees || event.maxAttendees || 1000;

    // Check existing registration
    const existing = await Registration.findOne({ event: event._id, user: user._id });
    if (existing && ['registered', 'waitlisted', 'pending_approval'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: `Already registered with status: ${existing.status}`,
        status: existing.status,
      });
    }

    // Capacity & waitlist calculation
    const currentActiveCount = await Registration.countDocuments({
      event: event._id,
      status: 'registered',
    });

    let assignedStatus = 'registered';

    if (regConfig.approvalRequired) {
      assignedStatus = 'pending_approval';
    } else if (currentActiveCount >= maxCapacity) {
      if (regConfig.waitlistEnabled) {
        const currentWaitlistCount = await Registration.countDocuments({
          event: event._id,
          status: 'waitlisted',
        });
        const maxWaitlist = regConfig.maxWaitlist || 100;
        if (currentWaitlistCount >= maxWaitlist) {
          return res.status(400).json({ success: false, message: 'Event and waitlist are both full' });
        }
        assignedStatus = 'waitlisted';
      } else {
        return res.status(400).json({ success: false, message: 'Event is full' });
      }
    }

    const isPaidEvent = Boolean(event.isPaid || regConfig.isPaid) && (Number(event.price ?? regConfig.price ?? 0) > 0);
    const paymentId = req.body.paymentId || (isPaidEvent ? `PAY-${crypto.randomBytes(8).toString('hex').toUpperCase()}` : null);
    const amountPaid = isPaidEvent ? Number(event.price ?? regConfig.price ?? 0) : 0;
    const paymentCurrency = String(event.currency || regConfig.currency || 'USD').toUpperCase();
    const paymentMethod = req.body.paymentMethod || (isPaidEvent ? 'stripe' : 'free');

    if (isPaidEvent) {
      const settings = await PlatformSettings.findOne({ key: 'system_settings' });
      const key = settings?.stripe?.secretKey || process.env.STRIPE_SECRET_KEY;
      if (!key && process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Paid checkout is unavailable.' });
      }
      if (key) {
        if (!/^pi_[A-Za-z0-9]+$/.test(paymentId) || existing?.paymentId === paymentId) {
          return res.status(400).json({ success: false, message: 'A new Stripe payment is required.' });
        }
        const url = 'https://api.stripe.com/v1/payment_intents/' + paymentId;
        const headers = { Authorization: 'Bearer ' + key.trim() };
        try {
          const lookup = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
          let intent = await lookup.json();
          const amount = Math.round(amountPaid * 100);
          if (!lookup.ok || intent.metadata?.eventId !== String(event._id) ||
              intent.metadata?.userId !== String(user._id) || intent.amount !== amount ||
              intent.currency !== paymentCurrency.toLowerCase()) {
            return res.status(400).json({ success: false, message: 'Payment does not match this registration.' });
          }
          if (intent.status === 'requires_payment_method' && req.body.cardDetails) {
            const { number, exp, cvc } = req.body.cardDetails;
            const [month, year] = String(exp || '').split('/').map(part => part.trim());
            if (!number || !month || !year || !cvc) {
              return res.status(400).json({ success: false, message: 'Complete card details are required.' });
            }
            const confirmation = await fetch(url + '/confirm', {
              method: 'POST', headers, signal: AbortSignal.timeout(15000),
              body: new URLSearchParams({
                'payment_method_data[type]': 'card',
                'payment_method_data[card][number]': String(number).replace(/\s+/g, ''),
                'payment_method_data[card][exp_month]': month,
                'payment_method_data[card][exp_year]': year.length === 2 ? '20' + year : year,
                'payment_method_data[card][cvc]': cvc,
              }),
            });
            intent = await confirmation.json();
            if (!confirmation.ok) {
              return res.status(400).json({ success: false, message: intent.error?.message || 'Payment confirmation failed.' });
            }
          }
          if (intent.status !== 'succeeded' || intent.amount_received !== amount) {
            return res.status(400).json({ success: false, message: 'Stripe has not confirmed this payment.' });
          }
        } catch {
          return res.status(502).json({ success: false, message: 'Could not verify payment with Stripe. Please retry.' });
        }
      }
    }

    let registration;
    if (existing) {
      existing.status = assignedStatus;
      existing.ticketId = crypto.randomBytes(16).toString('hex');
      existing.answers = formattedAnswers;
      existing.paymentStatus = isPaidEvent ? 'completed' : 'free';
      existing.paymentId = paymentId;
      existing.amountPaid = amountPaid;
      existing.currency = paymentCurrency;
      existing.paymentMethod = paymentMethod;
      existing.paidAt = isPaidEvent ? new Date() : null;
      existing.statusChangedAt = new Date();
      existing.statusChangedBy = user._id;
      existing.cancellationReason = '';
      registration = await existing.save();
    } else {
      registration = await Registration.create({
        event: event._id,
        user: user._id,
        status: assignedStatus,
        ticketId: crypto.randomBytes(16).toString('hex'),
        answers: formattedAnswers,
        paymentStatus: isPaidEvent ? 'completed' : 'free',
        paymentId,
        amountPaid,
        currency: paymentCurrency,
        paymentMethod,
        paidAt: isPaidEvent ? new Date() : null,
        statusChangedAt: new Date(),
        statusChangedBy: user._id,
      });
    }

    const successMessage =
      assignedStatus === 'registered'
        ? 'Registered successfully'
        : assignedStatus === 'waitlisted'
        ? 'Added to event waitlist'
        : 'Registration submitted and pending organizer approval';

    if (assignedStatus === 'registered') {
      notificationService.sendNotification({
        event,
        kind: 'registration',
        title: `Registration Confirmed: ${event.name}`,
        body: `You are officially registered for ${event.name}! Check your pass and event schedule.`,
        link: { type: 'schedule' },
        audience: { type: 'specific-users', userIds: [user._id] },
        priority: 'normal',
        source: { type: 'system', id: String(registration._id) },
      }).catch((e) => console.error('[Registration Notification Error]:', e.message));

      if (user.email) {
        sendTicketConfirmationEmail(user.email, event, registration, user)
          .catch((e) => console.error('[Ticket Confirmation Email Error]:', e.message));
      }
    }

    res.status(201).json({
      success: true,
      message: successMessage,
      registration: {
        _id: registration._id,
        ticketId: registration.ticketId,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        paymentId: registration.paymentId,
        amountPaid: registration.amountPaid,
        currency: registration.currency,
        answers: registration.answers,
        createdAt: registration.createdAt,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: 'Already registered' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/events/:id/register
 * Cancel an existing registration with waitlist auto-promotion.
 */
export const cancelRegistration = async (req, res) => {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ success: false, message: 'Authentication required' });

    const registration = await Registration.findOne({
      event: req.params.id,
      user: user._id,
      status: { $in: ['registered', 'waitlisted', 'pending_approval'] },
    });

    if (!registration) {
      return res.status(404).json({ success: false, message: 'Active registration not found' });
    }

    const previousStatus = registration.status;
    registration.status = 'cancelled';
    registration.statusChangedAt = new Date();
    registration.statusChangedBy = user._id;
    registration.cancellationReason = req.body?.reason || 'User requested cancellation';
    await registration.save();

    // Auto-promote from waitlist if an active attendee cancelled
    if (previousStatus === 'registered') {
      const nextInWaitlist = await Registration.findOne({
        event: req.params.id,
        status: 'waitlisted',
      }).sort({ createdAt: 1 });

      if (nextInWaitlist) {
        nextInWaitlist.status = 'registered';
        nextInWaitlist.statusChangedAt = new Date();
        nextInWaitlist.statusChangedBy = user._id;
        await nextInWaitlist.save();
      }
    }

    res.json({ success: true, message: 'Registration cancelled successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/events/:id/create-payment-intent
 * Generate payment order / Stripe PaymentIntent for paid event registration.
 */
export const createPaymentIntent = async (req, res) => {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ success: false, message: 'Authentication required' });

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const isPaid = Boolean(event.isPaid || event.registration?.isPaid);
    const price = Number(event.price ?? event.registration?.price ?? 0);
    const currency = String(event.currency || event.registration?.currency || 'USD').toLowerCase();

    if (!isPaid || price <= 0) {
      return res.status(400).json({ success: false, message: 'This event is free, no payment required' });
    }

    const PlatformSettings = (await import('../models/PlatformSettings.model.js')).default;
    const settings = await PlatformSettings.findOne({ key: 'system_settings' });
    const stripeConfig = settings?.stripe || {};

    let paymentOrderId = `PAY-EVT-${event._id.toString().slice(-6).toUpperCase()}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    let clientSecret = null;
    let stripeActive = false;

    const secretKey = stripeConfig.secretKey || process.env.STRIPE_SECRET_KEY;
    if (!secretKey && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, message: 'Paid checkout is unavailable.' });
    }
    if (secretKey) {
      try {
        const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          signal: AbortSignal.timeout(15000),
          headers: {
            Authorization: `Bearer ${secretKey.trim()}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            'automatic_payment_methods[enabled]': 'true',
            'automatic_payment_methods[allow_redirects]': 'never',
            amount: String(Math.round(price * 100)),
            currency,
            description: `Registration for ${event.name}`,
            'metadata[eventId]': String(event._id),
            'metadata[eventName]': event.name,
            'metadata[paymentOrderId]': paymentOrderId,
            'metadata[userId]': String(user._id),
            'metadata[attendeeEmail]': user.email || '',
            'metadata[attendeeName]': user.name || '',
          }),
        });

        const stripeData = await stripeRes.json();
        if (!stripeRes.ok || !stripeData.id || !stripeData.client_secret) {
          const requestId = stripeRes.headers.get('request-id');
          console.error('[Stripe checkout initialization]', {
            status: stripeRes.status, requestId,
            code: stripeData.error?.code, type: stripeData.error?.type, param: stripeData.error?.param,
          });
          const reference = requestId ? ' Reference: ' + requestId : '';
          return res.status(502).json({ success: false, message: 'Stripe could not start checkout.' + reference });
        }
        paymentOrderId = stripeData.id;
        clientSecret = stripeData.client_secret;
        stripeActive = true;
      } catch (stripeErr) {
        return res.status(502).json({ success: false, message: 'Stripe is unavailable. Please retry.' });
      }
    }

    res.json({
      success: true,
      paymentId: paymentOrderId,
      clientSecret,
      stripeActive,
      publishableKey: stripeConfig.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || '',
      amount: price,
      currency: currency.toUpperCase(),
      eventName: event.name,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/platform-config
 * Public settings for client (Stripe publishable key, platform currency, etc.)
 */
export const getPlatformConfig = async (req, res) => {
  try {
    const PlatformSettings = (await import('../models/PlatformSettings.model.js')).default;
    const settings = await PlatformSettings.findOne({ key: 'system_settings' });
    res.json({
      success: true,
      data: {
        stripePublishableKey: settings?.stripe?.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || '',
        stripeConfigured: Boolean(settings?.stripe?.isConfigured),
        currency: settings?.stripe?.currency || 'USD',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/me/registrations
 * Retrieve all registrations for the authenticated user.
 */
export const getMyRegistrations = async (req, res) => {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ success: false, message: 'Authentication required' });

    const registrations = await Registration.find({ user: user._id, status: 'registered' })
      .populate({
        path: 'event',
        select: 'name tagline venue startDate endDate bannerUrl visibility college status packVersion',
        populate: { path: 'college', select: 'name slug' },
      })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: registrations,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Organizer Endpoints ──────────────────────────────────────────────────────

/**
 * GET /api/organizer/events
 * Retrieve events managed by the authenticated organizer / admin.
 */
export const getOrganizerEvents = async (req, res) => {
  try {
    const user = req.user;
    let events;

    if (user.role === 'admin') {
      events = await Event.find({})
        .populate('college', 'name slug')
        .sort({ updatedAt: -1 });
    } else {
      const staffRecords = await EventStaff.find({ user: user._id }).select('event');
      const staffEventIds = staffRecords.map((s) => s.event);

      events = await Event.find({
        $or: [
          { _id: { $in: staffEventIds } },
          { organizer: user._id },
          { createdBy: user._id },
        ],
      })
        .populate('college', 'name slug')
        .sort({ updatedAt: -1 });
    }

    res.json({
      success: true,
      data: events,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events (and POST /api/events)
 * Create event. Creator becomes owner EventStaff. College set from user's organizer college.
 */
export const createEvent = async (req, res) => {
  try {
    const user = req.user;
    const body = req.body;

    // Determine college
    let eventCollege = null;
    if (user.role === 'admin' && body.college) {
      eventCollege = body.college;
    } else if (user.college) {
      eventCollege = user.college._id || user.college;
    }

    // Default visibility
    const visibility = body.visibility || 'public';

    // Status: Default to 'published' so newly created events immediately show in the frontend for all events
    // (If the organizer explicitly requested 'draft', respect 'draft')
    const status = body.status === 'draft' ? 'draft' : (body.status || 'published');

    const isPaid = Boolean(body.isPaid || body.registration?.isPaid);
    const price = Number(body.price ?? body.registration?.price ?? 0);
    const currency = String(body.currency || body.registration?.currency || 'USD').toUpperCase();

    // Default map center to venue coordinates if provided and not explicitly set
    let initialMap = body.map;
    if (body.venue && typeof body.venue === 'object' && body.venue.lat != null && body.venue.lng != null) {
      initialMap = {
        ...(body.map || {}),
        center: body.map?.center || { lat: Number(body.venue.lat), lng: Number(body.venue.lng) },
      };
    }

    // Prepare registration object ensuring pricing parity
    const regConfig = {
      ...(body.registration || {}),
      isPaid,
      price,
      currency,
    };

    // Create event
    const event = await Event.create({
      ...body,
      ...(initialMap ? { map: initialMap } : {}),
      isPaid,
      price,
      currency,
      registration: regConfig,
      organizer: user._id,
      createdBy: user._id,
      college: eventCollege,
      visibility,
      status,
      packVersion: 1,
    });

    // Automatically assign creator as owner EventStaff
    await EventStaff.findOneAndUpdate(
      { event: event._id, user: user._id },
      {
        event: event._id,
        user: user._id,
        role: 'owner',
        createdBy: user._id,
      },
      { upsert: true, new: true }
    );

    await event.populate('college', 'name slug');

    await recordAudit({
      event: event._id,
      user,
      action: 'event:create',
      entityType: 'Event',
      entityId: event._id,
      summary: `Created event "${event.name}" (${event.eventType})`,
      after: {
        name: event.name,
        eventType: event.eventType,
        visibility: event.visibility,
        status: event.status,
      },
      req,
    });

    if (event.status === 'published') {
      try {
        io.emit('event:published', { eventId: event._id });
      } catch {}
    }

    res.status(201).json({ success: true, data: event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id
 * Retrieve event details for editing.
 */
export const getOrganizerEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('college', 'name slug')
      .populate('organizer', 'name email');

    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    let userRole = null;
    if (req.user.role === 'admin') {
      userRole = 'admin';
    } else {
      const staff = await EventStaff.findOne({ event: event._id, user: req.user._id });
      if (staff) {
        userRole = staff.role;
      } else if (
        (event.organizer && String(event.organizer._id || event.organizer) === String(req.user._id)) ||
        (event.createdBy && String(event.createdBy._id || event.createdBy) === String(req.user._id))
      ) {
        userRole = 'owner';
      }
    }

    if (!userRole) {
      const visible = await canViewEvent(req.user, event);
      if (!visible) {
        return res.status(404).json({ success: false, message: 'Event not found' });
      }
      return res.status(403).json({ success: false, message: 'Not authorized to manage this event' });
    }

    const permissions = userRole === 'admin' ? ALL_PERMISSIONS : (ROLE_PERMISSIONS[userRole] || []);

    res.json({
      success: true,
      data: event,
      userRole,
      permissions,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id (and PUT /api/events/:id)
 * Update event details (permission: event:edit). Whitelisted via Zod.
 */
export const updateEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canEdit = await canManageEvent(req.user, event, 'event:edit');
    if (!canEdit) return res.status(403).json({ success: false, message: 'Not authorized' });

    const beforeState = event.toObject();

    // Apply whitelisted updates
    Object.assign(event, req.body);

    // Sync map center if venue coordinates were updated or map center was supplied
    if (req.body.venue && typeof req.body.venue === 'object') {
      const { lat, lng } = req.body.venue;
      if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
        if (!event.map) {
          event.map = { center: { lat: Number(lat), lng: Number(lng) } };
        } else {
          event.map.center = { lat: Number(lat), lng: Number(lng) };
        }
      }
    }
    if (req.body.map?.center) {
      if (!event.map) event.map = {};
      event.map.center = req.body.map.center;
    }

    if (req.body.isPaid !== undefined || req.body.registration?.isPaid !== undefined) {
      const isPaid = Boolean(req.body.isPaid ?? req.body.registration?.isPaid);
      event.isPaid = isPaid;
      if (!event.registration) event.registration = {};
      event.registration.isPaid = isPaid;
    }
    if (req.body.price !== undefined || req.body.registration?.price !== undefined) {
      const price = Number(req.body.price ?? req.body.registration?.price ?? 0);
      event.price = price;
      if (!event.registration) event.registration = {};
      event.registration.price = price;
    }
    if (req.body.currency !== undefined || req.body.registration?.currency !== undefined) {
      const currency = String(req.body.currency || req.body.registration?.currency || 'USD').toUpperCase();
      event.currency = currency;
      if (!event.registration) event.registration = {};
      event.registration.currency = currency;
    }

    event.packVersion += 1;
    await event.save();
    await event.populate('college', 'name slug');

    const diff = computeDiff(beforeState, event.toObject());
    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:update',
      entityType: 'Event',
      entityId: event._id,
      summary: `Updated details for event "${event.name}"`,
      diff,
      req,
    });

    try {
      io.emit('event:updated', {
        eventId: event._id,
        status: event.status,
      });
    } catch {}

    res.json({ success: true, data: event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/publish
 * Publish event (draft -> published).
 */
export const publishEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canPublish = await canManageEvent(req.user, event, 'event:publish');
    if (!canPublish) return res.status(403).json({ success: false, message: 'Not authorized' });

    // Validate required fields
    if (!event.name || !event.startDate || !event.endDate || !event.venue?.name) {
      return res.status(400).json({
        success: false,
        message: 'Name, startDate, endDate, and venue are required to publish',
      });
    }

    if (event.status === 'published') {
      return res.json({
        success: true,
        message: 'Event is already published',
        data: event,
      });
    }

    if (event.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: `Cannot publish event currently in status '${event.status}'`,
      });
    }

    event.status = 'published';
    event.packVersion += 1;
    await event.save();

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:publish',
      entityType: 'Event',
      entityId: event._id,
      summary: `Published event "${event.name}"`,
      before: { status: 'draft' },
      after: { status: 'published' },
      req,
    });

    try {
      io.emit('event:published', {
        eventId: event._id,
        status: event.status,
        event: {
          _id: event._id,
          name: event.name,
          slug: event.slug,
          status: event.status,
          visibility: event.visibility,
          college: event.college,
          startDate: event.startDate,
          endDate: event.endDate,
          venue: event.venue,
          eventType: event.eventType,
          tagline: event.tagline,
          bannerUrl: event.bannerUrl,
          packVersion: event.packVersion,
        },
      });
    } catch {}

    res.json({ success: true, message: 'Event published', data: event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/unpublish
 * Revert event to draft (published -> draft). Only allowed when no registrations exist.
 */
export const unpublishEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canPublish = await canManageEvent(req.user, event, 'event:publish');
    if (!canPublish) return res.status(403).json({ success: false, message: 'Not authorized' });

    if (event.status !== 'published') {
      return res.status(400).json({
        success: false,
        message: `Cannot unpublish event in status '${event.status}'`,
      });
    }

    const regCount = await Registration.countDocuments({
      event: event._id,
      status: 'registered',
    });

    if (regCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot unpublish event with existing registrations',
      });
    }

    event.status = 'draft';
    event.packVersion += 1;
    await event.save();

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:unpublish',
      entityType: 'Event',
      entityId: event._id,
      summary: `Reverted event "${event.name}" back to draft`,
      before: { status: 'published' },
      after: { status: 'draft' },
      req,
    });

    try {
      io.emit('event:unpublished', {
        eventId: event._id,
        status: event.status,
      });
    } catch {}

    res.json({ success: true, message: 'Event reverted to draft', data: event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PATCH /api/organizer/events/:id/visibility
 * Change event visibility (permission: event:visibility).
 */
export const updateVisibility = async (req, res) => {
  try {
    const { visibility } = req.body;
    if (!['public', 'college', 'private'].includes(visibility)) {
      return res.status(400).json({ success: false, message: 'Invalid visibility value' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canVis = await canManageEvent(req.user, event, 'event:visibility');
    if (!canVis) return res.status(403).json({ success: false, message: 'Not authorized' });

    if ((visibility === 'college' || visibility === 'private') && !event.college) {
      return res.status(400).json({
        success: false,
        message: 'A college must be associated with the event for college or private visibility',
      });
    }

    const prevVis = event.visibility;
    event.visibility = visibility;
    await event.save();

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:visibility',
      entityType: 'Event',
      entityId: event._id,
      summary: `Changed visibility of "${event.name}" to ${visibility}`,
      before: { visibility: prevVis },
      after: { visibility },
      req,
    });

    res.json({ success: true, message: 'Visibility updated', data: event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Schedule Items ───────────────────────────────────────────────────────────

/**
 * POST /api/organizer/events/:id/schedule
 * Add a schedule item (schedule:manage).
 */
export const addScheduleItem = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canSched = await canManageEvent(req.user, event, 'schedule:manage');
    if (!canSched) return res.status(403).json({ success: false, message: 'Not authorized' });

    event.schedule.push(req.body);
    event.packVersion += 1;
    await event.save();

    res.status(201).json({ success: true, data: event.schedule });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PATCH /api/events/:id/schedule/:itemId (and /api/organizer/events/:id/schedule/:itemId)
 * Update a schedule item.
 */
export const updateScheduleItem = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canSched = await canManageEvent(req.user, event, 'schedule:manage');
    if (!canSched) return res.status(403).json({ success: false, message: 'Not authorized' });

    const item = event.schedule.id(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Schedule item not found' });

    Object.assign(item, req.body);
    item.version = (item.version || 1) + 1;
    event.packVersion += 1;
    await event.save();

    res.json({ success: true, data: event.schedule });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/schedule/:itemId
 */
export const deleteScheduleItem = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canSched = await canManageEvent(req.user, event, 'schedule:manage');
    if (!canSched) return res.status(403).json({ success: false, message: 'Not authorized' });

    event.schedule.pull(req.params.itemId);
    event.packVersion += 1;
    await event.save();

    res.json({ success: true, message: 'Schedule item removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Staff Management (staff:manage) ──────────────────────────────────────────

/**
 * GET /api/organizer/events/:id/staff
 */
export const getEventStaffList = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canStaff = await canManageEvent(req.user, event, 'staff:manage');
    if (!canStaff) return res.status(403).json({ success: false, message: 'Not authorized' });

    const staff = await EventStaff.find({ event: event._id })
      .populate('user', 'name email role phone')
      .populate('createdBy', 'name');

    res.json({ success: true, data: staff });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/staff
 * Add existing user as EventStaff (e.g. volunteer or editor).
 */
export const addEventStaff = async (req, res) => {
  try {
    const { email, role } = req.body;
    if (!email || !role) {
      return res.status(400).json({ success: false, message: 'Email and role are required' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canStaff = await canManageEvent(req.user, event, 'staff:manage');
    if (!canStaff) return res.status(403).json({ success: false, message: 'Not authorized' });

    const targetUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found with this email' });
    }

    const assignment = await EventStaff.findOneAndUpdate(
      { event: event._id, user: targetUser._id },
      {
        event: event._id,
        user: targetUser._id,
        role,
        createdBy: req.user._id,
      },
      { upsert: true, new: true }
    ).populate('user', 'name email role');

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'staff:add',
      entityType: 'EventStaff',
      entityId: assignment._id,
      summary: `Assigned staff role "${role}" to ${targetUser.name} (${targetUser.email})`,
      after: { user: targetUser._id, role, name: targetUser.name },
      req,
    });

    res.status(201).json({ success: true, data: assignment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/staff/:staffId
 */
export const removeEventStaff = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canStaff = await canManageEvent(req.user, event, 'staff:manage');
    if (!canStaff) return res.status(403).json({ success: false, message: 'Not authorized' });

    await EventStaff.findByIdAndDelete(req.params.staffId);

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'staff:remove',
      entityType: 'EventStaff',
      entityId: req.params.staffId,
      summary: `Removed staff assignment`,
      req,
    });

    res.json({ success: true, message: 'Staff assignment removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/invites
 * Create an OrganizerInvite scoped to this event.
 */
export const createEventInvite = async (req, res) => {
  try {
    const { email, eventRole = 'editor' } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canStaff = await canManageEvent(req.user, event, 'staff:manage');
    if (!canStaff) return res.status(403).json({ success: false, message: 'Not authorized' });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const invite = await OrganizerInvite.create({
      email: email.toLowerCase().trim(),
      college: event.college,
      event: event._id,
      eventRole,
      tokenHash,
      invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const inviteLink = `${process.env.APP_BASE_URL || 'http://localhost:5173'}/organizer/accept-invite?token=${rawToken}`;
    console.log(`[DEV INVITE] Created event invite for ${email}: ${inviteLink}`);

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'invite:create',
      entityType: 'OrganizerInvite',
      entityId: invite._id,
      summary: `Created staff invite for ${email} as ${eventRole}`,
      after: { email, eventRole, expiresAt: invite.expiresAt },
      req,
    });

    res.status(201).json({
      success: true,
      message: 'Invite created',
      invite: {
        _id: invite._id,
        email: invite.email,
        eventRole: invite.eventRole,
        expiresAt: invite.expiresAt,
      },
      inviteLink: process.env.NODE_ENV !== 'production' ? inviteLink : undefined,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/private-access
 * Invite user/email to private event.
 */
export const addPrivateAccess = async (req, res) => {
  try {
    const { email, userId } = req.body;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'event:visibility');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized' });

    let targetUserId = userId || null;
    let targetEmail = email ? email.toLowerCase().trim() : null;

    if (targetEmail && !targetUserId) {
      const existingUser = await User.findOne({ email: targetEmail });
      if (existingUser && existingUser.emailVerifiedAt) {
        targetUserId = existingUser._id;
      }
    }

    const access = await EventAccess.create({
      event: event._id,
      user: targetUserId,
      email: targetEmail,
      invitedBy: req.user._id,
    });

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'access:grant',
      entityType: 'EventAccess',
      entityId: access._id,
      summary: `Granted private access to ${targetEmail || targetUserId}`,
      after: { email: targetEmail, user: targetUserId },
      req,
    });

    res.status(201).json({ success: true, data: access });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: 'Access already granted' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/registrations
 * List registrations for an event with search, filtering, and pagination.
 */
export const getEventRegistrations = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const allowed = (await canManageEvent(req.user, event, 'content:manage')) ||
                    (await canManageEvent(req.user, event, 'event:edit')) ||
                    (await canManageEvent(req.user, event, 'checkin:scan'));
    if (!allowed) return res.status(403).json({ success: false, message: 'Not authorized to view registrations' });

    const { page = 1, limit = 50, search = '', status = '' } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const query = { event: event._id };
    if (status) query.status = status;

    if (search && search.trim()) {
      const term = search.trim();
      const matchingUsers = await User.find({
        $or: [
          { name: { $regex: term, $options: 'i' } },
          { email: { $regex: term, $options: 'i' } },
        ],
      }).select('_id');
      const userIds = matchingUsers.map((u) => u._id);

      query.$or = [
        { ticketId: { $regex: term, $options: 'i' } },
        { user: { $in: userIds } },
      ];
    }

    const [total, registrations, revenueStats] = await Promise.all([
      Registration.countDocuments(query),
      Registration.find(query)
        .populate('user', 'name email college')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Registration.aggregate([
        { $match: { event: event._id } },
        {
          $group: {
            _id: null,
            totalRevenue: {
              $sum: {
                $cond: [{ $eq: ['$paymentStatus', 'completed'] }, '$amountPaid', 0],
              },
            },
            paidCount: {
              $sum: {
                $cond: [{ $eq: ['$paymentStatus', 'completed'] }, 1, 0],
              },
            },
            freeCount: {
              $sum: {
                $cond: [{ $ne: ['$paymentStatus', 'completed'] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const financials = {
      isPaid: Boolean(event.isPaid || event.registration?.isPaid),
      ticketPrice: Number(event.price ?? event.registration?.price ?? 0),
      currency: String(event.currency || event.registration?.currency || 'USD').toUpperCase(),
      totalRevenue: revenueStats[0]?.totalRevenue || 0,
      paidCount: revenueStats[0]?.paidCount || 0,
      freeCount: revenueStats[0]?.freeCount || 0,
    };

    res.json({
      success: true,
      data: registrations,
      financials,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PATCH /api/organizer/events/:id/registrations/:regId/status
 * Organizer manual update of registration status (approve, reject, promote, cancel).
 */
export const updateRegistrationStatus = async (req, res) => {
  try {
    const { id, regId } = req.params;
    const { status, reason } = req.body;

    if (!['registered', 'cancelled', 'waitlisted', 'pending_approval', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const event = await Event.findById(id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const allowed =
      (await canManageEvent(req.user, event, 'content:manage')) ||
      (await canManageEvent(req.user, event, 'event:edit'));
    if (!allowed) return res.status(403).json({ success: false, message: 'Not authorized to manage registrations' });

    const registration = await Registration.findOne({ _id: regId, event: event._id });
    if (!registration) return res.status(404).json({ success: false, message: 'Registration not found' });

    const prevStatus = registration.status;
    registration.status = status;
    registration.statusChangedAt = new Date();
    registration.statusChangedBy = req.user._id;
    if (reason) registration.cancellationReason = reason;
    await registration.save();

    await recordAudit({
      event: event._id,
      actor: req.user,
      action: 'registration:status_update',
      entityType: 'Registration',
      entityId: registration._id,
      summary: `Updated registration ${registration.ticketId} from ${prevStatus} to ${status}`,
      before: { status: prevStatus },
      after: { status },
      req,
    });

    res.json({ success: true, registration });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Helper to prevent CSV formula injection (=, +, -, @, \t, \r)
 */
const sanitizeCsvCell = (val) => {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

/**
 * GET /api/organizer/events/:id/registrations/export
 * Export registrations as CSV with formula injection sanitization and custom answers.
 */
export const exportEventRegistrationsCsv = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const allowed =
      (await canManageEvent(req.user, event, 'content:manage')) ||
      (await canManageEvent(req.user, event, 'event:edit'));
    if (!allowed) return res.status(403).json({ success: false, message: 'Not authorized to export registrations' });

    const registrations = await Registration.find({ event: event._id })
      .populate('user', 'name email')
      .sort({ createdAt: 1 })
      .lean();

    const questions = Array.isArray(event.registration?.questions) ? event.registration.questions : [];

    const headers = [
      'Ticket ID',
      'Attendee Name',
      'Attendee Email',
      'Status',
      'Payment Status',
      'Amount Paid',
      'Currency',
      'Payment ID',
      'Payment Method',
      'Paid At',
      'Registered At',
      'Checked In At',
      ...questions.map((q) => q.label),
    ];

    const rows = registrations.map((r) => {
      const baseCols = [
        sanitizeCsvCell(r.ticketId),
        sanitizeCsvCell(r.user?.name),
        sanitizeCsvCell(r.user?.email),
        sanitizeCsvCell(r.status),
        sanitizeCsvCell(r.paymentStatus || 'free'),
        sanitizeCsvCell(r.amountPaid || 0),
        sanitizeCsvCell(r.currency || event.currency || 'USD'),
        sanitizeCsvCell(r.paymentId || ''),
        sanitizeCsvCell(r.paymentMethod || ''),
        sanitizeCsvCell(r.paidAt ? new Date(r.paidAt).toISOString() : ''),
        sanitizeCsvCell(r.createdAt ? new Date(r.createdAt).toISOString() : ''),
        sanitizeCsvCell(r.checkedInAt ? new Date(r.checkedInAt).toISOString() : ''),
      ];

      const questionCols = questions.map((q) => {
        const answerObj = Array.isArray(r.answers)
          ? r.answers.find((a) => a.questionId === q.id)
          : null;
        return sanitizeCsvCell(answerObj ? answerObj.answer : '');
      });

      return [...baseCols, ...questionCols].join(',');
    });

    const csvContent = [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="registrations-${event._id}.csv"`);
    res.status(200).send(csvContent);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
