import mongoose from 'mongoose';

const ReplySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  errorPattern: { type: String, required: true, trim: true },
  response: { type: String, required: true, trim: true },
  category: { type: String, default: 'General', trim: true },
  tags: { type: [String], default: [] },
  // Meaning "fingerprint" (vector) for semantic search; filled best-effort
  // by the embedding model. Absent until computed — search degrades safely.
  embedding: { type: [Number], default: undefined, select: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Weighted full-text index: the error signature dominates ranking, then the
// title, then tags/category; the canned response contributes least so a
// stray word in long response text can't outrank a real errorPattern match.
ReplySchema.index(
  { errorPattern: 'text', title: 'text', tags: 'text', category: 'text', response: 'text' },
  {
    name: 'reply_text_weighted',
    weights: { errorPattern: 10, title: 6, tags: 4, category: 2, response: 1 }
  }
);

ReplySchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

export default mongoose.model('Reply', ReplySchema);
