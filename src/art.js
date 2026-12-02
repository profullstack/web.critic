/**
 * The look: a 2010s indie web-cartoon. Thick black outlines, flat saturated
 * fills, big heads on small bodies, dot or goggle eyes, mouth flaps instead of
 * lip-sync, hard cuts between a two-shot and close-ups. Every character is
 * drawn from a small parametric `look` record, so a generated character is
 * just new numbers and the same renderer.
 *
 * Everything here returns SVG strings. Nothing touches the disk or the network.
 */

export const INK = '#16121a';
const STROKE = 7;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]));

export const HEADS = ['round', 'bean', 'egg', 'square', 'blob', 'pear'];
export const HAIRS = ['spikes', 'flat', 'mop', 'bald', 'beanie', 'cap', 'pomp', 'bun', 'curls', 'mohawk'];
export const EYES = ['dots', 'big', 'glasses', 'shades', 'sleepy', 'goggle'];
export const ACCESSORIES = ['none', 'headphones', 'bowtie', 'chain', 'bandaid', 'scarf', 'pencil'];
export const SKINS = ['#f6d0a8', '#e8b48a', '#c98d5e', '#9a6440', '#6e4428', '#ffd9c9', '#b8e07a', '#8fd3f4', '#c9a2f2', '#ffb3c7'];
export const SHIRTS = ['#ff5a4e', '#2f7cf6', '#16b37a', '#ffb000', '#8a4dff', '#ff7ac6', '#14b8c4', '#ff8a1f', '#3b3b4f', '#e9e4d8'];
export const HAIR_COLORS = ['#2a1d14', '#5b3a1e', '#c8862f', '#f0d060', '#d94a2b', '#1c1c1c', '#7a7a86', '#ff4fa0', '#38d1ff', '#ffffff'];

