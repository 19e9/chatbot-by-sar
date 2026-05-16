import mongoose from 'mongoose';
import { User } from './src/models/User.js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

async function checkTechnicalUser() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI as string);
        console.log('Connected.');

        const technicalUser = await User.findOne({ role: 'technical' });

        if (!technicalUser) {
            console.log('No technical user found.');
            return;
        }

        console.log('Technical User found:');
        console.log(`ID: ${technicalUser._id}`);
        console.log(`Email: ${technicalUser.email}`);
        console.log(`Role: ${technicalUser.role}`);
        console.log(`Assigned System ID: ${technicalUser.assignedSystemId}`);
        console.log(`Type of Assigned System ID: ${typeof technicalUser.assignedSystemId}`);

        if (technicalUser.assignedSystemId) {
            console.log(`Assigned System ID toString(): ${technicalUser.assignedSystemId.toString()}`);
        } else {
            console.log('WARNING: User has NO assignedSystemId!');
        }

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected.');
    }
}

checkTechnicalUser();
