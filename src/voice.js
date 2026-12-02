/**
 * Voices. House rule: c0mpute first (the speech gateway's Kokoro voices),
 * then ElevenLabs, then OpenAI, each only when the one before fails or times
 * out. Returns encoded audio (wav or mp3); render.js decodes and masters it.
 */
const C0MPUTE_TIMEOUT_MS = () => Number(process.env.C0MPUTE_TTS_TIMEOUT_MS || 60_000);

/**
 * Where c0mpute speech is reached: C0MPUTE_TTS_URL is a full URL (the public
 * HTTPS route, https://infernetprotocol.com/api/chat/voice/tts, which c0mpute
 * Apps containers can reach: their sandbox blocks private addresses), or
 * C0MPUTE_SPEECH_URL is a speech gateway base (`c0mpute speech serve`, /v1/tts).
 */
export function c0mputeTtsUrl(env = process.env) {
  if (env.C0MPUTE_TTS_URL) return env.C0MPUTE_TTS_URL;
  if (env.C0MPUTE_SPEECH_URL) return env.C0MPUTE_SPEECH_URL.replace(/\/$/, '') + '/v1/tts';
  return '';
}

export function voiceStatus(env = process.env) {
  return {
    c0mpute: !!(c0mputeTtsUrl(env) && env.C0MPUTE_SPEECH_TOKEN),
    elevenlabs: !!env.ELEVENLABS_API_KEY,
    openai: !!env.OPENAI_API_KEY,
    offline: env.WEB_CRITIC_OFFLINE === '1',
  };
}

async function c0mputeSay(text, v, env) {
  const url = c0mputeTtsUrl(env);
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.C0MPUTE_SPEECH_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text, engine: v.c0mpute.engine, voice: v.c0mpute.voice, locale: 'en-US', speed: v.speed || 1 }),
    signal: AbortSignal.timeout(C0MPUTE_TIMEOUT_MS()),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`c0mpute tts ${res.status}: ${buf.toString('utf8').slice(0, 120)}`);
  if (buf.length < 1000 || buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error(`c0mpute tts returned ${buf.length} bytes, not a wav`);
  return { audio: buf, provider: `c0mpute/${v.c0mpute.engine}:${v.c0mpute.voice}` };
}

async function elevenSay(text, v, env) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.elevenlabs}?output_format=mp3_44100_192`, {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL || 'eleven_multilingual_v2', voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.35 } }),
    signal: AbortSignal.timeout(45_000),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`elevenlabs ${res.status}: ${buf.toString('utf8').slice(0, 120)}`);
  return { audio: buf, provider: `elevenlabs:${v.elevenlabs}` };
}

async function openaiSay(text, v, env, style) {
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice: v.openai, input: text, instructions: style, response_format: 'wav' }),
    signal: AbortSignal.timeout(45_000),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`openai tts ${res.status}: ${buf.toString('utf8').slice(0, 120)}`);
  return { audio: buf, provider: `openai:${v.openai}` };
}

/** A WAV of beeps the length of the line: tests and offline renders only. */
export function toneWav(text, { rate = 24000 } = {}) {
  const secs = Math.max(0.6, String(text).split(/\s+/).length / 2.6);
  const n = Math.round(secs * rate);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const syl = Math.sin(Math.PI * ((t * 4.5) % 1));
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 180 * t) * syl * 9000), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** Speak one line as one character. Tries each configured provider in house order. */
export async function say(text, character, env = process.env) {
  if (env.WEB_CRITIC_OFFLINE === '1') return { audio: toneWav(text), provider: 'offline-tone' };
  const v = character.voice;
  const style = `Cartoon character. ${character.personality?.speech || ''}`.slice(0, 300);
  const order = [];
  if (c0mputeTtsUrl(env) && env.C0MPUTE_SPEECH_TOKEN) order.push(() => c0mputeSay(text, v, env));
  if (env.ELEVENLABS_API_KEY && v.elevenlabs) order.push(() => elevenSay(text, v, env));
  if (env.OPENAI_API_KEY && v.openai) order.push(() => openaiSay(text, v, env, style));
  if (!order.length) throw new Error('No voice provider is configured (C0MPUTE_TTS_URL or C0MPUTE_SPEECH_URL, with C0MPUTE_SPEECH_TOKEN, ELEVENLABS_API_KEY or OPENAI_API_KEY).');
  const errors = [];
  for (const attempt of order) {
    // c0mpute gets one retry: a warm worker can drop a single job
    for (let i = 0; i < (attempt === order[0] && c0mputeTtsUrl(env) ? 2 : 1); i++) {
      try { return await attempt(); } catch (e) { errors.push(String(e?.message || e).slice(0, 160)); }
    }
  }
  throw new Error(`every voice failed: ${errors.join(' | ')}`);
}
