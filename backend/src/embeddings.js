/**
 * Local "meaning" support via Ollama (an embedding model running on this
 * server). Everything here is best-effort: if Ollama is unreachable or the
 * model isn't ready, callers get null/[] and the app falls back to the
 * existing keyword + fuzzy search. Semantic search NEVER breaks search.
 */

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';

async function withTimeout(promise, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await promise(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

/** True once the embedding model is downloaded and loadable. */
export async function modelReady() {
  try {
    const res = await withTimeout(
      (signal) =>
        fetch(`${OLLAMA_URL}/api/tags`, { signal }),
      4000
    );
    if (!res.ok) return false;
    const data = await res.json();
    return (data.models || []).some((m) => (m.name || '').startsWith(EMBED_MODEL));
  } catch {
    return false;
  }
}

/** Ask Ollama to pull the model if it isn't present yet (one-time, ~270MB). */
export async function ensureModel() {
  if (await modelReady()) return true;
  try {
    console.log(`[embeddings] pulling model ${EMBED_MODEL} (one-time)...`);
    const res = await fetch(`${OLLAMA_URL}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: EMBED_MODEL, stream: false })
    });
    if (!res.ok) {
      console.error('[embeddings] pull failed:', res.status);
      return false;
    }
    await res.json().catch(() => ({}));
    const ok = await modelReady();
    console.log(`[embeddings] model ${EMBED_MODEL} ready: ${ok}`);
    return ok;
  } catch (e) {
    console.error('[embeddings] pull error:', e.message);
    return false;
  }
}

/** Embed one piece of text -> number[] (or null on any failure). */
export async function embed(text) {
  const input = String(text || '').trim();
  if (!input) return null;
  try {
    const res = await withTimeout(
      (signal) =>
        fetch(`${OLLAMA_URL}/api/embeddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: EMBED_MODEL, prompt: input }),
          signal
        }),
      15000
    );
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.embedding) && data.embedding.length ? data.embedding : null;
  } catch {
    return null;
  }
}

/** The text we embed for a reply: the searchable, meaning-bearing fields. */
export function replyText(r) {
  return [r.title, r.errorPattern, r.response, r.category, (r.tags || []).join(' ')]
    .filter(Boolean)
    .join('. ');
}

/** Cosine similarity of two equal-length vectors -> -1..1 (0 if invalid). */
export function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
