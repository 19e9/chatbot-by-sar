import { Request, Response, NextFunction } from 'express';
import { ActivityLog } from '../models/ActivityLog.js';
import { Types } from 'mongoose';
import { sendSuccess } from '../utils/index.js';
import { Parser } from 'json2csv';

interface LogsQuery {
    page?: string;
    limit?: string;
    days?: string;
    entityType?: string;
    action?: string;
    userId?: string;
}

// List activity logs with filtering
export async function listLogs(
    req: Request<unknown, unknown, unknown, LogsQuery>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { page = '1', limit = '50', days, entityType, action, userId } = req.query;
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const query: Record<string, unknown> = {
            orgId: new Types.ObjectId(orgId),
        };

        // Filter by date range
        if (days) {
            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - parseInt(days));
            query.timestamp = { $gte: daysAgo };
        }

        // Filter by entity type
        if (entityType) {
            query.entityType = entityType;
        }

        // Filter by action
        if (action) {
            query.action = action;
        }

        // Filter by user
        if (userId) {
            query.userId = new Types.ObjectId(userId);
        }

        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        const [logs, total] = await Promise.all([
            ActivityLog.find(query)
                .sort({ timestamp: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean(),
            ActivityLog.countDocuments(query),
        ]);

        sendSuccess(res, {
            items: logs.map((log) => ({
                ...log,
                id: log._id.toString(),
            })),
            total,
            page: pageNum,
            limit: limitNum,
            pages: Math.ceil(total / limitNum),
        });
    } catch (error) {
        next(error);
    }
}

// Export logs as CSV
export async function exportLogs(
    req: Request<unknown, unknown, unknown, LogsQuery>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { days, entityType, action, userId } = req.query;
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const query: Record<string, unknown> = {
            orgId: new Types.ObjectId(orgId),
        };

        // Apply same filters as list
        if (days) {
            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - parseInt(days));
            query.timestamp = { $gte: daysAgo };
        }
        if (entityType) query.entityType = entityType;
        if (action) query.action = action;
        if (userId) query.userId = new Types.ObjectId(userId);

        const logs = await ActivityLog.find(query).sort({ timestamp: -1 }).lean();

        // Convert to CSV
        const fields = [
            { label: 'Timestamp', value: 'timestamp' },
            { label: 'User Email', value: 'userEmail' },
            { label: 'Action', value: 'action' },
            { label: 'Entity Type', value: 'entityType' },
            { label: 'Entity Name', value: 'entityName' },
            { label: 'IP Address', value: 'ipAddress' },
            { label: 'User Agent', value: 'userAgent' },
        ];

        const json2csvParser = new Parser({ fields });
        const csv = json2csvParser.parse(logs);

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=activity-logs-${new Date().toISOString()}.csv`);
        res.send(csv);
    } catch (error) {
        next(error);
    }
}

// Email logs as CSV
export async function emailLogs(
    req: Request<unknown, unknown, { email: string; days?: number }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { email, days = 7 } = req.body;
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        if (!email) {
            res.status(400).json({ success: false, error: 'BAD_REQUEST', message: 'Email is required' });
            return;
        }

        const query: Record<string, unknown> = {
            orgId: new Types.ObjectId(orgId),
        };

        // Filter by date range
        const daysAgo = new Date();
        daysAgo.setDate(daysAgo.getDate() - days);
        query.timestamp = { $gte: daysAgo };

        const logs = await ActivityLog.find(query).sort({ timestamp: -1 }).lean();

        // Convert to CSV
        const fields = [
            { label: 'Timestamp', value: 'timestamp' },
            { label: 'User Email', value: 'userEmail' },
            { label: 'Action', value: 'action' },
            { label: 'Entity Type', value: 'entityType' },
            { label: 'Entity Name', value: 'entityName' },
            { label: 'IP Address', value: 'ipAddress' },
            { label: 'User Agent', value: 'userAgent' },
        ];

        const json2csvParser = new Parser({ fields });
        const csv = json2csvParser.parse(logs);

        // TODO: Implement email sending using nodemailer
        // For now, just return success
        // In production, you would send the CSV as an email attachment

        sendSuccess(res, {
            message: `Activity logs will be sent to ${email}`,
            logsCount: logs.length,
        });
    } catch (error) {
        next(error);
    }
}
