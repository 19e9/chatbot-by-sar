import { Router } from 'express';
import { syncController } from '../controllers/index.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { syncDeltaQuerySchema } from '../validators/admin.schema.js';

const router = Router();

// All sync routes require authentication
router.use(authMiddleware);
router.use(requireRole(['teammember', 'technical', 'teamleader', 'l1_team_leader', 'system_owner', 'manager', 'section_head', 'audit']));

// GET /sync/full
router.get('/full', syncController.fullSync);

// GET /sync/delta?since=<timestamp>
router.get('/delta', validate(syncDeltaQuerySchema, 'query'), syncController.deltaSync);

// GET /sync/images
router.get('/images', syncController.getImages);

export default router;
