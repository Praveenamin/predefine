/**
 * Lightweight fuzzy matching for the search fallback.
 *
 * MongoDB $text is exact-token + stemming only: a typo ("databse") or a
 * paraphrase returns nothing. When $text yields too few hits we score every
 * reply with a trigram Dice coefficient — cheap, no extra deps, and good
 * enough for typo / partial-word tolerance on a small reply corpus.
 */

const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function trigrams(str) {
  const s = `  ${str} `;
  const grams = new Set();
  for (let i = 0; i < s.length - 2; i++) grams.add(s.slice(i, i + 3));
  return grams;
}

/** Dice coefficient of trigram sets: 0 (nothing) .. 1 (identical). */
export function similarity(a, b) {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = trigrams(na);
  const tb = trigrams(nb);
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const g of ta) if (tb.has(g)) inter++;
  return (2 * inter) / (ta.size + tb.size);
}

// Fraction of meaningful query tokens (>=3 chars) that appear as a
// substring of the field — catches partial words like "cert" -> a field
// containing "certificate", which trigram Dice scores too low to surface.
function substringScore(query, field) {
  const f = normalize(field);
  if (!f) return 0;
  const toks = [...new Set(normalize(query).split(' ').filter((t) => t.length >= 3))];
  if (toks.length === 0) return 0;
  let hit = 0;
  for (const t of toks) if (f.includes(t)) hit++;
  return hit / toks.length;
}

/**
 * Score a reply against the query. The error signature and title carry the
 * most weight, mirroring the text-index weights; whichever field matches
 * best dominates so a good title hit isn't diluted by an unrelated response.
 * Per field we take the stronger of trigram similarity and token-substring
 * coverage.
 */
export function fuzzyScore(query, reply) {
  const q = query;
  const fields = [
    { v: reply.errorPattern, w: 1.0 },
    { v: reply.title, w: 0.9 },
    { v: (reply.tags || []).join(' '), w: 0.6 },
    { v: reply.category, w: 0.4 },
    { v: reply.response, w: 0.3 }
  ];
  let best = 0;
  for (const f of fields) {
    if (!f.v) continue;
    const s = Math.max(similarity(q, f.v), substringScore(q, f.v));
    best = Math.max(best, s * f.w);
  }
  return best;
}
