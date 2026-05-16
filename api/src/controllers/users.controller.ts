import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { sendSuccess, sendCreated, sendNoContent, sendNotFound, sendForbidden } from '../utils/responses.js';
import { CreateUserInput, UpdateUserInput, PaginationQuery } from '../validators/admin.schema.js';
import { createNotification } from '../services/notification.service.js';

export async function listUsers(
    req: Request<unknown, unknown, unknown, PaginationQuery>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { page, limit, search } = req.query;
        const orgId = req.orgId;
        const userRole = req.userRole;
        const userId = req.userId;

        if (!orgId || !userRole || !userId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Authentication data not found' });
            return;
        }

        // Build query
        const query: Record<string, unknown> = { deletedAt: null };

        // Scope by org unless system owner
        if (userRole !== 'system_owner') {
            query.orgId = new Types.ObjectId(orgId);
        }

        // Teamleader can only see Teammember users they created
        if (userRole === 'teamleader') {
            query.role = 'teammember';
            query.createdBy = new Types.ObjectId(userId);
        }

        // L1 Team Leader can only see teamleader and teammember roles
        if (userRole === 'l1_team_leader') {
            query.role = { $in: ['teamleader', 'teammember'] };
        }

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
                .populate('createdBy', 'firstName lastName city')
                .populate('assignedSystemId', 'name')
                .skip(skip)
                .limit(limit)
                .sort({ createdAt: -1 })
                .lean(),
            User.countDocuments(query),
        ]);

        sendSuccess(res, {
            items: users.map((u: any) => {
                const { jobNumber, ...rest } = u;
                return {
                    ...rest,
                    id: u._id.toString(),
                    idNumber: u.idNumber || jobNumber || undefined,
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

export async function getUser(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const userRole = req.userRole!;

        const user = await User.findById(id).select('-passwordHash').lean();

        if (!user || user.deletedAt) {
            sendNotFound(res, 'User not found');
            return;
        }

        // Check org access
        if (userRole !== 'system_owner' && user.orgId.toString() !== orgId) {
            sendForbidden(res);
            return;
        }

        const { jobNumber, ...rest } = user as any;
        sendSuccess(res, {
            ...rest,
            id: user._id.toString(),
            idNumber: (user as any).idNumber || jobNumber || undefined,
        });
    } catch (error) {
        next(error);
    }
}

export async function createUser(
    req: Request<unknown, unknown, CreateUserInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const data = req.body;
        const creatorId = req.userId!;
        const creatorRole = req.userRole!;
        const creatorOrgId = req.orgId!;

        // Teamleaders can only create users in their own org
        if (creatorRole !== 'system_owner' && data.orgId && data.orgId !== creatorOrgId) {
            sendForbidden(res, 'You can only create users in your own organization');
            return;
        }

        // Default to creator's org if not specified
        const targetOrgId = data.orgId || creatorOrgId;

        // Teamleaders can only create Teammember users
        if (creatorRole === 'teamleader' && data.role !== 'teammember') {
            sendForbidden(res, 'Teamleaders can only create Teammember users');
            return;
        }

        // Validate city field for Teamleader role
        if (data.role === 'teamleader' && !data.city) {
            sendForbidden(res, 'City field is required for Teamleader users');
            return;
        }

        // Validate assignedSystemId for Technical role (optional but if provided must be valid)
        // Note: Technical users can be created without system and assigned later by Owner

        const user = await User.create({
            ...data,
            passwordHash: data.password, // Will be hashed by pre-save hook
            orgId: new Types.ObjectId(targetOrgId),
            createdBy: new Types.ObjectId(creatorId),
        });

        const safeUser = user.toSafeObject();

        // Notify audit + system_owner of new user creation
        createNotification({
            orgId: targetOrgId,
            type: 'new_user',
            title: '👤 New User Created',
            body: `A new user "${user.firstName} ${user.lastName}" (${user.role}) was created.`,
            recipientRole: 'audit',
            createdBy: creatorId,
        });
        createNotification({
            orgId: targetOrgId,
            type: 'new_user',
            title: '👤 New User Created',
            body: `A new user "${user.firstName} ${user.lastName}" (${user.role}) was created.`,
            recipientRole: 'system_owner',
            createdBy: creatorId,
        });

        sendCreated(res, { ...safeUser, id: user._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function updateUser(
    req: Request<{ id: string }, unknown, UpdateUserInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const data = req.body;
        const updaterRole = req.userRole!;
        const updaterOrgId = req.orgId!;

        const user = await User.findById(id);

        if (!user || user.deletedAt) {
            sendNotFound(res, 'User not found');
            return;
        }

        // Check org access
        if (updaterRole !== 'system_owner' && user.orgId.toString() !== updaterOrgId) {
            sendForbidden(res);
            return;
        }

        // Teamleader can only update Teammember users they created
        if (updaterRole === 'teamleader') {
            if (user.role !== 'teammember' || user.createdBy?.toString() !== req.userId) {
                sendForbidden(res, 'You can only update Teammember users you created');
                return;
            }
        }

        // Role change check
        if (data.role) {
            if (updaterRole === 'teamleader') {
                sendForbidden(res, 'Teamleaders cannot change user roles');
                return;
            }
        }

        // Build $set and $unset operations directly for MongoDB
        const $set: Record<string, unknown> = {};
        const $unset: Record<string, unknown> = {};

        if (data.email) $set.email = data.email;
        if (data.password) $set.passwordHash = await bcrypt.hash(data.password, 12);
        if (data.role && updaterRole === 'system_owner') $set.role = data.role;
        if (data.firstName) $set.firstName = data.firstName;
        if (data.lastName) $set.lastName = data.lastName;
        if (data.city) $set.city = data.city;
        if (data.idNumber) {
            $set.idNumber = data.idNumber;
            $unset.jobNumber = 1; // Remove legacy field
        }
        if (data.assignedSystemId) $set.assignedSystemId = new Types.ObjectId(data.assignedSystemId);
        if (typeof data.isActive === 'boolean') $set.isActive = data.isActive;

        // Increment version
        const updateOps: Record<string, unknown> = { $set, $inc: { version: 1 } };
        if (Object.keys($unset).length > 0) {
            updateOps.$unset = $unset;
        }

        const updatedUser = await User.findByIdAndUpdate(
            id,
            updateOps,
            { new: true, runValidators: false }
        ).select('-passwordHash').lean();

        if (!updatedUser) {
            sendNotFound(res, 'User not found after update');
            return;
        }

        // Map response to ensure idNumber is included
        const { jobNumber: _jn, ...rest } = updatedUser as any;

        // Notify system_owner of user update
        createNotification({
            orgId: updaterOrgId,
            type: 'user_updated',
            title: '✏️ User Updated',
            body: `User "${updatedUser.firstName} ${updatedUser.lastName}" was updated by a ${updaterRole}.`,
            recipientRole: 'system_owner',
            createdBy: req.userId,
        });

        sendSuccess(res, {
            ...rest,
            id: updatedUser._id.toString(),
            idNumber: (updatedUser as any).idNumber || _jn || undefined,
        });
    } catch (error) {
        console.error('❌ Update user error:', error);
        next(error);
    }
}

export async function deleteUser(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const deleterRole = req.userRole!;
        const deleterOrgId = req.orgId!;
        const deleterId = req.userId!;

        // Cannot delete self
        if (id === deleterId) {
            sendForbidden(res, 'You cannot delete your own account');
            return;
        }

        const user = await User.findById(id);

        if (!user || user.deletedAt) {
            sendNotFound(res, 'User not found');
            return;
        }

        // Check org access
        if (deleterRole !== 'system_owner' && user.orgId.toString() !== deleterOrgId) {
            sendForbidden(res);
            return;
        }

        // Teamleader can only delete Teammember users they created
        if (deleterRole === 'teamleader') {
            if (user.role !== 'teammember' || user.createdBy?.toString() !== deleterId) {
                sendForbidden(res, 'You can only delete Teammember users you created');
                return;
            }
        }

        // Hard delete - remove from database
        await User.deleteOne({ _id: user._id });

        // Notify system_owner of user deletion
        createNotification({
            orgId: deleterOrgId,
            type: 'user_deleted',
            title: '🗑️ User Deleted',
            body: `User "${user.firstName} ${user.lastName}" was deleted by a ${deleterRole}.`,
            recipientRole: 'system_owner',
            createdBy: deleterId,
        });

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}
