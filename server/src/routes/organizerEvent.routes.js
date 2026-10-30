import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getOrganizerEvents,
  createEvent,
  getOrganizerEvent,
  updateEvent,
  publishEvent,
  unpublishEvent,
  updateVisibility,
  addScheduleItem,
  updateScheduleItem,
  deleteScheduleItem,
  getEventStaffList,
  addEventStaff,
  removeEventStaff,
  createEventInvite,
  addPrivateAccess,
  getEventRegistrations,
  exportEventRegistrationsCsv,
  updateRegistrationStatus,
} from '../controllers/event.controller.js';
import {
  createSubEvent,
  updateSubEvent,
  deleteSubEvent,
  reorderSubEvents,
  getOrganizerFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  getOrganizerAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getOrganizerContacts,
  createContact,
  updateContact,
  deleteContact,
  uploadDocument,
  deleteDocument,
  getEventUpdates,
} from '../controllers/content.controller.js';
import { getGateRoster } from '../controllers/qr.controller.js';
import { getVolunteers, getVolunteerSuggestions } from '../controllers/volunteer.controller.js';
import { getEventAnalytics } from '../controllers/analytics.controller.js';
import { getEventAuditLogs, rejectMutation } from '../controllers/audit.controller.js';
import { protectOrganizer } from '../middleware/auth.middleware.js';
import { validateBody } from '../validators/auth.validator.js';
import { createEventSchema, updateEventSchema } from '../validators/event.validator.js';
import {
  subEventSchema,
  subEventUpdateSchema,
  subEventReorderSchema,
  faqSchema,
  faqUpdateSchema,
  announcementSchema,
  announcementUpdateSchema,
  contactSchema,
  contactUpdateSchema,
} from '../validators/content.validator.js';
import { documentUpload } from '../services/storage.service.js';

const router = Router();

// Upload rate limiter
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Upload rate limit exceeded, please try again later.' },
});

// All routes require organizer authentication
router.use(protectOrganizer);

router.get('/', getOrganizerEvents);
router.post('/', validateBody(createEventSchema), createEvent);
router.get('/:id', getOrganizerEvent);
router.put('/:id', validateBody(updateEventSchema), updateEvent);

// Status and Visibility
router.post('/:id/publish', publishEvent);
router.post('/:id/unpublish', unpublishEvent);
router.patch('/:id/visibility', updateVisibility);

// Sub-Events CRUD
router.post('/:id/sub-events', validateBody(subEventSchema), createSubEvent);
router.put('/:id/sub-events/:subId', validateBody(subEventUpdateSchema), updateSubEvent);
router.delete('/:id/sub-events/:subId', deleteSubEvent);
router.post('/:id/sub-events/reorder', validateBody(subEventReorderSchema), reorderSubEvents);

// FAQs CRUD
router.get('/:id/faqs', getOrganizerFaqs);
router.post('/:id/faqs', validateBody(faqSchema), createFaq);
router.put('/:id/faqs/:faqId', validateBody(faqUpdateSchema), updateFaq);
router.delete('/:id/faqs/:faqId', deleteFaq);

// Announcements CRUD
router.get('/:id/announcements', getOrganizerAnnouncements);
router.post('/:id/announcements', validateBody(announcementSchema), createAnnouncement);
router.put('/:id/announcements/:annId', validateBody(announcementUpdateSchema), updateAnnouncement);
router.delete('/:id/announcements/:annId', deleteAnnouncement);

// Contacts CRUD
router.get('/:id/contacts', getOrganizerContacts);
router.post('/:id/contacts', validateBody(contactSchema), createContact);
router.put('/:id/contacts/:contactId', validateBody(contactUpdateSchema), updateContact);
router.delete('/:id/contacts/:contactId', deleteContact);

// Documents CRUD
router.post('/:id/documents', uploadLimiter, documentUpload.single('file'), uploadDocument);
router.delete('/:id/documents/:docId', deleteDocument);

// Updates log
router.get('/:id/updates', getEventUpdates);

// Legacy Schedule Items
router.post('/:id/schedule', addScheduleItem);
router.patch('/:id/schedule/:itemId', updateScheduleItem);
router.delete('/:id/schedule/:itemId', deleteScheduleItem);

// Staff Management
router.get('/:id/staff', getEventStaffList);
router.post('/:id/staff', addEventStaff);
router.delete('/:id/staff/:staffId', removeEventStaff);
router.post('/:id/invites', createEventInvite);
router.post('/:id/private-access', addPrivateAccess);

// Registrations Management
router.get('/:id/registrations', getEventRegistrations);
router.patch('/:id/registrations/:regId/status', updateRegistrationStatus);
router.get('/:id/registrations/export', exportEventRegistrationsCsv);

// Gate Roster for offline checkin:scan
router.get('/:id/roster', getGateRoster);

// Volunteer Operations & Assignment Suggestions
router.get('/:id/volunteers', getVolunteers);
router.get('/:id/incidents/:incidentId/suggestions', getVolunteerSuggestions);
router.get('/:id/volunteers/suggestions', getVolunteerSuggestions);

// Event Analytics & Audit Log History
router.get('/:id/analytics', getEventAnalytics);
router.get('/:id/audit', getEventAuditLogs);
router.post('/:id/audit', rejectMutation);
router.put('/:id/audit', rejectMutation);
router.patch('/:id/audit', rejectMutation);
router.delete('/:id/audit', rejectMutation);

export default router;
