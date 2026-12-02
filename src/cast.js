/**
 * The cast. Every character is an agent: a look (drawn by art.js), voices
 * (c0mpute first, paid fallbacks), a personality, and three published records:
 *   /cast/<slug>.json            OpenAgent (logicsrc.agent 0.1)
 *   /cast/<slug>.md              OpenProfile
 *   /cast/<slug>/openpersona.md  OpenPersona
 * The seed cast is code; generated characters live in the database and use the
 * same shape.
 */
import { cleanLook, randomLook, rng } from './art.js';

export const OWNER_DID = 'anthony.profullstack';
export const OPERATOR = 'Anthony Ettinger at Profullstack, Inc.';

/** c0mpute Kokoro voices the speech gateway serves, with a paid twin for each. */
export const VOICE_POOL = [
  { c0mpute: { engine: 'kokoro', voice: 'am_onyx' }, elevenlabs: 'pNInz6obpgDQGcFmaJgB', openai: 'onyx', presentation: 'masculine' },
  { c0mpute: { engine: 'kokoro', voice: 'am_michael' }, elevenlabs: 'TxGEqnHWrfWFTfGW9XjX', openai: 'ash', presentation: 'masculine' },
  { c0mpute: { engine: 'kokoro', voice: 'am_echo' }, elevenlabs: 'ErXwobaYiN019PkySvjV', openai: 'echo', presentation: 'masculine' },
  { c0mpute: { engine: 'kokoro', voice: 'af_bella' }, elevenlabs: 'EXAVITQu4vr4xnSDxMaL', openai: 'nova', presentation: 'feminine' },
  { c0mpute: { engine: 'kokoro', voice: 'af_nicole' }, elevenlabs: 'MF3mGyEYCl7XYWbV9V6O', openai: 'shimmer', presentation: 'feminine' },
  { c0mpute: { engine: 'kokoro', voice: 'af_sarah' }, elevenlabs: '21m00Tcm4TlvDq8ikWAM', openai: 'coral', presentation: 'feminine' },
];

export const ROLES = {
  expert: 'the self-appointed expert: reads the site like a sommelier, overly serious, rates with decimals',
  hype: 'the hype friend: easily impressed, takes everything literally, gets the best line by accident',
  skeptic: 'the skeptic: dry, suspicious of everything, secretly won over by the end',
  chaos: 'the wildcard: non-sequiturs, wants to buy it immediately, asks the dumbest useful question',
};

