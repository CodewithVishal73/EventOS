import { Router } from 'express';
import {
  getVolunteers,
  updateAvailability,
  getVolunteerSuggestions,
} from '../controllers/volunteer.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', protect, getVolunteers);
router.get('/suggestions', protect, getVolunteerSuggestions);
router.patch('/me/availability', protect, updateAvailability);
router.patch('/:id/availability', protect, updateAvailability);

export default router;
