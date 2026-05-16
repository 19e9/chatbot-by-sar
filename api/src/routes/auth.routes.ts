import { Router } from 'express';
import { authController } from '../controllers/index.js';
import * as supportController from '../controllers/support.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.middleware.js';
import { loginSchema, refreshTokenSchema, logoutSchema, createSupportTicketSchema, updatePushTokenSchema } from '../validators/auth.schema.js';

const router = Router();

// POST /auth/login
router.post('/login', validate(loginSchema), authController.login);

// POST /auth/refresh
router.post('/refresh', validate(refreshTokenSchema), authController.refresh);

// POST /auth/logout
router.post('/logout', optionalAuthMiddleware, validate(logoutSchema), authController.logout);

// POST /auth/support
router.post('/support', validate(createSupportTicketSchema), supportController.createTicket);

// GET /auth/me - Get current user
router.get('/me', authMiddleware, authController.me);

// PUT /auth/push-token - Update user push token
router.put('/push-token', authMiddleware, validate(updatePushTokenSchema), authController.updatePushToken);

export default router;

