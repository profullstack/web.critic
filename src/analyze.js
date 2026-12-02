/**
 * Read a site the way a critic would: title, pitch, headings, prices, colour,
 * and a picture for the "TV". Public internet only: every hop (redirects too)
 * is resolved and refused if it points at a private, loopback or link-local
 * address, so a review request can never be used to probe our own network.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const UA = 'web.critic/0.1 (+https://web.critic.pit.world; cartoon website reviews)';
const MAX_HTML = 1_500_000;
const MAX_IMAGE = 2_500_000;

/** "Example.com/path", "https://x.y" -> { domain, url } or throws a friendly error. */
export function normalizeDomain(input) {
  let s = String(input || '').trim();
  if (!s) throw new Error('Type a domain, like example.com.');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { throw new Error('That does not look like a domain.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http and https sites.');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || isIP(host) || host.endsWith('.local') || host.endsWith('.internal') || host === 'localhost') {
    throw new Error('Use a public domain name.');
  }
  return { domain: host.replace(/^www\./, ''), url: `${u.protocol}//${host}${u.pathname === '/' ? '/' : u.pathname}` };
}

export function privateAddress(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

async function assertPublic(hostname) {
  const addrs = await lookup(hostname, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error(`${hostname} does not resolve.`);
  if (addrs.some((a) => privateAddress(a.address))) throw new Error(`${hostname} points at a private address.`);
}

/** fetch with manual redirects, each hop checked. */
export async function safeFetch(url, { accept = 'text/html,*/*;q=0.5', max = MAX_HTML, timeoutMs = 12_000, fetchImpl = fetch } = {}) {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    const u = new URL(current);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Redirected off the web.');
    await assertPublic(u.hostname);
    const res = await fetchImpl(current, { redirect: 'manual', headers: { 'user-agent': UA, accept }, signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location'), current).toString();
      continue;
    }
    const len = Number(res.headers.get('content-length') || 0);
    if (len > max) throw new Error('Too big.');
    const reader = res.body?.getReader();
    const chunks = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) { await reader.cancel(); break; }
        chunks.push(value);
      }
    }
    return { status: res.status, url: current, type: res.headers.get('content-type') || '', body: Buffer.concat(chunks) };
  }
  throw new Error('Too many redirects.');
}

const decode = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1]) : '';
}

/** Pull what a reviewer needs out of raw HTML. Pure, so it is unit-tested. */
export function extract(html, baseUrl) {
  const clean = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const title = decode(clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || meta(clean, 'og:title');
  const description = meta(clean, 'description') || meta(clean, 'og:description');
  const tags = (t) => [...clean.matchAll(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, 'gi'))].map((m) => decode(m[1].replace(/<[^>]+>/g, ' '))).filter((x) => x && x.length < 160);
  const headings = [...new Set([...tags('h1'), ...tags('h2'), ...tags('h3')])].slice(0, 14);
  const text = decode(clean.replace(/<[^>]+>/g, ' '));
  const prices = [...new Set((text.match(/(?:[$€£]\s?\d[\d,]*(?:\.\d{2})?(?:\s?\/\s?(?:mo|month|yr|year|week|day))?)|(?:\b\d+\s?(?:USD|USDC)\b)/g) || []))].slice(0, 6);
  const buttons = [...new Set([...tags('button'), ...tags('a')].filter((b) => b.split(' ').length <= 5 && /[a-z]/i.test(b)))].slice(0, 12);
  const color = (meta(clean, 'theme-color').match(/#[0-9a-f]{6}\b/i) || [])[0] || '';
  const ogImage = meta(clean, 'og:image') || meta(clean, 'twitter:image');
  let image = '';
  try { if (ogImage) image = new URL(ogImage, baseUrl).toString(); } catch { image = ''; }
  return {
    title: title.slice(0, 120),
    description: description.slice(0, 300),
    headings,
    prices,
    buttons,
    color,
    image_url: image,
    excerpt: text.slice(0, 2200),
  };
}

/**
 * A real screenshot of the page through TronBrowser's hosted MCP relay
 * (keyless, 30/min per IP, fresh tab per call, it refuses private hosts too).
 * Returns a data: URL or ''.
 */
export async function screenshot(pageUrl, { endpoint = process.env.SCREENSHOT_MCP || 'https://tronbrowser.dev/mcp/tron', timeoutMs = 40_000 } = {}) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'user-agent': UA },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'screenshot_page', arguments: { url: pageUrl } } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  let text = await res.text();
  if (text.startsWith('event:') || text.startsWith('data:')) text = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('');
  const body = JSON.parse(text);
  const img = body?.result?.content?.find((c) => c.type === 'image' && c.data);
  if (!img || body.result.isError) return '';
  return `data:${img.mimeType || 'image/png'};base64,${img.data}`;
}

/**
 * The full read. Never throws for a site that is up but odd: a reviewer can
 * always review "a site that would not load", and says so.
 */
export async function analyzeSite(input, { fetchImpl = fetch, withImage = true } = {}) {
  const { domain, url } = normalizeDomain(input);
  const out = { domain, url, ok: false, title: '', description: '', headings: [], prices: [], buttons: [], color: '', image: '', image_url: '', excerpt: '', error: '' };
  try {
    const res = await safeFetch(url, { fetchImpl });
    out.final_url = res.url;
    out.status = res.status;
    if (res.status >= 400) throw new Error(`The site answered ${res.status}.`);
    Object.assign(out, extract(res.body.toString('utf8'), res.url), { ok: true });
  } catch (e) {
    out.error = String(e?.message || e).slice(0, 200);
  }
  if (withImage && out.ok && process.env.SCREENSHOTS !== '0') {
    const shot = await screenshot(out.final_url || url).catch((e) => { console.error('screenshot failed', String(e?.message || e).slice(0, 160)); return ''; });
    if (shot) { out.image = shot; out.image_source = 'screenshot'; }
  }
  if (withImage && !out.image && out.image_url) {
    try {
      const img = await safeFetch(out.image_url, { accept: 'image/png,image/jpeg,image/webp,image/*', max: MAX_IMAGE, fetchImpl });
      const type = img.type.split(';')[0].trim();
      // resvg draws png/jpeg/webp/gif; anything else is skipped and the mock browser is drawn instead
      if (img.status < 400 && /^image\/(png|jpe?g|webp|gif)$/.test(type) && img.body.length > 500) {
        out.image = `data:${type};base64,${img.body.toString('base64')}`;
        out.image_source = 'og:image';
      }
    } catch { /* no picture, mock window instead */ }
  }
  if (!out.title) out.title = domain;
  return out;
}

/** What gets stored and shown (no image bytes). */
export const publicSite = (s) => ({ domain: s.domain, url: s.url, ok: s.ok, title: s.title, description: s.description, headings: s.headings, prices: s.prices, color: s.color, has_image: !!s.image, image_source: s.image_source || null, error: s.error || undefined });
