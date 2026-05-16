import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().default('3001').transform(Number),

    // MongoDB
    MONGODB_URI: z.string().min(1, 'MongoDB URI is required'),

    // JWT
    JWT_SECRET: z.string().min(32, 'JWT secret must be at least 32 characters'),
    JWT_EXPIRES_IN: z.string().default('15m'),
    REFRESH_TOKEN_SECRET: z.string().min(32, 'Refresh token secret must be at least 32 characters'),
    REFRESH_TOKEN_EXPIRES_IN: z.string().default('30d'),

    // S3/R2 Storage
    STORAGE_PROVIDER: z.enum(['s3', 'local']).default('local'),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
    S3_ENDPOINT: z.string().optional(),

    // Security
    // Public-facing API URL for constructing file URLs
    API_URL: z.string().optional(),

    CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:8081'),
    RATE_LIMIT_WINDOW_MS: z.string().default('900000').transform(Number),
    RATE_LIMIT_MAX_REQUESTS: z.string().default('100').transform(Number),

    // Logging
    LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error('❌ Invalid environment variables:');
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
}

export const env = parsed.data;

export const config = {
    isDev: env.NODE_ENV === 'development',
    isProd: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',

    server: {
        port: env.PORT,
        host: 'localhost',
        protocol: 'http',
        apiUrl: env.API_URL || `http://localhost:${env.PORT}`,
    },

    database: {
        uri: env.MONGODB_URI,
    },

    jwt: {
        secret: env.JWT_SECRET,
        expiresIn: env.JWT_EXPIRES_IN,
        refreshSecret: env.REFRESH_TOKEN_SECRET,
        refreshExpiresIn: env.REFRESH_TOKEN_EXPIRES_IN,
    },

    s3: {
        provider: env.STORAGE_PROVIDER,
        bucket: env.S3_BUCKET,
        region: env.S3_REGION,
        accessKey: env.S3_ACCESS_KEY,
        secretKey: env.S3_SECRET_KEY,
        endpoint: env.S3_ENDPOINT,
    },

    security: {
        corsOrigins: env.CORS_ORIGINS.split(',').map(origin => origin.trim()),
        rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
        rateLimitMaxRequests: env.RATE_LIMIT_MAX_REQUESTS,
    },

    logging: {
        level: env.LOG_LEVEL,
    },
};
