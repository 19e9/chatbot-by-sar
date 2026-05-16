import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { User } from '../models/User.js';
import { sendSuccess } from '../utils/responses.js';
import { PaginationQuery } from '../validators/admin.schema.js';

/**
 * Get list of Teammember users created by the current Teamleader
 * Only accessible by Teamleader role
 */
export async function getMyTeammembers(
    req: Request<unknown, unknown, unknown, PaginationQuery>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { page = 1, limit = 20, search } = req.query;
        const userId = req.userId;
        const userRole = req.userRole;

        if (!userId || userRole !== 'teamleader') {
            res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'Only Teamleaders can access this endpoint' });
            return;
        }

        // Build query for Teammember users created by this Teamleader
        const query: Record<string, unknown> = {
            role: 'teammember',
            createdBy: new Types.ObjectId(userId),
            deletedAt: null,
        };

        // Search filter
        if (search) {
            query.$or = [
                { email: { $regex: search, $options: 'i' } },
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } },
            ];
        }

        const skip = (page - 1) * limit;

        const [users, total] = await Promise.all([
            User.find(query)
                .select('-passwordHash')
                .skip(skip)
                .limit(limit)
                .sort({ createdAt: -1 })
                .lean(),
            User.countDocuments(query),
        ]);

        sendSuccess(res, {
            items: users.map((u) => ({ ...u, id: u._id.toString() })),
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        });
    } catch (error) {
        next(error);
    }
}
