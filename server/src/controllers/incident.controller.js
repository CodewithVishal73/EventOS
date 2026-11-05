import Incident from '../models/Incident.model.js';
import Event from '../models/Event.model.js';
import Registration from '../models/Registration.model.js';
import { io } from '../socket/io.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';
import { transitionIncident } from '../services/incidentWorkflow.service.js';
import { recordAudit } from '../services/auditLog.service.js';

// Sanitize helper to strip dangerous tags from user inputs
const sanitize = (val) =>
  typeof val === 'string'
    ? val
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]*>/g, '')
        .trim()
    : val;

/**
 * GET /api/incidents?eventId=
 * List requires incident:view for that event or returns only user's own reported incidents.
 */
export const getIncidents = async (req, res) => {
  try {
    const { eventId, status, priority, type, zone, assignedTo } = req.query;
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId query parameter is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const filter = { event: eventId };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (type) filter.type = type;
    if (zone) filter.zone = zone;
    if (assignedTo) filter.assignedTo = assignedTo;

    // Check if user has permission to view all incidents
    const hasViewPerm = await canManageEvent(req.user, event, 'incident:view');
    if (!hasViewPerm) {
      // Non-staff attendees can only list their own reported incidents
      filter.reportedBy = req.user._id;
    }

    const incidents = await Incident.find(filter)
      .populate('reportedBy', 'name role email')
      .populate('assignedTo', 'name role phone email')
      .populate('zone', 'name status')
      .sort({ createdAt: -1 });

    // Privacy protection for non-staff attendees
    const sanitized = incidents.map((inc) => {
      const obj = inc.toObject();
      if (!hasViewPerm && obj.assignedTo && !obj.shareVolunteerPhone) {
        if (typeof obj.assignedTo === 'object') {
          delete obj.assignedTo.phone;
          delete obj.assignedTo.email;
        }
      }
      return obj;
    });

    res.json({ success: true, data: sanitized });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/incidents
 * Create incident. Attendees must be registered for the event unless staff.
 */
export const createIncident = async (req, res) => {
  try {
    const {
      event: eventId,
      type = 'other',
      priority = 'medium',
      title,
      description,
      location,
      zoneName,
      zone,
      coordinates,
      source = 'online',
    } = req.body;

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    // Check registration for non-staff attendees
    const isStaff = await canManageEvent(req.user, event, 'incident:view');
    if (!isStaff) {
      const isRegistered = await Registration.exists({
        event: event._id,
        user: req.user._id,
        status: 'registered',
      });
      if (!isRegistered) {
        return res.status(403).json({
          success: false,
          message: 'Attendees must be registered for this event to report incidents',
        });
      }
    }

    const cleanTitle = sanitize(title);
    if (!cleanTitle) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    const cleanDesc = sanitize(description || '');
    const cleanLocation = sanitize(location || '');
    const cleanZoneName = sanitize(zoneName || '');

    const now = new Date();
    const incident = await Incident.create({
      event: event._id,
      type,
      priority,
      title: cleanTitle,
      description: cleanDesc,
      location: cleanLocation,
      zoneName: cleanZoneName,
      zone: zone || null,
      coordinates: coordinates || null,
      source: source === 'offline-sync' ? 'offline-sync' : 'online',
      reportedBy: req.user._id,
      status: 'reported',
      timeline: [
        {
          status: 'reported',
          note: source === 'offline-sync' ? 'Incident reported (offline synced)' : 'Incident reported',
          actor: req.user._id,
          updatedBy: req.user._id,
          at: now,
          timestamp: now,
        },
      ],
    });

    await incident.populate('reportedBy', 'name role email');
    if (incident.zone) await incident.populate('zone', 'name status');

    // Broadcast to ops room and reporter room
    io.to(`event:${incident.event}:ops`).emit('incident:new', incident);
    io.to(`user:${req.user._id}`).emit('incident:new', incident);

    await recordAudit({
      event: incident.event,
      user: req.user,
      action: 'incident:report',
      entityType: 'Incident',
      entityId: incident._id,
      summary: `Reported ${priority.toUpperCase()} incident: "${cleanTitle}"`,
      after: { title: cleanTitle, priority, type, location: cleanLocation },
      req,
    });

    res.status(201).json({ success: true, data: incident });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/incidents/:id
 * Only accessible by reporter, assignee, or staff with incident:view.
 * Non-staff reporters receive a limited public status view without volunteer phone.
 */
export const getIncident = async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id)
      .populate('reportedBy', 'name role email phone')
      .populate('assignedTo', 'name role phone email')
      .populate('zone', 'name status')
      .populate('event', 'name venue startDate endDate bannerUrl visibility college status');

    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    const hasViewPerm = await canManageEvent(req.user, { _id: incident.event }, 'incident:view');
    const isReporter = String(incident.reportedBy?._id || incident.reportedBy) === String(req.user._id);
    const isAssignee =
      incident.assignedTo &&
      String(incident.assignedTo?._id || incident.assignedTo) === String(req.user._id);

    if (!hasViewPerm && !isReporter && !isAssignee) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this incident' });
    }

    const obj = incident.toObject();

    // Privacy protection for attendees viewing their own incident
    if (isReporter && !hasViewPerm && !isAssignee) {
      if (obj.assignedTo && !obj.shareVolunteerPhone) {
        if (typeof obj.assignedTo === 'object') {
          delete obj.assignedTo.phone;
          delete obj.assignedTo.email;
        }
      }
    }

    res.json({ success: true, data: obj });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PATCH /api/incidents/:id/assign
 * Assign or reassign volunteer. Requires incident:assign.
 */
export const assignIncident = async (req, res) => {
  try {
    const { volunteerId, note, reason, override, overrideReason } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    const targetStatus = volunteerId ? 'assigned' : 'reported';

    await transitionIncident(incident, targetStatus, req.user, {
      volunteerId,
      note: sanitize(note || ''),
      reason: sanitize(reason || ''),
      override,
      overrideReason: sanitize(overrideReason || ''),
    });

    await incident.populate('reportedBy', 'name role email');
    await incident.populate('assignedTo', 'name role phone email');
    await incident.populate('zone', 'name status');

    res.json({ success: true, data: incident });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message,
      allowedStates: err.allowedStates,
      currentStatus: err.currentStatus,
      requiresOverride: err.requiresOverride,
    });
  }
};

