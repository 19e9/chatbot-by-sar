import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { sendError } from '../utils/responses.js';

type ValidationTarget = 'body' | 'query' | 'params';

/**
 * Middleware factory for validating request data with Zod schemas
 */
export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
    return (req: Request, res: Response, next: NextFunction): void => {
        try {
            const dataToValidate = req[target];
            const result = schema.safeParse(dataToValidate);

            if (!result.success) {
                const formattedErrors = formatZodError(result.error);
                console.error('❌ Validation Error:', JSON.stringify({
                    path: req.path,
                    method: req.method,
                    body: req.body,
                    zodErrors: result.error.errors,
                    formatted: formattedErrors
                }, null, 2));
                sendError(res, 'VALIDATION_ERROR', 400, formattedErrors);
                return;
            }

            // For body, we can replace with parsed data
            // For query/params, they are read-only, so we just validate
            if (target === 'body') {
                req[target] = result.data;
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

function formatZodError(error: ZodError): string {
    if (!error.errors || !Array.isArray(error.errors)) {
        return error.message || 'Validation error';
    }

    const messages = error.errors.map((err) => {
        const path = err.path.join('.');
        return path ? `${path}: ${err.message}` : err.message;
    });

    return messages.join('; ');
}

// Combine multiple validations
export function validateAll(validations: { schema: ZodSchema; target: ValidationTarget }[]) {
    return (req: Request, res: Response, next: NextFunction): void => {
        for (const { schema, target } of validations) {
            const dataToValidate = req[target];
            const result = schema.safeParse(dataToValidate);

            if (!result.success) {
                const formattedErrors = formatZodError(result.error);
                sendError(res, 'VALIDATION_ERROR', 400, formattedErrors);
                return;
            }

            // For body, we can replace with parsed data
            // For query/params, they are read-only, so we just validate
            if (target === 'body') {
                req[target] = result.data;
            }
        }

        next();
    };
}
