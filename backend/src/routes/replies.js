import express from 'express';
import Reply from '../models/Reply.js';
import authMiddleware from '../middleware/auth.js';
import { requirePermission, can, PERMISSIONS as P } from '../rbac.js';
import { fuzzyScore } from '../search.js';
import { embed, cosine, replyText } from '../embeddings.js';

const router = express.Router();

router.use(authMiddleware);

// Strip the big embedding vector from anything we send back to clients.
const clean = (doc) => {
  const o = doc.toObject ? doc.toObject() : { ...doc };
  delete o.embedding;
  return o;
};

// Best-effort: compute & store the meaning fingerprint. Never throws — if
// the AI engine is down the reply is still saved, just without semantics.
async function attachEmbedding(reply) {
  try {
    const vec = await embed(replyText(reply));
    if (vec) {
      reply.embedding = vec;
      await reply.save();
    }
  } catch (e) {
    console.error('[replies] embedding failed:', e.message);
  }
}

router.get('/', requirePermission(P.REPLY_READ), async (req, res) => {
  const { q, category, tag, page = 1, limit = 20 } = req.query;
  const query = {};
  if (category) query.category = category;
  if (tag) query.tags = tag;

  let cursor = Reply.find(query).sort({ updatedAt: -1 });
  if (q) {
    cursor = Reply.find({ $text: { $search: q }, ...query }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } });
  }
  const total = await Reply.countDocuments(q ? { $text: { $search: q }, ...query } : query);
  const replies = await cursor.skip((page - 1) * limit).limit(Number(limit));
  res.json({ total, page: Number(page), limit: Number(limit), replies });
});

// One unified, honestly-scored ranking. For every candidate we compute
// two 0..1 signals and rank by the strongest:
//   lexical  : word overlap incl. partial words & typos (trigram + token
//              substring) — already well-calibrated 0..1
//   semantic : meaning similarity from the local AI (0 if engine down)
// final relevance = max(lexical, semantic); matchType names the winner
// ('exact' strong word match, 'fuzzy' loose word match, 'semantic' meaning).
// A flat MongoDB $text score isn't a real 0..1 so it's intentionally not
// used here — it saturated and caused ties.
const MAX_RESULTS = 10;
const FLOOR = 0.2;              // below this: not worth showing
const STRONG_LEXICAL = 0.55;    // at/above this a word match is "exact"
const SEMANTIC_THRESHOLD = 0.55;

router.post('/search', requirePermission(P.REPLY_READ), async (req, res) => {
  const { query, category, tag } = req.body;
  if (!query || !query.trim()) {
    return res.status(400).json({ message: 'Search query is required.' });
  }
  const q = query.trim();
  const baseFilter = {};
  if (category) baseFilter.category = category;
  if (tag) baseFilter.tags = tag;

  // Query meaning vector (null if the AI engine is unavailable -> semantic 0).
  const qVec = await embed(q);

  // Score every candidate (bounded scan; the corpus is small).
  const candidates = await Reply.find(baseFilter).select('+embedding').limit(500).lean();

  const scored = [];
  for (const d of candidates) {
    const lexical = fuzzyScore(q, d);
    const semantic = qVec && Array.isArray(d.embedding) ? cosine(qVec, d.embedding) : 0;

    let relevance;
    let matchType;
    if (semantic >= SEMANTIC_THRESHOLD && semantic >= lexical) {
      relevance = semantic;
      matchType = 'semantic';
    } else {
      relevance = lexical;
      matchType = lexical >= STRONG_LEXICAL ? 'exact' : 'fuzzy';
    }
    if (relevance >= FLOOR) {
      scored.push({ ...clean(d), matchType, relevance: Math.min(1, relevance) });
    }
  }

  scored.sort((a, b) => b.relevance - a.relevance);
  res.json({ query: q, results: scored.slice(0, MAX_RESULTS) });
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
  await attachEmbedding(reply);
  res.status(201).json(clean(reply));
});

router.get('/:id', requirePermission(P.REPLY_READ), async (req, res) => {
  const reply = await Reply.findById(req.params.id);
  if (!reply) {
    return res.status(404).json({ message: 'Reply not found.' });
  }
  res.json(clean(reply));
});

// Update: needs reply.update.own; editing someone else's also needs
// reply.update.any.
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
  await attachEmbedding(reply); // content may have changed -> re-embed
  res.json(clean(reply));
});

router.delete('/:id', requirePermission(P.REPLY_DELETE), async (req, res) => {
  const reply = await Reply.findByIdAndDelete(req.params.id);
  if (!reply) {
    return res.status(404).json({ message: 'Reply not found.' });
  }
  res.json({ message: 'Reply deleted successfully.' });
});

export default router;
