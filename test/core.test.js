import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Resvg } from '@resvg/resvg-js';
import { avatarSvg, cleanLook, frameSvg, randomLook, SIZES, wrap } from '../src/art.js';
import { extract, normalizeDomain, privateAddress } from '../src/analyze.js';
import { SEED_CAST, generateCharacter, normalizeCharacter, openAgent, openPersona, openProfile, rulesCharacter } from '../src/cast.js';
import { FONT_OPTIONS } from '../src/fonts.js';
import { BUDGET, cleanScript, rulesScript } from '../src/script.js';
import { envelope, frameAt, mouthFor, planTimeline, shotPlan, FPS } from '../src/render.js';

const cast = SEED_CAST.slice(0, 2).map((c) => normalizeCharacter(c));
const site = { domain: 'example.com', ok: true, title: 'Example', description: 'Invoices that chase themselves, for freelancers.', headings: ['Pricing', 'Get paid faster'], prices: ['$9/mo'], color: '#2f7cf6' };

test('every shot renders in every shape', () => {
  for (const aspect of Object.keys(SIZES)) {
    for (const shot of ['wide', 'close', 'site', 'title', 'end']) {
      const svg = frameSvg({ aspect, shot, cast, speaker: 1, caption: 'Dude. <script> & "quotes"', site, score: 8.5, verdict: 'Pays you back', progress: 0.4, states: [{ mouth: 2, gesture: 1, emotion: 'shock' }, { blink: true, emotion: 'smug' }] });
      const img = new Resvg(svg, FONT_OPTIONS).render();
      assert.equal(img.width, SIZES[aspect].w, `${aspect} ${shot}`);
    }
  }
});

