import { z } from 'zod';

export const loginSchema = z.object({
    email: z.string().min(1, 'Email or ID Number is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    deviceId: z.string().min(1, 'Device ID is required').max(255),
    captchaId: z.string().optional(),
    captchaCode: z.string().optional(),
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
    deviceId: z.string().min(1, 'Device ID is required').max(255),
});

export const logoutSchema = z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
    deviceId: z.string().min(1, 'Device ID is required').max(255),
});

export const updatePushTokenSchema = z.object({
    pushToken: z.string().min(1, 'Push token is required'),
});

export const createSupportTicketSchema = z.object({
    fullName: z.string().min(2, 'Full name is required').max(100),
    email: z.string().email('Invalid email format'),
    idNumber: z.string().min(1, 'ID Number is required').max(10),
    problemType: z.enum(['forgot_password', 'update_password', 'change_email', 'system_error', 'other']),
    message: z.string().min(10, 'Message must be at least 10 characters').max(2000),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type UpdatePushTokenInput = z.infer<typeof updatePushTokenSchema>;
export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
