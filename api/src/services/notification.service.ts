/**
 * Shared notification helper — called from various controllers to create
 * system-generated notifications without duplicating logic.
 */
import { Notification, NotificationType } from '../models/Notification.js';
import { Types } from 'mongoose';

interface CreateNotifOptions {
    orgId: string;
    type: NotificationType;
    title: string;
    body: string;
    recipientId?: string;
    recipientRole?: string;
    createdBy?: string;
}

export async function createNotification(opts: CreateNotifOptions): Promise<void> {
    try {
        const doc: Record<string, unknown> = {
            orgId: new Types.ObjectId(opts.orgId),
            type: opts.type,
            title: opts.title,
            body: opts.body,
            isRead: false,
        };
        if (opts.recipientId) doc.recipientId = new Types.ObjectId(opts.recipientId);
        if (opts.recipientRole) doc.recipientRole = opts.recipientRole;
        if (opts.createdBy) doc.createdBy = new Types.ObjectId(opts.createdBy);

        await Notification.create(doc);
    } catch (err) {
        // Never let notification errors crash the main request
        console.error('createNotification failed silently:', err);
    }
}
