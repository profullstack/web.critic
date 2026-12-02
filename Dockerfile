# web.critic on c0mpute Apps. State (episodes, generated critics) is one SQLite
# file in /data and the rendered media sit beside it in /data/media; c0mpute
# snapshots /data and restores it on redeploy or failover. Unfinished renders
# resume on boot. No HEALTHCHECK: the c0mpute worker probes /health itself,
# and a Docker HEALTHCHECK fights its snapshot pause.
FROM node:24-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --prod --frozen-lockfile && pnpm store prune
COPY --chown=node:node src ./src
COPY --chown=node:node bin ./bin
COPY --chown=node:node assets ./assets
RUN chmod -R a+rX /app && install -d -o node -g node -m 750 /data /data/media
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 DB_PATH=/data/web-critic.db MEDIA_DIR=/data/media NODE_NO_WARNINGS=1
USER node
EXPOSE 8080
CMD ["node", "src/server.js"]
