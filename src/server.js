import { serve } from '@hono/node-server';
import { app } from './app.js';
import { prune, resumeAll } from './jobs.js';

const port = Number(process.env.PORT || 8080);
const hostname = process.env.HOST || '0.0.0.0';

serve({ fetch: app.fetch, port, hostname }, () => {
  console.log(`web.critic listening on http://${hostname}:${port}`);
  resumeAll();
  prune();
  setInterval(prune, 6 * 3600_000).unref();
});

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
