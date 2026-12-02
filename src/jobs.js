/**
 * The render queue. In-process, backed by the episodes table, so a deploy or
 * a failover resumes where it stopped instead of losing the job (the lesson
 * from c0mpute /promo, whose jobs died with every restart). Voice lines are
 * cached on disk by text+voice, so a resumed job does not pay for them twice.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeSite, publicSite } from './analyze.js';
import { makeAi } from './ai.js';
import { renderClip } from './render.js';
import { writeScript } from './script.js';
import { getCharacter, getEpisode, oldEpisodes, unfinishedEpisodes, updateEpisode } from './store.js';

export const MEDIA_DIR = () => process.env.MEDIA_DIR || '.data/media';
const CONCURRENCY = () => Math.max(1, Number(process.env.RENDER_CONCURRENCY || 1));

const waiting = [];
const running = new Set();

export function enqueue(id) {
  if (!waiting.includes(id) && !running.has(id)) waiting.push(id);
  pump();
}

function pump() {
  while (running.size < CONCURRENCY() && waiting.length) {
    const id = waiting.shift();
    running.add(id);
    process_(id)
      .catch((e) => {
        console.error(`episode ${id} failed`, e?.stack || e);
        updateEpisode(id, { status: 'failed', stage: 'failed', error: String(e?.message || e).slice(0, 400) });
      })
      .finally(() => { running.delete(id); pump(); });
  }
}

export const episodeDir = (id) => join(MEDIA_DIR(), id);

/** Analyse once and keep it (with the picture) beside the media, so a resume does not refetch. */
async function siteFor(ep, dir) {
  const file = join(dir, 'site.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const site = await analyzeSite(ep.domain);
  writeFileSync(file, JSON.stringify(site));
  return site;
}

async function process_(id) {
  let ep = getEpisode(id);
  if (!ep || ep.status === 'done' || ep.status === 'failed') return;
  const dir = episodeDir(id);
  mkdirSync(dir, { recursive: true });
  const cast = ep.cast.map((slug) => getCharacter(slug)).filter(Boolean);
  if (cast.length < 2) throw new Error('This episode needs two cast members.');

  updateEpisode(id, { status: 'running', stage: 'reading the site', progress: { step: 'site' } });
  const site = await siteFor(ep, dir);
  ep = updateEpisode(id, { site: publicSite(site) });

  const scripts = { ...ep.scripts };
  const outputs = [...ep.outputs];
  for (const length of ep.lengths) {
    if (outputs.some((o) => o.length === length) && ep.aspects.every((a) => outputs.some((o) => o.length === length && o.aspect === a))) continue;
    if (!scripts[length]) {
      updateEpisode(id, { stage: `writing the ${length}s script`, progress: { step: 'script', length } });
      scripts[length] = await writeScript({ ai: () => makeAi(), site, cast, length, tone: ep.tone });
      updateEpisode(id, { scripts });
    }
    const workDir = join(dir, `${length}s`);
    const r = await renderClip({
      script: scripts[length], cast, site, length, aspects: ep.aspects, workDir,
      onProgress: (p) => updateEpisode(id, {
        stage: p.stage === 'voice' ? `voicing the ${length}s cut (${p.done}/${p.total})` : `drawing the ${length}s ${p.aspect} cut`,
        progress: { step: p.stage, length, ...p },
      }),
    });
    // what is said, and by which voice, is part of the record
    scripts[length] = { ...scripts[length], lines: r.lines.map((l) => ({ who: l.who, text: l.text, emotion: l.emotion, react: l.react, start: +l.start.toFixed(2), end: +l.end.toFixed(2), voice: l.voice })), tempo: r.tempo };
    for (const o of r.outputs) {
      outputs.push({ length, aspect: o.aspect, width: o.width, height: o.height, file: o.file.replace(`${dir}/`, ''), poster: o.poster.replace(`${dir}/`, ''), captions: r.captions.replace(`${dir}/`, '') });
    }
    updateEpisode(id, { scripts, outputs });
    // keep the finished files only: voice cache and premaster are working files
    rmSync(join(workDir, 'premaster.wav'), { force: true });
  }
  updateEpisode(id, { status: 'done', stage: 'done', progress: { step: 'done' }, error: null });
}

/** Boot: pick up anything a restart interrupted. */
export function resumeAll() {
  for (const ep of unfinishedEpisodes()) enqueue(ep.id);
}

/** Retention: media older than MEDIA_KEEP_DAYS (default 21) is deleted; the record and script stay. */
export function prune() {
  const days = Number(process.env.MEDIA_KEEP_DAYS || 21);
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString();
  for (const id of oldEpisodes(cutoff)) {
    if (existsSync(episodeDir(id))) {
      rmSync(episodeDir(id), { recursive: true, force: true });
      const ep = getEpisode(id);
      if (ep?.outputs?.length) updateEpisode(id, { outputs: [], stage: 'expired' });
    }
  }
}

export const queueState = () => ({ running: [...running], waiting: [...waiting], concurrency: CONCURRENCY() });
