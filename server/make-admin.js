/**
 * Run this script once to promote a user to ADMIN.
 * Usage: node make-admin.js your@email.com
 */
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import mongoose from 'mongoose';
import User from './src/models/User.js';

// Resolve the .env path relative to this script file
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '.env') });

const email = process.argv[2];
if (!email) {
  console.error('Usage: node make-admin.js <email>');
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  console.error('❌ MONGODB_URI is not set in your .env file!');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);

const user = await User.findOneAndUpdate(
  { email: email.toLowerCase() },
  { role: 'ADMIN' },
  { new: true }
);

if (!user) {
  console.error(`❌ No user found with email: ${email}`);
} else {
  console.log(`✅ Success! ${user.email} is now an ADMIN.`);
}

await mongoose.disconnect();
