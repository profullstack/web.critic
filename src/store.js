/**
 * State: one SQLite file in /data (c0mpute snapshots it), media files beside it
 * in MEDIA_DIR. Episodes survive a restart: queued and half-done renders are
 * picked up again on boot.
 */
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SEED_CAST, normalizeCharacter } from './cast.js';

let db;

export function openDb(path = process.env.DB_PATH || '.data/web-critic.db') {
  if (db) return db;
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS characters (
      slug TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      generated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      domain TEXT NOT NULL,
      cast_slugs TEXT NOT NULL,
      lengths TEXT NOT NULL,
      aspects TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'promo',
      status TEXT NOT NULL,
      stage TEXT,
      progress TEXT,
      site TEXT,
      scripts TEXT,
      outputs TEXT,
      error TEXT,
      requester TEXT,
      public INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS episodes_status ON episodes(status, created_at);
    CREATE INDEX IF NOT EXISTS episodes_domain ON episodes(domain, created_at);
  `);
  return db;
}

const now = () => new Date().toISOString();
const J = (v) => (v == null ? null : JSON.stringify(v));
const P = (v, d = null) => { try { return v == null ? d : JSON.parse(v); } catch { return d; } };

/* ---------------------------------------------------------------- cast */

export function listCharacters() {
  const seeds = SEED_CAST.map((c) => normalizeCharacter(c, process.env.SITE_URL?.replace(/\/$/, '')));
  const rows = openDb().prepare('SELECT data FROM characters ORDER BY created_at DESC').all();
  const made = rows.map((r) => normalizeCharacter(P(r.data, {}), process.env.SITE_URL?.replace(/\/$/, '')));
  return [...seeds, ...made.filter((m) => !seeds.some((s) => s.slug === m.slug))];
}

export function getCharacter(slug) {
  return listCharacters().find((c) => c.slug === slug) || null;
}

export function saveCharacter(c) {
  openDb().prepare('INSERT OR REPLACE INTO characters (slug, data, generated, created_at) VALUES (?, ?, 1, ?)').run(c.slug, J(c), c.created_at || now());
  return c;
}

export function deleteCharacter(slug) {
  return openDb().prepare('DELETE FROM characters WHERE slug = ?').run(slug).changes > 0;
}

/* ------------------------------------------------------------- episodes */

export function createEpisode({ domain, cast, lengths, aspects, tone, requester, isPublic = true }) {
  const id = randomBytes(8).toString('hex');
  const t = now();
  openDb().prepare(`INSERT INTO episodes (id, domain, cast_slugs, lengths, aspects, tone, status, stage, requester, public, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'queued', 'queued', ?, ?, ?, ?)`).run(id, domain, J(cast), J(lengths), J(aspects), tone || 'promo', requester || null, isPublic ? 1 : 0, t, t);
  return getEpisode(id);
}

function row2ep(r) {
  if (!r) return null;
  return {
    id: r.id,
    domain: r.domain,
    cast: P(r.cast_slugs, []),
    lengths: P(r.lengths, []),
    aspects: P(r.aspects, []),
    tone: r.tone,
    status: r.status,
    stage: r.stage,
    progress: P(r.progress, null),
    site: P(r.site, null),
    scripts: P(r.scripts, {}),
    outputs: P(r.outputs, []),
    error: r.error,
    requester: r.requester,
    public: !!r.public,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export function getEpisode(id) {
  return row2ep(openDb().prepare('SELECT * FROM episodes WHERE id = ?').get(String(id)));
}

export function updateEpisode(id, patch) {
  const cols = [];
  const vals = [];
  for (const [k, v] of Object.entries(patch)) {
    if (!['status', 'stage', 'progress', 'site', 'scripts', 'outputs', 'error'].includes(k)) continue;
    cols.push(`${k} = ?`);
    vals.push(['progress', 'site', 'scripts', 'outputs'].includes(k) ? J(v) : v);
  }
  if (!cols.length) return getEpisode(id);
  openDb().prepare(`UPDATE episodes SET ${cols.join(', ')}, updated_at = ? WHERE id = ?`).run(...vals, now(), id);
  return getEpisode(id);
}

export function listEpisodes({ limit = 24, status, domain, publicOnly = true } = {}) {
  const where = [];
  const vals = [];
  if (publicOnly) where.push('public = 1');
  if (status) { where.push('status = ?'); vals.push(status); }
  if (domain) { where.push('domain = ?'); vals.push(domain); }
  const sql = `SELECT * FROM episodes ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`;
  return openDb().prepare(sql).all(...vals, Math.min(200, Math.max(1, limit))).map(row2ep);
}

/** Work left over from before a restart, oldest first. */
export function unfinishedEpisodes() {
  return openDb().prepare("SELECT * FROM episodes WHERE status IN ('queued', 'running') ORDER BY created_at ASC").all().map(row2ep);
}

export function queuePosition(id) {
  const ep = getEpisode(id);
  if (!ep || ep.status !== 'queued') return 0;
  return openDb().prepare("SELECT COUNT(*) AS n FROM episodes WHERE status IN ('queued','running') AND created_at < ?").get(ep.created_at).n + 1;
}

export function oldEpisodes(beforeIso) {
  return openDb().prepare("SELECT id FROM episodes WHERE status IN ('done','failed') AND updated_at < ?").all(beforeIso).map((r) => r.id);
}

export function stats() {
  const d = openDb();
  const by = Object.fromEntries(d.prepare('SELECT status, COUNT(*) AS n FROM episodes GROUP BY status').all().map((r) => [r.status, r.n]));
  return { episodes: by, characters: listCharacters().length };
}
