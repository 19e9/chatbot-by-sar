import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { Incident } from '../models/Incident.js';
import { Solution } from '../models/Solution.js';
import { User } from '../models/User.js';
import { sendSuccess, sendCreated, sendNoContent, sendNotFound } from '../utils/responses.js';
import { CreateIncidentInput, UpdateIncidentInput, PaginationQuery } from '../validators/admin.schema.js';
import { createNotification } from '../services/notification.service.js';

export async function listIncidents(
    req: Request<unknown, unknown, unknown, PaginationQuery>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { page, limit, search, systemId, priority, isActive } = req.query;
        const orgId = req.orgId;

        // Ensure orgId exists
        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const query: Record<string, unknown> = {
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        };

        // For Technical users, filter by their assigned system
        const userId = req.userId;
        const userRole = req.userRole;
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (user?.assignedSystemId) {
                query.systemId = user.assignedSystemId;
            }
        }

        // Filter by system if provided (overrides technical user filter)
        if (systemId) {
            query.systemId = new Types.ObjectId(systemId as string);
        }

        // new filters
        if (priority) {
            query.priority = priority;
        }
        if (isActive !== undefined) {
            query.isActive = isActive;
        }

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { keywords: { $in: [new RegExp(search, 'i')] } },
            ];
        }

        const skip = (page - 1) * limit;

        const [incidents, total] = await Promise.all([
            Incident.find(query)
                .populate('systemId', 'name')
                .skip(skip)
                .limit(limit)
                .sort({ updatedAt: -1 })
                .lean(),
            Incident.countDocuments(query),
        ]);

        sendSuccess(res, {
            items: incidents.map((i) => {
                // Extract system info if populated
                let systemData = null;
                if (i.systemId) {
                    if (typeof i.systemId === 'object' && '_id' in i.systemId) {
                        systemData = {
                            id: i.systemId._id.toString(),
                            name: (i.systemId as any).name || null
                        };
                    } else {
                        systemData = { id: (i.systemId as any).toString(), name: null };
                    }
                }

                return {
                    ...i,
                    id: i._id.toString(),
                    systemId: systemData?.id || null,
                    systemName: systemData?.name || null,
                };
            }),
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        });
    } catch (error) {
        next(error);
    }
}

export async function getIncident(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const userId = req.userId;
        const userRole = req.userRole;

        const incident = await Incident.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        })
            .populate('systemId', 'name')
            .lean();

        if (!incident) {
            sendNotFound(res, 'Incident not found');
            return;
        }

        // For Technical users, check if incident belongs to their assigned system
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (user?.assignedSystemId) {
                const incidentSystemId = incident.systemId ?
                    (typeof incident.systemId === 'object' && '_id' in incident.systemId ?
                        incident.systemId._id.toString() : (incident.systemId as any).toString())
                    : null;
                if (incidentSystemId !== user.assignedSystemId.toString()) {
                    sendNotFound(res, 'Incident not found');
                    return;
                }
            }
        }

        // Get associated solutions
        const solutions = await Solution.find({
            incidentId: new Types.ObjectId(id),
            deletedAt: null,
        }).lean();

        sendSuccess(res, {
            ...incident,
            id: incident._id.toString(),
            solutions: solutions.map((s) => ({ ...s, id: s._id.toString() })),
        });
    } catch (error) {
        next(error);
    }
}

