/**
 * The review script. A short, review-style gag between two critics about one
 * site, sized to the clip length. AI writes it (c0mpute first); a rules writer
 * always produces something usable from the site's own words, so a render
 * never fails because a model was busy.
 *
 * Shape: { lines: [{ who: 0|1, text, emotion, react }], score, verdict }
 */
import { castBrief, parseJson } from './cast.js';

export const LENGTHS = [5, 10, 30];
export const EMOTIONS = ['neutral', 'happy', 'skeptic', 'shock', 'smug', 'angry', 'sad'];

/** Words of dialogue that fit each clip (Kokoro talks ~2.6 words/s; leaves room for the title and score cards). */
export const BUDGET = {
  5: { words: 11, lines: [1, 2] },
  10: { words: 20, lines: [2, 3] },
  30: { words: 62, lines: [5, 8] },
};

const SYSTEM = `You write scripts for "web.critic", a 2010s indie web cartoon: two critics on a couch review a website, deadpan and fast, like a sketch. It is also a promo for the site, so the audience should come away knowing what the site does and wanting to visit.
Rules:
- Use ONLY facts in the SITE block. Never invent features, prices, numbers or claims. If something is unclear, joke about not knowing instead of guessing.
- Say the domain out loud at least once.
- Each critic speaks in character. Short lines (3-14 words). No stage directions in the text. No emoji. No hashtags.
- Funny, kind to the site, never mean about real people. Safe for work.
- End with a score (one decimal, 6.5-10) and a 3-7 word verdict.
Return ONLY JSON: {"lines":[{"who":0,"text":"...","emotion":"neutral|happy|skeptic|shock|smug|angry|sad","react":"emotion of the listener"}],"score":8.5,"verdict":"..."}`;

function siteBlock(site) {
  return [
    `domain: ${site.domain}`,
    site.title && `title: ${site.title}`,
    site.description && `description: ${site.description}`,
    site.headings?.length && `headings: ${site.headings.slice(0, 10).join(' | ')}`,
    site.prices?.length && `prices seen: ${site.prices.join(', ')}`,
    site.buttons?.length && `buttons: ${site.buttons.slice(0, 8).join(' | ')}`,
    site.excerpt && `page text: ${site.excerpt.slice(0, 1200)}`,
    !site.ok && `note: the site did not load for us (${site.error || 'unknown'}). Review that honestly and keep it light.`,
  ].filter(Boolean).join('\n');
}

const words = (s) => String(s || '').split(/\s+/).filter(Boolean).length;

