import EventStaff from '../models/EventStaff.model.js';
import { hasPermission } from '../config/permissions.js';
import { canManageEvent } from '../services/eventAccess.service.js';

/**
 * Middleware enforcing fine-grained event permissions.
 * Admin users automatically bypass staff role checks.
 *
 * @param {string} permission Permission key (e.g. 'event:edit', 'incident:assign')
 * @param {object} options Configuration for locating the target event ID
 * @param {'params.id' | 'params.eventId' | 'query.eventId' | 'body.event'} [options.eventFrom] Source property
 */
export const requirePermission = (permission, options = {}) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      // Admin bypasses all event-level staff checks
      if (req.user.role === 'admin') {
        return next();
      }

      // Determine eventId based on eventFrom option or auto-detect
      let eventId = null;
      if (options.eventFrom) {
        const [source, field] = options.eventFrom.split('.');
        eventId = req[source]?.[field];
      } else {
        eventId = req.params?.id || req.params?.eventId || req.query?.eventId || req.body?.event;
      }

      if (!eventId) {
        return res.status(400).json({ success: false, message: 'Target event ID not specified' });
      }

      // Look up EventStaff record for this user and event
      let staff = await EventStaff.findOne({ event: eventId, user: req.user._id });

      // Fallback: check if user is the event organizer/creator acting as owner
      if (!staff) {
        const canManage = await canManageEvent(req.user, eventId, permission);
        if (canManage) {
          req.staff = { role: 'owner', event: eventId, user: req.user._id };
          return next();
        }
        return res.status(404).json({ success: false, message: 'Event not found or not accessible' });
      }

      // Check role permissions
      if (!hasPermission(staff.role, permission)) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: role '${staff.role}' lacks permission '${permission}'`,
        });
      }

      req.staff = staff;
      next();
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  };
};

