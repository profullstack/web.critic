// Dev smoke test: node scripts/smoke.mjs <domain> [length] [aspects]
import { mkdirSync, writeFileSync } from 'node:fs';
import { analyzeSite, publicSite } from '../src/analyze.js';
import { SEED_CAST, normalizeCharacter } from '../src/cast.js';
import { writeScript } from '../src/script.js';
import { renderClip } from '../src/render.js';
import { makeAi } from '../src/ai.js';

const [domain = 'holi.days.pit.world', len = '10', aspects = '9:16,16:9,1:1'] = process.argv.slice(2);
const length = Number(len);
const t0 = Date.now();
const lap = (m) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
const site = await analyzeSite(domain);
lap(`site ${JSON.stringify(publicSite(site)).slice(0, 300)}`);
const cast = SEED_CAST.slice(0, 2).map((c) => normalizeCharacter(c));
const script = await writeScript({ ai: process.env.NO_AI ? null : makeAi(), site, cast, length });
lap(`script ${JSON.stringify(script)}`);
const workDir = `.data/smoke/${site.domain}-${length}`;
mkdirSync(workDir, { recursive: true });
const r = await renderClip({ script, cast, site, length, aspects: aspects.split(','), workDir, onProgress: (p) => p.stage === 'voice' && lap(`voice ${p.done}/${p.total}`) });
lap(`done ${JSON.stringify(r, null, 1)}`);
writeFileSync(`${workDir}/result.json`, JSON.stringify(r, null, 2));
