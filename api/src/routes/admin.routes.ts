import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import {
    usersController,
    systemsController,
    incidentsController,
    solutionsController,
} from '../controllers/index.js';
import * as logsController from '../controllers/logs.controller.js';
import * as analyticsController from '../controllers/analytics.controller.js';
import * as notificationsController from '../controllers/notifications.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireTeamleader, requireOwner, requireTechnical, requireViewers, requireLogsAccess } from '../middleware/rbac.middleware.js';
import * as supportController from '../controllers/support.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { activityLogger } from '../middleware/logging.middleware.js';
import {
    createUserSchema,
    updateUserSchema,
    createSystemSchema,
    updateSystemSchema,
    createIncidentSchema,
    updateIncidentSchema,
    createSolutionSchema,
    updateSolutionSchema,
    paginationSchema,
} from '../validators/admin.schema.js';

const router = Router();

// Configure multer for image uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
        files: 10,
    },
    fileFilter: (_req, file, cb) => {
        const allowedTypes = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf'
        ];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only JPEG, PNG, GIF, WebP, and PDF are allowed.'));
        }
    },
});

// Apply auth middleware to all routes
router.use(authMiddleware);

// ===== Analytics Routes (for Dashboard) =====
router.get('/analytics/stats', analyticsController.getDashboardStats);
router.get('/analytics/incidents-by-priority', analyticsController.getIncidentsByPriority);
router.get('/analytics/incidents-by-system', analyticsController.getIncidentsBySystem);
router.get('/analytics/recent-activity', analyticsController.getRecentActivity);
router.post('/analytics/track-search', analyticsController.trackSearch);
router.post('/analytics/track-view/:id', analyticsController.trackView);
router.get('/analytics/top-incidents', analyticsController.getTopIncidents);
router.get('/analytics/top-keywords', analyticsController.getTopKeywords);
router.get('/analytics/system-stats', analyticsController.getSystemStats);
router.use(activityLogger);

// ============ Users (Read: Viewers+, Write: Teamleader/Owner) ============
// Note: Specific routes must come before parameterized routes
router.get('/users/my-teammembers', requireTeamleader, validate(paginationSchema, 'query'), (async (req, res, next) => {
    const { getMyTeammembers } = await import('../controllers/my-technicians.controller.js');
    return getMyTeammembers(req as never, res, next);
}) as RequestHandler);
router.get('/users', requireViewers, validate(paginationSchema, 'query'), usersController.listUsers as unknown as RequestHandler);
router.get('/users/:id', requireViewers, usersController.getUser);
router.post('/users', requireTeamleader, validate(createUserSchema), usersController.createUser);
router.put('/users/:id', requireTeamleader, validate(updateUserSchema), usersController.updateUser);
router.delete('/users/:id', requireTeamleader, usersController.deleteUser);

// ============ Systems (Read: Viewers+, Write: Owner only) ============
router.get('/systems', authMiddleware, systemsController.listSystems);
router.get('/systems/:id', authMiddleware, systemsController.getSystem);
router.post('/systems', requireOwner, validate(createSystemSchema), systemsController.createSystem);
router.put('/systems/:id', requireOwner, validate(updateSystemSchema), systemsController.updateSystem);
router.delete('/systems/:id', requireOwner, systemsController.deleteSystem);

// ============ Incidents (All authenticated users can Read, Technical+ can Create/Update/Delete) ============
router.get('/incidents', authMiddleware, validate(paginationSchema, 'query'), incidentsController.listIncidents as unknown as RequestHandler);
router.get('/incidents/:id', authMiddleware, incidentsController.getIncident);
router.post('/incidents', requireTechnical, validate(createIncidentSchema), incidentsController.createIncident);
router.put('/incidents/:id', requireTechnical, validate(updateIncidentSchema), incidentsController.updateIncident);
router.delete('/incidents/:id', requireTechnical, incidentsController.deleteIncident);

// ============ Solutions (All authenticated users can Read, Technical+ can Create/Update/Delete) ============
router.get('/solutions', authMiddleware, solutionsController.listSolutions);
router.get('/solutions/:id', authMiddleware, solutionsController.getSolution);
router.post('/solutions', requireTechnical, validate(createSolutionSchema), solutionsController.createSolution);
router.put('/solutions/:id', requireTechnical, validate(updateSolutionSchema), solutionsController.updateSolution);
router.delete('/solutions/:id', requireTechnical, solutionsController.deleteSolution);

// Solution images (Technical+ can upload/delete)
router.post('/solutions/:id/images', requireTechnical, upload.array('images', 10), solutionsController.uploadImages);
router.delete('/solutions/:id/images/:imageId', requireTechnical, solutionsController.deleteImage);

// Solution attachments (Technical+ can upload/delete)
router.post('/solutions/:id/attachments', requireTechnical, upload.array('files', 10), solutionsController.uploadAttachments);
router.delete('/solutions/:id/attachments/:attachmentId', requireTechnical, solutionsController.deleteAttachment);

// Activity Logs routes (Owner + Audit)
router.get('/logs', requireLogsAccess, logsController.listLogs);
router.get('/logs/export', requireLogsAccess, logsController.exportLogs);
router.post('/logs/email', requireOwner, logsController.emailLogs);

// ============ Support Tickets (Owner + Teamleader) ============
router.get('/support', requireTeamleader, validate(paginationSchema, 'query'), supportController.listTickets);
router.patch('/support/:id', requireTeamleader, supportController.updateTicketStatus);
router.delete('/support/:id', requireTeamleader, supportController.deleteTicket);

// ============ Notifications ============
router.get('/notifications', notificationsController.getNotifications);
router.get('/notifications/unread-count', notificationsController.getUnreadCount);
router.put('/notifications/read-all', notificationsController.markAllAsRead);
router.put('/notifications/:id/read', notificationsController.markAsRead);
router.post('/notifications/send', requireTeamleader, notificationsController.sendNotification);

export default router;
