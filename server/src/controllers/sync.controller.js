/**
 * server/src/controllers/sync.controller.js
 * Honest offline operations sync engine with per-user idempotency,
 * per-operation authorization, and structured conflict handling.
 *
 * Supported operation types:
 * - incident:create
 * - incident:status (volunteer lifecycle advancement)
 * - checkin:create (gate check-in scanner)
 * - availability:update (volunteer availability)
 */
import SyncOperation from '../models/SyncOperation.model.js';
import Incident from '../models/Incident.model.js';
import Event from '../models/Event.model.js';
import Registration from '../models/Registration.model.js';
import Volunteer from '../models/Volunteer.model.js';
import UserAgendaItem from '../models/UserAgendaItem.model.js';
import SubEvent from '../models/SubEvent.model.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';
import { recordAudit } from '../services/auditLog.service.js';

// Allowed fields for incident creation
const INCIDENT_ALLOWED_FIELDS = ['event', 'type', 'priority', 'title', 'description', 'location', 'zoneName', 'zone'];

function pickAllowed(obj, allowedKeys) {
  return allowedKeys.reduce((acc, key) => {
    if (Object.prototype.hasOwnProperty.call(obj, key)) acc[key] = obj[key];
    return acc;
  }, {});
}

// Lifecycle transitions for incidents
const ALLOWED_INCIDENT_TRANSITIONS = {
  reported: ['assigned', 'cancelled'],
  assigned: ['accepted', 'cancelled'],
  accepted: ['on-the-way', 'cancelled'],
  'on-the-way': ['arrived'],
  arrived: ['resolved'],
  resolved: [],
  cancelled: [],
};

const SUPPORTED_OPS = [
  'incident:create',
  'incident:status',
  'checkin:create',
  'availability:update',
  'agenda:add',
  'agenda:remove',
];

/**
 * POST /api/sync
 * Receives a batch of offline operations from the client sync queue.
 */
