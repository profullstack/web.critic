#!/bin/sh
# Deploy web.critic to c0mpute Apps. Run on vienna (ssh devchovy), not dev2:
# dev2 is under its docker disk floor. Source is rsynced to ~/scratch/web.critic.
#
#   sh deploy/deploy.sh
#
# State and media live in /data (SQLite + /data/media), snapshotted every 60 s
# and restored on redeploy or failover; unfinished renders resume on boot.
# Secrets are set by app NAME (secrets set under the app id are never sealed),
# from the logicsrc vault profullstack/web-critic--prod:
#   c0mpute apps secrets set web-critic C0MPUTE_API_KEY=... ANTHROPIC_API_KEY=... \
#     C0MPUTE_SPEECH_URL=... C0MPUTE_SPEECH_TOKEN=... OPERATOR_API_KEY=... \
#     COINPAY_X402_KEY=... CRAWL_PAY_TO=...
# The Moshpit name web.critic points at the app id.
set -eu
cd "$(dirname "$0")/.."
exec c0mpute apps deploy . \
  --name web-critic --port 8080 --health /health \
  --memory-mb 1024 --cpus 1 --replicas 2 \
  --state /data --snapshot-secs 60 --wait-secs 1800 \
  --env SITE_URL=https://web.critic.pit.world --env NODE_ENV=production "$@"
