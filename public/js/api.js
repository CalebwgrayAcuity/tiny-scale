// Score storage. Uses the PostgreSQL-backed API when the game is served by the Node server,
// and falls back to this browser's localStorage when opened as a plain file or static site.
const LOCAL_KEY = 'tinyscale.scores.v1';
let backend = 'local';

export function getBackend() { return backend; }

export async function detectBackend() {
  try {
    const r = await fetch('api/health', { cache: 'no-store' });
    if (r.ok) {
      const j = await r.json();
      if (j && j.ok) { backend = 'server'; return backend; }
    }
  } catch { /* not served by the API server */ }
  backend = 'local';
  return backend;
}

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; }
}
function writeLocal(list) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 50))); } catch { /* storage unavailable */ }
}
function withAccuracy(r) {
  return { ...r, accuracy: r.shots > 0 ? Math.round((100 * r.hits) / r.shots) : null };
}

export async function getScores(limit = 10) {
  if (backend === 'server') {
    try {
      const r = await fetch(`api/scores?limit=${limit}`, { cache: 'no-store' });
      if (r.ok) return (await r.json()).scores;
    } catch { /* fall through */ }
  }
  return readLocal().slice(0, limit).map(withAccuracy);
}

export async function getStats() {
  if (backend !== 'server') return null;
  try {
    const r = await fetch('api/stats', { cache: 'no-store' });
    if (r.ok) return await r.json();
  } catch { /* ignore */ }
  return null;
}

/** run: { name, score, wave, kills, shots, hits, duration } */
export async function submitScore(run) {
  if (backend === 'server') {
    try {
      const r = await fetch('api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(run),
      });
      if (r.ok) {
        const j = await r.json();
        return { saved: 'server', id: j.id, rank: j.rank };
      }
    } catch { /* fall back to local */ }
  }
  const list = readLocal();
  const entry = { id: `local-${Date.now()}`, ...run, created_at: new Date().toISOString() };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  writeLocal(list);
  return { saved: 'local', id: entry.id, rank: list.findIndex(e => e.id === entry.id) + 1 };
}
