import { Request, Response, NextFunction } from 'express';
import { SupportTicket, TicketStatus } from '../models/SupportTicket.js';
import { User } from '../models/User.js';
import { sendCreated, sendSuccess, sendNotFound } from '../utils/responses.js';
import { Types } from 'mongoose';

// Rate limiting for support tickets
interface RateLimitEntry {
    count: number;
    lastAttempt: Date;
}

interface LockoutEntry {
    lockedUntil: Date;
}

const SUPPORT_LOCKOUT_THRESHOLD = 5;
const SUPPORT_LOCKOUT_DURATION_MS = 300 * 1000;
const SUPPORT_RESET_MS = 15 * 60 * 1000;

const supportAttempts = new Map<string, RateLimitEntry>();
const supportLockouts = new Map<string, LockoutEntry>();

setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of supportAttempts) {
        if (now - entry.lastAttempt.getTime() > SUPPORT_RESET_MS) supportAttempts.delete(key);
    }
    for (const [key, entry] of supportLockouts) {
        if (entry.lockedUntil.getTime() < now) supportLockouts.delete(key);
    }
}, 60 * 1000);

function isSupportLocked(ip: string): boolean {
    const entry = supportLockouts.get(ip);
    if (!entry) return false;
    if (entry.lockedUntil.getTime() < Date.now()) {
        supportLockouts.delete(ip);
        return false;
    }
    return true;
}

function getSupportLockoutRemaining(ip: string): number {
    const entry = supportLockouts.get(ip);
    if (!entry) return 0;
    const remaining = Math.ceil((entry.lockedUntil.getTime() - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
}

function recordSupportAttempt(ip: string): number {
    const existing = supportAttempts.get(ip);
    const now = new Date();

    if (existing && (now.getTime() - existing.lastAttempt.getTime()) > SUPPORT_RESET_MS) {
        supportAttempts.set(ip, { count: 1, lastAttempt: now });
        return 1;
    }

    const count = (existing?.count || 0) + 1;
    supportAttempts.set(ip, { count, lastAttempt: now });

    if (count >= SUPPORT_LOCKOUT_THRESHOLD) {
        supportLockouts.set(ip, { lockedUntil: new Date(Date.now() + SUPPORT_LOCKOUT_DURATION_MS) });
        supportAttempts.delete(ip);
    }

    return count;
}

/**
 * Public: Create a new support ticket
 */
export async function createTicket(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

        // Check lockout
        if (isSupportLocked(clientIp)) {
            const remaining = getSupportLockoutRemaining(clientIp);
            res.status(429).json({
                success: false,
                error: 'SUPPORT_LOCKED',
                message: `Too many attempts. Please try again in ${remaining} seconds.`,
                data: { lockoutSeconds: remaining },
            });
            return;
        }

        const { fullName, email, idNumber, problemType, message } = req.body;

        // Verify email + idNumber match a real user
        const user = await User.findOne({
            email: email.toLowerCase(),
            $or: [{ idNumber }, { jobNumber: idNumber }],
            deletedAt: null,
        }).lean();

        if (!user) {
            recordSupportAttempt(clientIp);

            // Check if lockout was just triggered
            if (isSupportLocked(clientIp)) {
                const remaining = getSupportLockoutRemaining(clientIp);
                res.status(429).json({
                    success: false,
                    error: 'SUPPORT_LOCKED',
                    message: `Too many attempts. Please try again in ${remaining} seconds.`,
                    data: { lockoutSeconds: remaining },
                });
            } else {
                res.status(400).json({
                    success: false,
                    error: 'INVALID_IDENTITY',
                    message: 'The email or ID number is incorrect. Please verify your information.',
                });
            }
            return;
        }

        const ticket = await SupportTicket.create({
            fullName,
            email,
            problemType,
            message,
            status: 'open',
        });

        sendCreated(res, ticket);
    } catch (error) {
        next(error);
    }
}

/**
 * Owner / Teamleader: List support tickets
 * Teamleader sees only tickets from teammembers they created
 */
export async function listTickets(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { status, page = 1, limit = 10 } = req.query;
        const skip = (Number(page) - 1) * Number(limit);

        const query: any = {};
        if (status) {
            query.status = status;
        }

        // If teamleader, only show tickets from their teammembers
        if (req.userRole === 'teamleader' && req.userId) {
            const myMembers = await User.find({
                createdBy: new Types.ObjectId(req.userId),
                role: 'teammember',
                deletedAt: null,
            }).select('email').lean();

            const memberEmails = myMembers.map((m) => m.email.toLowerCase());
            query.email = { $in: memberEmails };
        }

        const [tickets, total] = await Promise.all([
            SupportTicket.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(Number(limit)),
            SupportTicket.countDocuments(query)
        ]);

        sendSuccess(res, {
            tickets,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                pages: Math.ceil(total / Number(limit))
            }
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Owner / Teamleader: Update ticket status
 */
export async function updateTicketStatus(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const resolverId = req.userId;

        if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) {
            res.status(400).json({ success: false, message: 'Invalid status' });
            return;
        }

        const ticket = await SupportTicket.findById(id);
        if (!ticket) {
            sendNotFound(res, 'Ticket not found');
            return;
        }

        // Teamleader can only update tickets from their own members
        if (req.userRole === 'teamleader' && req.userId) {
            const member = await User.findOne({
                email: ticket.email.toLowerCase(),
                createdBy: new Types.ObjectId(req.userId),
                deletedAt: null,
            }).lean();
            if (!member) {
                res.status(403).json({ success: false, message: 'You can only manage tickets from your team members' });
                return;
            }
        }

        ticket.status = status as TicketStatus;
        if (status === 'resolved' || status === 'closed') {
            ticket.resolvedAt = new Date();
            if (resolverId) {
                ticket.resolvedBy = new Types.ObjectId(resolverId);
            }
        }

        await ticket.save();

        sendSuccess(res, ticket);
    } catch (error) {
        next(error);
    }
}

/**
 * Owner / Teamleader: Delete ticket
 */
export async function deleteTicket(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;

        const ticket = await SupportTicket.findById(id);
        if (!ticket) {
            sendNotFound(res, 'Ticket not found');
            return;
        }

        // Teamleader can only delete tickets from their own members
        if (req.userRole === 'teamleader' && req.userId) {
            const member = await User.findOne({
                email: ticket.email.toLowerCase(),
                createdBy: new Types.ObjectId(req.userId),
                deletedAt: null,
            }).lean();
            if (!member) {
                res.status(403).json({ success: false, message: 'You can only manage tickets from your team members' });
                return;
            }
        }

        await SupportTicket.deleteOne({ _id: id });

        sendSuccess(res, { message: 'Ticket deleted successfully' });
    } catch (error) {
        next(error);
    }
}