/** Deterministic PRNG so the same seed always draws the same character. */
export function rng(seed) {
  let h = 2166136261 >>> 0;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

/** A random but valid look from a seed. */
export function randomLook(seed) {
  const r = rng(seed);
  return {
    head: pick(r, HEADS),
    skin: pick(r, SKINS),
    hair: pick(r, HAIRS),
    hairColor: pick(r, HAIR_COLORS),
    eyes: pick(r, EYES),
    shirt: pick(r, SHIRTS),
    accessory: pick(r, ACCESSORIES),
    height: +(0.85 + r() * 0.35).toFixed(2),
    width: +(0.85 + r() * 0.35).toFixed(2),
  };
}

/** Clamp an untrusted look (from AI or a user) to the drawable set. */
export function cleanLook(look = {}, seed = 'x') {
  const base = randomLook(seed);
  const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const one = (v, arr, d) => (arr.includes(v) ? v : d);
  const num = (v, d) => (Number.isFinite(+v) ? Math.min(1.25, Math.max(0.8, +v)) : d);
  return {
    head: one(look.head, HEADS, base.head),
    skin: hex(look.skin, base.skin),
    hair: one(look.hair, HAIRS, base.hair),
    hairColor: hex(look.hairColor, base.hairColor),
    eyes: one(look.eyes, EYES, base.eyes),
    shirt: hex(look.shirt, base.shirt),
    accessory: one(look.accessory, ACCESSORIES, base.accessory),
    height: num(look.height, base.height),
    width: num(look.width, base.width),
  };
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Head outline path centred on 0,0, plus its half-width/half-height. */
function headShape(kind) {
  switch (kind) {
    case 'bean': return { d: 'M0,-100 C62,-100 74,-40 70,10 C66,70 40,96 0,96 C-44,96 -72,64 -72,4 C-72,-52 -58,-100 0,-100Z', w: 72, h: 98 };
    case 'egg': return { d: 'M0,-104 C56,-104 80,-30 80,22 C80,72 46,96 0,96 C-46,96 -80,72 -80,22 C-80,-30 -56,-104 0,-104Z', w: 80, h: 100 };
    case 'square': return { d: 'M-70,-84 Q-84,-84 -84,-70 L-84,70 Q-84,86 -70,86 L70,86 Q84,86 84,70 L84,-70 Q84,-84 70,-84Z', w: 84, h: 86 };
    case 'blob': return { d: 'M0,-92 C40,-98 86,-64 82,-12 C96,30 70,90 12,92 C-30,98 -84,74 -82,22 C-96,-24 -54,-90 0,-92Z', w: 86, h: 94 };
    case 'pear': return { d: 'M0,-96 C40,-96 52,-56 56,-20 C88,0 92,92 0,92 C-92,92 -88,0 -56,-20 C-52,-56 -40,-96 0,-96Z', w: 86, h: 94 };
    default: return { d: 'M0,-88 A88,88 0 1,1 -0.1,-88Z', w: 88, h: 88 };
  }
}

function hairSvg(kind, color, h) {
  const s = `fill="${color}" stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"`;
  const top = -h.h;
  switch (kind) {
    case 'spikes': return `<path ${s} d="M${-h.w + 6},${top + 46} L${-h.w + 10},${top - 6} L${-h.w * 0.5},${top + 18} L${-h.w * 0.3},${top - 34} L0,${top + 10} L${h.w * 0.3},${top - 36} L${h.w * 0.5},${top + 16} L${h.w - 8},${top - 10} L${h.w - 4},${top + 46} Q0,${top + 22} ${-h.w + 6},${top + 46}Z"/>`;
    case 'flat': return `<path ${s} d="M${-h.w - 2},${top + 44} Q${-h.w},${top - 8} 0,${top - 8} Q${h.w},${top - 8} ${h.w + 2},${top + 44} Q${h.w * 0.3},${top + 26} ${-h.w * 0.1},${top + 40} Q${-h.w * 0.6},${top + 24} ${-h.w - 2},${top + 44}Z"/>`;
    case 'mop': return `<path ${s} d="M${-h.w - 14},${top + 80} Q${-h.w - 20},${top - 20} 0,${top - 16} Q${h.w + 20},${top - 20} ${h.w + 14},${top + 80} Q${h.w},${top + 50} ${h.w * 0.6},${top + 56} Q${h.w * 0.3},${top + 30} 0,${top + 50} Q${-h.w * 0.3},${top + 30} ${-h.w * 0.6},${top + 56} Q${-h.w},${top + 50} ${-h.w - 14},${top + 80}Z"/>`;
    case 'beanie': return `<path ${s} d="M${-h.w - 4},${top + 40} Q${-h.w},${top - 34} 0,${top - 36} Q${h.w},${top - 34} ${h.w + 4},${top + 40}Z"/><rect ${s} x="${-h.w - 10}" y="${top + 26}" width="${2 * h.w + 20}" height="26" rx="12"/><circle ${s} cx="0" cy="${top - 40}" r="16"/>`;
    case 'cap': return `<path ${s} d="M${-h.w + 2},${top + 34} Q${-h.w},${top - 26} 0,${top - 28} Q${h.w},${top - 26} ${h.w - 2},${top + 34}Z"/><path ${s} d="M${h.w * 0.1},${top + 30} L${h.w + 70},${top + 36} Q${h.w + 74},${top + 48} ${h.w + 60},${top + 50} L${h.w * 0.1},${top + 48}Z"/>`;
    case 'pomp': return `<path ${s} d="M${-h.w + 4},${top + 34} Q${-h.w - 6},${top - 30} ${h.w * 0.2},${top - 50} Q${h.w + 50},${top - 56} ${h.w + 20},${top - 10} Q${h.w * 0.6},${top - 18} ${h.w - 4},${top + 30} Q0,${top + 6} ${-h.w + 4},${top + 34}Z"/>`;
    case 'bun': return `<circle ${s} cx="0" cy="${top - 34}" r="30"/><path ${s} d="M${-h.w - 2},${top + 40} Q${-h.w},${top - 6} 0,${top - 8} Q${h.w},${top - 6} ${h.w + 2},${top + 40} Q0,${top + 20} ${-h.w - 2},${top + 40}Z"/>`;
    case 'curls': {
      let out = '';
      for (let i = -3; i <= 3; i++) out += `<circle ${s} cx="${i * h.w * 0.3}" cy="${top + 6 + Math.abs(i) * 10}" r="${24 - Math.abs(i) * 1.5}"/>`;
      return out;
    }
    case 'mohawk': return `<path ${s} d="M-18,${top + 20} L-24,${top - 50} L-6,${top - 30} L0,${top - 70} L8,${top - 30} L24,${top - 52} L18,${top + 20}Z"/>`;
    default: return '';
  }
}

function eyesSvg(kind, h, { blink, facing, emotion }) {
  const ex = h.w * 0.36, ey = -h.h * 0.12, fx = facing * 6;
  const out = [];
  const lid = (cx) => `<path d="M${cx - 16},${ey} Q${cx},${ey + 8} ${cx + 16},${ey}" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>`;
  for (const side of [-1, 1]) {
    const cx = side * ex + fx;
    if (kind === 'shades') {
      out.push(`<rect x="${cx - 30}" y="${ey - 16}" width="60" height="34" rx="12" fill="${INK}"/>`);
      out.push(`<rect x="${cx - 20}" y="${ey - 10}" width="14" height="7" rx="3" fill="#ffffff" opacity="0.55"/>`);
      continue;
    }
    if (blink) { out.push(lid(cx)); continue; }
    if (kind === 'dots') out.push(`<ellipse cx="${cx}" cy="${ey}" rx="8" ry="11" fill="${INK}"/>`);
    else if (kind === 'sleepy') out.push(`<path d="M${cx - 20},${ey} A20,20 0 0,0 ${cx + 20},${ey}Z" fill="#fff" stroke="${INK}" stroke-width="${STROKE - 2}"/><circle cx="${cx + facing * 4}" cy="${ey + 8}" r="6" fill="${INK}"/>`);
    else {
      const r = kind === 'goggle' ? 28 : 22;
      out.push(`<circle cx="${cx}" cy="${ey}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="${STROKE - 2}"/>`);
      const pr = emotion === 'shock' ? 5 : 9;
      out.push(`<circle cx="${cx + facing * 6}" cy="${ey + 2}" r="${pr}" fill="${INK}"/>`);
      if (kind === 'glasses') out.push(`<circle cx="${cx}" cy="${ey}" r="${r + 6}" fill="none" stroke="${INK}" stroke-width="${STROKE}"/>`);
    }
  }
  if (kind === 'glasses') out.push(`<path d="M${-ex + fx + 28},${ey - 4} Q${fx},${ey - 14} ${ex + fx - 28},${ey - 4}" fill="none" stroke="${INK}" stroke-width="${STROKE}"/>`);
  if (kind === 'shades') out.push(`<path d="M${-ex + fx + 30},${ey - 4} L${ex + fx - 30},${ey - 4}" stroke="${INK}" stroke-width="${STROKE}"/>`);
  return out.join('');
}

function browsSvg(h, emotion, facing) {
  const ex = h.w * 0.36, by = -h.h * 0.12 - 34, fx = facing * 6;
  const tilt = { neutral: [0, 0], happy: [-4, -4], skeptic: [10, -10], shock: [-12, -12], smug: [6, -6], angry: [12, 12], sad: [-10, 10] }[emotion] || [0, 0];
  return [-1, 1].map((side, i) => {
    const cx = side * ex + fx;
    const inner = side < 0 ? tilt[0] : tilt[1];
    const y1 = by + (side < 0 ? 0 : inner), y2 = by + (side < 0 ? inner : 0);
    return `<path d="M${cx - 18},${y1} L${cx + 18},${y2}" stroke="${INK}" stroke-width="${STROKE + 1}" stroke-linecap="round"/>`;
  }).join('');
}

function mouthSvg(h, open, emotion, facing) {
  const my = h.h * 0.42, fx = facing * 8;
  if (open >= 2) return `<ellipse cx="${fx}" cy="${my + 4}" rx="24" ry="20" fill="#5a1420" stroke="${INK}" stroke-width="${STROKE - 1}"/><ellipse cx="${fx}" cy="${my + 14}" rx="13" ry="7" fill="#ff6f86"/>`;
  if (open === 1) return `<ellipse cx="${fx}" cy="${my}" rx="18" ry="10" fill="#5a1420" stroke="${INK}" stroke-width="${STROKE - 1}"/>`;
  const curve = { happy: 14, smug: 8, skeptic: 0, shock: 0, sad: -10, angry: -6, neutral: 3 }[emotion] ?? 3;
  if (emotion === 'shock') return `<circle cx="${fx}" cy="${my}" r="9" fill="#5a1420" stroke="${INK}" stroke-width="${STROKE - 2}"/>`;
  if (emotion === 'smug') return `<path d="M${fx - 18},${my} Q${fx + 4},${my + curve} ${fx + 20},${my - 8}" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>`;
  return `<path d="M${fx - 20},${my} Q${fx},${my + curve} ${fx + 20},${my}" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>`;
}

function accessorySvg(kind, h, shirt) {
  const s = `stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"`;
  switch (kind) {
    case 'headphones': return `<path d="M${-h.w - 4},0 A${h.w + 4},${h.h + 6} 0 0,1 ${h.w + 4},0" fill="none" ${s}/><rect x="${-h.w - 22}" y="-22" width="28" height="48" rx="10" fill="#ff3b5c" ${s}/><rect x="${h.w - 6}" y="-22" width="28" height="48" rx="10" fill="#ff3b5c" ${s}/>`;
    case 'bandaid': return `<rect x="${h.w * 0.2}" y="${-h.h * 0.5}" width="36" height="14" rx="6" transform="rotate(-24 ${h.w * 0.2} ${-h.h * 0.5})" fill="#f3c59b" stroke="${INK}" stroke-width="4"/>`;
    case 'pencil': return `<path d="M${h.w - 6},${-h.h * 0.2} L${h.w + 40},${-h.h * 0.45}" stroke="${INK}" stroke-width="14" stroke-linecap="round"/><path d="M${h.w - 6},${-h.h * 0.2} L${h.w + 40},${-h.h * 0.45}" stroke="#ffcc2f" stroke-width="7" stroke-linecap="round"/>`;
    default: return '';
  }
}

function bodyAccessorySvg(kind, bw, shirt) {
  const s = `stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"`;
  switch (kind) {
    case 'bowtie': return `<path d="M-30,-136 L0,-124 L30,-136 L30,-108 L0,-120 L-30,-108Z" fill="#ff3b5c" ${s}/>`;
    case 'chain': return `<path d="M${-bw * 0.4},-140 Q0,-70 ${bw * 0.4},-140" fill="none" stroke="#ffd23f" stroke-width="9"/><circle cx="0" cy="-98" r="12" fill="#ffd23f" stroke="${INK}" stroke-width="4"/>`;
    case 'scarf': return `<path d="M${-bw * 0.45},-150 Q0,-122 ${bw * 0.45},-150 L${bw * 0.42},-128 Q0,-104 ${-bw * 0.42},-128Z" fill="${shade(shirt, -0.25)}" ${s}/><rect x="${bw * 0.1}" y="-134" width="26" height="58" rx="6" fill="${shade(shirt, -0.25)}" ${s}/>`;
    default: return '';
  }
}

/**
 * One seated character, origin at the seat (bottom centre of the torso).
 * state: { mouth: 0|1|2, blink, bob, gesture: 0..1, emotion, facing: -1|1 }
 */
export function characterSvg(look, state = {}) {
  const L = cleanLook(look);
  const { mouth = 0, blink = false, bob = 0, gesture = 0, emotion = 'neutral', facing = 1 } = state;
  const bw = 150 * L.width, bh = 160 * L.height;
  const h = headShape(L.head);
  const headY = -bh - h.h * 0.78 + bob;
  const s = `stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round" stroke-linecap="round"`;
  const shirtDark = shade(L.shirt, -0.18);
  // torso: a soft trapezoid
  const torso = `<path ${s} fill="${L.shirt}" d="M${-bw / 2},0 L${-bw * 0.42},${-bh + 30} Q${-bw * 0.4},${-bh} ${-bw * 0.2},${-bh} L${bw * 0.2},${-bh} Q${bw * 0.4},${-bh} ${bw * 0.42},${-bh + 30} L${bw / 2},0Z"/>`;
  const legs = `<path ${s} fill="${shirtDark}" d="M${-bw / 2},-6 L${bw / 2},-6 L${bw / 2 + 10},34 L${-bw / 2 - 10},34Z"/>`;
  // arms: back arm rests, front arm gestures while talking
  const shoulder = (side) => [side * bw * 0.4, -bh + 34];
  const arm = (side, lift) => {
    const [sx, sy] = shoulder(side);
    const hx = side * (bw * 0.42 + 20 + lift * 40);
    const hy = -24 - lift * (bh * 0.75);
    const ex = side * (bw * 0.55 + lift * 30), ey = (sy + hy) / 2 + 10;
    return `<path d="M${sx},${sy} Q${ex},${ey} ${hx},${hy}" fill="none" stroke="${INK}" stroke-width="34" stroke-linecap="round"/>`
      + `<path d="M${sx},${sy} Q${ex},${ey} ${hx},${hy}" fill="none" stroke="${L.shirt}" stroke-width="20" stroke-linecap="round"/>`
      + `<circle cx="${hx}" cy="${hy}" r="17" fill="${L.skin}" stroke="${INK}" stroke-width="${STROKE - 1}"/>`;
  };
  const gestureSide = facing;
  const head = `<g transform="translate(0 ${headY.toFixed(1)}) rotate(${(gesture * facing * 4).toFixed(1)})">`
    + (L.accessory === 'headphones' ? '' : '')
    + `<path d="${h.d}" fill="${L.skin}" ${s}/>`
    + `<ellipse cx="${-h.w * 0.55}" cy="${h.h * 0.22}" rx="13" ry="8" fill="#ff8a8a" opacity="0.45"/><ellipse cx="${h.w * 0.55}" cy="${h.h * 0.22}" rx="13" ry="8" fill="#ff8a8a" opacity="0.45"/>`
    + hairSvg(L.hair, L.hairColor, h)
    + eyesSvg(L.eyes, h, { blink, facing, emotion })
    + browsSvg(h, emotion, facing)
    + `<path d="M${facing * 10},${h.h * 0.08} q${facing * 12},14 0,20" fill="none" stroke="${INK}" stroke-width="${STROKE - 2}" stroke-linecap="round"/>`
    + mouthSvg(h, mouth, emotion, facing)
    + accessorySvg(L.accessory, h, L.shirt)
    + `</g>`;
  return `<g>${legs}${arm(-gestureSide, 0)}${torso}${bodyAccessorySvg(L.accessory, bw, L.shirt)}${arm(gestureSide, gesture)}${head}</g>`;
}

/** Total seated height of a character in world units (for framing). */
export function characterHeight(look) {
  const L = cleanLook(look);
  return 160 * L.height + headShape(L.head).h * 1.8 + 40;
}

/** A square avatar (portrait) for profile pages and OpenAgent records. */
export function avatarSvg(look, { size = 512, bg } = {}) {
  const L = cleanLook(look);
  const pastels = ['#9fd8ff', '#ffd59a', '#c8b6ff', '#a7f0c4', '#ffb3c7', '#fff09a', '#b6e3e9'];
  const back = bg || pastels[parseInt(L.shirt.slice(1, 3), 16) % pastels.length];
  const hgt = characterHeight(L);
  const scale = 380 / hgt;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">`
    + `<rect width="512" height="512" rx="96" fill="${back}"/>`
    + `<circle cx="256" cy="230" r="190" fill="${shade(back, 0.12)}"/>`
    + `<g transform="translate(256 ${470}) scale(${scale.toFixed(3)})">${characterSvg(L, { emotion: 'happy', facing: 1 })}</g>`
    + `</svg>`;
}

/* ------------------------------------------------------------------ scenes */

export const SIZES = {
  '16:9': { w: 1280, h: 720 },
  '9:16': { w: 720, h: 1280 },
  '1:1': { w: 1080, h: 1080 },
};

const WALL = '#ffe7b8';
const WALL_STRIPE = '#ffd98f';
const FLOOR = '#9c5a34';
const COUCH = '#e0463b';

function couchSet(theme) {
  const wall = theme?.wall || WALL, stripe = theme?.stripe || WALL_STRIPE, couch = theme?.couch || COUCH;
  const s = `stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"`;
  let stripes = '';
  for (let x = -3000; x < 3000; x += 120) stripes += `<rect x="${x}" y="-3000" width="56" height="3000" fill="${stripe}"/>`;
  return `<rect x="-3000" y="-3000" width="6000" height="6000" fill="${wall}"/>${stripes}`
    + `<rect x="-3000" y="40" width="6000" height="3000" fill="${FLOOR}"/>`
    + `<rect x="-3000" y="30" width="6000" height="24" fill="${shade(FLOOR, -0.15)}"/>`
    // a framed poster and a lamp: set dressing
    + `<g transform="translate(-520 -560) rotate(-4)"><rect ${s} x="-80" y="-100" width="160" height="200" fill="#2b2140"/><text x="0" y="-12" font-family="Luckiest Guy" font-size="44" fill="#ffd23f" text-anchor="middle">WEB</text><text x="0" y="40" font-family="Luckiest Guy" font-size="34" fill="#ff5a4e" text-anchor="middle">CRITIC</text></g>`
    + `<g transform="translate(560 -40)"><path ${s} d="M-8,0 L-8,-420 L8,-420 L8,0Z" fill="#3b3b4f"/><path ${s} d="M-70,-410 L70,-410 L44,-520 L-44,-520Z" fill="#ffd23f"/><ellipse cx="0" cy="0" rx="60" ry="14" fill="#3b3b4f" ${s}/></g>`
    // couch
    + `<rect ${s} x="-470" y="-330" width="940" height="250" rx="60" fill="${shade(couch, -0.1)}"/>`
    + `<rect ${s} x="-430" y="-120" width="860" height="130" rx="30" fill="${couch}"/>`
    + `<rect ${s} x="-520" y="-220" width="110" height="250" rx="44" fill="${couch}"/>`
    + `<rect ${s} x="410" y="-220" width="110" height="250" rx="44" fill="${couch}"/>`
    + `<rect x="-480" y="20" width="24" height="44" fill="${INK}"/><rect x="456" y="20" width="24" height="44" fill="${INK}"/>`;
}

/** The website as a browser window (screenshot / og:image if we have one, a mock otherwise). */
export function siteWindowSvg(site, w, h) {
  const s = `stroke="${INK}" stroke-width="${Math.max(4, STROKE - 1)}" stroke-linejoin="round"`;
  const bar = Math.round(h * 0.11);
  const brand = site?.color || '#2f7cf6';
  const title = esc((site?.title || site?.domain || '').slice(0, 48));
  const host = esc(site?.domain || '');
  let body;
  if (site?.image) {
    body = `<clipPath id="sitewin"><rect x="0" y="${bar}" width="${w}" height="${h - bar}"/></clipPath>`
      + `<rect x="0" y="${bar}" width="${w}" height="${h - bar}" fill="#fff"/>`
      + `<image href="${site.image}" x="0" y="${bar}" width="${w}" height="${h - bar}" preserveAspectRatio="xMidYMin slice" clip-path="url(#sitewin)"/>`;
  } else {
    const fs = Math.round(h * 0.09);
    body = `<rect x="0" y="${bar}" width="${w}" height="${h - bar}" fill="#fff"/>`
      + `<rect x="0" y="${bar}" width="${w}" height="${Math.round(h * 0.42)}" fill="${brand}"/>`
      + `<text x="${w * 0.07}" y="${bar + h * 0.2}" font-family="Nunito" font-weight="900" font-size="${fs}" fill="#fff">${title}</text>`
      + `<text x="${w * 0.07}" y="${bar + h * 0.31}" font-family="Nunito" font-size="${Math.round(fs * 0.5)}" fill="#ffffffcc">${esc((site?.description || '').slice(0, 70))}</text>`
      + `<rect x="${w * 0.07}" y="${bar + h * 0.48}" width="${w * 0.25}" height="${h * 0.08}" rx="${h * 0.04}" fill="${brand}"/>`
      + [0, 1, 2].map((i) => `<rect x="${w * (0.07 + i * 0.3)}" y="${bar + h * 0.62}" width="${w * 0.26}" height="${h * 0.24}" rx="12" fill="#eef1f6"/>`).join('');
  }
  return `<g>`
    + `<rect ${s} x="0" y="0" width="${w}" height="${h}" rx="18" fill="#f4f1ea"/>`
    + body
    + `<rect x="0" y="0" width="${w}" height="${bar}" rx="18" fill="#dcd6c8"/><rect x="0" y="${bar - 14}" width="${w}" height="14" fill="#dcd6c8"/>`
    + [0, 1, 2].map((i) => `<circle cx="${bar * 0.5 + i * bar * 0.42}" cy="${bar / 2}" r="${bar * 0.15}" fill="${['#ff5f57', '#febc2e', '#28c840'][i]}"/>`).join('')
    + `<rect x="${bar * 1.6}" y="${bar * 0.2}" width="${w - bar * 2}" height="${bar * 0.6}" rx="${bar * 0.3}" fill="#fff"/>`
    + `<text x="${bar * 1.9}" y="${bar * 0.64}" font-family="Nunito" font-weight="700" font-size="${Math.round(bar * 0.38)}" fill="#444">${host}</text>`
    + `<rect ${s} x="0" y="0" width="${w}" height="${h}" rx="18" fill="none"/>`
    + `</g>`;
}

/** Split text into lines of about `max` characters. */
export function wrap(text, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

function captionSvg(text, color, W, H, portrait) {
  if (!text) return '';
  const fs = Math.round((portrait ? W * 0.068 : H * 0.062));
  const max = Math.max(12, Math.floor((W * 0.86) / (fs * 0.56)));
  const lines = wrap(text.toUpperCase(), max).slice(0, 3);
  const y0 = portrait ? H * 0.80 : H * 0.88;
  const lh = fs * 1.12;
  const start = y0 - (lines.length - 1) * lh;
  return lines.map((ln, i) => {
    const y = (start + i * lh).toFixed(1);
    return `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="Luckiest Guy" font-size="${fs}" fill="none" stroke="${INK}" stroke-width="${Math.round(fs * 0.22)}" stroke-linejoin="round">${esc(ln)}</text>`
      + `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="Luckiest Guy" font-size="${fs}" fill="${i === 0 && color ? '#fff' : '#fff'}">${esc(ln)}</text>`;
  }).join('');
}

function nameTagSvg(name, color, x, y, fs) {
  const w = Math.max(120, name.length * fs * 0.62 + 40);
  return `<g transform="translate(${x} ${y}) rotate(-3)"><rect x="${-w / 2}" y="${-fs}" width="${w}" height="${fs * 1.5}" rx="${fs * 0.4}" fill="${color}" stroke="${INK}" stroke-width="5"/><text x="0" y="${fs * 0.28}" text-anchor="middle" font-family="Luckiest Guy" font-size="${fs}" fill="#fff" stroke="${INK}" stroke-width="3" paint-order="stroke">${esc(name.toUpperCase())}</text></g>`;
}

const SEATS = [-220, 220];

/**
 * One video frame.
 * f = {
 *   aspect, shot: 'wide'|'close'|'site'|'title'|'end',
 *   cast: [{name, look}], states: [state, state], speaker: 0|1|null,
 *   caption, site, score, verdict, progress (0..1 of the current shot), t
 * }
 */
export function frameSvg(f) {
  const { w: W, h: H } = SIZES[f.aspect] || SIZES['16:9'];
  const portrait = H > W;
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  if (f.shot === 'title') return open + titleCard(f, W, H, portrait) + '</svg>';
  if (f.shot === 'end') return open + endCard(f, W, H, portrait) + '</svg>';

  // camera: world -> screen
  const sp = f.speaker ?? 0;
  let zoom, cx, cy;
  const base = portrait ? W / 1050 : Math.min(W / 1200, H / 760);
  if (f.shot === 'close') {
    zoom = base * (portrait ? 1.75 : 1.7);
    cx = SEATS[sp] + (sp === 0 ? 40 : -40);
    cy = -330;
  } else if (portrait) {
    // vertical: fill the width with the two critics (the couch arms may crop)
    zoom = base * 1.32;
    cx = 0;
    cy = f.shot === 'site' ? -380 : -330; // more negative = critics lower on screen, under the website
  } else if (W === H) {
    zoom = base;
    cx = 0;
    cy = -250;
  } else if (f.shot === 'site') {
    // landscape site shot: the speaker on one side, the website big on the other
    zoom = base * 1.05;
    cx = sp === 0 ? 380 : -380;
    cy = -300;
  } else {
    // landscape: couch left of centre so the website inset has the right third to itself
    zoom = base * 0.86;
    cx = 230;
    cy = -280;
  }
  // a tiny camera push during the shot keeps it alive
  zoom *= 1 + 0.025 * (f.progress || 0);
  const tx = W / 2 - cx * zoom, ty = (portrait ? H * 0.52 : H / 2) - cy * zoom;
  const seatY = -110;
  const chars = f.cast.map((c, i) => {
    const st = f.states?.[i] || {};
    return `<g transform="translate(${SEATS[i]} ${seatY})">${characterSvg(c.look, { ...st, facing: i === 0 ? 1 : -1 })}</g>`;
  }).join('');
  let svg = open + `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${zoom.toFixed(4)})">${couchSet(f.theme)}${chars}</g>`;

  // the website on the "TV": large on a site shot, an inset otherwise
  if (f.site) {
    let sw, sh, sx, sy;
    if (f.shot === 'site') {
      sw = portrait ? W * 0.86 : W === H ? W * 0.62 : W * 0.54; sh = sw * 0.62;
      sx = portrait || W === H ? (W - sw) / 2 : sp === 0 ? W - sw - W * 0.04 : W * 0.04;
      sy = portrait ? H * 0.06 : H * 0.1;
    } else {
      const close = f.shot === 'close';
      sw = portrait ? W * 0.62 : W * (close ? 0.26 : 0.31); sh = sw * 0.62;
      sx = portrait ? (W - sw) / 2 : W - sw - W * 0.03; sy = portrait ? H * 0.06 : H * (close ? 0.05 : 0.12);
      if (W === H) { sw = W * 0.36; sh = sw * 0.62; sx = W - sw - W * 0.03; sy = H * 0.03; }
    }
    const tag = Math.round(Math.max(18, sh * 0.1));
    svg += `<g transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${f.shot === 'site' ? 0 : 2})">${siteWindowSvg(f.site, sw, sh)}`
      + `<g transform="translate(${sw * 0.02} ${sh + tag * 0.2}) rotate(-3)"><rect x="0" y="0" width="${tag * 9}" height="${tag * 1.4}" rx="${tag * 0.3}" fill="#ffd23f" stroke="${INK}" stroke-width="4"/><text x="${tag * 0.4}" y="${tag * 1.02}" font-family="Luckiest Guy" font-size="${tag}" fill="${INK}">NOW REVIEWING</text></g></g>`;
  }
  // speaker name tag on close-ups
  if (f.shot === 'close' && f.cast[sp]) {
    const fs = Math.round(portrait ? W * 0.05 : H * 0.05);
    svg += nameTagSvg(f.cast[sp].name, cleanLook(f.cast[sp].look).shirt, portrait ? W * 0.3 : W * 0.18, portrait ? H * 0.66 : H * 0.72, fs);
  }
  svg += captionSvg(f.caption, null, W, H, portrait);
  svg += `<text x="${W - 18}" y="${H - 16}" text-anchor="end" font-family="Luckiest Guy" font-size="${Math.round(Math.min(W, H) * 0.03)}" fill="#ffffff" stroke="${INK}" stroke-width="3" paint-order="stroke" opacity="0.9">web.critic</text>`;
  return svg + '</svg>';
}

function burst(cx, cy, r, color, n = 14, rot = 0) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n + rot;
    const rr = i % 2 ? r * 0.72 : r;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return `<path d="${d}Z" fill="${color}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
}

function titleCard(f, W, H, portrait) {
  const p = f.progress || 0;
  const pop = Math.min(1, p * 3.2);
  const scale = (0.6 + 0.4 * (1 - Math.pow(1 - pop, 3))) * (1 + 0.04 * Math.sin(p * 9));
  const m = Math.min(W, H);
  const fs = m * 0.16;
  return `<rect width="${W}" height="${H}" fill="#2b2140"/>`
    + burst(W / 2, H / 2, m * 0.62, '#ffd23f', 18, p * 0.6)
    + `<g transform="translate(${W / 2} ${H / 2}) scale(${scale.toFixed(3)}) rotate(-5)">`
    + `<text x="0" y="${-fs * 0.1}" text-anchor="middle" font-family="Luckiest Guy" font-size="${fs}" fill="#ff5a4e" stroke="${INK}" stroke-width="${fs * 0.08}" paint-order="stroke">WEB</text>`
    + `<text x="0" y="${fs * 0.85}" text-anchor="middle" font-family="Luckiest Guy" font-size="${fs}" fill="#2f7cf6" stroke="${INK}" stroke-width="${fs * 0.08}" paint-order="stroke">CRITIC</text>`
    + `</g>`
    + `<text x="${W / 2}" y="${H * (portrait ? 0.82 : 0.9)}" text-anchor="middle" font-family="Luckiest Guy" font-size="${m * 0.06}" fill="#fff" stroke="${INK}" stroke-width="${m * 0.01}" paint-order="stroke">TODAY: ${esc((f.site?.domain || '').toUpperCase())}</text>`;
}

function endCard(f, W, H, portrait) {
  const p = f.progress || 0;
  const m = Math.min(W, H);
  const score = Math.max(0, Math.min(10, Number(f.score) || 0));
  const pop = Math.min(1, p * 4);
  const sc = 0.5 + 0.5 * (1 - Math.pow(1 - pop, 3));
  const stars = Math.round(score / 2);
  const starPath = (x, y, r, on) => {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
    }
    return `<path d="${d}Z" fill="${on ? '#ffd23f' : '#4a3d66'}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  };
  const sy = portrait ? H * 0.5 : H * 0.6;
  const sr = m * 0.055;
  let starsSvg = '';
  for (let i = 0; i < 5; i++) starsSvg += starPath(W / 2 + (i - 2) * sr * 2.3, sy, sr, i < stars && p > 0.12 + i * 0.06);
  const verdict = wrap((f.verdict || '').toUpperCase(), portrait ? 18 : 30).slice(0, 2);
  const vfs = m * 0.055;
  const head = f.cast?.length ? f.cast.map((c) => c.name).join(' & ') : 'web.critic';
  return `<rect width="${W}" height="${H}" fill="#2b2140"/>`
    + burst(W / 2, portrait ? H * 0.32 : H * 0.34, m * 0.3 * sc, '#ff5a4e', 16, p * 0.8)
    + `<text x="${W / 2}" y="${(portrait ? H * 0.32 : H * 0.34) + m * 0.06}" text-anchor="middle" font-family="Luckiest Guy" font-size="${m * 0.17 * sc}" fill="#fff" stroke="${INK}" stroke-width="${m * 0.012}" paint-order="stroke">${score % 1 ? score.toFixed(1) : score}/10</text>`
    + starsSvg
    + verdict.map((ln, i) => `<text x="${W / 2}" y="${sy + sr * 2.4 + i * vfs * 1.15}" text-anchor="middle" font-family="Luckiest Guy" font-size="${vfs}" fill="#ffd23f">${esc(ln)}</text>`).join('')
    + `<text x="${W / 2}" y="${H * (portrait ? 0.86 : 0.93)}" text-anchor="middle" font-family="Luckiest Guy" font-size="${m * 0.075}" fill="#fff" stroke="${INK}" stroke-width="${m * 0.01}" paint-order="stroke">${esc((f.site?.domain || '').toUpperCase())}</text>`
    + `<text x="${W / 2}" y="${H * (portrait ? 0.92 : 0.985)}" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="${m * 0.03}" fill="#c9bfe6">${esc(head)} on web.critic</text>`;
}
