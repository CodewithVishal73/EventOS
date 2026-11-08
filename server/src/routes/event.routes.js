import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getEvents,
  getEvent,
  getEventSchedule,
  registerForEvent,
  cancelRegistration,
  createPaymentIntent,
  getPlatformConfig,
  createEvent,
  updateEvent,
  updateScheduleItem,
} from '../controllers/event.controller.js';
import {
  getSubEvents,
  getFaqs,
  getAnnouncements,
  getContacts,
  getDocuments,
  downloadDocument,
  getEventUpdates,
  getEventPackExtended,
} from '../controllers/content.controller.js';
import {
  getAssistantStatus,
  askAssistant,
  submitAssistantFeedback,
} from '../controllers/assistant.controller.js';
import { getPublicMap, getOverlayImage } from '../controllers/map.controller.js';
import { protectOrganizer, optionalAuth, protectAttendee } from '../middleware/auth.middleware.js';
import { validateBody } from '../validators/auth.validator.js';
import { createEventSchema, updateEventSchema } from '../validators/event.validator.js';
import { askAssistantSchema, assistantFeedbackSchema } from '../validators/assistant.validator.js';

const router = Router();

export const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many assistant requests, please try again shortly.' },
});

// Public attendee routes (with optional auth)
router.get('/platform-config', getPlatformConfig);
router.get('/', optionalAuth, getEvents);
router.get('/:id', optionalAuth, getEvent);
router.get('/:id/schedule', optionalAuth, getEventSchedule);
router.get('/:id/pack', optionalAuth, getEventPackExtended);
router.get('/:id/map', optionalAuth, getPublicMap);
router.get('/:id/map/overlays/:overlayId/image', optionalAuth, getOverlayImage);

// Content endpoints (public with visibility filter)
router.get('/:id/sub-events', optionalAuth, getSubEvents);
router.get('/:id/faqs', optionalAuth, getFaqs);
router.get('/:id/announcements', optionalAuth, getAnnouncements);
router.get('/:id/contacts', optionalAuth, getContacts);
router.get('/:id/documents', optionalAuth, getDocuments);
router.get('/:id/documents/:docId/download', optionalAuth, downloadDocument);
router.get('/:id/updates', optionalAuth, getEventUpdates);

// Registration routes
router.post('/:id/create-payment-intent', protectAttendee, createPaymentIntent);
router.post('/:id/register', protectAttendee, registerForEvent);
router.delete('/:id/register', protectAttendee, cancelRegistration);

// Event Information Assistant (Optional attendee feature)
router.get('/:id/assistant', optionalAuth, getAssistantStatus);
router.get('/:id/assistant/status', optionalAuth, getAssistantStatus);
router.post('/:id/assistant', assistantLimiter, optionalAuth, validateBody(askAssistantSchema), askAssistant);
router.post('/:id/assistant/feedback', optionalAuth, validateBody(assistantFeedbackSchema), submitAssistantFeedback);

// Legacy backward-compatibility routes
router.post('/', protectOrganizer, validateBody(createEventSchema), createEvent);
router.put('/:id', protectOrganizer, validateBody(updateEventSchema), updateEvent);
router.patch('/:id/schedule/:itemId', protectOrganizer, updateScheduleItem);

export default router;