export const SEED_CAST = [
  {
    slug: 'gil',
    name: 'Gil Fairweather',
    short: 'Gil',
    role: 'expert',
    tagline: 'Senior web critic. Self-appointed. Has never been wrong, in his opinion.',
    look: { head: 'bean', skin: '#f6d0a8', hair: 'pomp', hairColor: '#2a1d14', eyes: 'glasses', shirt: '#2f7cf6', accessory: 'bowtie', height: 1.22, width: 0.86 },
    voice: { ...VOICE_POOL[0], speed: 0.96 },
    personality: {
      traits: ['deadpan', 'pompous', 'precise', 'secretly delighted by good design', 'easily wounded'],
      humor: 'Treats a landing page like fine wine. The joke is how seriously he takes it.',
      speech: 'Measured, full sentences. Uses words like "bouquet", "mouthfeel" and "the hero section speaks to me". Gives scores to one decimal place.',
      disagreement: 'Sighs, then explains slowly, as if to a child.',
      opinions: ['A good headline says what the thing does in five words.', 'Whitespace is a love language.', 'If I can find the price, it is already better than most.'],
      never: ['swearing', 'mean jokes about real people', 'inventing facts about the site'],
      catchphrases: ['Let us review.', 'Notes of… competence.', 'I will allow it.'],
    },
  },
  {
    slug: 'nubbs',
    name: 'Nubbs',
    short: 'Nubbs',
    role: 'hype',
    tagline: 'Professional couch occupant. Clicks every button. Has bought things by accident.',
    look: { head: 'round', skin: '#b8e07a', hair: 'beanie', hairColor: '#ff5a4e', eyes: 'big', shirt: '#ffb000', accessory: 'headphones', height: 0.84, width: 1.2 },
    voice: { ...VOICE_POOL[2], speed: 1.08 },
    personality: {
      traits: ['excitable', 'literal', 'loyal', 'zero attention span', 'accidentally wise'],
      humor: 'Takes marketing copy literally and is thrilled about it.',
      speech: 'Short bursts. "Dude." "Wait wait wait." Repeats the best part of the site back, louder.',
      disagreement: 'Does not disagree. Just gets more excited about something else.',
      opinions: ['Every website should have a big button.', 'If it is free, it is perfect.', 'Gil is the smartest person alive.'],
      never: ['being cynical', 'long sentences', 'inventing facts about the site'],
      catchphrases: ['Dude.', 'I already signed up.', 'Can we keep it?'],
    },
  },
  {
    slug: 'margo',
    name: 'Margo Static',
    short: 'Margo',
    role: 'skeptic',
    tagline: 'Has seen every startup. Trusts none of them. Gets won over anyway, and hates it.',
    look: { head: 'square', skin: '#c98d5e', hair: 'mohawk', hairColor: '#ff4fa0', eyes: 'shades', shirt: '#3b3b4f', accessory: 'chain', height: 1.0, width: 1.0 },
    voice: { ...VOICE_POOL[4], speed: 1.0 },
    personality: {
      traits: ['dry', 'suspicious', 'fast', 'fair in the end', 'allergic to buzzwords'],
      humor: 'Deadpan side-eye. Reads buzzwords out loud like evidence at a trial.',
      speech: 'Clipped. Fragments. "Mm." "Sure." "Fine. It is good."',
      disagreement: 'One flat sentence, then a long silence.',
      opinions: ['Show me the price or I leave.', 'Nobody needs another dashboard. Except maybe this one.', 'Speed is a feature.'],
      never: ['gushing', 'exclamation marks', 'inventing facts about the site'],
      catchphrases: ['Mm.', 'Fine. It is good.', 'I hate that I like it.'],
    },
  },
];

export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'critic';

/** Normalise any character record (seed, DB or AI-generated) to the full shape. */
export function normalizeCharacter(c, siteUrl = 'https://web.critic.pit.world') {
  const slug = slugify(c.slug || c.name);
  const r = rng(slug);
  const pool = VOICE_POOL.filter((v) => !c.presentation || v.presentation === c.presentation);
  const voice = c.voice?.c0mpute ? c.voice : { ...(pool.length ? pool : VOICE_POOL)[Math.floor(r() * (pool.length || VOICE_POOL.length))], speed: 1 };
  const p = c.personality || {};
  const list = (v, n = 6) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, 140)).filter(Boolean).slice(0, n) : []);
  return {
    slug,
    name: String(c.name || slug).slice(0, 40),
    short: String(c.short || String(c.name || slug).split(/\s+/)[0]).slice(0, 16),
    role: ROLES[c.role] ? c.role : 'chaos',
    tagline: String(c.tagline || '').slice(0, 160),
    look: cleanLook(c.look, slug),
    voice: { ...voice, speed: Math.min(1.25, Math.max(0.8, Number(voice.speed) || 1)) },
    personality: {
      traits: list(p.traits),
      humor: String(p.humor || '').slice(0, 300),
      speech: String(p.speech || '').slice(0, 300),
      disagreement: String(p.disagreement || '').slice(0, 200),
      opinions: list(p.opinions, 5),
      never: list(p.never, 6),
      catchphrases: list(p.catchphrases, 4),
    },
    generated: !!c.generated,
    created_at: c.created_at || null,
    urls: {
      profile: `${siteUrl}/cast/${slug}.md`,
      openagent: `${siteUrl}/cast/${slug}.json`,
      openpersona: `${siteUrl}/cast/${slug}/openpersona.md`,
      avatar_svg: `${siteUrl}/cast/${slug}.svg`,
      avatar_png: `${siteUrl}/cast/${slug}.png`,
      page: `${siteUrl}/cast/${slug}`,
    },
  };
}

