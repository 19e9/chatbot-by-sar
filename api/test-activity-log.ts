import mongoose from 'mongoose';
import { ActivityLog } from './src/models/ActivityLog.js';
import dotenv from 'dotenv';

dotenv.config();

async function testActivityLog() {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI!);
        console.log('✅ Connected to MongoDB');

        // Create a test log
        const testLog = await ActivityLog.create({
            orgId: new mongoose.Types.ObjectId('69850edd76826c12e1b4c817'),
            userId: new mongoose.Types.ObjectId('69850ede76826c12e1b4c822'),
            userEmail: 'owner@example.com',
            action: 'create',
            entityType: 'issue',
            entityId: new mongoose.Types.ObjectId(),
            entityName: 'Test Issue from Script',
            ipAddress: '127.0.0.1',
            userAgent: 'Test Script',
            timestamp: new Date(),
        });

        console.log('✅ Test log created:', testLog);

        // Count all logs
        const count = await ActivityLog.countDocuments();
        console.log(`📊 Total logs in database: ${count}`);

        // List recent logs
        const recentLogs = await ActivityLog.find().sort({ timestamp: -1 }).limit(5).lean();
        console.log('📋 Recent logs:', recentLogs);

        await mongoose.disconnect();
        console.log('✅ Disconnected from MongoDB');
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

testActivityLog();
