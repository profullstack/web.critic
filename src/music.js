/**
 * The show's music, synthesised in code so it is ours, costs nothing and is
 * the same on every box: a bouncy bass-and-chords bed, a title sting and an
 * end-card sting. Float32 mono at RATE.
 */
export const RATE = 48000;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const env = (t, a, d) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d));

// I - vi - IV - V in C, bass roots and triads
const PROG = [[48, [60, 64, 67]], [45, [57, 60, 64]], [41, [53, 57, 60]], [43, [55, 59, 62]]];
const BPM = 112;

function square(phase) { return phase % 1 < 0.5 ? 1 : -1; }
function tri(phase) { const p = phase % 1; return 4 * Math.abs(p - 0.5) - 1; }

/** A noise source with a fixed seed so every render is identical. */
function noise(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}

/** Background bed of `secs` seconds. */
export function bed(secs) {
  const n = Math.ceil(secs * RATE);
  const out = new Float32Array(n);
  const beat = 60 / BPM;
  const bar = beat * 4;
  const rnd = noise(11);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const barIdx = Math.floor(t / bar) % PROG.length;
    const [root, chord] = PROG[barIdx];
    const tb = t % beat;
    const t8 = t % (beat / 2);
    const beatIdx = Math.floor(t / beat) % 4;
    // kick on 1 and 3, a pitch-dropping sine
    const kick = (beatIdx % 2 === 0) ? Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-tb * 30)) * tb) * env(tb, 0.002, 0.11) : 0;
    // snare-ish clap on 2 and 4
    const clap = (beatIdx % 2 === 1) ? rnd() * env(tb, 0.001, 0.06) * 0.5 : 0;
    // closed hat on every eighth
    const hat = rnd() * env(t8, 0.001, 0.015) * 0.18;
    // walking bass: root on the beat, octave on the off-beat
    const bassNote = root + (Math.floor(t / (beat / 2)) % 2 ? 12 : 0);
    const bass = tri(midi(bassNote - 12) * t) * env(t8, 0.004, 0.18) * 0.55;
    // chord stabs on the off-beats
    const off = Math.floor(t / (beat / 2)) % 2 === 1;
    let stab = 0;
    if (off) for (const note of chord) stab += square(midi(note) * t) * 0.07;
    stab *= env(t8, 0.003, 0.07);
    out[i] = kick * 0.8 + clap * 0.6 + hat + bass + stab;
  }
  // gentle fade in/out
  const f = Math.min(n, RATE * 0.3);
  for (let i = 0; i < f; i++) { out[i] *= i / f; out[n - 1 - i] *= i / f; }
  return out;
}

/** A rising "ta-da" arpeggio, added at `at` seconds into `buf`. */
export function sting(buf, at, { up = true, gain = 0.5 } = {}) {
  const notes = up ? [72, 76, 79, 84] : [84, 79, 76, 72, 84];
  const step = 0.075;
  notes.forEach((note, k) => {
    const start = Math.round((at + k * step) * RATE);
    const len = Math.round(0.5 * RATE);
    for (let j = 0; j < len && start + j < buf.length; j++) {
      if (start + j < 0) continue;
      const t = j / RATE;
      buf[start + j] += (square(midi(note) * t) * 0.35 + Math.sin(2 * Math.PI * midi(note) * t) * 0.65) * env(t, 0.004, 0.16) * gain;
    }
  });
  return buf;
}

/** A cartoon "whoosh" for cuts into the end card. */
export function whoosh(buf, at, { gain = 0.25 } = {}) {
  const rnd = noise(3);
  const start = Math.round(at * RATE), len = Math.round(0.35 * RATE);
  let lp = 0;
  for (let j = 0; j < len && start + j < buf.length; j++) {
    if (start + j < 0) continue;
    const t = j / len;
    const a = 0.02 + 0.3 * t;
    lp += a * (rnd() - lp);
    buf[start + j] += lp * Math.sin(Math.PI * t) * gain * 2;
  }
  return buf;
}