/** Clamp an AI (or any) script to something renderable within the budget. */
export function cleanScript(raw, length, site) {
  const b = BUDGET[length] || BUDGET[10];
  let lines = Array.isArray(raw?.lines) ? raw.lines : [];
  lines = lines
    .map((l, i) => ({
      who: l.who === 1 || l.who === '1' ? 1 : l.who === 0 || l.who === '0' ? 0 : i % 2,
      text: String(l.text || '').replace(/\*[^*]*\*|\([^)]*\)|\[[^\]]*\]/g, '').replace(/[#\u{1F300}-\u{1FAFF}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 160),
      emotion: EMOTIONS.includes(l.emotion) ? l.emotion : 'neutral',
      react: EMOTIONS.includes(l.react) ? l.react : 'neutral',
    }))
    .filter((l) => l.text);
  // trim to the word budget (keep whole lines, keep at least one)
  const out = [];
  let total = 0;
  for (const l of lines) {
    if (out.length >= b.lines[1]) break;
    if (out.length && total + words(l.text) > b.words * 1.15) break;
    out.push(l);
    total += words(l.text);
  }
  let score = Number(raw?.score);
  if (!Number.isFinite(score)) score = 8;
  score = Math.round(Math.min(10, Math.max(5, score)) * 2) / 2;
  const verdict = String(raw?.verdict || '').replace(/\s+/g, ' ').trim().slice(0, 60) || `${site?.domain || 'This site'}: certified clickable`;
  return { lines: out, score, verdict };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** The opening clause of the site's pitch: up to the first sentence end, dash or comma. */
const firstSentence = (s) => (String(s || '').match(/[^.!?—–:;,]{8,140}/) || [''])[0].trim();

/** No AI: a serviceable sketch from the site's own words. */
export function rulesScript(site, cast, length) {
  const [A, B] = cast;
  const d = site.domain;
  const pitch = firstSentence(site.description) || firstSentence(site.headings?.[0]) || site.title || d;
  const head = site.headings?.find((h) => h && h !== pitch && words(h) <= 8) || '';
  const price = site.prices?.[0];
  if (!site.ok) {
    const lines = [
      { who: 0, text: `Today we review ${d}.`, emotion: 'smug', react: 'happy' },
      { who: 1, text: 'It would not load. Mysterious.', emotion: 'shock', react: 'skeptic' },
    ];
    return { lines: length === 5 ? lines.slice(0, 1) : lines, score: 6.5, verdict: 'Playing hard to get' };
  }
  const pool = {
    5: [
      { who: 0, text: `${d}. ${cap(pitch).split(' ').slice(0, 7).join(' ')}.`, emotion: 'smug', react: 'happy' },
    ],
    10: [
      { who: 0, text: `Today on the couch: ${d}.`, emotion: 'smug', react: 'happy' },
      { who: 1, text: `${cap(pitch).split(' ').slice(0, 10).join(' ')}?`, emotion: 'shock', react: 'smug' },
      { who: 0, text: `${B.short}, I will allow it.`, emotion: 'happy', react: 'happy' },
    ],
    30: [
      { who: 0, text: `Welcome back. Today we review ${d}.`, emotion: 'smug', react: 'happy' },
      { who: 1, text: 'Ooh. What does it do?', emotion: 'happy', react: 'neutral' },
      { who: 0, text: `It says, and I quote: ${pitch.split(' ').slice(0, 12).join(' ')}.`, emotion: 'neutral', react: 'shock' },
      { who: 1, text: 'Dude. That is exactly what it says it is.', emotion: 'shock', react: 'smug' },
      head && { who: 0, text: `There is a section called ${head.replace(/[.!?]+$/, "")}. Bold choice.`, emotion: 'skeptic', react: 'happy' },
      price ? { who: 1, text: `And it says ${price}. I can see the price!`, emotion: 'happy', react: 'shock' } : { who: 1, text: 'I clicked the big button twice.', emotion: 'happy', react: 'skeptic' },
      { who: 0, text: `${A.personality.catchphrases[0] || 'Noted.'}`, emotion: 'smug', react: 'happy' },
      { who: 1, text: `Go look at ${d}. Right now.`, emotion: 'happy', react: 'happy' },
    ].filter(Boolean),
  };
  return cleanScript({ lines: pool[length] || pool[10], score: 8.5, verdict: `${cap(words(pitch) <= 6 ? pitch : 'Does what it says')}` }, length, site);
}

/** AI first (c0mpute), rules fallback. Returns { ...script, writer }. */
export async function writeScript({ ai, site, cast, length = 10, tone = 'promo' }) {
  const b = BUDGET[length] || BUDGET[10];
  if (ai) {
    const user = `CAST
0 = ${castBrief(cast[0])}
1 = ${castBrief(cast[1])}

SITE
${siteBlock(site)}

LENGTH: a ${length}-second clip. Write ${b.lines[0]}-${b.lines[1]} lines, ${Math.round(b.words * 0.8)}-${b.words} words of dialogue in total.${length === 5 ? ' The FIRST line must name the domain AND say in plain words what it does (e.g. "example.com: invoices that chase themselves."). A second line, if any, is a 1-3 word reaction.' : ''}
TONE: ${tone === 'roast' ? 'a friendly roast, still ends positive' : 'a funny review that makes people want to visit'}.`;
    for (let attempt = 0; attempt < 3; attempt++) {
      // the shared Anthropic key caps concurrent connections fleet-wide: back off between tries
      if (attempt) await new Promise((r) => setTimeout(r, 2500 * attempt));
      try {
        const res = await (typeof ai === "function" ? ai() : ai).generateText({ feature: 'script', system: SYSTEM, user, maxTokens: 900 });
        const s = cleanScript(parseJson(res?.text), length, site);
        if (s.lines.length >= b.lines[0] && s.lines.some((l) => l.text.toLowerCase().includes(site.domain.split('.')[0].toLowerCase()))) {
          return { ...s, writer: `${res.provider || 'ai'}${res.model ? `/${res.model}` : ''}` };
        }
      } catch (e) {
        console.error('script ai failed', String(e?.message || e).slice(0, 160));
      }
    }
  }
  return { ...rulesScript(site, cast, length), writer: 'rules' };
}
