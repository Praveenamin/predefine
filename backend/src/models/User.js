import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'tech'], default: 'tech' },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('User', UserSchema);
