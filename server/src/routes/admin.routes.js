import { Router } from 'express';
import {
  createCollege,
  getColleges,
  updateCollege,
  createOrganizerInvite,
  getOrganizerInvites,
  getOrganizersQueue,
  updateOrganizerStatus,
} from '../controllers/admin.controller.js';
import { getPlatformAuditLogs, rejectMutation } from '../controllers/audit.controller.js';
import {
  getSmtpSettings,
  updateSmtpSettings,
  testSmtpSettings,
  getStripeSettings,
  updateStripeSettings,
  testStripeSettings,
  getPlatformOverviewStats,
  getPlatformPayments,
} from '../controllers/adminSettings.controller.js';
import { protectOrganizer, authorize } from '../middleware/auth.middleware.js';
import {
  validateBody,
  createCollegeSchema,
  updateCollegeSchema,
  createOrganizerInviteSchema,
} from '../validators/auth.validator.js';

const router = Router();

// All admin routes require an organizer token AND the 'admin' account role
router.use(protectOrganizer, authorize('admin'));

router.post('/colleges', validateBody(createCollegeSchema), createCollege);
router.get('/colleges', getColleges);
router.patch('/colleges/:id', validateBody(updateCollegeSchema), updateCollege);

router.post('/organizer-invites', validateBody(createOrganizerInviteSchema), createOrganizerInvite);
router.get('/organizer-invites', getOrganizerInvites);

router.get('/organizers', getOrganizersQueue);
router.patch('/organizers/:id/status', updateOrganizerStatus);

// Platform-level Audit Logs (append-only)
router.get('/audit', getPlatformAuditLogs);
router.post('/audit', rejectMutation);
router.put('/audit', rejectMutation);
router.patch('/audit', rejectMutation);
router.delete('/audit', rejectMutation);

// Master Platform Overview & Payment Activity
router.get('/overview', getPlatformOverviewStats);
router.get('/payments', getPlatformPayments);

// SMTP Configuration & Email Templates
router.get('/settings/smtp', getSmtpSettings);
router.put('/settings/smtp', updateSmtpSettings);
router.post('/settings/smtp/test', testSmtpSettings);

// Stripe Payment Credentials
router.get('/settings/stripe', getStripeSettings);
router.put('/settings/stripe', updateStripeSettings);
router.post('/settings/stripe/test', testStripeSettings);

export default router;

