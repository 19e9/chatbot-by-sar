import mongoose from 'mongoose';
import { config } from './env.js';
import { logger } from '../utils/logger.js';

export async function connectDatabase(): Promise<void> {
    try {
        await mongoose.connect(config.database.uri);
        logger.info('✅ Connected to MongoDB Atlas');

        // Run migrations after connection
        await runMigrations();
    } catch (error) {
        logger.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
}

async function runMigrations(): Promise<void> {
    try {
        const db = mongoose.connection.db;
        if (!db) return;

        const usersCollection = db.collection('users');

        // Migration: Rename jobNumber → idNumber for all users that still have the old field
        const result = await usersCollection.updateMany(
            { jobNumber: { $exists: true } },
            [
                {
                    $set: {
                        idNumber: { $ifNull: ['$idNumber', '$jobNumber'] }
                    }
                },
                {
                    $unset: 'jobNumber'
                }
            ]
        );

        if (result.modifiedCount > 0) {
            logger.info(`✅ Migration: Renamed jobNumber → idNumber for ${result.modifiedCount} users`);
        }

        // Drop old jobNumber index if it exists
        try {
            const indexes = await usersCollection.indexes();
            const hasJobNumberIndex = indexes.some((idx: any) => idx.key?.jobNumber !== undefined);
            if (hasJobNumberIndex) {
                await usersCollection.dropIndex('jobNumber_1');
                logger.info('✅ Migration: Dropped old jobNumber index');
            }
        } catch {
            // Index might not exist, that's fine
        }
    } catch (error) {
        logger.warn('⚠️ Migration warning (non-fatal):', error);
    }
}

mongoose.connection.on('error', (error) => {
    logger.error('MongoDB connection error:', error);
});

mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
});

// Graceful shutdown
process.on('SIGINT', async () => {
    await mongoose.connection.close();
    logger.info('MongoDB connection closed through app termination');
    process.exit(0);
});
