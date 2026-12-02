import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { Resvg } from '@resvg/resvg-js';
import { descriptor } from '@profullstack/footer';
import { throttle } from '@profullstack/throttle/hono';
import { createGateway } from '@profullstack/x402-gateway';
import { aiStatus } from './ai.js';
import { avatarSvg, frameSvg } from './art.js';
import { openAgent, openPersona, openProfile } from './cast.js';
import { FONT_OPTIONS } from './fonts.js';
import { MEDIA_DIR, queueState } from './jobs.js';
import { handleMcp, TOOL_NAMES } from './mcp.js';
import {
  ICON, MANIFEST, SITE, SW, castPage, characterPage, docsPage, episodePage, episodesPage, homePage,
} from './pages.js';
import { UserError, castList, episodeById, newCritic, recentEpisodes, requestReview } from './service.js';
import { deleteCharacter, getCharacter, openDb, stats } from './store.js';
import { voiceStatus } from './voice.js';
import { VERSION } from './version.js';

openDb();
export const app = new Hono();

const FREE_PER_DAY = () => Number(process.env.FREE_REVIEWS_PER_DAY || 3);
const PRICE_CENTS = () => Number(process.env.PASS_PRICE_CENTS || 500);

/** The caller behind the pit.world relay and the c0mpute gateway: first X-Forwarded-For hop. */
const identify = (request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

const sameKey = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
export function isOperator(request) {
  const key = process.env.OPERATOR_API_KEY;
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '');
  return !!(key && m && sameKey(m[1], key));
}

/** CoinPay day pass (x402 + hosted checkout) once the free reviews run out. Without keys the quota still applies. */
const gateway = createGateway({
  siteUrl: SITE(),
  ...(process.env.COINPAY_X402_KEY ? { coinpay: { apiKey: process.env.COINPAY_X402_KEY } } : {}),
  ...(process.env.CRAWL_PAY_TO ? { payTo: process.env.CRAWL_PAY_TO } : {}),
  priceCents: PRICE_CENTS(),
  passMinutes: 1440,
  contact: 'mailto:hello@profullstack.com',
  benefits: ['Unlimited cartoon reviews for a day', 'Every length and shape', 'API, CLI and MCP'],
  authenticate: (request) => (isOperator(request) ? true : null),
  appPaths: ['/health', '/docs', '/llms.txt', '/media', '/cast', '/fonts', '/e', '/episodes', '/hooks'],
});

const limiter = throttle({
  gateway,
  limit: Number(process.env.RATE_LIMIT_PER_MIN || 120),
  headroom: 1,
  identify,
  rules: [
    { path: '/api/v1/review', limit: FREE_PER_DAY(), windowSeconds: 86400, credential: false },
    { path: '/api/v1/cast/generate', limit: Number(process.env.FREE_CRITICS_PER_DAY || 5), windowSeconds: 86400, credential: false },
    { path: '/media/', open: true },
    { path: '/hooks/', open: true },
    { path: '/fonts/', open: true },
    { path: '/health', open: true },
    { path: '/robots.txt', open: true },
    { path: '/llms.txt', open: true },
    { path: '/sw.js', open: true },
    { path: '/icon.svg', open: true },
    { path: '/manifest.webmanifest', open: true },
  ],
});
app.use('*', (c, next) => (isOperator(c.req.raw) ? next() : limiter(c, next)));

app.use('*', async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'strict-origin-when-cross-origin');
  if (c.req.path.startsWith('/api/') || c.req.path === '/mcp' || c.req.path.startsWith('/cast/') || c.req.path.startsWith('/media/')) {
    c.header('access-control-allow-origin', '*');
    c.header('access-control-allow-headers', 'content-type, authorization, mcp-session-id, mcp-protocol-version, range');
    c.header('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
    c.header('access-control-expose-headers', 'mcp-session-id, content-range, accept-ranges');
  }
});
app.options('*', (c) => c.body(null, 204));

const errJson = (c, e) => (e instanceof UserError ? c.json({ error: e.message }, e.status) : (console.error(e), c.json({ error: 'Something broke on our side.' }, 500)));

/* --------------------------------------------------------------- static */

const png = (svg, width) => new Resvg(svg, { ...FONT_OPTIONS, fitTo: { mode: 'width', value: width } }).render().asPng();
const cache = new Map();
const cached = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

