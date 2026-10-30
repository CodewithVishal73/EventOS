import Volunteer from '../models/Volunteer.model.js';
import Event from '../models/Event.model.js';
import Incident from '../models/Incident.model.js';
import Zone from '../models/Zone.model.js';
import EventStaff from '../models/EventStaff.model.js';
import { io } from '../socket/io.js';
import { canManageEvent } from '../services/eventAccess.service.js';

/**
 * GET /api/organizer/events/:id/volunteers or GET /api/volunteers?eventId=
 * Returns volunteers for an event with availability, zone, and current incident.
 */
export const getVolunteers = async (req, res) => {
  try {
    const eventId = req.params.id || req.query.eventId;
    const { availability, zone } = req.query;

    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Requires volunteer:manage or incident:view
    const canView =
      (await canManageEvent(req.user, event, 'volunteer:manage')) ||
      (await canManageEvent(req.user, event, 'incident:view'));

    if (!canView) {
      return res.status(403).json({ success: false, message: 'Not authorized to view volunteers for this event' });
    }

    // Ensure staff with volunteer role have Volunteer documents
    const volunteerStaff = await EventStaff.find({
      event: event._id,
      role: { $in: ['volunteer', 'ops'] },
    });

    for (const staff of volunteerStaff) {
      const exists = await Volunteer.exists({ event: event._id, user: staff.user });
      if (!exists) {
        await Volunteer.create({
          event: event._id,
          user: staff.user,
          availability: 'available',
        });
      }
    }

    const filter = { event: eventId };
    if (availability) filter.availability = availability;
    if (zone) filter.zone = zone;

    const volunteers = await Volunteer.find(filter)
      .populate('user', 'name email phone role')
      .populate('zone', 'name status')
      .populate('currentIncident', 'title status type priority')
      .sort({ availability: 1, updatedAt: -1 });

    res.json({ success: true, data: volunteers });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/incidents/:incidentId/suggestions
 * GET /api/organizer/events/:id/volunteers/suggestions?incidentId=...
 *
 * Automatic ranking of volunteers for an incident:
 * 1. Available volunteers in the same zone first, least busy.
 * 2. Available volunteers in other / floating zones.
 * 3. Busy volunteers (same zone first).
 * 4. Offline volunteers last.
 */
export const getVolunteerSuggestions = async (req, res) => {
  try {
    const eventId = req.params.id || req.query.eventId;
    const incidentId = req.params.incidentId || req.query.incidentId;

    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canAssign = await canManageEvent(req.user, event, 'incident:assign');
    if (!canAssign) {
      return res.status(403).json({ success: false, message: 'Not authorized to view assignment suggestions' });
    }

    let targetZoneId = null;
    let incident = null;

    if (incidentId) {
      incident = await Incident.findById(incidentId);
      if (incident && incident.zone) {
        targetZoneId = String(incident.zone);
      }
    }

    // Ensure staff with volunteer role are registered in Volunteer collection
    const volunteerStaff = await EventStaff.find({
      event: event._id,
      role: { $in: ['volunteer', 'ops'] },
    });

    for (const staff of volunteerStaff) {
      const exists = await Volunteer.exists({ event: event._id, user: staff.user });
      if (!exists) {
        await Volunteer.create({
          event: event._id,
          user: staff.user,
          availability: 'available',
        });
      }
    }

    const volunteers = await Volunteer.find({ event: event._id })
      .populate('user', 'name email phone role')
      .populate('zone', 'name status')
      .populate('currentIncident', 'title status type priority');

    const ranked = volunteers.map((vol) => {
      let score = 0;
      let reasons = [];

      // 1. Availability score
      if (vol.availability === 'available') {
        score += 100;
        reasons.push('Available');
      } else if (vol.availability === 'busy') {
        score += 30;
        reasons.push('Currently Busy');
      } else {
        score += 0;
        reasons.push('Offline');
      }

      // 2. Zone proximity match
      const volZoneId = vol.zone?._id ? String(vol.zone._id) : vol.zone ? String(vol.zone) : null;
      if (targetZoneId && volZoneId && volZoneId === targetZoneId) {
        score += 50;
        reasons.push(`Same Zone (${vol.zone?.name || 'Assigned Zone'})`);
      } else if (!volZoneId) {
        score += 20;
        reasons.push('Floating (Any Zone)');
      } else {
        score += 5;
        if (vol.zone?.name) {
          reasons.push(`Other Zone (${vol.zone.name})`);
        }
      }

      // 3. Workload penalty
      if (vol.currentIncident) {
        score -= 20;
      }

      return {
        _id: vol._id,
        user: vol.user,
        availability: vol.availability,
        zone: vol.zone,
        zoneName: vol.zoneName || vol.zone?.name || 'Floating',
        currentIncident: vol.currentIncident,
        score,
        matchReason: reasons.join(' • '),
        isSameZone: Boolean(targetZoneId && volZoneId === targetZoneId),
      };
    });

    // Sort descending by score
    ranked.sort((a, b) => b.score - a.score);

    res.json({
      success: true,
      data: ranked,
      incident: incident
        ? {
            _id: incident._id,
            title: incident.title,
            priority: incident.priority,
            zone: incident.zone,
            zoneName: incident.zoneName,
          }
        : null,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PATCH /api/volunteers/:id/availability or PATCH /api/volunteers/me/availability
 * Volunteer updates their own availability and optional zone.
 */
export const updateAvailability = async (req, res) => {
  try {
    const { availability, zone, zoneName } = req.body;
    const targetId = req.params.id;

    const VALID_AVAIL = ['available', 'busy', 'offline'];
    if (availability && !VALID_AVAIL.includes(availability)) {
      return res.status(400).json({
        success: false,
        message: `Invalid availability status. Allowed: ${VALID_AVAIL.join(', ')}`,
      });
    }

    let volunteer;
    if (targetId === 'me' || !targetId) {
      const eventId = req.body.eventId || req.query.eventId;
      volunteer = await Volunteer.findOne({
        user: req.user._id,
        ...(eventId ? { event: eventId } : {}),
      });
    } else {
      volunteer = await Volunteer.findById(targetId);
    }

    if (!volunteer) {
      // Check if user is event staff and create volunteer document
      const eventId = req.body.eventId || req.query.eventId;
      if (eventId) {
        volunteer = await Volunteer.create({
          user: req.user._id,
          event: eventId,
          availability: availability || 'available',
        });
      } else {
        return res.status(404).json({ success: false, message: 'Volunteer record not found' });
      }
    }

    const isSelf = String(volunteer.user) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    const isManager = await canManageEvent(req.user, { _id: volunteer.event }, 'volunteer:manage');

    if (!isSelf && !isAdmin && !isManager) {
      return res.status(403).json({
        success: false,
        message: 'Volunteers can only update their own availability',
      });
    }

    if (availability) volunteer.availability = availability;
    if (zone !== undefined) {
      volunteer.zone = zone || null;
      if (zone) {
        const zoneDoc = await Zone.findById(zone);
        if (zoneDoc) volunteer.zoneName = zoneDoc.name;
      } else {
        volunteer.zoneName = '';
      }
    }
    if (zoneName !== undefined && !volunteer.zoneName) {
      volunteer.zoneName = zoneName;
    }

    await volunteer.save();
    await volunteer.populate('user', 'name email phone');
    await volunteer.populate('zone', 'name status');
    await volunteer.populate('currentIncident', 'title status priority');

    // Emit realtime updates
    io.to(`event:${volunteer.event}:ops`).emit('volunteer:updated', volunteer);
    io.to(`user:${volunteer.user._id || volunteer.user}`).emit('volunteer:updated', volunteer);

    res.json({ success: true, data: volunteer });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
