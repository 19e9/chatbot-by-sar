import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { logger } from '../utils/logger.js';
import { sendInternalError } from '../utils/responses.js';
import { config } from '../config/env.js';
import mongoose from 'mongoose';

interface CustomError extends Error {
    statusCode?: number;
    code?: string;
}

export const errorMiddleware: ErrorRequestHandler = (
    err: CustomError,
    _req: Request,
    res: Response,
    _next: NextFunction
): void => {
    // Log error
    logger.error({
        message: err.message,
        stack: err.stack,
        code: err.code,
    });

    // Also log to console for immediate visibility during development
    if (config.isDev) {
        console.error('❌ API Error:', err);
    }

    // Mongoose validation error
    if (err instanceof mongoose.Error.ValidationError) {
        const messages = Object.values(err.errors)
            .map((e) => e.message)
            .join('; ');
        res.status(400).json({
            success: false,
            error: 'VALIDATION_ERROR',
            message: messages,
        });
        return;
    }

    // Mongoose duplicate key error
    if (err.code === 'E11000' || (err as unknown as { code: number }).code === 11000) {
        res.status(409).json({
            success: false,
            error: 'DUPLICATE_KEY',
            message: 'A record with this value already exists',
        });
        return;
    }

    // Mongoose cast error (invalid ObjectId, etc.)
    if (err instanceof mongoose.Error.CastError) {
        res.status(400).json({
            success: false,
            error: 'INVALID_ID',
            message: `Invalid ${err.path}: ${err.value}`,
        });
        return;
    }

    // Custom errors with status code
    if (err.statusCode) {
        res.status(err.statusCode).json({
            success: false,
            error: err.code || 'ERROR',
            message: err.message,
        });
        return;
    }

    // Default to internal server error
    sendInternalError(res, config.isDev ? err.message : 'Internal server error');
};

// Not found handler
export function notFoundHandler(req: Request, res: Response): void {
    res.status(404).json({
        success: false,
        error: 'NOT_FOUND',
        message: `Cannot ${req.method} ${req.path}`,
    });
}
