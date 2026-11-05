import EventStaff from '../models/EventStaff.model.js';
import Volunteer from '../models/Volunteer.model.js';
import { canManageEvent } from './eventAccess.service.js';
import { io } from '../socket/io.js';
import { recordAudit } from './auditLog.service.js';
import notificationService from './notification.service.js';

export const INCIDENT_TRANSITIONS = {
  reported: ['assigned', 'cancelled'],
  assigned: ['accepted', 'assigned', 'cancelled', 'reported'], // 'assigned' for reassignment, 'reported' for unassign/decline
  accepted: ['on-the-way', 'cancelled'],
  'on-the-way': ['arrived'],
  arrived: ['resolved'],
  resolved: [],
  cancelled: [],
};

/**
 * Validates and executes an incident status transition.
 * Single source of truth for the incident workflow state machine.
 *
 * @param {object} incident Mongoose Incident document
 * @param {string} targetStatus Target status
 * @param {object} actor User object performing transition
 * @param {object} [options] { note, volunteerId, reason, override, overrideReason }
 * @returns {Promise<object>} updated incident
 */
export async function transitionIncident(incident, targetStatus, actor, options = {}) {
  const currentStatus = incident.status;
  const {
    note = '',
    volunteerId = null,
    reason = '',
    override = false,
    overrideReason = '',
  } = options;

  // 1. Check if transition is valid in the state machine
  const allowed = INCIDENT_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    const error = new Error(
      `Cannot transition incident from '${currentStatus}' to '${targetStatus}'. Allowed next states: ${
        allowed.length ? allowed.join(', ') : 'none (terminal state)'
      }`
    );
    error.statusCode = 409;
    error.allowedStates = allowed;
    error.currentStatus = currentStatus;
    throw error;
  }

  const isAssignee =
    incident.assignedTo &&
    String(incident.assignedTo._id || incident.assignedTo) === String(actor._id);
  const isReporter =
    String(incident.reportedBy._id || incident.reportedBy) === String(actor._id);

  let isOverrideAction = false;
  let recordedReason = reason;
  let prevVolunteerId = null;

  // 2. Validate actor permissions & transition-specific business rules
  if (targetStatus === 'assigned') {
    // Requires incident:assign permission
    const hasAssignPerm = await canManageEvent(actor, { _id: incident.event }, 'incident:assign');
    if (!hasAssignPerm) {
      const err = new Error('Not authorized to assign incidents');
      err.statusCode = 403;
      throw err;
    }

    if (!volunteerId) {
      const err = new Error('Volunteer ID is required for assignment');
      err.statusCode = 400;
      throw err;
    }

    // Resolve target User ID and Volunteer document (volunteerId can be user ID or volunteer doc ID)
    let targetUserId = volunteerId;
    let [staffRecord, volunteerRecord] = await Promise.all([
      EventStaff.findOne({ event: incident.event, user: volunteerId }),
      Volunteer.findOne({ event: incident.event, user: volunteerId }),
    ]);

    if (!volunteerRecord) {
      const byDocId = await Volunteer.findOne({ event: incident.event, _id: volunteerId });
      if (byDocId) {
        volunteerRecord = byDocId;
        targetUserId = byDocId.user;
        staffRecord = await EventStaff.findOne({ event: incident.event, user: targetUserId });
      }
    }

    if (!staffRecord && !volunteerRecord) {
      const err = new Error('Assignee is not staff or volunteer for this event');
      err.statusCode = 400;
      throw err;
    }

    // Reassignment check: only allowed if currentStatus is 'assigned'
    const isReassign = currentStatus === 'assigned';
    if (isReassign) {
      if (!reason && !note && !overrideReason) {
        const err = new Error('A reason is required to reassign this incident');
        err.statusCode = 400;
        throw err;
      }
      recordedReason = reason || overrideReason || note;
    }

    // Check volunteer availability
    if (volunteerRecord && volunteerRecord.availability !== 'available') {
      const isOverrideAssignment = override || Boolean(overrideReason);
      if (!isOverrideAssignment) {
        const err = new Error(
          `Volunteer is currently ${volunteerRecord.availability}. An override with explicit reason is required to assign anyway.`
        );
        err.statusCode = 400;
        err.requiresOverride = true;
        throw err;
      }
      isOverrideAction = true;
      recordedReason = overrideReason || reason || 'Organizer override for unavailable volunteer';
    }

    // If reassigning, free previously assigned volunteer
    if (
      incident.assignedTo &&
      String(incident.assignedTo._id || incident.assignedTo) !== String(targetUserId)
    ) {
      prevVolunteerId = String(incident.assignedTo._id || incident.assignedTo);
      await Volunteer.findOneAndUpdate(
        { user: prevVolunteerId, event: incident.event },
        { availability: 'available', currentIncident: null }
      );
    }

    incident.assignedTo = targetUserId;
    incident.status = 'assigned';

    // Synchronize target volunteer model availability
    await Volunteer.findOneAndUpdate(
      { user: targetUserId, event: incident.event },
      { availability: 'busy', currentIncident: incident._id },
      { upsert: true }
    );
  } else if (targetStatus === 'reported') {
    // Unassign or volunteer decline
    const hasAssignPerm = await canManageEvent(actor, { _id: incident.event }, 'incident:assign');
    if (!isAssignee && !hasAssignPerm) {
      const err = new Error('Not authorized to decline or unassign this incident');
      err.statusCode = 403;
      throw err;
    }

    if (reason || overrideReason || note) {
      recordedReason = reason || overrideReason || note;
    }

    // Free volunteer
    if (incident.assignedTo) {
      prevVolunteerId = String(incident.assignedTo._id || incident.assignedTo);
      await Volunteer.findOneAndUpdate(
        { user: prevVolunteerId, event: incident.event },
        { availability: 'available', currentIncident: null }
      );
    }

    incident.assignedTo = null;
    incident.assignedAt = null;
    incident.status = 'reported';
  } else if (targetStatus === 'cancelled') {
    // Cancel allowed if user has incident:assign OR if reporter while still in 'reported' status
    const hasAssignPerm = await canManageEvent(actor, { _id: incident.event }, 'incident:assign');
    const canCancelAsReporter = isReporter && currentStatus === 'reported';

    if (!hasAssignPerm && !canCancelAsReporter) {
      const err = new Error('Not authorized to cancel this incident');
      err.statusCode = 403;
      throw err;
    }

    if (reason || overrideReason) {
      recordedReason = reason || overrideReason;
    }

    // If previously assigned, free volunteer
    if (incident.assignedTo) {
      prevVolunteerId = String(incident.assignedTo._id || incident.assignedTo);
      await Volunteer.findOneAndUpdate(
        { user: prevVolunteerId, event: incident.event },
        { availability: 'available', currentIncident: null }
      );
    }

    incident.status = 'cancelled';
  } else {
    // Lifecycle progression: accepted, on-the-way, arrived, resolved
    if (!isAssignee) {
      // Must be an organizer with incident:assign overriding volunteer progression
      const hasAssignPerm = await canManageEvent(actor, { _id: incident.event }, 'incident:assign');
      if (!hasAssignPerm) {
        const err = new Error('Only the assigned volunteer can advance this incident status');
        err.statusCode = 403;
        throw err;
      }

      // Explicit override reason required
      const explicitReason = overrideReason || reason || note;
      if (!explicitReason || !explicitReason.trim()) {
        const err = new Error(
          'An explicit reason is required when an organizer overrides volunteer progression'
        );
        err.statusCode = 400;
        throw err;
      }

      isOverrideAction = true;
      recordedReason = explicitReason.trim();
    }

    // Resolve requirement: resolution note is required
    if (targetStatus === 'resolved') {
      const resolution = (note || reason || '').trim();
      if (!resolution) {
        const err = new Error('A resolution note is required to resolve an incident');
        err.statusCode = 400;
        throw err;
      }
      incident.resolvedAt = new Date();
      incident.resolutionNote = resolution;

      // Free volunteer
      if (incident.assignedTo) {
        prevVolunteerId = String(incident.assignedTo._id || incident.assignedTo);
        await Volunteer.findOneAndUpdate(
          { user: prevVolunteerId, event: incident.event },
          { availability: 'available', currentIncident: null }
        );
      }
    }

    incident.status = targetStatus;
  }

  // 3. Record timeline entry
  const now = new Date();
  incident.timeline.push({
    status: targetStatus,
    note: note || (recordedReason ? `${targetStatus.toUpperCase()}: ${recordedReason}` : `Status updated to ${targetStatus}`),
    actor: actor._id,
    updatedBy: actor._id,
    at: now,
    timestamp: now,
    override: isOverrideAction,
    reason: recordedReason || '',
  });

  await incident.save();

  // Audit recording
  const auditAction =
    targetStatus === 'assigned'
      ? (currentStatus === 'assigned' ? 'incident:reassign' : 'incident:assign')
      : targetStatus === 'cancelled'
      ? 'incident:cancel'
      : targetStatus === 'resolved'
      ? 'incident:resolve'
      : isOverrideAction
      ? 'incident:override'
      : 'incident:status';

  await recordAudit({
    event: incident.event,
    user: actor,
    action: auditAction,
    entityType: 'Incident',
    entityId: incident._id,
    summary: `${auditAction.replace(':', ' ').toUpperCase()}: "${incident.title}"${recordedReason ? ` - ${recordedReason}` : ''}`,
    before: { status: currentStatus, assignedTo: prevVolunteerId },
    after: { status: targetStatus, assignedTo: incident.assignedTo, note: note || recordedReason },
  });

  // 4. Emit realtime Socket.IO updates
  try {
    const eventRoom = `event:${incident.event}:ops`;
    io.to(eventRoom).emit('incident:updated', incident);

    if (incident.reportedBy) {
      const reporterId = String(incident.reportedBy._id || incident.reportedBy);
      io.to(`user:${reporterId}`).emit('incident:updated', incident);
    }

    if (incident.assignedTo) {
      const assigneeId = String(incident.assignedTo._id || incident.assignedTo);
      io.to(`user:${assigneeId}`).emit('incident:updated', incident);
      io.to(`user:${assigneeId}`).emit('volunteer:updated', {
        event: incident.event,
        availability: targetStatus === 'resolved' || targetStatus === 'cancelled' ? 'available' : 'busy',
        currentIncident: targetStatus === 'resolved' || targetStatus === 'cancelled' ? null : incident._id,
      });
    }

    if (prevVolunteerId && prevVolunteerId !== String(incident.assignedTo?._id || incident.assignedTo)) {
      io.to(`user:${prevVolunteerId}`).emit('volunteer:updated', {
        event: incident.event,
        availability: 'available',
        currentIncident: null,
      });
    }
  } catch {
    // Non-fatal if socket fails during headless unit tests
  }

  // 5. Automatic Notifications (Prompt 16)
  try {
    // Notify reporter on status changes
    if (incident.reportedBy && targetStatus !== currentStatus) {
      const reporterId = incident.reportedBy._id || incident.reportedBy;
      notificationService.sendNotification({
        event: incident.event,
        kind: 'incident-update',
        title: `Incident Update: ${incident.title}`,
        body: `Your incident report is now marked as "${targetStatus}".`,
        link: { type: 'incident', id: String(incident._id) },
        audience: { type: 'specific-users', userIds: [reporterId] },
        priority: 'normal',
        source: { type: 'incident', id: String(incident._id) },
      }).catch((e) => console.error('[Incident Notification Error]:', e.message));
    }

    // Notify assigned volunteer
    if (targetStatus === 'assigned' && incident.assignedTo) {
      const assigneeId = incident.assignedTo._id || incident.assignedTo;
      notificationService.sendNotification({
        event: incident.event,
        kind: 'assignment',
        title: `Incident Assigned: ${incident.title}`,
        body: `You have been assigned to incident "${incident.title}" (Priority: ${incident.priority}).`,
        link: { type: 'incident', id: String(incident._id) },
        audience: { type: 'specific-users', userIds: [assigneeId] },
        priority: incident.priority === 'critical' ? 'urgent' : 'normal',
        source: { type: 'incident', id: String(incident._id) },
      }).catch((e) => console.error('[Incident Assignment Notification Error]:', e.message));
    }
  } catch {
    // Non-fatal
  }

  return incident;
}
