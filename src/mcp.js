/**
 * MCP server (streamable HTTP, stateless). Every tool a person has on the page.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { castList, episodeById, newCritic, recentEpisodes, requestReview } from './service.js';
import { openAgent } from './cast.js';
import { VERSION } from './version.js';

const text = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });
const fail = (msg) => ({ isError: true, content: [{ type: 'text', text: msg }] });
const safe = (fn) => async (args) => { try { return text(await fn(args)); } catch (e) { return fail(String(e?.message || e)); } };

export const TOOL_NAMES = ['review_site', 'episode_status', 'list_episodes', 'list_cast', 'generate_critic'];

export function buildMcpServer({ requester } = {}) {
  const server = new McpServer(
    { name: 'web.critic', version: VERSION },
    {
      instructions: 'web.critic turns a domain into cartoon review promo videos. review_site queues one (5/10/30 s, 9:16/16:9/1:1) and returns an id; poll episode_status until status is done (usually 2-6 minutes), then use the video URLs. list_cast shows the critics; generate_critic makes a new one.',
    },
  );
  server.registerTool('review_site', {
    description: 'Queue a cartoon review of a domain. Returns the episode id and page URL; videos appear in episode_status when done.',
    inputSchema: {
      domain: z.string().describe('e.g. example.com'),
      cast: z.array(z.string()).length(2).optional().describe('two critic slugs from list_cast; default gil + nubbs'),
      lengths: z.array(z.union([z.literal(5), z.literal(10), z.literal(30)])).optional(),
      aspects: z.array(z.enum(['9:16', '16:9', '1:1'])).optional(),
      tone: z.enum(['promo', 'roast']).optional(),
    },
  }, safe((args) => {
    const { episode, reused } = requestReview(args, { requester });
    return { ...episodeById(episode.id), reused };
  }));
  server.registerTool('episode_status', {
    description: 'Status, stage, scripts and video URLs of an episode.',
    inputSchema: { id: z.string() },
    annotations: { readOnlyHint: true },
  }, safe(({ id }) => episodeById(id) || { error: 'no such episode' }));
  server.registerTool('list_episodes', {
    description: 'Recent finished public episodes.',
    inputSchema: { limit: z.number().int().min(1).max(100).optional() },
    annotations: { readOnlyHint: true },
  }, safe(({ limit }) => recentEpisodes(limit || 20)));
  server.registerTool('list_cast', {
    description: 'Every critic with role, tagline and agent record URLs.',
    inputSchema: {},
    annotations: { readOnlyHint: true },
  }, safe(() => castList().map((c) => ({ slug: c.slug, name: c.name, role: c.role, tagline: c.tagline, openagent: openAgent(c), urls: c.urls }))));
  server.registerTool('generate_critic', {
    description: 'Generate and publish a brand-new critic (look, voice, personality, OpenAgent/OpenProfile/OpenPersona). Optional hint steers the personality.',
    inputSchema: { hint: z.string().max(200).optional() },
  }, safe(async ({ hint }) => {
    const c = await newCritic({ hint });
    return { slug: c.slug, name: c.name, tagline: c.tagline };
  }));
  return server;
}

export async function handleMcp(request, opts) {
  const server = buildMcpServer(opts);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
