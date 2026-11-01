import crypto from 'crypto';
import User from '../models/User.model.js';
import EmailVerification from '../models/EmailVerification.model.js';
import { generateToken } from '../middleware/auth.middleware.js';
import { resolveCollegeAffiliation } from '../services/collegeResolver.service.js';
import { sendVerificationEmail } from '../services/mailer.service.js';
import EventStaff from '../models/EventStaff.model.js';
import Volunteer from '../models/Volunteer.model.js';
import { recordAudit } from '../services/auditLog.service.js';

// Hash helper for tokens (never store raw verification/invite tokens)
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// POST /api/auth/register
export const register = async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    // Role is strictly attendee; college is strictly null until email verification
    const user = await User.create({
      name,
      email: cleanEmail,
      password,
      phone,
      role: 'attendee',
      college: null,
      emailVerifiedAt: null,
      tokenVersion: 0,
      isActive: true,
    });

    // Create random 32-byte verification token and store SHA-256 hash
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);

    await EmailVerification.create({
      user: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    // Send or log verification email
    await sendVerificationEmail(user.email, rawToken);

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email to verify your college affiliation.',
      token: generateToken(user, 'attendee'),
      user,
      ...(process.env.NODE_ENV !== 'production' ? { devVerificationToken: rawToken } : {}),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/verify-email
export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.body;
    const tokenHash = hashToken(token);

    const record = await EmailVerification.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: 'Invalid, expired, or already-used verification token',
      });
    }

    // Mark token as used
    record.usedAt = new Date();
    await record.save();

    const user = await User.findById(record.user);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.emailVerifiedAt = new Date();

    // Check college affiliation strictly based on domain rules
    const college = await resolveCollegeAffiliation(user.email);
    user.college = college ? college._id : null;

    // A verified email NEVER grants organizer/admin roles or creates EventStaff
    await user.save();
    await user.populate('college');

    res.json({
      success: true,
      message: college
        ? `Email verified! You are now affiliated with ${college.name}.`
        : 'Email verified successfully (unaffiliated).',
      affiliated: Boolean(college),
      college: college ? { _id: college._id, name: college.name, slug: college.slug } : null,
      affiliation: college ? { collegeId: college._id, name: college.name, slug: college.slug } : null,
      user,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/resend-verification
export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail });

    // Send verification only if user exists and is not already verified
    if (user && !user.emailVerifiedAt) {
      // Invalidate existing active tokens
      await EmailVerification.updateMany(
        { user: user._id, usedAt: null },
        { usedAt: new Date() }
      );

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);

      await EmailVerification.create({
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      await sendVerificationEmail(user.email, rawToken);
    }

    // Identical response whether user exists or not (never leak account existence)
    res.json({
      success: true,
      message: 'If an account exists with this email address, a verification link has been sent.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select('+password').populate('college');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Role-based portal isolation: organizers must sign in through /organizer/login
    if (user.role === 'organizer' || user.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'This account is registered as an organizer. Please sign in through the Organizer Portal at /organizer/login.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, message: 'Account is deactivated' });
    }

    const isVolunteer = (await EventStaff.exists({ user: user._id, role: 'volunteer' })) ||
                        (await Volunteer.exists({ user: user._id }));

    res.json({
      success: true,
      token: generateToken(user, 'attendee'),
      user: {
        ...user.toJSON(),
        isVolunteer: Boolean(isVolunteer),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/auth/me
export const getMe = async (req, res) => {
  const isVolunteer = (await EventStaff.exists({ user: req.user._id, role: 'volunteer' })) ||
                      (await Volunteer.exists({ user: req.user._id }));
  res.json({
    success: true,
    user: {
      ...req.user.toJSON(),
      isVolunteer: Boolean(isVolunteer),
    },
  });
};

// PUT /api/auth/me
export const updateMe = async (req, res) => {
  try {
    const { name, phone } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name, phone },
      { new: true, runValidators: true }
    ).populate('college');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/become-organizer
export const becomeOrganizer = async (req, res) => {
  try {
    const mode = process.env.ORGANIZER_SIGNUP_MODE || 'open';
    if (mode === 'invite') {
      return res.status(403).json({
        success: false,
        message: 'Organizer registration is currently invite-only. Contact your administrator.',
      });
    }

    const user = await User.findById(req.user._id).populate('college');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (!user.emailVerifiedAt) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address before upgrading to an organizer account.',
      });
    }

    const domain = (user.email.split('@')[1] || '').toLowerCase().trim();
    const FREE_MAIL_DOMAINS = new Set([
      'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
      'icloud.com', 'proton.me', 'protonmail.com', 'zoho.com',
      'mail.com', 'aol.com', 'gmx.com', 'yandex.com',
      'gmail.example', 'yahoo.example'
    ]);

    if (!user.college && !FREE_MAIL_DOMAINS.has(domain)) {
      const college = await resolveCollegeAffiliation(user.email);
      if (college) {
        user.college = college._id;
      }
    }

    const organizerStatus = mode === 'approval' ? 'pending' : 'approved';
    user.role = 'organizer';
    user.organizerStatus = organizerStatus;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await recordAudit({
      event: null,
      actor: user,
      action: 'user:upgrade_to_organizer',
      entityType: 'User',
      entityId: user._id,
      summary: `User ${user.email} upgraded to organizer (mode: ${mode}, status: ${organizerStatus})`,
      before: { role: 'attendee' },
      after: { role: 'organizer', organizerStatus },
      req,
    });

    if (organizerStatus === 'pending') {
      return res.json({
        success: true,
        message: 'Upgrade request submitted! Your organizer account is pending administrator approval.',
        pendingApproval: true,
      });
    }

    res.json({
      success: true,
      message: 'Account successfully upgraded to Organizer!',
      token: generateToken(user, 'organizer'),
      user: user.toJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: (email || '').toLowerCase().trim() });

    if (user) {
      await EmailVerification.updateMany(
        { user: user._id, usedAt: null },
        { usedAt: new Date() }
      );

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);

      await EmailVerification.create({
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      });

      await sendVerificationEmail(user.email, rawToken);
    }

    res.json({
      success: true,
      message: 'If an account exists with this email address, password reset instructions have been sent.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Valid reset token and password with minimum 8 characters are required.',
      });
    }

    const tokenHash = hashToken(token);
    const record = await EmailVerification.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: 'Invalid, expired, or already-used password reset link.',
      });
    }

    const user = await User.findById(record.user);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    res.json({
      success: true,
      message: 'Password reset successful! You can now log in with your new password.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

