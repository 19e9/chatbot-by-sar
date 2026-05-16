import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { Systems } from '../models/System.js';
import { sendSuccess, sendCreated, sendNoContent, sendNotFound } from '../utils/responses.js';
import { CreateSystemInput, UpdateSystemInput } from '../validators/admin.schema.js';
import { createNotification } from '../services/notification.service.js';

export async function listSystems(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const systems = await Systems.find({
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        })
            .sort({ sortOrder: 1, name: 1 })
            .lean();

        sendSuccess(res, systems.map((c) => ({ ...c, id: c._id.toString() })));
    } catch (error) {
        next(error);
    }
}

export async function getSystem(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;

        const system = await Systems.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        }).lean();

        if (!system) {
            sendNotFound(res, 'System not found');
            return;
        }

        sendSuccess(res, { ...system, id: system._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function createSystem(
    req: Request<unknown, unknown, CreateSystemInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const data = req.body;
        const orgId = req.orgId!;

        const system = await Systems.create({
            ...data,
            orgId: new Types.ObjectId(orgId),
            parentId: data.parentId ? new Types.ObjectId(data.parentId) : null,
        });

        // Notify system_owner of system creation
        createNotification({
            orgId: orgId!,
            type: 'system_change',
            title: '⚙️ System Created',
            body: `A new system "${system.name}" was created.`,
            recipientRole: 'system_owner',
            createdBy: (req as any).userId,
        });

        sendCreated(res, { ...system.toObject(), id: system._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function updateSystem(
    req: Request<{ id: string }, unknown, UpdateSystemInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const data = req.body;
        const orgId = req.orgId!;

        const system = await Systems.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!system) {
            sendNotFound(res, 'System not found');
            return;
        }

        if (data.name !== undefined) system.name = data.name;
        if (data.description !== undefined) system.description = data.description;
        if (data.parentId !== undefined) {
            system.parentId = data.parentId ? new Types.ObjectId(data.parentId) : null;
        }
        if (data.sortOrder !== undefined) system.sortOrder = data.sortOrder;

        await system.save();

        // Notify system_owner of system update
        createNotification({
            orgId: orgId!,
            type: 'system_change',
            title: '⚙️ System Updated',
            body: `System "${system.name}" was updated.`,
            recipientRole: 'system_owner',
            createdBy: (req as any).userId,
        });

        sendSuccess(res, { ...system.toObject(), id: system._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function deleteSystem(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;

        const system = await Systems.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!system) {
            sendNotFound(res, 'System not found');
            return;
        }

        // Soft delete
        system.deletedAt = new Date();
        await system.save();

        // Notify system_owner of system deletion
        createNotification({
            orgId: orgId!,
            type: 'system_change',
            title: '⚙️ System Deleted',
            body: `System "${system.name}" was deleted.`,
            recipientRole: 'system_owner',
            createdBy: (req as any).userId,
        });

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}