app.get('/health', (c) => c.json({ ok: true, version: VERSION, ...stats(), queue: queueState(), ai: aiStatus(), voice: voiceStatus() }));
app.get('/icon.svg', (c) => c.body(ICON, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }));
app.get('/icon-512.png', (c) => c.body(cached('icon512', () => png(ICON, 512)), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }));
app.get('/og.png', (c) => c.body(cached('og', () => png(frameSvg({
  aspect: '16:9', shot: 'wide', cast: castList().slice(0, 2), speaker: 0, caption: 'Type a domain. The couch reviews it.',
  site: { domain: 'yourwebsite.com', title: 'Your website', description: 'Whatever it does, we will review it.', color: '#2f7cf6' },
  states: [{ mouth: 2, gesture: 0.7, emotion: 'happy' }, { mouth: 0, emotion: 'shock' }],
}), 1280)), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }));
app.get('/manifest.webmanifest', (c) => c.body(MANIFEST(), 200, { 'content-type': 'application/manifest+json' }));
app.get('/sw.js', (c) => c.body(SW, 200, { 'content-type': 'text/javascript', 'cache-control': 'no-cache' }));
app.get('/fonts/:file', (c) => {
  const f = c.req.param('file');
  if (!/^[A-Za-z-]+\.ttf$/.test(f)) return c.notFound();
  const p = new URL(`../assets/fonts/${f}`, import.meta.url);
  if (!existsSync(p)) return c.notFound();
  return c.body(readFileSync(p), 200, { 'content-type': 'font/ttf', 'cache-control': 'public, max-age=2592000, immutable' });
});
app.get('/robots.txt', (c) => c.text(gateway.robotsTxt ? gateway.robotsTxt({ disallow: ['/api/', '/mcp'] }) : 'User-agent: *\nDisallow: /api/\n'));
app.get('/.well-known/openwebring.json', (c) => c.json(descriptor({ site: SITE() + '/', name: 'web.critic', madeBy: 'both' })));
app.get('/.well-known/openmcp.json', (c) => c.json({ name: 'web.critic', version: VERSION, transport: 'streamable-http', url: `${SITE()}/mcp`, tools: TOOL_NAMES }));
app.get('/llms.txt', (c) => c.text(`# web.critic

> A cartoon couch reviews any website and hands back promo videos (5, 10, 30 s; 9:16, 16:9, 1:1).

- [Review a site](${SITE()}/): type a domain
- [Cast](${SITE()}/cast): every critic, each with OpenAgent (/cast/<slug>.json), OpenProfile (/cast/<slug>.md) and OpenPersona (/cast/<slug>/openpersona.md)
- [Docs](${SITE()}/docs): REST API, CLI (npx @profullstack/web-critic) and MCP (${SITE()}/mcp)
- [Episodes](${SITE()}/api/v1/episodes): finished reviews as JSON

${castList().map((c) => `- ${c.name} (${c.slug}): ${c.tagline} ${c.urls.openagent}`).join('\n')}
`));

/* ---------------------------------------------------------------- media */

/** Episode files with Range support (video scrubbing). Paths are confined to the episode folder. */
app.get('/media/:id/*', (c) => {
  const id = c.req.param('id');
  if (!/^[a-f0-9]{16}$/.test(id)) return c.notFound();
  const rel = decodeURIComponent(c.req.path.slice(`/media/${id}/`.length));
  if (!/^[0-9]+s\/[0-9]+s-[0-9x]+\.(mp4|jpg)$|^[0-9]+s\/captions\.vtt$/.test(rel)) return c.notFound();
  const base = normalize(join(MEDIA_DIR(), id));
  const file = normalize(join(base, rel));
  if (!file.startsWith(base + '/') || !existsSync(file)) return c.notFound();
  const size = statSync(file).size;
  const type = rel.endsWith('.mp4') ? 'video/mp4' : rel.endsWith('.jpg') ? 'image/jpeg' : 'text/vtt; charset=utf-8';
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(c.req.header('range') || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end) return c.body(null, 416, { 'content-range': `bytes */${size}` });
    return new Response(Readable.toWeb(createReadStream(file, { start, end })), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(createReadStream(file)), { status: 200, headers: { ...headers, 'content-length': String(size) } });
});

/* ----------------------------------------------------------------- cast */

