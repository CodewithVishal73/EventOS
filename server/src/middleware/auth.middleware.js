import jwt from 'jsonwebtoken';
import User from '../models/User.model.js';
import '../models/College.model.js';

/**
 * Generate a signed JWT with audience, id, and tokenVersion.
 * @param {object} user User document
 * @param {'attendee' | 'organizer'} aud Audience ('attendee' or 'organizer')
 * @returns {string} Signed JWT
 */
export const generateToken = (user, aud = 'attendee') => {
  return jwt.sign(
    {
      id: user._id,
      aud,
      tokenVersion: user.tokenVersion || 0,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

/**
 * Core protect execution.
 * @param {'attendee' | 'organizer' | null} [expectedAud] Expected audience claim
 */
const runProtect = (expectedAud) => async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized, no token' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).populate('college');
    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists' });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, message: 'Account is deactivated' });
    }

    if (user.tokenVersion !== decoded.tokenVersion) {
      return res.status(401).json({ success: false, message: 'Session invalidated, please sign in again' });
    }

    // Verify audience if specified (platform super-admins with role === 'admin' can access both portals)
    if (expectedAud && decoded.aud !== expectedAud && user.role !== 'admin') {
      return res.status(401).json({
        success: false,
        message: `Invalid token audience: expected '${expectedAud}', got '${decoded.aud}'`,
      });
    }

    req.user = user;
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
};

/**
 * Universal protect middleware. Can be used directly as `protect` or parameterized as `protect('attendee')`.
 */
export const protect = (expectedAudOrReq, res, next) => {
  if (res && typeof next === 'function') {
    return runProtect(null)(expectedAudOrReq, res, next);
  }
  const expectedAud = typeof expectedAudOrReq === 'string' ? expectedAudOrReq : null;
  return runProtect(expectedAud);
};

// Audience-specific route guards
export const protectAttendee = runProtect('attendee');
export const protectOrganizer = runProtect('organizer');

/**
 * Optional authentication middleware.
 * If valid Bearer token exists, loads user; if not, leaves req.user = null and continues without error.
 */
export const optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.query?.token) {
      token = req.query.token;
    }
    if (!token) {
      req.user = null;
      return next();
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).populate('college');
    if (user && user.isActive && user.tokenVersion === decoded.tokenVersion) {
      req.user = user;
      req.tokenPayload = decoded;
    } else {
      req.user = null;
    }
    next();
  } catch (err) {
    req.user = null;
    next();
  }
};

/**
 * Role-based authorization guard
 */
export const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Role '${req.user.role}' is not authorized for this action`,
    });
  }
  next();
};
