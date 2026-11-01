import dotenv from 'dotenv';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import User from '../src/models/User.model.js';
import College from '../src/models/College.model.js';

function askQuestion(rl, query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

function isPasswordStrong(pw) {
  if (!pw || pw.length < 8) return false;
  const weakList = ['password', 'password123', '12345678', 'admin123', 'administrator'];
  if (weakList.includes(pw.toLowerCase())) return false;
  const hasLetter = /[a-zA-Z]/.test(pw);
  const hasNumOrSym = /[\d!@#$%^&*(),.?":{}|<>]/.test(pw);
  return hasLetter && hasNumOrSym;
}

async function createAdmin() {
  let email = process.env.ADMIN_EMAIL || process.argv[2];
  let name = process.env.ADMIN_NAME || process.argv[3];
  let password = process.env.ADMIN_PASSWORD || process.argv[4];

  if (!email || !name || !password) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    if (!email) {
      email = await askQuestion(rl, 'Enter Administrator Email: ');
    }
    if (!name) {
      name = await askQuestion(rl, 'Enter Administrator Full Name: ');
    }
    if (!password) {
      password = await askQuestion(rl, 'Enter Administrator Password (min 8 chars, strong): ');
    }
    rl.close();
  }

  email = (email || '').toLowerCase().trim();
  name = (name || '').trim();

  if (!email || !email.includes('@')) {
    console.error('❌ Error: A valid email address is required.');
    process.exit(1);
  }

  if (!name) {
    console.error('❌ Error: Administrator name is required.');
    process.exit(1);
  }

  if (!isPasswordStrong(password)) {
    console.error('❌ Error: Password refused. Must be at least 8 characters long, contain letters and numbers/symbols, and not be a common weak string.');
    process.exit(1);
  }

  await connectDB();

  // Find organization if institutional domain exists
  const domain = email.split('@')[1];
  const college = await College.findOne({ emailDomains: domain });

  let user = await User.findOne({ email });
  const isNew = !user;

  if (isNew) {
    user = new User({
      email,
      name,
      role: 'admin',
      organizerStatus: 'approved',
      college: college ? college._id : null,
      emailVerifiedAt: new Date(),
      isActive: true,
      tokenVersion: 0,
    });
  } else {
    user.name = name;
    user.role = 'admin';
    user.organizerStatus = 'approved';
    if (college && !user.college) user.college = college._id;
    user.emailVerifiedAt = user.emailVerifiedAt || new Date();
    user.isActive = true;
  }

  user.password = password; // Trigger pre-save bcrypt hash
  await user.save();

  console.log('\n============================================================');
  console.log(`✅ Platform Administrator account ${isNew ? 'created' : 'promoted'} successfully!`);
  console.log('============================================================');
  console.log(`Email:   ${user.email}`);
  console.log(`Name:    ${user.name}`);
  console.log(`Role:    ${user.role}`);
  console.log(`Status:  ${user.isActive ? 'Active' : 'Inactive'}`);
  console.log(`Organization: ${college ? college.name : 'Independent / System'}`);
  console.log('============================================================\n');

  await mongoose.connection.close();
  process.exit(0);
}

createAdmin().catch((err) => {
  console.error('❌ Failed to create administrator account:', err.message);
  process.exit(1);
});