app.get('/cast', async (c) => c.html(await castPage(castList())));
app.get('/cast/:file', async (c) => {
  const file = c.req.param('file');
  const m = /^([a-z0-9-]+?)(\.json|\.md|\.svg|\.png)?$/.exec(file);
  if (!m) return c.notFound();
  const ch = getCharacter(m[1]);
  if (!ch) return c.notFound();
  switch (m[2]) {
    case '.json': return c.json(openAgent(ch));
    case '.md': return c.body(openProfile(ch), 200, { 'content-type': 'text/markdown; charset=utf-8' });
    case '.svg': return c.body(avatarSvg(ch.look), 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' });
    case '.png': return c.body(cached(`av:${ch.slug}`, () => png(avatarSvg(ch.look), 512)), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' });
    default: return c.html(await characterPage(ch));
  }
});
app.get('/cast/:slug/openpersona.md', (c) => {
  const ch = getCharacter(c.req.param('slug'));
  return ch ? c.body(openPersona(ch), 200, { 'content-type': 'text/markdown; charset=utf-8' }) : c.notFound();
});

/* ---------------------------------------------------------------- pages */

app.get('/', async (c) => c.html(await homePage({ cast: preferCast(castList(), c.req.query('cast')), recent: recentEpisodes(12), freePerDay: FREE_PER_DAY() })));
app.get('/episodes', async (c) => c.html(await episodesPage(recentEpisodes(60))));
app.get('/e/:id', async (c) => {
  const ep = episodeById(c.req.param('id'));
  return ep ? c.html(await episodePage(ep)) : c.notFound();
});
app.get('/docs', async (c) => c.html(await docsPage({ freePerDay: FREE_PER_DAY(), priceCents: PRICE_CENTS() })));

/** ?cast=slug from a character page: put that critic first so it is pre-picked. */
function preferCast(list, slug) {
  if (!slug) return list;
  const i = list.findIndex((c) => c.slug === slug);
  return i <= 0 ? list : [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
}

/* ------------------------------------------------------------------ api */

app.post('/api/v1/review', async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const { episode, reused } = requestReview(body, { requester: identify(c.req.raw) });
    return c.json({ ...episodeById(episode.id), reused }, reused ? 200 : 202);
  } catch (e) { return errJson(c, e); }
});
app.get('/api/v1/episodes', (c) => c.json({ episodes: recentEpisodes(Math.min(100, Number(c.req.query('limit') || 24))) }));
app.get('/api/v1/episodes/:id', (c) => {
  const ep = episodeById(c.req.param('id'));
  return ep ? c.json(ep) : c.json({ error: 'no such episode' }, 404);
});
app.get('/api/v1/cast', (c) => c.json({ cast: castList().map((ch) => ({ ...ch, openagent: openAgent(ch) })) }));
app.get('/api/v1/cast/:slug', (c) => {
  const ch = getCharacter(c.req.param('slug'));
  return ch ? c.json({ ...ch, openagent: openAgent(ch) }) : c.json({ error: 'no such critic' }, 404);
});
app.post('/api/v1/cast/generate', async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const ch = await newCritic({ hint: body.hint });
    return c.json({ ...getCharacter(ch.slug), openagent: openAgent(getCharacter(ch.slug)) }, 201);
  } catch (e) { return errJson(c, e); }
});
app.delete('/api/v1/cast/:slug', (c) => {
  if (!isOperator(c.req.raw)) return c.json({ error: 'operator key required' }, 401);
  return c.json({ deleted: deleteCharacter(c.req.param('slug')) });
});

app.all('/mcp', (c) => handleMcp(c.req.raw, { requester: identify(c.req.raw) }));

/** CoinPay webhook (set by coinpay-onboard). The body is only a hint: the gateway re-reads the checkout session from CoinPay before it mints a pass. */
app.post('/hooks/coinpay', async (c) => {
  try { return await gateway.checkoutWebhook(c.req.raw); } catch (e) {
    console.error('coinpay webhook', String(e?.message || e).slice(0, 200));
    return c.json({ ok: false }, 400);
  }
});

app.notFound(async (c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'not found' }, 404) : c.html('<!doctype html><title>Not here</title><p style="font:20px system-ui;padding:40px">Nothing on this couch. <a href="/">Review a site</a>.</p>', 404)));
