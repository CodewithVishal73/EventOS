import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import User from '../src/models/User.model.js';
import College from '../src/models/College.model.js';

async function createAdmin() {
  const email = (process.env.ADMIN_EMAIL || process.argv[2] || 'admin@apex.example').toLowerCase().trim();
  const name = process.env.ADMIN_NAME || process.argv[3] || 'Platform Administrator';
  const password = process.env.ADMIN_PASSWORD || process.argv[4] || 'password123';

  if (!email || !email.includes('@')) {
    console.error('❌ Error: A valid email address is required.');
    process.exit(1);
  }

  if (!password || password.length < 8) {
    console.error('❌ Error: Password must be at least 8 characters long.');
    process.exit(1);
  }

  await connectDB();

  // Find college if institutional domain exists
  const domain = email.split('@')[1];
  const college = await College.findOne({
    $or: [{ emailDomains: domain }, { slug: 'apex' }],
  });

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
  console.log(`✅ Administrator account ${isNew ? 'created' : 'updated'} successfully!`);
  console.log('============================================================');
  console.log(`Email:   ${user.email}`);
  console.log(`Name:    ${user.name}`);
  console.log(`Role:    ${user.role}`);
  console.log(`Status:  ${user.organizerStatus}`);
  console.log(`College: ${college ? college.name : 'Independent / System'}`);
  console.log('============================================================\n');

  process.exit(0);
}

createAdmin().catch((err) => {
  console.error('❌ Failed to create administrator account:', err.message);
  process.exit(1);
});

