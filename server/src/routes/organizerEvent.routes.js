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
  getDocuments,
  getEventUpdates,
} from '../controllers/content.controller.js';
import { getGateRoster } from '../controllers/qr.controller.js';
import { getVolunteers, getVolunteerSuggestions, addVolunteer, removeVolunteer } from '../controllers/volunteer.controller.js';
import { getEventAnalytics } from '../controllers/analytics.controller.js';
import { getEventAuditLogs, rejectMutation } from '../controllers/audit.controller.js';
import {
  getOrganizerMapConfig,
  updateMapConfig,
  getPlaces,
  createPlace,
  updatePlace,
  deletePlace,
  bulkImportPlaces,
  getGraph,
  saveGraph,
  validateGraphEndpoint,
  exportGeoJSON,
  importGeoJSON,
  importOsmWalkways,
  getOverlays,
  createOverlay,
  deleteOverlay,
  publishMapUpdate,
} from '../controllers/map.controller.js';
import {
  createNotification,
  getOrganizerNotifications,
  cancelScheduledNotification,
  previewAudience,
  getTemplates,
  handleEmergencyBroadcast,
} from '../controllers/notification.controller.js';
import { protectOrganizer } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/permission.middleware.js';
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
router.get('/:id/documents', getDocuments);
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
router.post('/:id/volunteers', addVolunteer);
router.delete('/:id/volunteers/:volunteerId', removeVolunteer);
router.get('/:id/incidents/:incidentId/suggestions', getVolunteerSuggestions);
router.get('/:id/volunteers/suggestions', getVolunteerSuggestions);

// Event Analytics & Audit Log History
router.get('/:id/analytics', getEventAnalytics);
router.get('/:id/audit', getEventAuditLogs);
router.post('/:id/audit', rejectMutation);
router.put('/:id/audit', rejectMutation);
router.patch('/:id/audit', rejectMutation);
router.delete('/:id/audit', rejectMutation);

// Map, Walkway Graph, Overlays, GeoJSON & Diagnostics (requires map:manage)
router.get('/:id/map/config', requirePermission('map:manage'), getOrganizerMapConfig);
router.put('/:id/map/config', requirePermission('map:manage'), updateMapConfig);
router.get('/:id/map/places', requirePermission('map:manage'), getPlaces);
router.post('/:id/map/places', requirePermission('map:manage'), createPlace);
router.put('/:id/map/places/:placeId', requirePermission('map:manage'), updatePlace);
router.delete('/:id/map/places/:placeId', requirePermission('map:manage'), deletePlace);
router.post('/:id/map/places/bulk', requirePermission('map:manage'), bulkImportPlaces);
router.get('/:id/map/graph', requirePermission('map:manage'), getGraph);
router.put('/:id/map/graph', requirePermission('map:manage'), saveGraph);
router.post('/:id/map/validate-graph', requirePermission('map:manage'), validateGraphEndpoint);
router.get('/:id/map/geojson', requirePermission('map:manage'), exportGeoJSON);
router.get('/:id/map/export-geojson', requirePermission('map:manage'), exportGeoJSON);
router.post('/:id/map/geojson', requirePermission('map:manage'), importGeoJSON);
router.post('/:id/map/import-geojson', requirePermission('map:manage'), importGeoJSON);
router.post('/:id/map/osm-import', requirePermission('map:manage'), importOsmWalkways);
router.post('/:id/map/import-osm', requirePermission('map:manage'), importOsmWalkways);
router.get('/:id/map/overlays', requirePermission('map:manage'), getOverlays);
router.post('/:id/map/overlays', requirePermission('map:manage'), uploadLimiter, documentUpload.single('file'), createOverlay);
router.delete('/:id/map/overlays/:overlayId', requirePermission('map:manage'), deleteOverlay);
router.post('/:id/map/publish', requirePermission('map:manage'), publishMapUpdate);

// Notification Rate Limiters
const notificationSendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many notification requests. Please slow down.' },
});

const emergencyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many emergency requests. Please slow down.' },
});

// Notifications & Emergency Broadcast (Prompt 16)
router.get('/:id/notifications', requirePermission('notify:send'), getOrganizerNotifications);
router.post('/:id/notifications', requirePermission('notify:send'), notificationSendLimiter, createNotification);
router.patch('/:id/notifications/:notificationId/cancel', requirePermission('notify:send'), cancelScheduledNotification);
router.post('/:id/notifications/preview-audience', requirePermission('notify:send'), previewAudience);
router.get('/:id/notifications/templates', requirePermission('notify:send'), getTemplates);
router.post('/:id/notifications/emergency', requirePermission('notify:emergency'), emergencyLimiter, handleEmergencyBroadcast);

export default router;
