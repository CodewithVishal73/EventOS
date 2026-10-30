import EventUpdate from '../models/EventUpdate.model.js';
import { io } from '../socket/io.js';
import { recordAudit } from './auditLog.service.js';

/**
 * Automatically records an EventUpdate, increments Event.packVersion,
 * logs an audit entry, and emits a socket announcement to room event:{id}.
 * @param {object} event Mongoose Event document
 * @param {object} user User making the change
 * @param {string} summary Human-readable change summary
 * @param {object} changes Detailed changes payload
 * @param {object} [req] Express request
 * @returns {Promise<object>} Created EventUpdate document
 */
export async function recordEventContentChange(event, user, summary, changes = {}, req = null) {
  event.packVersion = (event.packVersion || 1) + 1;
  await event.save();

  const update = await EventUpdate.create({
    event: event._id,
    version: event.packVersion,
    summary,
    changes,
    createdBy: user._id,
    createdAt: new Date(),
  });

  // Audit recording
  await recordAudit({
    event: event._id,
    user,
    action: 'event:content_update',
    targetType: 'EventUpdate',
    targetId: update._id,
    details: { summary, version: event.packVersion },
    req,
  });

  // Socket notification to event room
  io.to(`event:${event._id}`).emit('event:content_update', {
    eventId: event._id,
    version: event.packVersion,
    summary,
    changes,
    timestamp: new Date().toISOString(),
  });

  return update;
}

