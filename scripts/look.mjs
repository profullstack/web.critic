// Dev helper: render sample frames + avatars to .data/look to eyeball the art.
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameSvg, avatarSvg, randomLook } from '../src/art.js';
import { FONT_OPTIONS } from '../src/fonts.js';
import { SEED_CAST } from '../src/cast.js';

mkdirSync('.data/look', { recursive: true });
const cast = SEED_CAST.slice(0, 2);
const site = { domain: 'holi.days', title: 'holi.days', description: 'Advent calendars for every holiday', color: '#16b37a' };
const shots = [
  ['wide', '16:9', 0, 'Okay so this website lets you open a door every day.'],
  ['close', '16:9', 1, 'Every holiday? Even the weird ones?'],
  ['site', '9:16', 0, 'Look at this. Forty calendars.'],
  ['close', '9:16', 0, 'I would click it again.'],
  ['wide', '1:1', 1, 'Ten out of ten.'],
  ['end', '16:9', 0, ''],
  ['title', '9:16', 0, ''],
];
const t0 = Date.now();
shots.forEach(([shot, aspect, speaker, caption], i) => {
  const svg = frameSvg({
    shot, aspect, cast, speaker, caption, site, score: 8.5, verdict: 'A calendar for every excuse to party', progress: 0.5,
    states: [{ mouth: speaker === 0 ? 2 : 0, gesture: speaker === 0 ? 0.8 : 0, emotion: 'happy' }, { mouth: speaker === 1 ? 1 : 0, emotion: 'skeptic', blink: speaker === 0 }],
  });
  writeFileSync(`.data/look/${i}-${shot}-${aspect.replace(':', 'x')}.png`, new Resvg(svg, FONT_OPTIONS).render().asPng());
});
console.log('ms/frame', (Date.now() - t0) / shots.length);
for (let i = 0; i < 8; i++) writeFileSync(`.data/look/av${i}.png`, new Resvg(avatarSvg(randomLook('seed' + i), { size: 256 }), FONT_OPTIONS).render().asPng());
