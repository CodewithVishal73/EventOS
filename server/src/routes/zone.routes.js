import { Router } from 'express';
import {
  getZones,
  createZone,
  updateZone,
  updateZoneStatus,
  deleteZone,
} from '../controllers/zone.controller.js';
import { optionalAuth, protect } from '../middleware/auth.middleware.js';
import { validateBody } from '../validators/auth.validator.js';
import { zoneInputSchema } from '../validators/event.validator.js';

const router = Router();

// Public readable with optional auth (must be a visible event)
router.get('/', optionalAuth, getZones);

// Zone management (staff with zone:manage permission)
router.post('/', protect, validateBody(zoneInputSchema), createZone);
router.put('/:id', protect, validateBody(zoneInputSchema), updateZone);
router.patch('/:id/status', protect, updateZoneStatus);
router.patch('/:id', protect, updateZone);
router.delete('/:id', protect, deleteZone);

export default router;
