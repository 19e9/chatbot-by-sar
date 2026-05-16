const mongoose = require('mongoose');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

async function checkTechnicalUser() {
    try {
        if (!process.env.MONGODB_URI) {
            console.error('MONGODB_URI is not defined in .env');
            return;
        }

        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        // Import User model from dist
        const User = require('./dist/models/User.js').User;

        console.log('Finding technical users...');
        const technicalUsers = await User.find({ role: 'technical' });

        if (technicalUsers.length === 0) {
            console.log('No technical users found.');
            return;
        }

        console.log(`Found ${technicalUsers.length} technical users:`);

        for (const user of technicalUsers) {
            console.log('-----------------------------------');
            console.log(`ID: ${user._id}`);
            console.log(`Email: ${user.email}`);
            console.log(`Role: ${user.role}`);
            console.log(`Assigned System ID: ${user.assignedSystemId}`);

            if (user.assignedSystemId) {
                console.log(`Assigned System ID Type: ${typeof user.assignedSystemId}`);
                console.log(`String Value: ${user.assignedSystemId.toString()}`);
            } else {
                console.log('WARNING: User has NO assignedSystemId!');
            }
        }
        console.log('-----------------------------------');

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected.');
    }
}

checkTechnicalUser();
