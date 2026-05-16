import mongoose from 'mongoose';
import { User } from './src/models/User.js';

async function check() {
    await mongoose.connect('mongodb://localhost:27017/chatbot');
    const users = await User.find({ pushToken: { $exists: true, $ne: null } }).select('email pushToken').lean();
    console.log('Users with push tokens:', users);
    await mongoose.disconnect();
}

check().catch(console.error);
