import Event from '../models/Event.model.js';
import AssistantFeedback from '../models/AssistantFeedback.model.js';
import { canViewEvent } from '../services/eventAccess.service.js';
import {
  isAssistantEnabled,
  queryEventAssistant,
} from '../services/assistant.service.js';
import { logger } from '../services/logger.service.js';

/**
 * GET /api/events/:id/assistant/status
 * Check if the assistant is available for the given event.
 */
export async function getAssistantStatus(req, res) {
  if (!isAssistantEnabled()) {
    return res.status(404).json({
      success: false,
      message: 'Assistant feature is not enabled',
    });
  }

  const event = await Event.findById(req.params.id);
  if (!event) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  const allowed = await canViewEvent(req.user, event);
  if (!allowed) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  return res.json({
    success: true,
    data: {
      enabled: true,
      eventId: event._id,
      eventName: event.name,
    },
  });
}

/**
 * POST /api/events/:id/assistant
 * Ask a question about the event.
 */
export async function askAssistant(req, res) {
  if (!isAssistantEnabled()) {
    return res.status(404).json({
      success: false,
      message: 'Assistant feature is not enabled',
    });
  }

  const event = await Event.findById(req.params.id);
  if (!event) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  const allowed = await canViewEvent(req.user, event);
  if (!allowed) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  const { question } = req.body;

  const result = await queryEventAssistant({
    event,
    user: req.user,
    question,
  });

  // Log aggregate non-PII metrics only (never log question text with identifiers)
  logger.info({
    event: 'assistant_query',
    eventId: event._id,
    questionLength: question.length,
    sourcesCount: result.sources.length,
    answered: result.sources.length > 0,
  });

  return res.json({
    success: true,
    data: result,
  });
}

/**
 * POST /api/events/:id/assistant/feedback
 * Submit anonymous feedback on assistant responses without PII.
 */
export async function submitAssistantFeedback(req, res) {
  if (!isAssistantEnabled()) {
    return res.status(404).json({
      success: false,
      message: 'Assistant feature is not enabled',
    });
  }

  const event = await Event.findById(req.params.id);
  if (!event) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  const allowed = await canViewEvent(req.user, event);
  if (!allowed) {
    return res.status(404).json({ success: false, message: 'Event not found' });
  }

  const { helpful } = req.body;

  // Stored strictly without PII (no user ID, no IP address, no question text)
  await AssistantFeedback.create({
    event: event._id,
    helpful: Boolean(helpful),
    at: new Date(),
  });

  return res.json({
    success: true,
    message: 'Thank you for your feedback',
  });
}

