import { Router } from 'express';
import {
  getMyIncidents,
  getMyAssignments,
  getMyRegistrations,
  getMyEventRegistration,
} from '../controllers/me.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

router.use(protect);

router.get('/incidents', getMyIncidents);
router.get('/assignments', getMyAssignments);
router.get('/registrations', getMyRegistrations);
router.get('/events/:id/registration', getMyEventRegistration);

export default router;

