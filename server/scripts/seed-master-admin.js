import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import User from '../src/models/User.model.js';
import bcrypt from 'bcryptjs';

async function seedMasterAdmin() {
  await connectDB();

  const email = (process.env.ADMIN_EMAIL || 'admin@eventos.internal').toLowerCase().trim();
  const name = process.env.ADMIN_NAME || 'Platform Master Admin';
  const rawPassword = process.env.ADMIN_PASSWORD || 'Admin@2026!EventOS';

  let user = await User.findOne({ email });
  const isNew = !user;

  if (isNew) {
    user = new User({
      email,
      name,
      role: 'admin',
      organizerStatus: 'approved',
      emailVerifiedAt: new Date(),
      isActive: true,
      tokenVersion: 0,
    });
  } else {
    user.name = name;
    user.role = 'admin';
    user.organizerStatus = 'approved';
    user.emailVerifiedAt = user.emailVerifiedAt || new Date();
    user.isActive = true;
  }

  user.password = rawPassword;
  await user.save();

  console.log('✅ Master Admin Ready:');
  console.log(`   Email:    ${email}`);
  console.log(`   Password: ${rawPassword}`);
  console.log(`   Role:     ${user.role}`);

  await mongoose.connection.close();
}

seedMasterAdmin().catch((err) => {
  console.error('❌ Error seeding master admin:', err.message);
  process.exit(1);
});