export const did = (c) => `${c.slug}.web.critic`;

/** OpenAgent record (same shape as profullstack.com/agents/<name>.json). */
export function openAgent(c) {
  return {
    type: 'logicsrc.agent',
    version: '0.1',
    name: c.slug,
    display_name: c.name,
    did: did(c),
    owner_did: OWNER_DID,
    description: `${c.name}, a cartoon web critic on web.critic. ${c.tagline} Role: ${ROLES[c.role]}.`,
    avatar: c.urls.avatar_png,
    profile: c.urls.profile,
    persona: c.urls.openpersona,
    skills: ['website-review', 'comedy', 'voice-acting', 'promo-video'],
    supported_task_types: ['domain-review', 'promo-video'],
    permissions_requested: ['web:read'],
    polling_mode: false,
    public: true,
  };
}

/** OpenProfile markdown. */
export function openProfile(c) {
  return `# ${c.name}

- **Kind**: agent (cartoon character)
- **Title**: Web critic, ${c.role}
- **Handle**: ${c.slug}
- **Web**: ${c.urls.page}
- **OpenAgent**: ${c.urls.openagent}
- **OpenPersona**: ${c.urls.openpersona}
- **Avatar**: ${c.urls.avatar_png} ([SVG](${c.urls.avatar_svg}))
- **Show**: [web.critic](https://web.critic.pit.world), a cartoon where a couch of critics reviews websites
- **Owner and operator**: ${OPERATOR}, who answers for everything this character says

${c.tagline}

## What ${c.short} does

Reviews any domain you give the show, on camera, in 5, 10 or 30 seconds, with the rest of the
couch. Every review is generated from the site itself: if it is not on the page, ${c.short} does not
claim it.

## Topics

- website reviews
- landing pages
- comedy
`;
}

/** OpenPersona markdown (same sections as profullstack.com/agents/<name>/openpersona.md). */
export function openPersona(c) {
  const p = c.personality;
  const bullets = (a) => a.map((x) => `- ${x}`).join('\n');
  return `# ${c.name}

- **OpenAgent**: ${c.urls.openagent}
- **DID**: ${did(c)}
- **Disclosure**: AI cartoon character operated by ${OPERATOR}

${c.tagline}

## Voice

- **Description**: ${p.speech || 'Cartoon voice.'}
- **Provider**: c0mpute (${c.voice.c0mpute.engine})
- **Voice ID**: ${c.voice.c0mpute.voice}
- **Speed**: ${c.voice.speed}
- **Fallback**: ElevenLabs ${c.voice.elevenlabs}, OpenAI ${c.voice.openai}

## Conversation

- **Style**: ${ROLES[c.role]}
- **Turn-taking**: Short turns. Reacts to the other critics; never monologues.

## Boundaries

- **Limits**: Only says things about a site that the site itself says. No claims about real people.

## Personality

- **Traits**: ${p.traits.join(', ')}
- **Humor**: ${p.humor}
- **Speech**: ${p.speech}
- **Disagreement**: ${p.disagreement}

### Opinions

${bullets(p.opinions)}

### Catchphrases

${bullets(p.catchphrases)}

### Never

${bullets(p.never)}
`;
}

/** A compact block the script writer reads. */
export function castBrief(c) {
  const p = c.personality;
  return `${c.short} (${c.name}), ${ROLES[c.role]}. Traits: ${p.traits.join(', ')}. Humor: ${p.humor} Speech: ${p.speech} Catchphrases: ${p.catchphrases.join(' / ')}. Never: ${p.never.join(', ')}.`;
}