/**
 * PATCH /api/incidents/:id/status
 * State progression (accepted, on-the-way, arrived, resolved, cancelled).
 */
export const updateIncidentStatus = async (req, res) => {
  try {
    const { status, note, reason, overrideReason } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    await transitionIncident(incident, status, req.user, {
      note: sanitize(note || ''),
      reason: sanitize(reason || ''),
      overrideReason: sanitize(overrideReason || ''),
    });

    await incident.populate('reportedBy', 'name role email');
    await incident.populate('assignedTo', 'name role phone email');
    await incident.populate('zone', 'name status');

    res.json({ success: true, data: incident });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message,
      allowedStates: err.allowedStates,
      currentStatus: err.currentStatus,
    });
  }
};

/**
 * PATCH /api/incidents/:id/escalate
 * Priority escalation for critical situations.
 */
export const escalateIncident = async (req, res) => {
  try {
    const { priority = 'critical', reason } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    const hasAssignPerm = await canManageEvent(req.user, { _id: incident.event }, 'incident:assign');
    const isReporter = String(incident.reportedBy?._id || incident.reportedBy) === String(req.user._id);

    if (!hasAssignPerm && !isReporter) {
      return res.status(403).json({ success: false, message: 'Not authorized to escalate this incident' });
    }

    const cleanReason = sanitize(reason || 'Urgent situation escalation');
    incident.priority = priority;
    incident.escalated = true;
    incident.escalatedAt = new Date();
    incident.escalatedBy = req.user._id;
    incident.escalationReason = cleanReason;

    incident.timeline.push({
      status: incident.status,
      note: `Escalated to ${priority.toUpperCase()}: ${cleanReason}`,
      actor: req.user._id,
      updatedBy: req.user._id,
      at: new Date(),
      timestamp: new Date(),
      reason: cleanReason,
    });

    await incident.save();
    await incident.populate('reportedBy', 'name role email');
    await incident.populate('assignedTo', 'name role phone email');
    await incident.populate('zone', 'name status');

    io.to(`event:${incident.event}:ops`).emit('incident:updated', incident);
    io.to(`event:${incident.event}:ops`).emit('incident:alert', {
      incidentId: incident._id,
      title: incident.title,
      priority: incident.priority,
      reason: cleanReason,
    });

    await recordAudit({
      event: incident.event,
      user: req.user,
      action: 'incident:escalate',
      entityType: 'Incident',
      entityId: incident._id,
      summary: `Escalated incident "${incident.title}" to ${priority.toUpperCase()}`,
      after: { priority, reason: cleanReason },
      req,
    });

    res.json({ success: true, data: incident });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
