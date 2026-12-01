import crypto from 'crypto';
import College from '../models/College.model.js';
import OrganizerInvite from '../models/OrganizerInvite.model.js';
import Event from '../models/Event.model.js';
import { hashToken } from './auth.controller.js';
import { sendOrganizerInviteEmail } from '../services/mailer.service.js';
import { recordAudit } from '../services/auditLog.service.js';

// POST /api/admin/colleges
export const createCollege = async (req, res) => {
  try {
    const { name, slug, emailDomains, allowSubdomains = false, status = 'active' } = req.body;

    const existing = await College.findOne({ slug });
    if (existing) {
      return res.status(400).json({ success: false, message: `College with slug '${slug}' already exists` });
    }

    const college = await College.create({
      name,
      slug,
      emailDomains,
      allowSubdomains,
      status,
    });

    await recordAudit({
      event: null,
      user: req.user,
      action: 'college:create',
      entityType: 'College',
      entityId: college._id,
      summary: `Created college institution "${college.name}" (${college.slug})`,
      after: { name, slug, emailDomains, allowSubdomains, status },
      req,
    });

    res.status(201).json({ success: true, college });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/admin/colleges
export const getColleges = async (req, res) => {
  try {
    const colleges = await College.find().sort({ name: 1 });
    res.json({ success: true, colleges });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PATCH /api/admin/colleges/:id
export const updateCollege = async (req, res) => {
  try {
    const { name, emailDomains, allowSubdomains, status } = req.body;

    const college = await College.findById(req.params.id);
    if (!college) {
      return res.status(404).json({ success: false, message: 'College not found' });
    }

    if (name !== undefined) college.name = name;
    if (emailDomains !== undefined) college.emailDomains = emailDomains;
    if (allowSubdomains !== undefined) college.allowSubdomains = allowSubdomains;
    if (status !== undefined) college.status = status;

    await college.save();

    await recordAudit({
      event: null,
      user: req.user,
      action: 'college:update',
      entityType: 'College',
      entityId: college._id,
      summary: `Updated college institution "${college.name}"`,
      after: { name: college.name, emailDomains: college.emailDomains, allowSubdomains: college.allowSubdomains, status: college.status },
      req,
    });

    res.json({ success: true, college });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// POST /api/admin/organizer-invites
export const createOrganizerInvite = async (req, res) => {
  try {
    const { email, college: collegeId, event: eventId, eventRole = 'editor' } = req.body;

    const college = await College.findById(collegeId);
    if (!college) {
      return res.status(404).json({ success: false, message: 'College not found' });
    }

    let eventDoc = null;
    if (eventId) {
      eventDoc = await Event.findById(eventId);
      if (!eventDoc) {
        return res.status(404).json({ success: false, message: 'Designated event not found' });
      }
    }

    // Invalidate any existing unused invite for this email
    await OrganizerInvite.updateMany(
      { email: email.toLowerCase(), usedAt: null },
      { usedAt: new Date() }
    );

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);

    const invite = await OrganizerInvite.create({
      email: email.toLowerCase(),
      college: college._id,
      event: eventDoc ? eventDoc._id : null,
      eventRole,
      tokenHash,
      invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    });

    sendOrganizerInviteEmail(email, rawToken, college.name, eventDoc?.name).catch((mailErr) => {
      console.error('[Organizer Invite Email Error]:', mailErr.message);
    });

    await recordAudit({
      event: eventDoc?._id || null,
      user: req.user,
      action: 'organizer-invite:create',
      entityType: 'OrganizerInvite',
      entityId: invite._id,
      summary: `Created platform organizer invite for ${email} (${college.name})`,
      after: { email, college: college._id, event: eventDoc?._id || null, eventRole },
      req,
    });

    res.status(201).json({
      success: true,
      message: `Organizer invitation created for ${email}`,
      invite: {
        _id: invite._id,
        email: invite.email,
        college: invite.college,
        event: invite.event,
        eventRole: invite.eventRole,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/admin/organizer-invites
export const getOrganizerInvites = async (req, res) => {
  try {
    const invites = await OrganizerInvite.find()
      .populate('college', 'name slug')
      .populate('event', 'name')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({ success: true, invites });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/admin/organizers
export const getOrganizersQueue = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = { role: 'organizer' };
    if (status && status !== 'all') {
      filter.organizerStatus = status;
    }

    const organizers = await College.populate(
      await (await import('../models/User.model.js')).default.find(filter).sort({ createdAt: -1 }),
      { path: 'college', select: 'name slug emailDomains isVerified' }
    );

    res.json({ success: true, organizers });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PATCH /api/admin/organizers/:id/status
export const updateOrganizerStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const User = (await import('../models/User.model.js')).default;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const prev = user.organizerStatus;
    user.organizerStatus = status;
    if (status === 'approved') {
      user.role = 'organizer';
    }
    await user.save();

    await recordAudit({
      event: null,
      user: req.user,
      action: 'organizer:status_update',
      entityType: 'User',
      entityId: user._id,
      summary: `Updated organizer ${user.email} status from ${prev} to ${status}`,
      before: { organizerStatus: prev },
      after: { organizerStatus: status },
      req,
    });

    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

