# web.critic

**Type a domain. A cartoon couch reviews it. You get the promo videos.**

https://web.critic.pit.world

web.critic is an original cartoon in the spirit of the 2010s indie web cartoons: thick outlines,
flat colours, mouth flaps, hard cuts between a two-shot and close-ups. A couch of critics reads any
website you give it, argues about it on camera, and hands back finished promo videos:

- **5, 10 and 30 seconds**
- **9:16, 16:9 and 1:1**
- voices, music, burned-in captions, a WebVTT file and a poster for each cut

Everything the critics say comes from the site's own page. If it is not on the page, they do not
claim it.

## The cast are agents

Every critic has a look (drawn in code from a few parameters), voices and a personality, and is
published as an agent:

| Record | URL |
| --- | --- |
| OpenAgent (`logicsrc.agent` 0.1) | `/cast/<slug>.json` |
| OpenProfile | `/cast/<slug>.md` |
| OpenPersona | `/cast/<slug>/openpersona.md` |
| Avatar | `/cast/<slug>.svg`, `/cast/<slug>.png` |

The seed cast is Gil Fairweather (the self-appointed expert), Nubbs (the hype friend) and Margo
Static (the skeptic). **Generate a critic** on `/cast` (or `POST /api/v1/cast/generate`,
`web-critic cast new`, MCP `generate_critic`) makes a new one with one click: AI writes the
personality, the look and voice come from a seed, and it can review a site straight away.

## How a review is made

1. **Read** the site: public addresses only (every redirect hop is resolved and private ranges are
   refused), title, pitch, headings, prices, colour. A real screenshot comes from TronBrowser's
   hosted MCP; the og:image, then a drawn browser window, are the fallbacks.
2. **Write** the script for each length on c0mpute (house rule: c0mpute first, OpenAI/Claude as the
   fallback). A rules writer always produces a usable script from the page's own words.
3. **Voice** each line on c0mpute's speech network (Kokoro), with ElevenLabs and OpenAI as fallbacks.
4. **Mix**: each line is high-passed, EQ'd and compressed; the show's own synthesized music bed ducks
   under the voices; the master is loudness-normalised to -14 LUFS, AAC 192k at 48 kHz.
5. **Fit** the clip exactly: widen the gaps, then speed up to 1.3x, then drop lines from the end.
6. **Draw** every frame from the critics' looks (resvg), mouths driven by each line's loudness,
   then encode H.264.

Renders are a persistent queue: a restart or failover resumes the job, and voice lines are cached.

## Use it

```sh
npx @profullstack/web-critic review example.com --lengths 5,10,30 --aspects 9:16 --out ./promos
npx @profullstack/web-critic cast
npx @profullstack/web-critic cast new "a retired lighthouse keeper who only trusts dark mode"
npx @profullstack/web-critic mcp   # stdio bridge to the hosted MCP
```

REST (`/docs` has the full list):

```
POST /api/v1/review      {"domain":"example.com","cast":["gil","nubbs"],"lengths":[5,10,30],"aspects":["9:16"],"tone":"promo"}
GET  /api/v1/episodes/<id>
GET  /api/v1/cast
POST /api/v1/cast/generate
```

MCP (streamable HTTP): `https://web.critic.pit.world/mcp` with `review_site`, `episode_status`,
`list_episodes`, `list_cast`, `generate_critic`.

Three free reviews a day per caller, then a CoinPay day pass (x402 or hosted checkout) or a
Profullstack Power Key.

## Run it

```sh
pnpm install
pnpm test                 # needs ffmpeg on PATH
node src/server.js        # http://localhost:8080
```

| Env | |
| --- | --- |
| `C0MPUTE_SPEECH_URL`, `C0MPUTE_SPEECH_TOKEN` | c0mpute speech gateway (voices) |
| `C0MPUTE_API_KEY` | c0mpute text (scripts, new critics) |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` | fallbacks |
| `COINPAY_X402_KEY`, `CRAWL_PAY_TO` | day pass sales |
| `OPERATOR_API_KEY` | unmetered Bearer for scripts and the CLI |
| `FREE_REVIEWS_PER_DAY` (3), `PASS_PRICE_CENTS` (500), `RENDER_CONCURRENCY` (1), `MEDIA_KEEP_DAYS` (21) | |
| `SCREENSHOTS=0` | skip TronBrowser screenshots |

Deployed on c0mpute Apps (`deploy/deploy.sh`), Moshpit name `web.critic`.

## Licence

MIT. Fonts: Luckiest Guy (Apache-2.0), Nunito (OFL-1.1).
