#!/usr/bin/env node
/**
 * web-critic CLI: talks to a web.critic server (default the live one).
 *
 *   web-critic review <domain> [--lengths 5,10,30] [--aspects 9:16,16:9,1:1] [--cast gil,nubbs] [--tone promo|roast] [--out dir] [--no-wait]
 *   web-critic status <episode id>
 *   web-critic cast
 *   web-critic cast new ["a vibe"]
 *   web-critic mcp            stdio MCP bridge to <server>/mcp
 *
 * WEB_CRITIC_URL picks the server; WEB_CRITIC_KEY is sent as a Bearer (operator key or Power Key).
 */
import { createWriteStream, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInterface } from 'node:readline';

const BASE = (process.env.WEB_CRITIC_URL || 'https://web.critic.pit.world').replace(/\/$/, '');
const KEY = process.env.WEB_CRITIC_KEY || '';
const headers = { 'content-type': 'application/json', accept: 'application/json', ...(KEY ? { authorization: `Bearer ${KEY}` } : {}) };

const args = process.argv.slice(2);
const flag = (name, d) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : d;
};
const has = (name) => args.includes(`--${name}`);
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--no-wait', '--json'].includes(args[i - 1])));

async function api(path, init = {}) {
  const r = await fetch(BASE + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 202) {
    const msg = body.error || body.message || (r.status === 402 || r.status === 429 ? `Free reviews used up. Buy a day pass at ${BASE}/crawl or set WEB_CRITIC_KEY.` : `HTTP ${r.status}`);
    throw new Error(msg);
  }
  return body;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(id) {
  let last = '';
  for (;;) {
    const ep = await api(`/api/v1/episodes/${id}`);
    const line = `${ep.status}: ${ep.stage} (${Math.round((ep.percent || 0) * 100)}%)`;
    if (line !== last) { process.stderr.write(`${line}\n`); last = line; }
    if (ep.status === 'done' || ep.status === 'failed') return ep;
    await sleep(4000);
  }
}

async function download(ep, dir) {
  mkdirSync(dir, { recursive: true });
  for (const v of ep.videos) {
    const file = join(dir, `${ep.domain}-${v.length}s-${v.aspect.replace(':', 'x')}.mp4`);
    const r = await fetch(v.video);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(file));
    console.log(file);
  }
}

async function mcpBridge() {
  // newline-delimited JSON-RPC on stdio <-> streamable HTTP (JSON responses) on the server
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    try {
      const r = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { ...headers, accept: 'application/json, text/event-stream' }, body: JSON.stringify(msg) });
      if (r.status === 202 || msg.id === undefined) continue;
      process.stdout.write(`${(await r.text()).trim()}\n`);
    } catch (e) {
      if (msg.id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: String(e?.message || e) } })}\n`);
    }
  }
}

const HELP = `web-critic: cartoon website reviews as promo videos (${BASE})

  web-critic review <domain> [--lengths 5,10,30] [--aspects 9:16,16:9,1:1] [--cast gil,nubbs] [--tone promo|roast] [--out dir] [--no-wait] [--json]
  web-critic status <episode id>
  web-critic cast
  web-critic cast new ["a vibe"]
  web-critic mcp

Env: WEB_CRITIC_URL (server), WEB_CRITIC_KEY (operator key or Power Key).`;

try {
  const [cmd, a1, a2] = positional;
  if (cmd === 'review' && a1) {
    const body = {
      domain: a1,
      ...(flag('lengths') ? { lengths: flag('lengths').split(',').map(Number) } : {}),
      ...(flag('aspects') ? { aspects: flag('aspects').split(',') } : {}),
      ...(flag('cast') ? { cast: flag('cast').split(',') } : {}),
      ...(flag('tone') ? { tone: flag('tone') } : {}),
    };
    const ep = await api('/api/v1/review', { method: 'POST', body: JSON.stringify(body) });
    process.stderr.write(`${ep.url}\n`);
    if (has('no-wait')) { console.log(has('json') ? JSON.stringify(ep, null, 2) : ep.id); process.exit(0); }
    const done = await waitFor(ep.id);
    if (done.status === 'failed') throw new Error(done.error || 'render failed');
    if (has('json')) console.log(JSON.stringify(done, null, 2));
    else if (flag('out')) await download(done, flag('out'));
    else for (const v of done.videos) console.log(`${v.length}s ${v.aspect}  ${v.video}`);
  } else if (cmd === 'status' && a1) {
    console.log(JSON.stringify(await api(`/api/v1/episodes/${a1}`), null, 2));
  } else if (cmd === 'cast' && a1 === 'new') {
    const c = await api('/api/v1/cast/generate', { method: 'POST', body: JSON.stringify({ hint: a2 || '' }) });
    console.log(`${c.name} (${c.slug}): ${c.tagline}\n${c.urls.page}`);
  } else if (cmd === 'cast') {
    const { cast } = await api('/api/v1/cast');
    for (const c of cast) console.log(`${c.slug.padEnd(18)} ${c.name.padEnd(20)} ${c.role.padEnd(8)} ${c.tagline}`);
  } else if (cmd === 'mcp') {
    await mcpBridge();
  } else {
    console.log(HELP);
    process.exit(cmd ? 1 : 0);
  }
} catch (e) {
  console.error(`web-critic: ${e.message}`);
  process.exit(1);
}
