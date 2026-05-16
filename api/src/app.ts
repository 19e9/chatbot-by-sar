import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';

import { config } from './config/env.js';
import { logger } from './utils/logger.js';
import { errorMiddleware, notFoundHandler } from './middleware/error.middleware.js';
import { authRoutes, syncRoutes, adminRoutes } from './routes/index.js';

const app = express();

// Security headers
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS
app.use(
    cors({
        origin: config.security.corsOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    })
);

// Rate limiting (only in production)
if (!config.isDev) {
    const limiter = rateLimit({
        windowMs: config.security.rateLimitWindowMs,
        max: config.security.rateLimitMaxRequests,
        message: {
            success: false,
            error: 'RATE_LIMITED',
            message: 'Too many requests, please try again later.',
        },
        standardHeaders: true,
        legacyHeaders: false,
    });
    app.use(limiter);
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files (uploaded images/documents)
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicPath = path.join(__dirname, '../public');
app.use('/uploads', cors(), express.static(path.join(publicPath, 'uploads')));

// Request logging
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const createPinoHttp = pinoHttp as any;
app.use(
    createPinoHttp({
        logger,
        autoLogging: config.isDev,
        customLogLevel: (_req: unknown, res: { statusCode: number }) => {
            if (res.statusCode >= 500) return 'error';
            if (res.statusCode >= 400) return 'warn';
            return 'info';
        },
    })
);

// Health check
app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        environment: config.isDev ? 'development' : 'production',
    });
});

// API Routes (versioned)
app.use('/v1/auth', authRoutes);
app.use('/v1/sync', syncRoutes);
app.use('/v1/admin', adminRoutes);

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorMiddleware);

export default app;
