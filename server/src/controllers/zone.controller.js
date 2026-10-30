import Zone from '../models/Zone.model.js';
import Event from '../models/Event.model.js';
import { io } from '../socket/io.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';
import { recordAudit } from '../services/auditLog.service.js';

export const getZones = async (req, res) => {
  try {
    const { eventId } = req.query;
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'eventId query parameter is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const visible = await canViewEvent(req.user, event);
    if (!visible) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const zones = await Zone.find({ event: eventId })
      .populate('assignedVolunteers', 'name email phone')
      .populate('statusHistory.changedBy', 'name email')
      .sort({ name: 1 });

    res.json({ success: true, data: zones });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createZone = async (req, res) => {
  try {
    const eventId = req.params.eventId || req.query.eventId || req.body.event;
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'Target event ID is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const canManage = await canManageEvent(req.user, event, 'zone:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage zones' });

    const zone = await Zone.create({
      name: req.body.name,
      description: req.body.description || '',
      coordinates: req.body.coordinates || [],
      color: req.body.color || '#4CAF50',
      status: req.body.status || 'normal',
      capacity: req.body.capacity || 500,
      currentOccupancy: req.body.currentOccupancy || 0,
      position: req.body.position || { x: 0, y: 0, width: 100, height: 100 },
      event: event._id,
      statusHistory: [
        {
          status: req.body.status || 'normal',
          changedBy: req.user._id,
          reason: 'Initial zone creation',
          timestamp: new Date(),
        },
      ],
    });

    io.to(`event:${zone.event}:ops`).emit('zone:updated', zone);
    io.to(`event:${zone.event}`).emit('zone:updated', zone);

    await recordAudit({
      event: zone.event,
      user: req.user,
      action: 'zone:create',
      entityType: 'Zone',
      entityId: zone._id,
      summary: `Created venue zone "${zone.name}"`,
      after: { name: zone.name, status: zone.status },
      req,
    });

    res.status(201).json({ success: true, data: zone });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateZone = async (req, res) => {
  try {
    const zone = await Zone.findById(req.params.id);
    if (!zone) return res.status(404).json({ success: false, message: 'Zone not found' });

    const canManage = await canManageEvent(req.user, { _id: zone.event }, 'zone:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage zones' });

    if (req.body.status && req.body.status !== zone.status) {
      const VALID_STATUSES = ['normal', 'warning', 'critical'];
      if (!VALID_STATUSES.includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid zone status. Allowed: ${VALID_STATUSES.join(', ')}`,
        });
      }

      zone.statusHistory.push({
        status: req.body.status,
        changedBy: req.user._id,
        reason: req.body.reason || '',
        timestamp: new Date(),
      });
      zone.status = req.body.status;
    }

    if (req.body.name) zone.name = req.body.name;
    if (req.body.description !== undefined) zone.description = req.body.description;
    if (req.body.color) zone.color = req.body.color;
    if (req.body.capacity !== undefined) zone.capacity = req.body.capacity;
    if (req.body.currentOccupancy !== undefined) zone.currentOccupancy = req.body.currentOccupancy;
    if (req.body.coordinates) zone.coordinates = req.body.coordinates;

    await zone.save();

    // Emits realtime events to both ops room and public event room
    io.to(`event:${zone.event}:ops`).emit('zone:updated', zone);
    io.to(`event:${zone.event}`).emit('zone:updated', zone);

    res.json({ success: true, data: zone });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateZoneStatus = async (req, res) => {
  try {
    const { status, reason } = req.body;
    const VALID_STATUSES = ['normal', 'warning', 'critical'];
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`,
      });
    }

    const zone = await Zone.findById(req.params.id);
    if (!zone) return res.status(404).json({ success: false, message: 'Zone not found' });

    const canManage = await canManageEvent(req.user, { _id: zone.event }, 'zone:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage zones' });

    zone.statusHistory.push({
      status,
      changedBy: req.user._id,
      reason: reason || '',
      timestamp: new Date(),
    });

    const prevStatus = zone.status;
    zone.status = status;
    await zone.save();

    io.to(`event:${zone.event}:ops`).emit('zone:updated', zone);
    io.to(`event:${zone.event}`).emit('zone:updated', zone);

    await recordAudit({
      event: zone.event,
      user: req.user,
      action: 'zone:status',
      entityType: 'Zone',
      entityId: zone._id,
      summary: `Updated zone "${zone.name}" status from ${prevStatus} to ${status}${reason ? ` (${reason})` : ''}`,
      before: { status: prevStatus },
      after: { status, reason },
      req,
    });

    res.json({ success: true, data: zone });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const deleteZone = async (req, res) => {
  try {
    const zone = await Zone.findById(req.params.id);
    if (!zone) return res.status(404).json({ success: false, message: 'Zone not found' });

    const canManage = await canManageEvent(req.user, { _id: zone.event }, 'zone:manage');
    if (!canManage) return res.status(403).json({ success: false, message: 'Not authorized to manage zones' });

    await Zone.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Zone deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
