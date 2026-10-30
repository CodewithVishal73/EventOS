import AuditLog from '../models/AuditLog.model.js';
import Event from '../models/Event.model.js';
import { canManageEvent } from '../services/eventAccess.service.js';

/**
 * Build MongoDB query filter from standard query parameters.
 */
function buildAuditFilter(queryParams, eventId = null) {
  const filter = {};

  if (eventId) {
    filter.event = eventId;
  } else if (queryParams.eventId) {
    filter.event = queryParams.eventId;
  }

  if (queryParams.action) {
    filter.action = queryParams.action;
  }

  if (queryParams.entityType) {
    filter.entityType = queryParams.entityType;
  }

  if (queryParams.actor) {
    // If ObjectId-like, match actor.user; otherwise regex match actor.name
    if (/^[0-9a-fA-F]{24}$/.test(queryParams.actor)) {
      filter['actor.user'] = queryParams.actor;
    } else {
      filter['actor.name'] = { $regex: queryParams.actor, $options: 'i' };
    }
  }

  if (queryParams.search) {
    filter.$or = [
      { summary: { $regex: queryParams.search, $options: 'i' } },
      { action: { $regex: queryParams.search, $options: 'i' } },
      { 'actor.name': { $regex: queryParams.search, $options: 'i' } },
    ];
  }

  if (queryParams.startDate || queryParams.endDate) {
    filter.at = {};
    if (queryParams.startDate) {
      filter.at.$gte = new Date(queryParams.startDate);
    }
    if (queryParams.endDate) {
      filter.at.$lte = new Date(queryParams.endDate);
    }
  }

  return filter;
}

/**
 * GET /api/organizer/events/:id/audit
 * Event-scoped historical audit logs query.
 * Enforces audit:view permission.
 */
export async function getEventAuditLogs(req, res) {
  try {
    const { id: eventId } = req.params;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const hasViewPerm = await canManageEvent(req.user, event, 'audit:view');
    if (!hasViewPerm) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view audit logs for this event',
      });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = buildAuditFilter(req.query, eventId);

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ at: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actor.user', 'name email role')
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        logs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error('Audit query error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/admin/audit
 * Platform-wide audit logs query.
 * Requires admin role.
 */
export async function getPlatformAuditLogs(req, res) {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin privileges required to access platform-wide audit logs',
      });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = buildAuditFilter(req.query);

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ at: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actor.user', 'name email role')
        .populate('event', 'name')
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        logs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error('Platform audit query error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Handler that rejects all mutation attempts to enforce append-only rules.
 */
export function rejectMutation(req, res) {
  return res.status(405).json({
    success: false,
    message: 'Audit logs are append-only. Modification and deletion are prohibited.',
  });
}

