import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getIncidents,
  createIncident,
  getIncident,
  assignIncident,
  updateIncidentStatus,
  escalateIncident,
} from '../controllers/incident.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateBody } from '../validators/auth.validator.js';
import {
  incidentCreateSchema,
  incidentStatusSchema,
  incidentAssignSchema,
} from '../validators/event.validator.js';

const router = Router();

// Rate limit incident creation per user and event: max 20 per 5 min
const incidentRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => `${req.user?._id || req.ip || 'anon'}:${req.body?.event || 'global'}`,
  validate: { ip: false, xForwardedForHeader: false, default: false },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many incident reports for this event. Please wait a few minutes.',
  },
});

router.get('/', protect, getIncidents);
router.post('/', protect, incidentRateLimiter, validateBody(incidentCreateSchema), createIncident);
router.get('/:id', protect, getIncident);
router.patch('/:id/assign', protect, validateBody(incidentAssignSchema), assignIncident);
router.patch('/:id/status', protect, validateBody(incidentStatusSchema), updateIncidentStatus);
router.patch('/:id/escalate', protect, escalateIncident);

export default router;
