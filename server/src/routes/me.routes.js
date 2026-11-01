import { Router } from 'express';
import {
  getMyIncidents,
  getMyAssignments,
  getMyRegistrations,
  getMyEventRegistration,
} from '../controllers/me.controller.js';
import {
  getAgenda,
  addAgendaItem,
  removeAgendaItem,
} from '../controllers/agenda.controller.js';
import {
  getMyNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  getPreferences,
  updatePreferences,
  getVapidPublicKey,
  savePushSubscription,
  deletePushSubscription,
} from '../controllers/notification.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

router.use(protect);

router.get('/incidents', getMyIncidents);
router.get('/assignments', getMyAssignments);
router.get('/registrations', getMyRegistrations);
router.get('/events/:id/registration', getMyEventRegistration);

// Personal Agenda & Itinerary (Prompt 15)
router.get('/events/:id/agenda', getAgenda);
router.post('/events/:id/agenda', addAgendaItem);
router.delete('/events/:id/agenda/:subEventId', removeAgendaItem);

// Notifications & Inbox (Prompt 16)
router.get('/notifications', getMyNotifications);
router.get('/notifications/unread-count', getUnreadCount);
router.post('/notifications/:id/read', markRead);
router.post('/notifications/read-all', markAllRead);
router.get('/notifications/preferences', getPreferences);
router.put('/notifications/preferences', updatePreferences);
router.get('/notifications/vapid-public-key', getVapidPublicKey);
router.post('/notifications/push-subscription', savePushSubscription);
router.delete('/notifications/push-subscription', deletePushSubscription);

export default router;

