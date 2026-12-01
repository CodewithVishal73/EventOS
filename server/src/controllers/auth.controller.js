import crypto from 'crypto';
import User, { isDemoAttendee } from '../models/User.model.js';
import EmailVerification from '../models/EmailVerification.model.js';
import { generateToken } from '../middleware/auth.middleware.js';
import { resolveCollegeAffiliation } from '../services/collegeResolver.service.js';
import { sendVerificationEmail, sendPasswordResetEmail, getEffectiveSmtpConfig } from '../services/mailer.service.js';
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
      purpose: 'verification',
      user: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    // Send or log verification email asynchronously so slow/blocked SMTP never times out signup
    sendVerificationEmail(user.email, rawToken, user.name).catch((mailErr) => {
      console.error('[Verification Email Error]:', mailErr.message);
    });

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

    const record = await EmailVerification.findOneAndUpdate({
      purpose: 'verification',
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }, { $set: { usedAt: new Date() } });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: 'Invalid, expired, or already-used verification token',
      });
    }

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

// Helper to parse Google OAuth credential (JWT) or direct profile
export async function extractGoogleProfile(req) {
  const { credential, access_token, token } = req.body;
  const candidate = credential || token;
  const idToken = typeof candidate === 'string' && candidate.split('.').length === 3;
  const value = idToken ? candidate : access_token || candidate;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || typeof value !== 'string' || !value) return null;

  try {
    const url = new URL('https://oauth2.googleapis.com/tokeninfo');
    url.searchParams.set(idToken ? 'id_token' : 'access_token', value);
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const claims = await response.json();
    if ((claims.aud || claims.audience) !== clientId) return null;
    let identity = claims;
    if (idToken) {
      if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
          !(Number(claims.exp) > Date.now() / 1000)) return null;
    } else {
      const info = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: 'Bearer ' + value }, signal: AbortSignal.timeout(8000),
      });
      if (!info.ok) return null;
      identity = await info.json();
    }
    if (!identity.sub || !identity.email || String(identity.email_verified) !== 'true') return null;
    return {
      email: identity.email.toLowerCase().trim(),
      name: identity.name || identity.given_name || 'Google User',
      picture: identity.picture || null,
      googleId: identity.sub,
    };
  } catch {
    return null;
  }
}

// POST /api/auth/resend-verification
export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail });

    const config = await getEffectiveSmtpConfig();
    if (!config.isConfigured && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, message: 'Email service is unavailable. Please try again later.' });
    }
    let rawToken = null;
    let verifyUrl = null;

    // Send verification only if user exists and is not already verified
    if (user && !user.emailVerifiedAt) {
      // Invalidate existing active tokens
      await EmailVerification.updateMany(
        { user: user._id, purpose: "verification", usedAt: null },
        { usedAt: new Date() }
      );

      rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);

      await EmailVerification.create({
        purpose: 'verification',
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      verifyUrl = `${process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:5173'}/verify-email?token=${rawToken}`;
      sendVerificationEmail(user.email, rawToken, user.name).catch((mailErr) => {
        console.error('[Resend Verification Email Error]:', mailErr.message);
      });
    }

    res.json({
      success: true,
      message: config.isConfigured || process.env.NODE_ENV === 'production'
        ? 'If an account exists with this email address, a verification link has been sent.'
        : 'Verification link generated (SMTP not configured). You can verify directly below!',
      smtpConfigured: Boolean(config.isConfigured),
      ...(process.env.NODE_ENV !== 'production' && !config.isConfigured ? { verifyUrl, token: rawToken } : {}),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/verify-direct
// Instant self-verification for logged-in attendees (e.g. when SMTP is not configured or offline)
export const verifyDirect = async (req, res) => {
  try {
    if (!isDemoAttendee(req.user)) {
      if (!process.env.GOOGLE_CLIENT_ID) {
        return res.status(503).json({ success: false, message: 'Google verification is unavailable. Use email verification or contact the organizer.' });
      }
      const identity = await extractGoogleProfile(req);
      if (!identity || identity.email !== req.user.email) {
        return res.status(403).json({ success: false, message: 'Choose the Google account matching your attendee email address.' });
      }
    }
    const user = await User.findById(req.user._id).populate('college');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.emailVerifiedAt = new Date();

    const college = await resolveCollegeAffiliation(user.email);
    user.college = college ? college._id : null;

    await user.save();
    await user.populate('college');

    await recordAudit({
      user,
      action: 'auth:email_direct_verify',
      entityType: 'User',
      entityId: user._id,
      summary: `User ${user.email} verified email address directly`,
      req,
    });

    res.json({
      success: true,
      message: college
        ? `Email verified! You are now affiliated with ${college.name}.`
        : 'Email verified successfully!',
      user: user.toJSON(),
      college: college ? { _id: college._id, name: college.name, slug: college.slug } : null,
      token: generateToken(user, 'attendee'),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/google
// Attendee Google OAuth / Single Sign-On
export const googleAuthAttendee = async (req, res) => {
  try {
    const profile = await extractGoogleProfile(req);
    if (!profile || !profile.email) {
      return res.status(400).json({ success: false, message: 'Invalid Google OAuth profile or credential' });
    }

    let user = await User.findOne({ email: profile.email }).populate('college');

    if (!user) {
      const college = await resolveCollegeAffiliation(profile.email);
      user = await User.create({
        name: profile.name,
        email: profile.email,
        password: crypto.randomBytes(32).toString('hex'),
        role: 'attendee',
        college: college ? college._id : null,
        emailVerifiedAt: new Date(), // Google accounts are pre-verified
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

      // Mark verified since Google guarantees email verification
      if (!user.emailVerifiedAt) {
        user.emailVerifiedAt = new Date();
      }

      // If college is not resolved yet, resolve it now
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
      action: 'auth:google_login',
      entityType: 'User',
      entityId: user._id,
      summary: `User ${user.email} signed in via Google OAuth`,
      req,
    });

    const token = generateToken(user, 'attendee');
    res.json({
      success: true,
      message: 'Signed in successfully with Google',
      token,
      user: user.toJSON(),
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
    const mode = process.env.ORGANIZER_SIGNUP_MODE || 'approval';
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
        { user: user._id, purpose: "password_reset", usedAt: null },
        { usedAt: new Date() }
      );

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);

      await EmailVerification.create({
        purpose: 'password_reset',
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      });

      sendPasswordResetEmail(user.email, rawToken, user.name).catch((mailErr) => {
        console.error('[Password Reset Email Error]:', mailErr.message);
      });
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
    const record = await EmailVerification.findOneAndUpdate({
      purpose: 'password_reset',
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }, { $set: { usedAt: new Date() } });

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

    res.json({
      success: true,
      message: 'Password reset successful! You can now log in with your new password.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

