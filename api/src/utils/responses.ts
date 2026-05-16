import { Response } from 'express';

export interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
    res.status(statusCode).json({
        success: true,
        data,
    });
}

export function sendCreated<T>(res: Response, data: T): void {
    sendSuccess(res, data, 201);
}

export function sendNoContent(res: Response): void {
    res.status(204).send();
}

export function sendError(
    res: Response,
    error: string,
    statusCode = 400,
    message?: string
): void {
    res.status(statusCode).json({
        success: false,
        error,
        message,
    });
}

export function sendUnauthorized(res: Response, message = 'Unauthorized'): void {
    sendError(res, 'UNAUTHORIZED', 401, message);
}

export function sendForbidden(res: Response, message = 'Forbidden'): void {
    sendError(res, 'FORBIDDEN', 403, message);
}

export function sendNotFound(res: Response, message = 'Resource not found'): void {
    sendError(res, 'NOT_FOUND', 404, message);
}

export function sendConflict(res: Response, message = 'Resource already exists'): void {
    sendError(res, 'CONFLICT', 409, message);
}

export function sendInternalError(res: Response, message = 'Internal server error'): void {
    sendError(res, 'INTERNAL_ERROR', 500, message);
}
