import { Request, Response, NextFunction } from 'express';
import { ActivityLog } from '../models/ActivityLog.js';
import { Types } from 'mongoose';

interface LoggableRequest extends Request {
    orgId?: string;
    userId?: string;
    userEmail?: string;
}

// Helper to extract entity info from route
function getEntityInfo(path: string, method: string): {
    entityType: string | null;
    action: 'create' | 'update' | 'delete' | null;
} {
    const pathParts = path.split('/').filter(Boolean); // Remove empty strings
    let entityType: string | null = null;
    let action: 'create' | 'update' | 'delete' | null = null;

    // Extract entity type from path (e.g., /v1/admin/incidents -> incidents)
    // Path can be /admin/incidents or /v1/admin/incidents
    const adminIndex = pathParts.indexOf('admin');
    if (adminIndex !== -1 && adminIndex + 1 < pathParts.length) {
        const entity = pathParts[adminIndex + 1];

        // Skip if it's an ID (MongoDB ObjectId pattern or numeric)
        if (!/^[0-9a-f]{24}$/i.test(entity) && !/^\d+$/.test(entity)) {
            // Map plural to singular and validate
            const entityMap: Record<string, string> = {
                incidents: 'incident',
                solutions: 'solution',
                systems: 'system',

                users: 'user',
                organizations: 'organization',
            };
            entityType = entityMap[entity] || null;
        }
    }

    // Map HTTP method to action
    if (method === 'POST') action = 'create';
    else if (method === 'PUT' || method === 'PATCH') action = 'update';
    else if (method === 'DELETE') action = 'delete';

    return { entityType, action };
}

// Middleware to log activity
export function activityLogger(req: LoggableRequest, res: Response, next: NextFunction): void {
    const originalSend = res.send.bind(res);
    const originalJson = res.json.bind(res);

    res.send = function (body: unknown): Response {
        // Only log successful operations (2xx status codes)
        if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
                // Use originalUrl to get the full path including mount points (/v1/admin/...)
                const fullPath = req.originalUrl?.split('?')[0] || req.path;
                const { entityType, action } = getEntityInfo(fullPath, req.method);

                // Only log if we have valid entity type and action
                if (entityType && action && req.orgId && req.userId && req.userEmail) {
                    let responseBody: any = {};

                    // Try to parse body if it's a string (which it usually is when res.send calls for objects)
                    if (typeof body === 'string') {
                        try {
                            responseBody = JSON.parse(body);
                        } catch {
                            // Not JSON, likely just a string message or empty
                        }
                    } else if (typeof body === 'object' && body !== null) {
                        responseBody = body;
                    }

                    console.log('[Activity Logger] Processing request:', {
                        fullPath,
                        entityType,
                        action,
                        statusCode: res.statusCode,
                        bodyType: typeof body
                    });

                    let entityId: string | undefined;
                    let entityName = 'Unknown';

                    // Handle DELETE operations (usually no response body)
                    if (action === 'delete') {
                        // Extract ID from path
                        const pathParts = fullPath.split('/').filter(Boolean);
                        const lastPart = pathParts[pathParts.length - 1];

                        // Check if last part looks like an ID
                        if (/^[0-9a-f]{24}$/i.test(lastPart) || /^\d+$/.test(lastPart)) {
                            entityId = lastPart;
                            entityName = `Deleted ${entityType.charAt(0).toUpperCase() + entityType.slice(1)}`;
                        }
                    }
                    // Handle CREATE/UPDATE operations (should have valid response body)
                    else if (responseBody?.success && responseBody?.data) {
                        const data = responseBody.data;
                        entityId = data.id || (data._id as unknown as string);

                        // Get entity name based on type
                        if (data.title) entityName = data.title;
                        else if (data.name) entityName = data.name;
                        else if (data.email) entityName = data.email;
                        else if (data.firstName && data.lastName) entityName = `${data.firstName} ${data.lastName}`;
                    }

                    if (entityId) {
                        console.log('[Activity Logger] Creating log:', {
                            entityType,
                            action,
                            entityId,
                            entityName,
                            userEmail: req.userEmail,
                        });

                        // Create log entry asynchronously (don't block response)
                        ActivityLog.create({
                            orgId: new Types.ObjectId(req.orgId),
                            userId: new Types.ObjectId(req.userId),
                            userEmail: req.userEmail,
                            action,
                            entityType,
                            entityId: new Types.ObjectId(entityId),
                            entityName,
                            changes: action === 'update' ? req.body : undefined,
                            ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
                            userAgent: req.get('user-agent') || 'unknown',
                            timestamp: new Date(),
                        })
                            .then(() => {
                                console.log('[Activity Logger] Log created successfully');
                            })
                            .catch((error) => {
                                console.error('[Activity Logger] Failed to create log:', error);
                            });
                    }
                }
            } catch (err) {
                console.error('[Activity Logger] Error in interceptor:', err);
            }
        }

        return originalSend(body);
    };

    // Override json to route through send - REMOVED
    // Express internally implements json() by calling send(), so capturing send() is sufficient.
    // Overriding json() manually caused issues with Content-Type headers and potential serialization errors.

    next();
}
