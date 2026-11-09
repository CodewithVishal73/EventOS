import { Router } from 'express';
import {
  organizerLogin,
  organizerRegister,
  acceptInvite,
  getOrganizerMe,
  googleAuthOrganizer,
} from '../controllers/organizerAuth.controller.js';
import { protectOrganizer } from '../middleware/auth.middleware.js';
import {
  validateBody,
  loginSchema,
  acceptInviteSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', organizerRegister);
router.post('/login', validateBody(loginSchema), organizerLogin);
router.post('/accept-invite', validateBody(acceptInviteSchema), acceptInvite);
router.get('/me', protectOrganizer, getOrganizerMe);
router.post('/google', googleAuthOrganizer);

export default router;