export const syncOperations = async (req, res) => {
  try {
    const { operations } = req.body;
    if (!Array.isArray(operations) || operations.length === 0) {
      return res.status(400).json({ success: false, message: 'No operations provided' });
    }

    const results = [];

    for (const op of operations) {
      if (!op.operationId) continue;

      // ── Idempotency: uniqueness is strictly per-user ──
      const existing = await SyncOperation.findOne({ user: req.user._id, operationId: op.operationId });
      if (existing) {
        results.push({
          operationId: op.operationId,
          status: existing.status,
          idempotent: true,
          note: 'Already processed',
          ...(existing.error ? { reason: existing.error } : {}),
        });
        continue;
      }

      // Normalize operation type: supports op.type or op.entity / op.entityType + op.action
      const rawEntity = op.entityType || op.entity;
      let opType = op.type;
      if (!opType && rawEntity) {
        opType = op.action ? `${rawEntity}:${op.action}` : rawEntity;
      }

      const entityType = rawEntity || (opType ? opType.split(':')[0] : 'unknown');
      const action = op.action || (opType && opType.includes(':') ? opType.split(':')[1] : 'create');

      // ── Reject unsupported operation types honestly ──
      if (!SUPPORTED_OPS.includes(opType)) {
        try {
          await SyncOperation.create({
            operationId: op.operationId,
            user: req.user._id,
            entityType: ['incident', 'schedule', 'zone', 'profile', 'checkin', 'availability', 'agenda'].includes(entityType)
              ? entityType
              : 'incident',
            action: ['create', 'update', 'delete', 'status', 'add', 'remove', 'unknown'].includes(action) ? action : 'unknown',
            payload: op.payload,
            status: 'rejected',
            clientTimestamp: new Date(op.clientTimestamp || Date.now()),
            error: `Unsupported operation '${opType || entityType}'`,
          });
        } catch {
          // ignore duplicate key on race
        }

        results.push({
          operationId: op.operationId,
          status: 'rejected',
          reason: `Unsupported operation '${opType || entityType}'. Supported: ${SUPPORTED_OPS.join(', ')}.`,
        });
        continue;
      }

      // Initialize sync log entry
      let syncOp;
      try {
        syncOp = await SyncOperation.create({
          operationId: op.operationId,
          user: req.user._id,
          entityType: entityType,
          action: action,
          payload: op.payload,
          status: 'pending',
          clientTimestamp: new Date(op.clientTimestamp || Date.now()),
        });
      } catch (createErr) {
        // In case of rapid concurrent retry
        results.push({ operationId: op.operationId, status: 'rejected', reason: createErr.message });
        continue;
      }

      try {
        // ── 1. Operation: incident:create ────────────────────────────────────
        if (opType === 'incident:create') {
          const safePayload = pickAllowed(op.payload || {}, INCIDENT_ALLOWED_FIELDS);
          const eventId = safePayload.event || op.eventId;
          safePayload.event = eventId;

          const event = await Event.findById(eventId);
          if (!event) {
            syncOp.status = 'rejected';
            syncOp.error = 'Event not found';
          } else {
            const visible = await canViewEvent(req.user, event);
            if (!visible) {
              syncOp.status = 'rejected';
              syncOp.error = 'Event not accessible';
            } else {
              const isStaff = await canManageEvent(req.user, event, 'incident:view');
              if (!isStaff) {
                const isRegistered = await Registration.exists({
                  event: event._id,
                  user: req.user._id,
                  status: 'registered',
                });
                if (!isRegistered) {
                  syncOp.status = 'rejected';
                  syncOp.error = 'Must be registered for the event to report incidents';
                }
              }

              if (syncOp.status === 'pending') {
                const created = await Incident.create({
                  ...safePayload,
                  reportedBy: req.user._id,
                  status: 'reported',
                  timeline: [
                    {
                      status: 'reported',
                      note: 'Offline incident synced',
                      updatedBy: req.user._id,
                      timestamp: new Date(op.clientTimestamp || Date.now()),
                    },
                  ],
                });
                syncOp.status = 'applied';
                syncOp.entityId = created._id.toString();
              }
            }
          }
        }

        // ── 2. Operation: incident:status (Volunteer advancement) ────────────
        else if (opType === 'incident:status') {
          const incidentId = op.payload?.incidentId || op.entityId;
          const targetStatus = op.payload?.status;
          const note = op.payload?.note;
          if (!incidentId || !targetStatus) {
            syncOp.status = 'rejected';
            syncOp.error = 'incidentId and status are required';
          } else {
            const incident = await Incident.findById(incidentId);
            if (!incident) {
              syncOp.status = 'rejected';
              syncOp.error = 'Incident not found';
            } else {
              const event = await Event.findById(incident.event);
              const isAssignedVolunteer =
                incident.assignedTo && incident.assignedTo.toString() === req.user._id.toString();
              const canManage = await canManageEvent(req.user, event, 'incident:assign');

              if (!isAssignedVolunteer && !canManage) {
                syncOp.status = 'rejected';
                syncOp.error = 'Not authorized to advance this incident';
              } else {
                // Conflict detection: incident already resolved or cancelled
                if (['resolved', 'cancelled'].includes(incident.status)) {
                  syncOp.status = 'conflict';
                  syncOp.error = `Incident is already ${incident.status}`;
                  await syncOp.save();

                  results.push({
                    operationId: op.operationId,
                    status: 'conflict',
                    reason: syncOp.error,
                    serverState: {
                      status: incident.status,
                      resolvedAt: incident.resolvedAt,
                    },
                  });
                  continue;
                }

                // Transition validation
                const allowedNext = ALLOWED_INCIDENT_TRANSITIONS[incident.status] || [];
                if (!allowedNext.includes(targetStatus)) {
                  syncOp.status = 'rejected';
                  syncOp.error = `Invalid status transition from '${incident.status}' to '${targetStatus}'`;
                } else {
                  incident.status = targetStatus;
                  if (targetStatus === 'resolved') {
                    incident.resolvedAt = new Date();
                    incident.resolutionNote = note || 'Resolved via offline sync';
                  }

                  incident.timeline.push({
                    status: targetStatus,
                    note: note || `Status updated to ${targetStatus} (synced)`,
                    updatedBy: req.user._id,
                    timestamp: new Date(op.clientTimestamp || Date.now()),
                  });

                  await incident.save();
                  syncOp.status = 'applied';
                  syncOp.entityId = incident._id.toString();
                }
              }
            }
          }
        }

        // ── 3. Operation: checkin:create (Gate Scanner) ─────────────────────
        else if (opType === 'checkin:create') {
          const { ticketId } = op.payload || {};
          const eventId = op.eventId || op.payload?.eventId;

          if (!ticketId || !eventId) {
            syncOp.status = 'rejected';
            syncOp.error = 'ticketId and eventId are required for checkin';
          } else {
            const event = await Event.findById(eventId);
            if (!event) {
              syncOp.status = 'rejected';
              syncOp.error = 'Event not found';
            } else {
              const canScan = await canManageEvent(req.user, event, 'checkin:scan');
              if (!canScan) {
                syncOp.status = 'rejected';
                syncOp.error = 'Not authorized for gate check-in on this event';
              } else {
                const registration = await Registration.findOne({ ticketId, event: event._id });
                if (!registration) {
                  syncOp.status = 'rejected';
                  syncOp.error = 'Ticket registration not found for this event';
                } else if (registration.checkedInAt) {
                  // Conflict: ticket already checked in by someone else
                  syncOp.status = 'conflict';
                  syncOp.error = 'Ticket already checked in';
                  await syncOp.save();

                  results.push({
                    operationId: op.operationId,
                    status: 'conflict',
                    reason: syncOp.error,
                    serverState: {
                      ticketId: registration.ticketId,
                      checkedInAt: registration.checkedInAt,
                    },
                  });
                  continue;
                } else {
                  registration.checkedInAt = new Date(op.clientTimestamp || Date.now());
                  await registration.save();
                  syncOp.status = 'applied';
                  syncOp.entityId = registration._id.toString();

                  await recordAudit({
                    event: event._id,
                    user: req.user,
                    action: 'checkin:create',
                    entityType: 'Registration',
                    entityId: registration._id,
                    summary: `Checked in attendee via offline sync (ticket: ${registration.ticketId})`,
                    after: { checkedInAt: registration.checkedInAt },
                    req,
                  });
                }
              }
            }
          }
        }

        // ── 4. Operation: availability:update (Volunteer availability) ───────
        else if (opType === 'availability:update') {
          const { availability } = op.payload || {};
          const eventId = op.eventId || op.payload?.eventId;

          const VALID_AVAIL = ['available', 'busy', 'offline'];
          if (!VALID_AVAIL.includes(availability)) {
            syncOp.status = 'rejected';
            syncOp.error = `Invalid availability. Allowed: ${VALID_AVAIL.join(', ')}`;
          } else {
            const volunteer = await Volunteer.findOneAndUpdate(
              { user: req.user._id, ...(eventId ? { event: eventId } : {}) },
              { availability },
              { new: true }
            );

            if (!volunteer) {
              syncOp.status = 'rejected';
              syncOp.error = 'Volunteer assignment record not found';
            } else {
              syncOp.status = 'applied';
              syncOp.entityId = volunteer._id.toString();
            }
          }
        }

        // ── 5. Operation: agenda:add (Save session to personal agenda) ──────
        else if (opType === 'agenda:add') {
          const eventId = op.eventId || op.payload?.eventId;
          const subEventId = op.payload?.subEventId || op.entityId;

          if (!eventId || !subEventId) {
            syncOp.status = 'rejected';
            syncOp.error = 'eventId and subEventId are required';
          } else {
            const event = await Event.findById(eventId);
            if (!event || !(await canViewEvent(req.user, event))) {
              syncOp.status = 'rejected';
              syncOp.error = 'Event not accessible';
            } else {
              const subEvent = await SubEvent.findOne({ _id: subEventId, event: eventId });
              if (!subEvent) {
                syncOp.status = 'rejected';
                syncOp.error = 'Session not found for this event';
              } else {
                const item = await UserAgendaItem.findOneAndUpdate(
                  { user: req.user._id, subEvent: subEventId },
                  { $setOnInsert: { event: eventId, createdAt: new Date() } },
                  { upsert: true, new: true }
                );
                syncOp.status = 'applied';
                syncOp.entityId = item._id.toString();
              }
            }
          }
        }

        // ── 6. Operation: agenda:remove (Remove session from agenda) ────────
        else if (opType === 'agenda:remove') {
          const eventId = op.eventId || op.payload?.eventId;
          const subEventId = op.payload?.subEventId || op.entityId;

          if (!eventId || !subEventId) {
            syncOp.status = 'rejected';
            syncOp.error = 'eventId and subEventId are required';
          } else {
            await UserAgendaItem.findOneAndDelete({
              user: req.user._id,
              event: eventId,
              subEvent: subEventId,
            });
            syncOp.status = 'applied';
          }
        }

        await syncOp.save();
        results.push({
          operationId: op.operationId,
          status: syncOp.status,
          ...(syncOp.error ? { reason: syncOp.error } : {}),
        });
      } catch (opErr) {
        if (syncOp) {
          syncOp.status = 'rejected';
          syncOp.error = opErr.message;
          await syncOp.save();
        }
        results.push({ operationId: op.operationId, status: 'rejected', reason: opErr.message });
      }
    }

    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/sync/status
 */
export const getSyncStatus = async (req, res) => {
  try {
    const pending = await SyncOperation.countDocuments({ user: req.user._id, status: 'pending' });
    const applied = await SyncOperation.countDocuments({ user: req.user._id, status: 'applied' });
    const rejected = await SyncOperation.countDocuments({ user: req.user._id, status: 'rejected' });
    const conflict = await SyncOperation.countDocuments({ user: req.user._id, status: 'conflict' });
    res.json({ success: true, data: { pending, applied, rejected, conflict } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
