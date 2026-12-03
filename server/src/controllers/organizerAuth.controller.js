import crypto from 'crypto';
import User from '../models/User.model.js';
import College from '../models/College.model.js';
import OrganizerInvite from '../models/OrganizerInvite.model.js';
import EventStaff from '../models/EventStaff.model.js';
import EmailVerification from '../models/EmailVerification.model.js';
import { generateToken } from '../middleware/auth.middleware.js';
import { hashToken, extractGoogleProfile } from './auth.controller.js';
import { recordAudit, recordLoginFailure } from '../services/auditLog.service.js';
import { resolveCollegeAffiliation } from '../services/collegeResolver.service.js';
import { sendVerificationEmail } from '../services/mailer.service.js';

// POST /api/organizer/auth/register
export const organizerRegister = async (req, res) => {
  try {
    const { name, email, password, phone, collegeName } = req.body;
    const mode = process.env.ORGANIZER_SIGNUP_MODE || 'auto';

    if (mode === 'invite') {
      return res.status(403).json({
        success: false,
        message: 'Organizer self-registration is currently invite-only. Please contact your campus administrator for an invite link.',
      });
    }

    const cleanEmail = (email || '').toLowerCase().trim();
    const domain = (cleanEmail.split('@')[1] || '').toLowerCase().trim();
    const FREE_MAIL_DOMAINS = new Set([
      'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
      'icloud.com', 'proton.me', 'protonmail.com', 'zoho.com',
      'mail.com', 'aol.com', 'gmx.com', 'yandex.com',
      'gmail.example', 'yahoo.example'
    ]);

    let college = null;
    if (!FREE_MAIL_DOMAINS.has(domain)) {
      college = await resolveCollegeAffiliation(cleanEmail);
      if (!college) {
        // Auto-create unverified college institution
        const slug = domain.replace(/[^a-z0-9]/gi, '-').toLowerCase();
        let existingCollege = await College.findOne({ slug });
        if (!existingCollege) {
          const derivedName = collegeName?.trim() || `${domain.split('.')[0].toUpperCase()} College`;
          existingCollege = await College.create({
            name: derivedName,
            slug,
            emailDomains: [domain],
            allowSubdomains: true,
            status: 'pending',
            isVerified: false,
          });
        }
        college = existingCollege;
      }
    }

    const organizerStatus = mode === 'approval' ? 'pending' : 'approved';
    const isDev = process.env.NODE_ENV !== 'production' || process.env.DEV_AUTO_VERIFY === 'true';

    let user = await User.findOne({ email: cleanEmail });
    if (user) {
      if (['organizer', 'admin'].includes(user.role)) {
        return res.status(400).json({ success: false, message: 'An organizer account with this email already exists' });
      }
      if (!user.isActive || !(await user.comparePassword(password))) {
        return res.status(400).json({ success: false, message: 'Please sign in with your existing attendee account to upgrade.' });
      }
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      user.role = 'organizer';
      user.organizerStatus = organizerStatus;
      if (college && !user.college) user.college = college._id;
      user.name = name || user.name;
      if (isDev && !user.emailVerifiedAt) user.emailVerifiedAt = new Date();
      await user.save();
    } else {
      user = await User.create({
        name,
        email: cleanEmail,
        password,
        phone,
        role: 'organizer',
        organizerStatus,
        college: college ? college._id : null,
        emailVerifiedAt: isDev ? new Date() : null,
        tokenVersion: 0,
        isActive: true,
      });

      if (!isDev) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashToken(rawToken);
        await EmailVerification.create({
          purpose: 'verification',
          user: user._id,
          tokenHash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        sendVerificationEmail(user.email, rawToken, user.name).catch((mailErr) => {
          console.error('[Organizer Verification Email Error]:', mailErr.message);
        });
      }
    }

    await recordAudit({
      event: null,
      actor: user,
      action: 'organizer:self_register',
      entityType: 'User',
      entityId: user._id,
      summary: `Organizer self-registration for ${user.email} (mode: ${mode}, status: ${organizerStatus})`,
      after: { email: user.email, role: 'organizer', organizerStatus, college: user.college },
      req,
    });

    if (organizerStatus === 'pending') {
      return res.status(201).json({
        success: true,
        message: 'Your organizer account registration has been submitted and is pending administrator review.',
        pendingApproval: true,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Organizer account created successfully.',
      token: generateToken(user, 'organizer'),
      user: user.toJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/organizer/auth/login
export const organizerLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select('+password').populate('college');

    // Role-based portal isolation: attendees must sign in through /login
    if (user && user.role === 'attendee' && (await user.comparePassword(password))) {
      await recordLoginFailure({ email, role: 'organizer', req, reason: 'attendee_in_organizer_portal' });
      return res.status(403).json({
        success: false,
        message: 'This account is registered as an attendee. Please sign in through the Attendee Portal at /login.',
      });
    }

    // Reject non-existent, wrong password, or non-organizer/admin roles
    if (!user || !['organizer', 'admin'].includes(user.role) || !(await user.comparePassword(password))) {
      await recordLoginFailure({ email, role: 'organizer', req, reason: 'invalid_credentials' });
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      await recordLoginFailure({ email, role: 'organizer', req, reason: 'account_deactivated' });
      return res.status(401).json({ success: false, message: 'Account is deactivated' });
    }

    if (user.role === 'organizer' && user.organizerStatus === 'pending') {
      await recordLoginFailure({ email, role: 'organizer', req, reason: 'account_pending_approval' });
      return res.status(403).json({
        success: false,
        message: 'Your organizer account application is currently pending administrator review.',
      });
    }

    if (user.role === 'organizer' && user.organizerStatus === 'rejected') {
      await recordLoginFailure({ email, role: 'organizer', req, reason: 'account_rejected' });
      return res.status(403).json({
        success: false,
        message: 'Your organizer account application was not approved.',
      });
    }

    res.json({
      success: true,
      token: generateToken(user, 'organizer'),
      user: user.toJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/organizer/auth/accept-invite
export const acceptInvite = async (req, res) => {
  try {
    const { token, name, password } = req.body;
    const tokenHash = hashToken(token);

    const invite = await OrganizerInvite.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).populate('college event');

    if (!invite) {
      return res.status(400).json({
        success: false,
        message: 'Invalid, expired, or already-used invite link',
      });
    }

    // Check if an existing account with this email exists
    let user = await User.findOne({ email: invite.email });
    if (user) {
      user.name = name;
      user.password = password; // Will be hashed by pre-save
      user.role = user.role === 'admin' ? 'admin' : 'organizer';
      user.college = invite.college._id;
      user.emailVerifiedAt = user.emailVerifiedAt || new Date();
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      await user.save();
    } else {
      user = await User.create({
        name,
        email: invite.email,
        password,
        role: 'organizer',
        college: invite.college._id,
        emailVerifiedAt: new Date(),
        tokenVersion: 0,
        isActive: true,
      });
    }

    // Attach staff assignment if the invite designated a specific event
    if (invite.event) {
      await EventStaff.findOneAndUpdate(
        { event: invite.event._id, user: user._id },
        {
          event: invite.event._id,
          user: user._id,
          role: invite.eventRole || 'editor',
          createdBy: invite.invitedBy,
        },
        { upsert: true, new: true }
      );
    }

    // Mark invite as used
    invite.usedAt = new Date();
    await invite.save();

    await user.populate('college');

    await recordAudit({
      event: invite.event?._id || null,
      user,
      action: 'organizer-invite:accept',
      entityType: 'OrganizerInvite',
      entityId: invite._id,
      summary: `Accepted organizer invite for ${invite.email} (${user.role})`,
      after: { email: invite.email, role: user.role, college: user.college?._id },
      req,
    });

    res.status(201).json({
      success: true,
      message: 'Invite accepted! Welcome to the Organizer Portal.',
      token: generateToken(user, 'organizer'),
      user: user.toJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/organizer/auth/me
export const getOrganizerMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

// POST /api/organizer/auth/google
// Organizer Google OAuth / Single Sign-On
export const googleAuthOrganizer = async (req, res) => {
  try {
    const profile = await extractGoogleProfile(req);
    if (!profile || !profile.email) {
      return res.status(400).json({ success: false, message: 'Invalid Google OAuth profile or credential' });
    }

    const mode = process.env.ORGANIZER_SIGNUP_MODE || 'auto';
    if (mode === 'invite') {
      return res.status(403).json({
        success: false,
        message: 'Organizer registration is currently invite-only. Please contact an administrator.',
      });
    }
    const defaultStatus = mode === 'approval' ? 'pending' : 'approved';

    let user = await User.findOne({ email: profile.email }).populate('college');

    if (!user) {
      const college = await resolveCollegeAffiliation(profile.email);
      user = await User.create({
        name: profile.name,
        email: profile.email,
        password: crypto.randomBytes(32).toString('hex'),
        role: 'organizer',
        organizerStatus: defaultStatus,
        college: college ? college._id : null,
        emailVerifiedAt: new Date(),
        avatar: profile.picture,
        authProvider: 'google',
        googleId: profile.googleId,
        isActive: true,
      });
      await user.populate('college');
    } else {
      if (!user.isActive) {
        return res.status(401).json({ success: false, message: 'Account is deactivated' });
      }

      // Allow attendee to request organizer access via Google OAuth (subject to admin approval)
      if (user.role === 'attendee') {
        user.role = 'organizer';
        user.organizerStatus = defaultStatus;
      }

      if (!user.emailVerifiedAt) {
        user.emailVerifiedAt = new Date();
      }

      if (!user.college) {
        const college = await resolveCollegeAffiliation(user.email);
        if (college) user.college = college._id;
      }

      if (profile.picture && !user.avatar) {
        user.avatar = profile.picture;
      }

      if (profile.googleId && !user.googleId) {
        user.googleId = profile.googleId;
      }

      user.authProvider = user.authProvider || 'google';
      await user.save();
      await user.populate('college');
    }

    await recordAudit({
      user,
      action: 'organizer:google_login',
      entityType: 'User',
      entityId: user._id,
      summary: `Organizer ${user.email} signed in via Google OAuth`,
      req,
    });

    if (user.role === 'organizer' && user.organizerStatus === 'pending') {
      return res.status(403).json({
        success: false,
        pendingApproval: true,
        message: 'Your organizer account application is currently pending administrator review.',
      });
    }

    if (user.role === 'organizer' && user.organizerStatus === 'rejected') {
      return res.status(403).json({
        success: false,
        message: 'Your organizer account application was not approved.',
      });
    }

    const token = generateToken(user, 'organizer');
    res.json({
      success: true,
      message: 'Signed in successfully to Ops Command with Google',
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};


export const confirmOrganizer = async (req, res, next) => {
  try {
    const user = await User.findOneAndUpdate({
      _id: req.user._id, role: 'organizer', organizerStatus: 'approved', isActive: true,
    }, { $set: { organizerConfirmed: true } }, { new: true }).populate('college');
    if (!user) return res.status(403).json({ success: false, message: 'Organizer approval is required.' });
    res.json({ success: true, user: user.toJSON() });
  } catch (err) {
    next(err);
  }
};
