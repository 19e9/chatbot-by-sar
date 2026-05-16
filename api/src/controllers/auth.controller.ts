import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { authService } from '../services/auth.service.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { User } from '../models/User.js';
import { sendSuccess, sendUnauthorized, sendNoContent } from '../utils/responses.js';
import { LoginInput, RefreshTokenInput, LogoutInput } from '../validators/auth.schema.js';
import {
    recordFailedAttempt,
    resetFailedAttempts,
    isCaptchaRequired,
    isLockedOut,
    getLockoutRemaining,
    generateCaptcha,
    verifyCaptcha,
} from '../services/captcha.service.js';

async function logFailedLogin(emailInput: string, ip: string, userAgent: string, reason: string): Promise<void> {
    try {
        const isEmail = emailInput.includes('@');
        const query = isEmail
            ? { email: emailInput.toLowerCase(), deletedAt: null }
            : { $or: [{ idNumber: emailInput }, { jobNumber: emailInput }], deletedAt: null };

        const user = await User.findOne(query).select('_id orgId email firstName lastName').lean();

        if (user) {
            await ActivityLog.create({
                orgId: user.orgId,
                userId: user._id,
                userEmail: user.email,
                action: 'failed_login',
                entityType: 'auth',
                entityId: user._id,
                entityName: `${user.firstName} ${user.lastName}`,
                changes: { reason },
                ipAddress: ip,
                userAgent,
                timestamp: new Date(),
            });
        }
    } catch (err) {
        console.error('Failed to log failed login:', err);
    }
}

export async function login(
    req: Request<unknown, unknown, LoginInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { email, password, deviceId, captchaId, captchaCode } = req.body;
        const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
        const userAgent = req.get('user-agent') || 'unknown';

        // Check if IP is locked out
        if (isLockedOut(clientIp)) {
            const remaining = getLockoutRemaining(clientIp);
            res.status(429).json({
                success: false,
                error: 'ACCOUNT_LOCKED',
                message: `Too many failed attempts. Please try again in ${remaining} seconds.`,
                data: { lockoutSeconds: remaining },
            });
            return;
        }

        // Check if captcha is required for this IP
        if (isCaptchaRequired(clientIp)) {
            if (!captchaId || !captchaCode) {
                const captcha = generateCaptcha();
                logFailedLogin(email, clientIp, userAgent, 'Captcha required but not provided');
                res.status(403).json({
                    success: false,
                    error: 'CAPTCHA_REQUIRED',
                    message: 'Please enter the verification code',
                    data: { captchaId: captcha.captchaId, captchaCode: captcha.captchaCode },
                });
                return;
            }

            if (!verifyCaptcha(captchaId, captchaCode)) {
                const newCaptcha = generateCaptcha();
                logFailedLogin(email, clientIp, userAgent, 'Invalid captcha code');
                res.status(403).json({
                    success: false,
                    error: 'CAPTCHA_INVALID',
                    message: 'Incorrect verification code. Please try again.',
                    data: { captchaId: newCaptcha.captchaId, captchaCode: newCaptcha.captchaCode },
                });
                return;
            }
        }

        const result = await authService.login(email, password, deviceId);

        if (!result) {
            const failCount = recordFailedAttempt(clientIp);
            logFailedLogin(email, clientIp, userAgent, 'Invalid credentials');

            // Check if lockout was triggered by this attempt
            if (isLockedOut(clientIp)) {
                const remaining = getLockoutRemaining(clientIp);
                logFailedLogin(email, clientIp, userAgent, `Account locked for ${remaining}s after ${failCount} failed attempts`);
                res.status(429).json({
                    success: false,
                    error: 'ACCOUNT_LOCKED',
                    message: `Too many failed attempts. Please try again in ${remaining} seconds.`,
                    data: { lockoutSeconds: remaining },
                });
            } else {
                const captcha = generateCaptcha();
                res.status(403).json({
                    success: false,
                    error: 'CAPTCHA_REQUIRED',
                    message: 'Invalid email or password',
                    data: { captchaId: captcha.captchaId, captchaCode: captcha.captchaCode },
                });
            }
            return;
        }

        resetFailedAttempts(clientIp);

        ActivityLog.create({
            orgId: new Types.ObjectId(result.user.orgId),
            userId: new Types.ObjectId(result.user.id),
            userEmail: result.user.email,
            action: 'login',
            entityType: 'auth',
            entityId: new Types.ObjectId(result.user.id),
            entityName: `${result.user.firstName} ${result.user.lastName}`,
            ipAddress: clientIp,
            userAgent,
            timestamp: new Date(),
        }).catch((err) => console.error('Failed to log login activity:', err));

        sendSuccess(res, {
            accessToken: result.tokens.accessToken,
            refreshToken: result.tokens.refreshToken,
            user: result.user,
        });
    } catch (error) {
        if (error instanceof Error && error.message === 'INACTIVE_USER') {
            sendUnauthorized(res, 'Your account is inactive. Please contact the system teamleader.');
            return;
        }
        next(error);
    }
}

export async function refresh(
    req: Request<unknown, unknown, RefreshTokenInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { refreshToken, deviceId } = req.body;

        const tokens = await authService.refresh(refreshToken, deviceId);

        if (!tokens) {
            sendUnauthorized(res, 'Invalid or expired refresh token');
            return;
        }

        sendSuccess(res, {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
        });
    } catch (error) {
        next(error);
    }
}

export async function logout(
    req: Request<unknown, unknown, LogoutInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { refreshToken, deviceId } = req.body;

        // Log logout before invalidating the token
        if (req.userId && req.orgId) {
            const logUser = await User.findById(req.userId).select('firstName lastName email').lean();
            const userName = logUser ? `${logUser.firstName} ${logUser.lastName}` : (req.userEmail || 'User');
            const userEmail = logUser?.email || req.userEmail || 'unknown';

            ActivityLog.create({
                orgId: new Types.ObjectId(req.orgId),
                userId: new Types.ObjectId(req.userId),
                userEmail,
                action: 'logout',
                entityType: 'auth',
                entityId: new Types.ObjectId(req.userId),
                entityName: userName,
                ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
                userAgent: req.get('user-agent') || 'unknown',
                timestamp: new Date(),
            }).catch((err) => console.error('Failed to log logout activity:', err));
        }

        await authService.logout(refreshToken, deviceId);

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}

export async function me(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const userId = req.userId;

        if (!userId) {
            sendUnauthorized(res, 'Not authenticated');
            return;
        }

        const user = await authService.getUserById(userId);

        if (!user) {
            sendUnauthorized(res, 'User not found');
            return;
        }

        sendSuccess(res, { user });
    } catch (error) {
        next(error);
    }
}

export async function updatePushToken(
    req: Request<unknown, unknown, { pushToken: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const userId = req.userId;
        const { pushToken } = req.body;

        if (!userId) {
            sendUnauthorized(res, 'Not authenticated');
            return;
        }

        await User.findByIdAndUpdate(userId, { pushToken });

        sendSuccess(res, { message: 'Push token updated successfully' });
    } catch (error) {
        next(error);
    }
}
