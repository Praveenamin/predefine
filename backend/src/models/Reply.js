import mongoose from 'mongoose';

const ReplySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  errorPattern: { type: String, required: true, trim: true },
  response: { type: String, required: true, trim: true },
  category: { type: String, default: 'General', trim: true },
  tags: { type: [String], default: [] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

ReplySchema.index({ errorPattern: 'text', response: 'text', title: 'text', category: 'text', tags: 'text' });

ReplySchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

export default mongoose.model('Reply', ReplySchema);
