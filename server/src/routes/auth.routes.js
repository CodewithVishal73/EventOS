import { Router } from 'express';
import {
  register,
  login,
  verifyEmail,
  verifyDirect,
  resendVerification,
  googleAuthAttendee,
  getMe,
  updateMe,
  becomeOrganizer,
  forgotPassword,
  resetPassword,
} from '../controllers/auth.controller.js';
import { protectAttendee } from '../middleware/auth.middleware.js';
import {
  validateBody,
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  updateMeSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.post('/google', googleAuthAttendee);
router.post('/verify-email', validateBody(verifyEmailSchema), verifyEmail);
router.post('/verify-direct', protectAttendee, verifyDirect);
router.post('/resend-verification', validateBody(resendVerificationSchema), resendVerification);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/become-organizer', protectAttendee, becomeOrganizer);
router.get('/me', protectAttendee, getMe);
router.put('/me', protectAttendee, validateBody(updateMeSchema), updateMe);

export default router;
