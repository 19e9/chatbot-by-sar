import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, DecodedToken } from '../utils/jwt.js';
import { sendUnauthorized } from '../utils/responses.js';
import { User } from '../models/User.js';

// Extend Express Request to include user
declare global {
    namespace Express {
        interface Request {
            user?: DecodedToken;
            userId?: string;
            orgId?: string;
            userRole?: string;
            userEmail?: string;
        }
    }
}

export async function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            sendUnauthorized(res, 'No token provided');
            return;
        }

        const token = authHeader.substring(7);

        try {
            const decoded = verifyAccessToken(token);

            // Verify user still exists and is active
            const user = await User.findById(decoded.sub).select('isActive deletedAt').lean();

            if (!user || !user.isActive || user.deletedAt) {
                sendUnauthorized(res, 'User not found or inactive');
                return;
            }

            // Attach user info to request
            req.user = decoded;
            req.userId = decoded.sub;
            req.orgId = decoded.orgId;
            req.userRole = decoded.role;
            req.userEmail = decoded.email;

            next();
        } catch {
            sendUnauthorized(res, 'Invalid token');
            return;
        }
    } catch (error) {
        next(error);
    }
}

// Optional auth - attaches user if token present but doesn't require it
export async function optionalAuthMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            next();
            return;
        }

        const token = authHeader.substring(7);

        try {
            const decoded = verifyAccessToken(token);
            req.user = decoded;
            req.userId = decoded.sub;
            req.orgId = decoded.orgId;
            req.userRole = decoded.role;
            req.userEmail = decoded.email;
        } catch {
            // Ignore invalid tokens in optional auth
        }

        next();
    } catch (error) {
        next(error);
    }
}
