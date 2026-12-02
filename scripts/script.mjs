// Dev: print the review script for a domain. node scripts/script.mjs <domain> [length]
import { analyzeSite } from '../src/analyze.js';
import { SEED_CAST, normalizeCharacter } from '../src/cast.js';
import { writeScript } from '../src/script.js';
import { makeAi } from '../src/ai.js';

const [domain = 'crawlproof.com', len = '10'] = process.argv.slice(2);
const site = await analyzeSite(domain, { withImage: false });
const cast = SEED_CAST.slice(0, 2).map((c) => normalizeCharacter(c));
const t = Date.now();
const s = await writeScript({ ai: () => makeAi(), site, cast, length: Number(len) });
console.log(`${Date.now() - t} ms via ${s.writer}  score ${s.score}  "${s.verdict}"`);
for (const l of s.lines) console.log(`  ${cast[l.who].short} [${l.emotion}]: ${l.text}`);
