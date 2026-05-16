import { Request, Response } from 'express';
import { Notification } from '../models/Notification.js';
import { User, IUser } from '../models/User.js';
import { Types } from 'mongoose';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';

const expo = new Expo();

/**
 * GET /admin/notifications
 * Fetch notifications for the current user (by recipientId OR recipientRole)
 */
export const getNotifications = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const userRole = req.userRole;
        const orgId = req.orgId;
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 20;
        const skip = (page - 1) * limit;

        const query = {
            orgId,
            $or: [
                { recipientId: new Types.ObjectId(userId!) },
                { recipientRole: userRole },
            ],
        };

        const [notifications, total, unreadCount] = await Promise.all([
            Notification.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate('createdBy', 'firstName lastName')
                .lean(),
            Notification.countDocuments(query),
            Notification.countDocuments({ ...query, isRead: false }),
        ]);

        res.json({
            success: true,
            data: { notifications, total, unreadCount, page, limit },
        });
    } catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
    }
};

/**
 * GET /admin/notifications/unread-count
 */
export const getUnreadCount = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const userRole = req.userRole;
        const orgId = req.orgId;

        const count = await Notification.countDocuments({
            orgId,
            isRead: false,
            $or: [
                { recipientId: new Types.ObjectId(userId!) },
                { recipientRole: userRole },
            ],
        });

        res.json({ success: true, data: { count } });
    } catch (error) {
        console.error('Unread count error:', error);
        res.status(500).json({ success: false, message: 'Failed to get unread count' });
    }
};

/**
 * PUT /admin/notifications/:id/read
 */
export const markAsRead = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        await Notification.findByIdAndUpdate(id, { isRead: true });
        res.json({ success: true });
    } catch (error) {
        console.error('Mark read error:', error);
        res.status(500).json({ success: false, message: 'Failed to mark notification as read' });
    }
};

/**
 * PUT /admin/notifications/read-all
 */
export const markAllAsRead = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const userRole = req.userRole;
        const orgId = req.orgId;

        await Notification.updateMany(
            {
                orgId,
                isRead: false,
                $or: [
                    { recipientId: new Types.ObjectId(userId!) },
                    { recipientRole: userRole },
                ],
            },
            { isRead: true }
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Mark all read error:', error);
        res.status(500).json({ success: false, message: 'Failed to mark all as read' });
    }
};

/**
 * POST /admin/notifications/send
 * system_owner: can send to any user or role
 * teamleader: can only send to their own team members
 */
export const sendNotification = async (req: Request, res: Response) => {
    try {
        const { title, body, type, recipientId, recipientRole } = req.body;
        const userRole = req.userRole;
        const userId = req.userId;
        const orgId = req.orgId;

        if (!title || !body || !type) {
            res.status(400).json({ success: false, message: 'title, body, and type are required' });
            return;
        }

        // Teamleader can only send to their own team members
        if (userRole === 'teamleader') {
            if (recipientRole && recipientRole !== 'teammember') {
                res.status(403).json({ success: false, message: 'Team leaders can only send to team members' });
                return;
            }
            if (recipientId) {
                const target = await User.findById(recipientId).lean();
                if (!target || target.createdBy?.toString() !== userId) {
                    res.status(403).json({ success: false, message: 'You can only notify your own team members' });
                    return;
                }
            }
        }

        const notification = await Notification.create({
            orgId,
            type: type || 'custom',
            title,
            body,
            recipientId: recipientId || null,
            recipientRole: recipientRole || null,
            createdBy: userId,
            isRead: false,
        });

        // Determine targets for Push Notifications
        let matchQuery: any = { orgId, isActive: true, deletedAt: null };

        if (recipientId) {
            matchQuery._id = new Types.ObjectId(recipientId);
        } else if (recipientRole) {
            matchQuery.role = recipientRole;
        } else if (userRole === 'teamleader') {
            matchQuery.createdBy = new Types.ObjectId(userId!);
        }

        const targetUsers = await User.find(matchQuery).select('pushToken').lean() as Partial<IUser>[];

        const messages: ExpoPushMessage[] = [];
        for (const targetUser of targetUsers) {
            if (targetUser.pushToken && Expo.isExpoPushToken(targetUser.pushToken)) {
                messages.push({
                    to: targetUser.pushToken,
                    sound: 'default',
                    title: title,
                    body: body,
                    data: { type: type || 'custom', notificationId: notification._id },
                    channelId: 'default',
                    priority: 'high',
                });
            }
        }

        if (messages.length > 0) {
            const chunks = expo.chunkPushNotifications(messages);
            for (const chunk of chunks) {
                try {
                    await expo.sendPushNotificationsAsync(chunk);
                } catch (pushErr) {
                    console.error('Error sending push chunk:', pushErr);
                }
            }
        }

        res.status(201).json({ success: true, data: notification });
    } catch (error) {
        console.error('Send notification error:', error);
        res.status(500).json({ success: false, message: 'Failed to send notification' });
    }
};