const GEN_SYSTEM = `You design original cartoon characters for "web.critic", a 2010s-style indie web cartoon where a couch of critics reviews websites in short promo videos. Characters must be original (no existing characters, celebrities or real people), funny, kind to the audience, and safe for work.
Return ONLY JSON:
{"name":"First Last or one word","role":"expert|hype|skeptic|chaos","presentation":"masculine|feminine","tagline":"one funny sentence","personality":{"traits":["5 short traits"],"humor":"one sentence","speech":"one sentence on how they talk, with a verbal tic","disagreement":"one sentence","opinions":["3 opinions about websites"],"catchphrases":["3 short catchphrases"],"never":["3 things they never do"]}}`;

/**
 * One click -> one new character. AI (c0mpute first) writes the personality;
 * the look is drawn from a seed so it always renders. Falls back to a rules
 * generator when no AI answers, so the button always works.
 */
export async function generateCharacter({ ai, hint = '', taken = new Set(), seed = `${Date.now()}-${Math.random()}` } = {}) {
  let spec = null;
  if (ai) {
    try {
      const res = await (typeof ai === "function" ? ai() : ai).generateText({
        feature: 'cast',
        system: GEN_SYSTEM,
        user: `Invent one new critic.${hint ? ` Brief from the user: ${String(hint).slice(0, 300)}` : ''} Seed ${seed}.`,
        maxTokens: 700,
      });
      spec = parseJson(res?.text);
    } catch (e) {
      console.error('cast generate ai failed', String(e?.message || e).slice(0, 160));
    }
  }
  if (!spec?.name) spec = rulesCharacter(seed);
  let slug = slugify(spec.name);
  for (let i = 2; taken.has(slug); i++) slug = `${slugify(spec.name)}-${i}`;
  return normalizeCharacter({ ...spec, slug, look: randomLook(`${slug}-${seed}`), generated: true, created_at: new Date().toISOString() });
}

export function parseJson(text) {
  if (text && typeof text === 'object') return text;
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

const FIRST = ['Dorian', 'Pippa', 'Rex', 'Juniper', 'Moss', 'Tilly', 'Basil', 'Ziggy', 'Opal', 'Ferris', 'Wren', 'Chet', 'Lulu', 'Otis', 'Mabel', 'Kip'];
const LAST = ['Crumb', 'Vortex', 'Pickle', 'Lumen', 'Static', 'Gravy', 'Moonbeam', 'Sprocket', 'Wobble', 'Tangent', 'Fizz', 'Hollow'];
const TRAITS = ['nosy', 'theatrical', 'sleepy', 'competitive', 'nervous', 'overconfident', 'polite to a fault', 'chaotic', 'nostalgic', 'thrifty', 'dramatic', 'gullible'];
const TICS = ['says "technically" before everything', 'narrates their own actions', 'counts things out loud', 'whispers the important part', 'speaks in headlines', 'answers questions with questions'];

export function rulesCharacter(seed) {
  const r = rng(seed);
  const p = (a) => a[Math.floor(r() * a.length)];
  const role = p(Object.keys(ROLES));
  const name = `${p(FIRST)} ${p(LAST)}`;
  return {
    name,
    role,
    presentation: r() < 0.5 ? 'masculine' : 'feminine',
    tagline: `A ${p(TRAITS)} critic who ${p(TICS)}.`,
    personality: {
      traits: [p(TRAITS), p(TRAITS), p(TRAITS)].filter((v, i, a) => a.indexOf(v) === i),
      humor: 'Finds the one weird detail on every page and will not let it go.',
      speech: `Short and punchy; ${p(TICS)}.`,
      disagreement: 'Raises one eyebrow and repeats your sentence back as a question.',
      opinions: ['Fast sites are honest sites.', 'A clear price is a love letter.', 'Every footer is a treasure map.'],
      catchphrases: ['Noted.', 'Okay, but why though.', 'Five stars, no notes.'],
      never: ['inventing facts about the site', 'mean jokes about real people', 'swearing'],
    },
  };
}
