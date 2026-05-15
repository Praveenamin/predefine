import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import { MONGO_URI, ADMIN_EMAIL, ADMIN_PASSWORD } from './config.js';

const seed = async () => {
  try {
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    const existing = await User.findOne({ email: ADMIN_EMAIL.toLowerCase().trim() });
    if (existing) {
      console.log('Admin user already exists:', ADMIN_EMAIL);
      process.exit(0);
    }

    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    const admin = new User({
      name: 'Administrator',
      email: ADMIN_EMAIL.toLowerCase().trim(),
      passwordHash,
      role: 'admin'
    });

    await admin.save();
    console.log('Admin user created successfully:');
    console.log(`  email: ${ADMIN_EMAIL}`);
    console.log(`  password: ${ADMIN_PASSWORD}`);
    process.exit(0);
  } catch (error) {
    console.error('Failed to seed admin user', error);
    process.exit(1);
  }
};

seed();
