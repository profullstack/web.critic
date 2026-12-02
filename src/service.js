/**
 * The operations every surface shares (web form, REST, MCP, CLI).
 */
import { normalizeDomain } from './analyze.js';
import { makeAi } from './ai.js';
import { generateCharacter } from './cast.js';
import { enqueue } from './jobs.js';
import { LENGTHS } from './script.js';
import { SIZES } from './art.js';
import { createEpisode, getCharacter, getEpisode, listCharacters, listEpisodes, queuePosition, saveCharacter } from './store.js';
import { SITE } from './pages.js';

export const DEFAULT_CAST = ['gil', 'nubbs'];
export const ASPECTS = Object.keys(SIZES);

export class UserError extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}

/** Validate a review request and queue it. Re-uses a matching episode from the last 6 hours. */
export function requestReview(input = {}, { requester } = {}) {
  let domain;
  try { ({ domain } = normalizeDomain(input.domain)); } catch (e) { throw new UserError(e.message); }
  const cast = Array.isArray(input.cast) && input.cast.length ? input.cast.map(String) : DEFAULT_CAST;
  if (cast.length !== 2 || cast[0] === cast[1]) throw new UserError('Pick exactly two different critics.');
  for (const slug of cast) if (!getCharacter(slug)) throw new UserError(`No critic called "${slug}". See /api/v1/cast.`);
  const lengths = [...new Set((input.lengths?.length ? input.lengths : LENGTHS).map(Number))].filter((n) => LENGTHS.includes(n)).sort((a, b) => a - b);
  if (!lengths.length) throw new UserError('Lengths are 5, 10 and/or 30 seconds.');
  const aspects = [...new Set(input.aspects?.length ? input.aspects.map(String) : ASPECTS)].filter((a) => ASPECTS.includes(a));
  if (!aspects.length) throw new UserError('Shapes are 9:16, 16:9 and/or 1:1.');
  const tone = input.tone === 'roast' ? 'roast' : 'promo';

  const since = Date.now() - 6 * 3600_000;
  const same = listEpisodes({ domain, limit: 20, publicOnly: false }).find((e) => e.status !== 'failed'
    && Date.parse(e.created_at) > since && e.tone === tone && e.cast.join() === cast.join()
    && lengths.every((l) => e.lengths.includes(l)) && aspects.every((a) => e.aspects.includes(a)));
  if (same) return { episode: same, reused: true };

  const episode = createEpisode({ domain, cast, lengths, aspects, tone, requester, isPublic: input.public !== false });
  enqueue(episode.id);
  return { episode, reused: false };
}

const mediaUrl = (id, file) => (file ? `${SITE()}/media/${id}/${file}` : null);

/** Rough completion 0..1 for the progress bar. */
function percent(ep) {
  if (ep.status === 'done') return 1;
  const units = ep.lengths.length * (1 + ep.aspects.length);
  let done = ep.outputs.length + ep.lengths.filter((l) => ep.outputs.some((o) => o.length === l)).length;
  const p = ep.progress || {};
  if (p.step === 'voice' && p.total) done += 0.9 * (p.done / p.total);
  if (p.step === 'frames' && p.total) done += 1 + p.done / p.total; // voices for this length are finished
  return Math.min(0.97, Math.max(0.03, done / units));
}

/** The public shape of an episode. */
export function episodeView(ep) {
  if (!ep) return null;
  const cast = ep.cast.map((slug) => getCharacter(slug));
  const videos = ep.outputs.map((o) => ({
    length: o.length, aspect: o.aspect, width: o.width, height: o.height,
    video: mediaUrl(ep.id, o.file), poster: mediaUrl(ep.id, o.poster), captions: mediaUrl(ep.id, o.captions),
  }));
  const posters = {};
  for (const v of videos) if (!posters[v.aspect]) posters[v.aspect] = v.poster;
  return {
    id: ep.id,
    url: `${SITE()}/e/${ep.id}`,
    domain: ep.domain,
    status: ep.status,
    stage: ep.stage,
    percent: +percent(ep).toFixed(2),
    queue_position: queuePosition(ep.id),
    tone: ep.tone,
    cast: ep.cast,
    cast_names: cast.map((c) => c?.name || '?'),
    lengths: ep.lengths,
    aspects: ep.aspects,
    site: ep.site,
    scripts: ep.scripts,
    videos,
    posters,
    error: ep.error || undefined,
    created_at: ep.created_at,
    updated_at: ep.updated_at,
  };
}

export const episodeById = (id) => episodeView(getEpisode(id));
export const recentEpisodes = (limit = 24) => listEpisodes({ limit, status: 'done' }).map(episodeView);

/** One click: a brand-new critic, saved and published. */
export async function newCritic({ hint } = {}) {
  const taken = new Set(listCharacters().map((c) => c.slug));
  const c = await generateCharacter({ ai: () => makeAi(), hint: String(hint || '').slice(0, 200), taken });
  // normalise again with the live site URL so the published record links here
  return saveCharacter({ ...c, urls: undefined });
}

export const castList = () => listCharacters();
