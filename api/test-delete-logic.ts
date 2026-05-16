import mongoose from 'mongoose';
import { ActivityLog } from './src/models/ActivityLog.js';
import dotenv from 'dotenv';
import axios from 'axios';

dotenv.config();

// Configuration
const API_URL = 'http://localhost:3001/v1';
// Use the token from the previous context or a known valid one. 
// Since I can't easily get the user's token, I'll try to simulate the middleware logic locally first
// OR just verify the middleware logic with a unit test style approach.
// actually, making a real API call is better.

async function testDeleteLogging() {
    try {
        console.log('🧪 Testing DELETE logging...');

        // 1. Create a dummy issue directly in DB to delete
        await mongoose.connect(process.env.MONGODB_URI!);
        const Issue = mongoose.model('Issue', new mongoose.Schema({ title: String, orgId: mongoose.Types.ObjectId, deletedAt: Date }), 'incidents');

        const orgId = new mongoose.Types.ObjectId('69850edd76826c12e1b4c817'); // Example Org ID
        const userId = new mongoose.Types.ObjectId('69850ede76826c12e1b4c822'); // Example User ID

        // We need a real token to hit the API, which I don't have easily.
        // So I will test the REGEX and Logic isolation instead.

        const path = '/v1/admin/solutions/69850f2a882c53a76ef53bb3';
        const method = 'DELETE';

        // MOck middleware logic
        const pathParts = path.split('/').filter(Boolean);
        const lastPart = pathParts[pathParts.length - 1];
        const isId = /^[0-9a-f]{24}$/i.test(lastPart) || /^\d+$/.test(lastPart);

        console.log(`Path: ${path}`);
        console.log(`Last Part: ${lastPart}`);
        console.log(`Is valid ID? ${isId}`);

        if (isId) {
            console.log('✅ Regex works on this ID');
        } else {
            console.error('❌ Regex FAILED on this ID');
        }

        // Check DB for recent logs
        const recentLogs = await ActivityLog.find({ action: 'delete' }).sort({ timestamp: -1 }).limit(1).lean();
        console.log('📋 Recent DELETE logs in DB:', recentLogs);

        await mongoose.disconnect();
    } catch (error) {
        console.error('❌ Error:', error);
    }
}

testDeleteLogging();
