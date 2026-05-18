import express from 'express';
import Reply from '../models/Reply.js';
import authMiddleware from '../middleware/auth.js';
import { requirePermission, can, PERMISSIONS as P } from '../rbac.js';

const router = express.Router();

// Every reply route requires authentication; specific permissions per route.
router.use(authMiddleware);

router.get('/', requirePermission(P.REPLY_READ), async (req, res) => {
  const { q, category, tag, page = 1, limit = 20 } = req.query;
  const query = {};

  if (category) query.category = category;
  if (tag) query.tags = tag;

  let cursor = Reply.find(query).sort({ updatedAt: -1 });

  if (q) {
    cursor = Reply.find({ $text: { $search: q }, ...query }, { score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' } });
  }

  const total = await Reply.countDocuments(q ? { $text: { $search: q }, ...query } : query);
  const replies = await cursor.skip((page - 1) * limit).limit(Number(limit));
  res.json({ total, page: Number(page), limit: Number(limit), replies });
});

router.post('/search', requirePermission(P.REPLY_READ), async (req, res) => {
  const { query } = req.body;
  if (!query || !query.trim()) {
    return res.status(400).json({ message: 'Search query is required.' });
  }
  const results = await Reply.find(
    { $text: { $search: query } },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' }, updatedAt: -1 })
    .limit(10);

  res.json({ query, results });
});

router.post('/', requirePermission(P.REPLY_CREATE), async (req, res) => {
  const { title, errorPattern, response, category, tags } = req.body;
  if (!title || !errorPattern || !response) {
    return res.status(400).json({ message: 'Title, error pattern, and response are required.' });
  }
  const reply = new Reply({
    title: title.trim(),
    errorPattern: errorPattern.trim(),
    response: response.trim(),
    category: category?.trim() || 'General',
    tags: Array.isArray(tags) ? tags.map((tag) => tag.trim()) : [],
    createdBy: req.user.id
  });
  await reply.save();
  res.status(201).json(reply);
});

router.get('/:id', requirePermission(P.REPLY_READ), async (req, res) => {
  const reply = await Reply.findById(req.params.id);
  if (!reply) {
    return res.status(404).json({ message: 'Reply not found.' });
  }
  res.json(reply);
});

// Update: needs reply.update.own at minimum. Editing someone else's reply
// additionally requires reply.update.any.
router.put('/:id', requirePermission(P.REPLY_UPDATE_OWN), async (req, res) => {
  const { title, errorPattern, response, category, tags } = req.body;
  const reply = await Reply.findById(req.params.id);
  if (!reply) {
    return res.status(404).json({ message: 'Reply not found.' });
  }
  const isOwner = String(reply.createdBy) === String(req.user.id);
  if (!isOwner && !can(req.user.role, P.REPLY_UPDATE_ANY)) {
    return res.status(403).json({ message: 'You can only edit replies you created.' });
  }
  if (title !== undefined) reply.title = title.trim();
  if (errorPattern !== undefined) reply.errorPattern = errorPattern.trim();
  if (response !== undefined) reply.response = response.trim();
  if (category !== undefined) reply.category = category.trim() || 'General';
  if (Array.isArray(tags)) reply.tags = tags.map((tag) => tag.trim()).filter(Boolean);
  await reply.save();
  res.json(reply);
});

router.delete('/:id', requirePermission(P.REPLY_DELETE), async (req, res) => {
  const reply = await Reply.findByIdAndDelete(req.params.id);
  if (!reply) {
    return res.status(404).json({ message: 'Reply not found.' });
  }
  res.json({ message: 'Reply deleted successfully.' });
});

export default router;
