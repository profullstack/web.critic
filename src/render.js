/**
 * Script -> finished promo videos.
 *
 *  1. voice every line (voice.js), cached by line+voice
 *  2. master each line with ffmpeg (48 kHz, high-pass, de-ess-ish EQ, compressor)
 *  3. fit the timeline to exactly 5/10/30 s (gaps, then up to 1.3x tempo, then drop lines)
 *  4. mix dialogue over the music bed with ducking, loudness-normalise to -14 LUFS
 *  5. draw every frame (art.js -> resvg), mouths driven by each line's loudness
 *  6. encode H.264 + AAC 192k per aspect, plus a poster JPEG and WebVTT captions
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { frameSvg, SIZES } from './art.js';
import { FONT_OPTIONS } from './fonts.js';
import { RATE, bed, sting, whoosh } from './music.js';
import { say } from './voice.js';

export const FPS = 15;
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

function run(cmd, args, { input, collect = true } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => collect && out.push(d));
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${cmd} exited ${code}: ${err.slice(-600)}`))));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}

/** Decode + master one line to Float32 mono 48 kHz. tempo > 1 speeds it up without changing pitch. */
async function masterLine(file, tempo = 1) {
  const chain = [
    'highpass=f=90',
    'lowpass=f=15000',
    'equalizer=f=3000:t=q:w=1.2:g=2.5', // presence
    'equalizer=f=250:t=q:w=1:g=-2', // mud
    'acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=4dB',
    tempo > 1.001 ? `atempo=${tempo.toFixed(3)}` : null,
    'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03',
    'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse',
  ].filter(Boolean).join(',');
  const raw = await run(FFMPEG, ['-v', 'error', '-i', file, '-af', chain, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4));
}

/** RMS per video frame, normalised to the line's own peak (0..1). */
export function envelope(pcm, fps = FPS) {
  const win = Math.round(RATE / fps);
  const frames = Math.ceil(pcm.length / win);
  const out = new Float32Array(frames);
  let peak = 1e-6;
  for (let f = 0; f < frames; f++) {
    let s = 0;
    const a = f * win, b = Math.min(pcm.length, a + win);
    for (let i = a; i < b; i++) s += pcm[i] * pcm[i];
    out[f] = Math.sqrt(s / Math.max(1, b - a));
    peak = Math.max(peak, out[f]);
  }
  for (let f = 0; f < frames; f++) out[f] /= peak;
  return out;
}

export const mouthFor = (level) => (level > 0.5 ? 2 : level > 0.16 ? 1 : 0);

/** Card lengths per clip: [title, end]. 5 s clips skip the title. */
export const CARDS = { 5: [0, 1.3], 10: [0.8, 1.8], 30: [1.3, 2.6] };

/**
 * Place lines on the clock. Pure: takes durations, returns starts and the
 * tempo used, or drops lines from the end when even 1.3x will not fit.
 */
export function planTimeline(durations, length) {
  const [intro, outro] = CARDS[length] || CARDS[10];
  const avail = length - intro - outro - 0.15;
  const gapMin = length >= 30 ? 0.22 : 0.12;
  let n = durations.length;
  let tempo = 1;
  for (; n >= 1; n--) {
    const speech = durations.slice(0, n).reduce((a, b) => a + b, 0);
    const need = speech + gapMin * (n - 1);
    if (need <= avail) { tempo = 1; break; }
    const t = speech / (avail - gapMin * (n - 1));
    if (t <= 1.3 || n === 1) { tempo = Math.min(1.3, t); break; }
  }
  n = Math.max(1, n);
  const durs = durations.slice(0, n).map((d) => d / tempo);
  const speech = durs.reduce((a, b) => a + b, 0);
  const spare = Math.max(0, avail - speech - gapMin * (n - 1));
  const gap = n > 1 ? gapMin + Math.min(0.5, spare / (n - 1) / 2) : 0;
  const starts = [];
  let t = intro + 0.1;
  for (const d of durs) { starts.push(t); t += d + gap; }
  return { intro, outro, tempo, count: n, starts, durations: durs, gap, endStart: length - outro };
}

/** Which shot each line gets. */
export function shotPlan(count, length) {
  if (length === 5) return Array.from({ length: count }, (_, i) => (i === 0 ? 'wide' : 'close'));
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return 'site';
    if (i === count - 1) return 'close';
    return i % 2 ? 'close' : 'wide';
  });
}

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