export async function createIncident(
    req: Request<unknown, unknown, CreateIncidentInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const data = req.body;
        const orgId = req.orgId;
        const userId = req.userId;
        const userRole = req.userRole;

        if (!orgId || !userId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Authentication data not found' });
            return;
        }

        // For Technical users, validate that the systemId matches their assigned system
        if (userRole === 'technical') {
            console.log('Processing Technical user incident creation');
            const user = await User.findById(userId).select('assignedSystemId').lean();
            console.log('Fetched user:', user);

            if (!user?.assignedSystemId) {
                console.log('Technical user has no assigned system');
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'No system assigned to user' });
                return;
            }

            // Convert both to strings for comparison
            const assignedSystemId = user.assignedSystemId.toString();
            const requestedSystemId = data.systemId?.toString() || '';

            console.log(`Checking system. Expected: ${assignedSystemId}, Got: ${requestedSystemId}`);

            // Ensure the incident is being created in the user's assigned system
            if (!requestedSystemId || requestedSystemId !== assignedSystemId) {
                console.log('System mismatch');
                res.status(403).json({
                    success: false,
                    error: 'FORBIDDEN',
                    message: `You can only create incidents in your assigned system. Expected: ${assignedSystemId}, Got: ${requestedSystemId}`
                });
                return;
            }
        }

        const incident = await Incident.create({
            ...data,
            orgId: new Types.ObjectId(orgId),
            systemId: data.systemId ? new Types.ObjectId(data.systemId) : null,
            createdBy: new Types.ObjectId(userId),
        });

        // Fire notification for new incident — notify teammember role and system_owner
        createNotification({
            orgId: orgId!,
            type: 'new_incident',
            title: '📋 New Incident Added',
            body: `A new incident "${incident.title}" was added to the system.`,
            recipientRole: 'teammember',
            createdBy: userId,
        });
        createNotification({
            orgId: orgId!,
            type: 'system_change',
            title: '📋 New Incident Added',
            body: `A new incident "${incident.title}" was added by a team member.`,
            recipientRole: 'system_owner',
            createdBy: userId,
        });

        sendCreated(res, { ...incident.toObject(), id: incident._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function updateIncident(
    req: Request<{ id: string }, unknown, UpdateIncidentInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const data = req.body;
        const orgId = req.orgId!;
        const userId = req.userId;
        const userRole = req.userRole;

        const incident = await Incident.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!incident) {
            sendNotFound(res, 'Incident not found');
            return;
        }

        // For Technical users, validate that they can only update incidents in their assigned system
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (!user?.assignedSystemId) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'No system assigned to user' });
                return;
            }

            // Check current incident system
            if (incident.systemId?.toString() !== user.assignedSystemId.toString()) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'You can only update incidents in your assigned system' });
                return;
            }

            // If changing system, ensure new system is also the assigned one
            if (data.systemId && data.systemId !== user.assignedSystemId.toString()) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'You can only assign incidents to your system' });
                return;
            }
        }

        if (data.systemId !== undefined) {
            incident.systemId = data.systemId ? new Types.ObjectId(data.systemId) : null;
        }
        if (data.title !== undefined) incident.title = data.title;
        if (data.description !== undefined) incident.description = data.description;
        if (data.keywords !== undefined) incident.keywords = data.keywords;
        if (data.symptoms !== undefined) incident.symptoms = data.symptoms;
        if (data.priority !== undefined) incident.priority = data.priority;

        await incident.save();

        // Notify system_owner of incident update
        createNotification({
            orgId: orgId!,
            type: 'incident_updated',
            title: '✏️ Incident Updated',
            body: `Incident "${incident.title}" was updated by a ${userRole}.`,
            recipientRole: 'system_owner',
            createdBy: userId,
        });

        sendSuccess(res, { ...incident.toObject(), id: incident._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function deleteIncident(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const userId = req.userId;
        const userRole = req.userRole;

        const incident = await Incident.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!incident) {
            sendNotFound(res, 'Incident not found');
            return;
        }

        // For Technical users, validate that they can only delete incidents in their assigned system
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (!user?.assignedSystemId) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'No system assigned to user' });
                return;
            }

            if (incident.systemId?.toString() !== user.assignedSystemId.toString()) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'You can only delete incidents in your assigned system' });
                return;
            }
        }

        // Soft delete incident and its solutions
        incident.deletedAt = new Date();
        await incident.save();

        await Solution.updateMany(
            { incidentId: new Types.ObjectId(id) },
            { deletedAt: new Date() }
        );

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}
