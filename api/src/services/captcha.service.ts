import crypto from 'crypto';
import svgCaptcha from 'svg-captcha';

interface CaptchaEntry {
    code: string;
    expiresAt: Date;
}

interface FailedAttemptEntry {
    count: number;
    lastAttempt: Date;
}

interface LockoutEntry {
    lockedUntil: Date;
}

const CAPTCHA_EXPIRY_MS = 5 * 60 * 1000;
const FAILED_ATTEMPTS_RESET_MS = 15 * 60 * 1000;
const CAPTCHA_THRESHOLD = 1;
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_DURATION_MS = 300 * 1000; // 300 seconds

const captchas = new Map<string, CaptchaEntry>();
const failedAttempts = new Map<string, FailedAttemptEntry>();
const lockouts = new Map<string, LockoutEntry>();

function cleanupExpired(): void {
    const now = Date.now();
    for (const [key, entry] of captchas) {
        if (entry.expiresAt.getTime() < now) captchas.delete(key);
    }
    for (const [key, entry] of failedAttempts) {
        if (now - entry.lastAttempt.getTime() > FAILED_ATTEMPTS_RESET_MS) failedAttempts.delete(key);
    }
    for (const [key, entry] of lockouts) {
        if (entry.lockedUntil.getTime() < now) lockouts.delete(key);
    }
}

setInterval(cleanupExpired, 60 * 1000);

export function isLockedOut(ip: string): boolean {
    const entry = lockouts.get(ip);
    if (!entry) return false;
    if (entry.lockedUntil.getTime() < Date.now()) {
        lockouts.delete(ip);
        return false;
    }
    return true;
}

export function getLockoutRemaining(ip: string): number {
    const entry = lockouts.get(ip);
    if (!entry) return 0;
    const remaining = Math.ceil((entry.lockedUntil.getTime() - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
}

export function recordFailedAttempt(ip: string): number {
    const existing = failedAttempts.get(ip);
    const now = new Date();

    if (existing && (now.getTime() - existing.lastAttempt.getTime()) > FAILED_ATTEMPTS_RESET_MS) {
        failedAttempts.set(ip, { count: 1, lastAttempt: now });
        return 1;
    }

    const count = (existing?.count || 0) + 1;
    failedAttempts.set(ip, { count, lastAttempt: now });

    if (count >= LOCKOUT_THRESHOLD) {
        lockouts.set(ip, { lockedUntil: new Date(Date.now() + LOCKOUT_DURATION_MS) });
        failedAttempts.delete(ip);
    }

    return count;
}

export function getFailedCount(ip: string): number {
    const entry = failedAttempts.get(ip);
    if (!entry) return 0;
    if (Date.now() - entry.lastAttempt.getTime() > FAILED_ATTEMPTS_RESET_MS) {
        failedAttempts.delete(ip);
        return 0;
    }
    return entry.count;
}

export function resetFailedAttempts(ip: string): void {
    failedAttempts.delete(ip);
    lockouts.delete(ip);
}

export function isCaptchaRequired(ip: string): boolean {
    return getFailedCount(ip) >= CAPTCHA_THRESHOLD;
}

export function generateCaptcha(): { captchaId: string; captchaCode: string } {
    const captchaId = crypto.randomUUID();
    const captcha = svgCaptcha.create({
        size: 5,
        ignoreChars: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
        noise: 2,
        color: true,
        background: '#1E3A5F', // matches app dark mode
        width: 150,
        height: 50
    });

    captchas.set(captchaId, {
        code: captcha.text.toLowerCase(),
        expiresAt: new Date(Date.now() + CAPTCHA_EXPIRY_MS),
    });

    // Return the SVG string as 'captchaCode' so API compatibility is maintained
    return { captchaId, captchaCode: captcha.data };
}

export function verifyCaptcha(captchaId: string, userCode: string): boolean {
    const entry = captchas.get(captchaId);
    if (!entry) return false;

    captchas.delete(captchaId);

    if (entry.expiresAt.getTime() < Date.now()) return false;

    return entry.code.toLowerCase() === userCode.toLowerCase();
}