function wavFloat(pcm) {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const vttTime = (s) => {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
};

/** Voice + master + time every line once; reused by every aspect. */
export async function prepareAudio({ script, cast, length, workDir, onProgress = () => {} }) {
  mkdirSync(join(workDir, 'lines'), { recursive: true });
  const files = [];
  const voices = [];
  // voice lines two at a time (the gateway serves several warm workers)
  let next = 0;
  const worker = async () => {
    while (next < script.lines.length) {
      const i = next++;
      const line = script.lines[i];
      const who = cast[line.who];
      const key = hash(`${who.slug}|${JSON.stringify(who.voice)}|${line.text}`);
      const file = join(workDir, 'lines', `${key}.audio`);
      const meta = join(workDir, 'lines', `${key}.json`);
      if (!existsSync(file)) {
        const r = await say(line.text, who);
        writeFileSync(file, r.audio);
        writeFileSync(meta, JSON.stringify({ provider: r.provider }));
      }
      files[i] = file;
      voices[i] = JSON.parse(readFileSync(meta, 'utf8')).provider;
      onProgress({ stage: 'voice', done: files.filter(Boolean).length, total: script.lines.length });
    }
  };
  await Promise.all([worker(), worker()]);

  let pcm = await Promise.all(files.map((f) => masterLine(f)));
  let plan = planTimeline(pcm.map((p) => p.length / RATE), length);
  if (plan.tempo > 1.001) {
    pcm = await Promise.all(files.slice(0, plan.count).map((f) => masterLine(f, plan.tempo)));
    plan = { ...planTimeline(pcm.map((p) => p.length / RATE), length), tempo: plan.tempo };
  }
  pcm = pcm.slice(0, plan.count);
  const lines = script.lines.slice(0, plan.count).map((l, i) => ({ ...l, start: plan.starts[i], end: plan.starts[i] + pcm[i].length / RATE, env: envelope(pcm[i]), voice: voices[i] }));

  // mix
  const total = Math.round(length * RATE);
  const dia = new Float32Array(total);
  lines.forEach((l, i) => {
    const at = Math.round(l.start * RATE);
    for (let j = 0; j < pcm[i].length && at + j < total; j++) dia[at + j] += pcm[i][j];
  });
  const music = bed(length);
  if (plan.intro > 0) sting(music, 0.02, { gain: 0.55 });
  whoosh(music, plan.endStart - 0.2);
  sting(music, plan.endStart + 0.05, { up: false, gain: 0.5 });
  // ducking: music drops ~11 dB under speech, with a 120 ms release
  const mix = new Float32Array(total);
  let level = 0;
  const att = 1 - Math.exp(-1 / (0.01 * RATE)), rel = 1 - Math.exp(-1 / (0.12 * RATE));
  for (let i = 0; i < total; i++) {
    const a = Math.abs(dia[i]);
    level += (a > level ? att : rel) * (a - level);
    const duck = 1 - 0.72 * Math.min(1, level / 0.04);
    mix[i] = dia[i] + (music[i] || 0) * 0.2 * duck;
  }
  const premaster = join(workDir, 'premaster.wav');
  writeFileSync(premaster, wavFloat(mix));
  const master = join(workDir, 'master.m4a');
  await run(FFMPEG, ['-v', 'error', '-y', '-i', premaster,
    '-af', `loudnorm=I=-14:TP=-1.2:LRA=9,aresample=48000,atrim=0:${length}`,
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', master], { collect: false });

  const vtt = 'WEBVTT\n\n' + lines.map((l, i) => `${i + 1}\n${vttTime(l.start)} --> ${vttTime(l.end + 0.15)}\n<v ${cast[l.who].name}>${l.text}\n`).join('\n');
  writeFileSync(join(workDir, 'captions.vtt'), vtt);
  return { plan, lines, master, vtt };
}

/** The scene description for frame `fi`. Pure, so it is tested. */
export function frameAt(fi, { lines, plan, cast, site, script, aspect, length }) {
  const t = fi / FPS;
  const base = { aspect, cast, site, score: script.score, verdict: script.verdict, t };
  if (t < plan.intro) return { ...base, shot: 'title', progress: t / Math.max(0.01, plan.intro) };
  if (t >= plan.endStart) return { ...base, shot: 'end', progress: (t - plan.endStart) / Math.max(0.01, plan.outro) };
  const shots = shotPlan(lines.length, length);
  // the current line is the last one that has started (holds through the gap after it)
  let li = 0;
  for (let i = 0; i < lines.length; i++) if (t >= lines[i].start - 0.05) li = i;
  const line = lines[li];
  const speaking = t >= line.start && t <= line.end;
  const lf = Math.floor((t - line.start) * FPS);
  const level = speaking ? (line.env[Math.max(0, Math.min(line.env.length - 1, lf))] || 0) : 0;
  const segEnd = li + 1 < lines.length ? lines[li + 1].start : plan.endStart;
  const progress = Math.min(1, Math.max(0, (t - line.start) / Math.max(0.1, segEnd - line.start)));
  const states = cast.map((_, ci) => {
    const isSpeaker = ci === line.who;
    const blink = (fi + ci * 23) % 47 < 2;
    if (isSpeaker) {
      return {
        mouth: speaking ? mouthFor(level) : 0,
        blink: blink && !speaking,
        bob: speaking ? -5 * Math.sin(t * 9) * level : 0,
        gesture: speaking ? Math.min(1, 0.25 + 0.7 * Math.abs(Math.sin(t * 2.6 + ci))) : 0.1,
        emotion: line.emotion,
      };
    }
    return { mouth: 0, blink, bob: 0, gesture: 0, emotion: progress > 0.35 ? line.react : 'neutral' };
  });
  return {
    ...base,
    shot: shots[li],
    speaker: line.who,
    states,
    caption: t <= line.end + 0.25 ? line.text : '',
    progress,
  };
}

/** Draw + encode one aspect. */
export async function encodeAspect({ prep, cast, site, script, aspect, length, outFile, posterFile, onProgress = () => {} }) {
  const { w, h } = SIZES[aspect];
  const frames = Math.round(length * FPS);
  const ff = spawn(FFMPEG, ['-v', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-i', prep.master,
    '-map', '0:v', '-map', '1:a',
    // light on memory: c0mpute app containers are small and dev2's earlyoom hunts big ffmpegs
    '-c:v', 'libx264', '-preset', process.env.X264_PRESET || 'veryfast', '-tune', 'animation', '-crf', '20',
    '-threads', process.env.X264_THREADS || '2', '-x264-params', 'rc-lookahead=10',
    '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'copy', '-t', String(length), '-movflags', '+faststart', outFile], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  let dead = false;
  ff.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
  ff.stdin.on('error', () => { dead = true; });
  const done = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => { dead = true; return code === 0 ? resolve() : reject(new Error(`ffmpeg encode exited ${code}: ${err.slice(-500)}`)); });
  });
  const ctx = { lines: prep.lines, plan: prep.plan, cast, site, script, aspect, length };
  let poster = null;
  const posterAt = Math.round((prep.lines[0]?.start ?? 1) * FPS + FPS * 0.8);
  for (let fi = 0; fi < frames && !dead; fi++) {
    const png = new Resvg(frameSvg(frameAt(fi, ctx)), { ...FONT_OPTIONS, fitTo: { mode: 'width', value: w } }).render().asPng();
    if (fi === posterAt) poster = png;
    if (!ff.stdin.write(png)) await new Promise((r) => { ff.stdin.once('drain', r); ff.once('close', r); });
    if (fi % 30 === 0) onProgress({ stage: 'frames', aspect, done: fi, total: frames });
  }
  ff.stdin.end();
  await done;
  if (posterFile && poster) await run(FFMPEG, ['-v', 'error', '-y', '-f', 'png_pipe', '-i', '-', '-q:v', '3', posterFile], { input: poster, collect: false });
  return { file: outFile, width: w, height: h, frames };
}

/** Everything for one clip length: audio once, then each aspect. */
export async function renderClip({ script, cast, site, length, aspects = ['9:16', '16:9', '1:1'], workDir, onProgress }) {
  const prep = await prepareAudio({ script, cast, length, workDir, onProgress });
  const outputs = [];
  for (const aspect of aspects) {
    const tag = `${length}s-${aspect.replace(':', 'x')}`;
    const r = await encodeAspect({
      prep, cast, site, script, aspect, length,
      outFile: join(workDir, `${tag}.mp4`), posterFile: join(workDir, `${tag}.jpg`), onProgress,
    });
    outputs.push({ aspect, length, file: r.file, poster: join(workDir, `${tag}.jpg`), width: r.width, height: r.height });
  }
  return { outputs, captions: join(workDir, 'captions.vtt'), lines: prep.lines.map(({ env, ...l }) => l), tempo: prep.plan.tempo };
}
