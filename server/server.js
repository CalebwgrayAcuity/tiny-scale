// Tiny Scale server: serves the game and a small scores API backed by PostgreSQL.
// No framework, just node:http, so every moving part is visible.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three', 'build');
const SCHEMA_FILE = path.join(ROOT, 'db', 'schema.sql');
const PORT = Number(process.env.PORT || 8080);

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://tiny:tinyscale@localhost:5432/tinyscale',
  max: 10,
  idleTimeoutMillis: 30_000,
});
pool.on('error', (err) => console.error('[db] idle client error:', err.message));
let dbReady = false;

async function applySchema() {
  const sql = await readFile(SCHEMA_FILE, 'utf8');
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query(sql);
      dbReady = true;
      console.log('[db] schema applied, database ready');
      return;
    } catch (err) {
      const wait = Math.min(10, attempt) * 1000;
      console.warn(`[db] not ready (attempt ${attempt}): ${err.message}; retrying in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

// ---------------------------------------------------------------- helpers
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.map': 'application/json',
};

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}

function readBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function intField(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const i = Math.round(n);
  return i < min || i > max ? null : i;
}

export function validateRun(input) {
  if (!input || typeof input !== 'object') return { error: 'Expected a JSON object' };
  const name = String(input.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (!name) return { error: 'name is required' };
  const run = {
    name,
    score: intField(input.score, 0, 50_000_000),
    wave: intField(input.wave, 0, 10_000),
    kills: intField(input.kills ?? 0, 0, 1_000_000),
    shots: intField(input.shots ?? 0, 0, 10_000_000),
    hits: intField(input.hits ?? 0, 0, 10_000_000),
    duration: intField(input.duration ?? 0, 0, 7 * 24 * 3600),
  };
  for (const [k, v] of Object.entries(run)) if (v === null) return { error: `${k} is missing or out of range` };
  if (run.hits > run.shots) return { error: 'hits cannot exceed shots' };
  return { run };
}

// ---------------------------------------------------------------- API
async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /api/health') {
    try { await pool.query('SELECT 1'); return sendJson(res, 200, { ok: true, db: 'postgres' }); }
    catch (err) { return sendJson(res, 503, { ok: false, error: 'database unavailable' }); }
  }
  if (!dbReady) return sendJson(res, 503, { error: 'database not ready yet' });

  if (route === 'GET /api/scores') {
    const limit = intField(url.searchParams.get('limit') ?? 10, 1, 100) ?? 10;
    const { rows } = await pool.query(
      `SELECT id, name, score, wave, kills, accuracy, duration_sec, created_at
         FROM leaderboard LIMIT $1`, [limit]);
    return sendJson(res, 200, { scores: rows.map((r) => ({ ...r, id: String(r.id) })) });
  }

  if (route === 'POST /api/scores') {
    let parsed;
    try { parsed = JSON.parse(await readBody(req)); }
    catch (err) { return sendJson(res, err.status || 400, { error: err.status ? err.message : 'Invalid JSON' }); }
    const { run, error } = validateRun(parsed);
    if (error) return sendJson(res, 400, { error });
    const { rows } = await pool.query(
      `INSERT INTO runs (player_name, score, wave, kills, shots, hits, duration_sec)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, created_at`,
      [run.name, run.score, run.wave, run.kills, run.shots, run.hits, run.duration]);
    const id = rows[0].id;
    const rank = await pool.query(
      `SELECT count(*)::int + 1 AS rank FROM runs
        WHERE score > $1 OR (score = $1 AND created_at < $2)`, [run.score, rows[0].created_at]);
    console.log(`[api] saved run #${id}: ${run.name} scored ${run.score} (wave ${run.wave})`);
    return sendJson(res, 201, { id: String(id), rank: rank.rows[0].rank });
  }

  if (route === 'GET /api/stats') {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS runs,
              coalesce(sum(kills), 0)::bigint AS total_kills,
              max(wave) AS best_wave,
              round(avg(score))::int AS avg_score,
              count(DISTINCT player_name)::int AS players
         FROM runs`);
    return sendJson(res, 200, { ...rows[0], total_kills: Number(rows[0].total_kills) });
  }

  return sendJson(res, 404, { error: 'Not found' });
}

// ---------------------------------------------------------------- static files
async function serveFile(res, filePath, { rewriteImportMap = false } = {}) {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('not a file');
    let data = await readFile(filePath);
    if (rewriteImportMap) {
      // Swap the CDN copy of three.js for the one installed in the image, so the game runs offline.
      data = Buffer.from(data.toString('utf8').replace(/https:\/\/unpkg\.com\/three@[^/]+\/build\//g, '/vendor/three/'));
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': filePath.startsWith(THREE_DIR) ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

      let pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith('/vendor/three/')) {
        const file = safeJoin(THREE_DIR, pathname.slice('/vendor/three/'.length));
        return file ? serveFile(res, file) : sendJson(res, 400, { error: 'Bad path' });
      }
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = safeJoin(PUBLIC_DIR, pathname);
      if (!file) return sendJson(res, 400, { error: 'Bad path' });
      return serveFile(res, file, { rewriteImportMap: file.endsWith('index.html') });
    } catch (err) {
      console.error('[http] error:', err);
      if (!res.headersSent) sendJson(res, 500, { error: 'Internal error' });
      else res.end();
    }
  });
}

// ---------------------------------------------------------------- start
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createServer();
  server.listen(PORT, () => console.log(`[http] Tiny Scale running at http://localhost:${PORT}`));
  applySchema();
  const shutdown = (sig) => {
    console.log(`[http] ${sig} received, shutting down`);
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export { pool, applySchema };