test('random looks are valid and deterministic; bad looks are clamped', () => {
  assert.deepEqual(randomLook('a'), randomLook('a'));
  for (let i = 0; i < 30; i++) new Resvg(avatarSvg(randomLook(`s${i}`)), FONT_OPTIONS).render();
  const c = cleanLook({ head: '<evil>', skin: 'red', height: 99, shirt: '#123456' }, 'x');
  assert.notEqual(c.head, '<evil>');
  assert.match(c.skin, /^#[0-9a-f]{6}$/i);
  assert.equal(c.height, 1.25);
  assert.equal(c.shirt, '#123456');
});

test('wrap keeps words whole', () => {
  assert.deepEqual(wrap('one two three four', 9), ['one two', 'three', 'four']);
});

test('domains: public names only', () => {
  assert.equal(normalizeDomain('https://www.Example.com/x?y').domain, 'example.com');
  assert.equal(normalizeDomain('example.com').url, 'https://example.com/');
  for (const bad of ['', 'localhost', '127.0.0.1', 'http://10.0.0.1', 'foo.internal', 'nodots', 'ftp://example.com']) {
    assert.throws(() => normalizeDomain(bad), bad);
  }
  for (const ip of ['10.1.2.3', '127.0.0.1', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.115.66.111', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.ok(privateAddress(ip), ip);
  for (const ip of ['1.1.1.1', '152.53.47.37', '2606:4700::1111']) assert.ok(!privateAddress(ip), ip);
});

test('extract pulls title, pitch, headings, prices and colour', () => {
  const html = `<html><head><title>Acme &amp; Co</title><meta name="description" content="We make anvils."><meta name="theme-color" content="#ff0000"><meta property="og:image" content="/og.png"></head>
  <body><script>var x="<h1>no</h1>"</script><h1>Anvils, delivered</h1><h2>Pricing</h2><p>From $19.99/mo</p><button>Buy now</button></body></html>`;
  const s = extract(html, 'https://acme.test/');
  assert.equal(s.title, 'Acme & Co');
  assert.equal(s.description, 'We make anvils.');
  assert.deepEqual(s.headings, ['Anvils, delivered', 'Pricing']);
  assert.deepEqual(s.prices, ['$19.99/mo']);
  assert.equal(s.color, '#ff0000');
  assert.equal(s.image_url, 'https://acme.test/og.png');
});

test('cleanScript clamps to the budget and strips stage directions', () => {
  const raw = { lines: Array.from({ length: 20 }, (_, i) => ({ who: i % 2, text: `(laughs) line ${i} about example.com *winks* 🎉 with some extra words`, emotion: 'nope' })), score: 42, verdict: '' };
  for (const len of [5, 10, 30]) {
    const s = cleanScript(raw, len, site);
    assert.ok(s.lines.length >= 1 && s.lines.length <= BUDGET[len].lines[1]);
    for (const l of s.lines) {
      assert.doesNotMatch(l.text, /laughs|winks|🎉/);
      assert.equal(l.emotion, 'neutral');
    }
    assert.equal(s.score, 10);
    assert.ok(s.verdict);
  }
});

test('rules script works with and without a reachable site', () => {
  for (const len of [5, 10, 30]) {
    const s = rulesScript(site, cast, len);
    assert.ok(s.lines.length >= 1);
    assert.ok(s.lines.some((l) => l.text.includes('example.com')));
    const down = rulesScript({ ...site, ok: false, error: '502' }, cast, len);
    assert.ok(down.lines.length >= 1);
  }
});

test('timeline fits the clip: gaps, then tempo, then dropping lines', () => {
  const easy = planTimeline([2, 2], 10);
  assert.equal(easy.count, 2);
  assert.equal(easy.tempo, 1);
  assert.ok(easy.starts[1] + easy.durations[1] <= easy.endStart);
  const tight = planTimeline([3.9, 3.9], 10);
  assert.ok(tight.tempo > 1 && tight.tempo <= 1.3);
  assert.ok(tight.starts[1] + tight.durations[1] <= tight.endStart + 0.01);
  const over = planTimeline([4, 4, 4, 4], 10);
  assert.ok(over.count < 4);
  const five = planTimeline([3], 5);
  assert.equal(five.intro, 0);
  assert.ok(five.starts[0] + five.durations[0] <= 5 - five.outro + 0.01);
});

test('mouths follow loudness, shots alternate, frames know who talks', () => {
  assert.equal(mouthFor(0.05), 0);
  assert.equal(mouthFor(0.3), 1);
  assert.equal(mouthFor(0.9), 2);
  const pcm = new Float32Array(48000);
  for (let i = 24000; i < 48000; i++) pcm[i] = Math.sin(i / 10);
  const env = envelope(pcm);
  assert.equal(env.length, FPS);
  assert.ok(env[1] < 0.01 && env[FPS - 1] > 0.9);
  assert.deepEqual(shotPlan(4, 30), ['site', 'close', 'wide', 'close']);
  const plan = planTimeline([2, 2], 10);
  const lines = [0, 1].map((i) => ({ who: i, text: `line ${i}`, emotion: 'happy', react: 'shock', start: plan.starts[i], end: plan.starts[i] + 2, env: new Float32Array(30).fill(1) }));
  const ctx = { lines, plan, cast, site, script: { score: 9, verdict: 'v' }, aspect: '9:16', length: 10 };
  assert.equal(frameAt(0, ctx).shot, 'title');
  const mid = frameAt(Math.round((plan.starts[1] + 0.5) * FPS), ctx);
  assert.equal(mid.speaker, 1);
  assert.equal(mid.states[1].mouth, 2);
  assert.equal(mid.states[0].mouth, 0);
  assert.equal(frameAt(10 * FPS - 1, ctx).shot, 'end');
});

test('agent records: OpenAgent, OpenProfile, OpenPersona', () => {
  for (const c of cast) {
    const a = openAgent(c);
    assert.equal(a.type, 'logicsrc.agent');
    assert.equal(a.did, `${c.slug}.web.critic`);
    assert.equal(a.owner_did, 'anthony.profullstack');
    assert.match(openProfile(c), new RegExp(`^# ${c.name}`));
    const p = openPersona(c);
    for (const section of ['## Voice', '## Personality', '### Opinions', '### Never', 'Disclosure']) assert.ok(p.includes(section), section);
  }
});

test('one-click critic works with no AI at all', async () => {
  const c = await generateCharacter({ ai: null, seed: 'fixed', taken: new Set([normalizeCharacter(rulesCharacter('fixed')).slug]) });
  assert.ok(c.slug.endsWith('-2'));
  assert.ok(c.personality.traits.length);
  assert.ok(c.voice.c0mpute.voice);
  new Resvg(avatarSvg(c.look), FONT_OPTIONS).render();
});
