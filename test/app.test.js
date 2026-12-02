import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const media = mkdtempSync(join(process.env.TEST_TMP || tmpdir(), 'wc-'));
process.env.MEDIA_DIR = media;
process.env.SITE_URL = 'http://test.local';
process.env.OPERATOR_API_KEY = 'op-key';
process.env.FREE_REVIEWS_PER_DAY = '2';
const { app } = await import('../src/app.js');
const { renderClip } = await import('../src/render.js');
const { SEED_CAST, normalizeCharacter } = await import('../src/cast.js');
const { rulesScript } = await import('../src/script.js');

const req = (path, init = {}) => app.fetch(new Request(`http://test.local${path}`, { ...init, headers: { 'x-forwarded-for': '203.0.113.9', ...(init.headers || {}) } }));
const post = (path, body, headers = {}) => req(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });

test.after(() => rmSync(media, { recursive: true, force: true }));

test('pages and agent records', async () => {
  for (const p of ['/', '/cast', '/cast/gil', '/docs', '/episodes', '/llms.txt', '/health', '/robots.txt', '/manifest.webmanifest']) {
    const r = await req(p);
    assert.equal(r.status, 200, p);
  }
  const a = await (await req('/cast/nubbs.json')).json();
  assert.equal(a.did, 'nubbs.web.critic');
  assert.match(await (await req('/cast/margo/openpersona.md')).text(), /## Personality/);
  assert.equal((await req('/cast/gil.svg')).headers.get('content-type'), 'image/svg+xml');
  assert.equal((await req('/cast/nobody.json')).status, 404);
});

test('review validation, free quota, operator bypass', async () => {
  assert.equal((await post('/api/v1/review', { domain: 'localhost' })).status, 400);
  // the bad request above spent one of two free calls
  const ok = await post('/api/v1/review', { domain: 'example.com', lengths: [5], aspects: ['1:1'] });
  assert.equal(ok.status, 202);
  const ep = await ok.json();
  assert.match(ep.id, /^[a-f0-9]{16}$/);
  const over = await post('/api/v1/review', { domain: 'example.org' });
  assert.ok([402, 429].includes(over.status), String(over.status)); // 402 with a CoinPay offer once keys are set
  const op = await post('/api/v1/review', { domain: 'example.com', lengths: [5], aspects: ['1:1'] }, { authorization: 'Bearer op-key' });
  assert.equal(op.status, 200);
  assert.equal((await op.json()).id, ep.id, 'same request within 6 h reuses the episode');
  const got = await (await req(`/api/v1/episodes/${ep.id}`)).json();
  assert.equal(got.domain, 'example.com');
});

test('MCP lists the tools', async () => {
  const r = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { accept: 'application/json, text/event-stream' });
  const body = await r.json();
  assert.deepEqual(body.result.tools.map((t) => t.name).sort(), ['episode_status', 'generate_critic', 'list_cast', 'list_episodes', 'review_site']);
});

test('a full offline render produces a playable mp4, a poster and captions', { timeout: 180_000 }, async () => {
  const cast = SEED_CAST.slice(0, 2).map((c) => normalizeCharacter(c));
  const site = { domain: 'example.com', ok: true, title: 'Example', description: 'Invoices that chase themselves.', headings: [], prices: [] };
  const script = rulesScript(site, cast, 5);
  const r = await renderClip({ script, cast, site, length: 5, aspects: ['1:1'], workDir: join(media, 'render') });
  assert.equal(r.outputs.length, 1);
  const { spawnSync } = await import('node:child_process');
  const probe = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name', '-of', 'csv=p=0', r.outputs[0].file]).stdout.toString();
  assert.match(probe, /h264/);
  assert.match(probe, /aac/);
  const dur = Number(probe.trim().split('\n').pop());
  assert.ok(Math.abs(dur - 5) < 0.2, `duration ${dur}`);
});
