/**
 * Server-rendered pages, no client framework. A little vanilla JS posts the
 * review form, polls a running episode and mounts @profullstack/player.
 */
import { footerHtml } from '@profullstack/footer';
import { ROLES } from './cast.js';
import { VERSION } from './version.js';

export const SITE = () => (process.env.SITE_URL || 'https://web.critic.pit.world').replace(/\/$/, '');
const HOST = () => new URL(SITE()).host;
export const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const offline = () => process.env.WEB_CRITIC_OFFLINE === '1';

let pitFooter = { html: '', at: 0 };
/** pit.world network footer (this is a Moshpit name). Server-side, cached 1 h, 3 s timeout, nothing on error. */
async function pitWorldFooter() {
  if (offline()) return '';
  if (Date.now() - pitFooter.at < 3600_000) return pitFooter.html;
  try {
    const r = await fetch(`https://pit.world/snippets/footer.html?site=${encodeURIComponent(HOST())}`, { signal: AbortSignal.timeout(3000) });
    if (r.ok) pitFooter = { html: await r.text(), at: Date.now() };
    else pitFooter.at = Date.now() - 3000_000;
  } catch {
    pitFooter.at = Date.now() - 3000_000;
  }
  return pitFooter.html;
}

let ringFooter = { html: '', at: 0 };
/** Site links + the Profullstack webring row (server-rendered). */
async function siteFooter() {
  if (ringFooter.html && Date.now() - ringFooter.at < 900_000) return ringFooter.html;
  const fallback = '<footer class="foot"><p>web.critic · <a href="/docs">Docs</a> · <a href="/cast">Cast</a> · <a href="/llms.txt">llms.txt</a></p></footer>';
  if (offline()) return fallback;
  try {
    const html = await footerHtml({
      site: SITE() + '/',
      name: 'web.critic',
      since: 2026,
      links: [
        { label: 'Cast', href: '/cast' },
        { label: 'Docs', href: '/docs' },
        { label: 'MCP', href: '/docs#mcp' },
        { label: 'llms.txt', href: '/llms.txt' },
        { label: 'Source', href: 'https://github.com/profullstack/web.critic' },
      ],
    });
    ringFooter = { html, at: Date.now() };
  } catch {
    ringFooter = { html: fallback, at: Date.now() - 600_000 };
  }
  return ringFooter.html;
}

const CSS = `
@font-face{font-family:"Luckiest Guy";src:url(/fonts/LuckiestGuy-Regular.ttf) format("truetype");font-display:swap}
:root{--bg:#fff3d6;--stripe:#ffe7b0;--fg:#16121a;--mute:#5d5468;--card:#ffffff;--line:#16121a;--acc:#ff5a4e;--acc2:#2f7cf6;--sun:#ffd23f;--ok:#16b37a}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#1d1726;--stripe:#231c2e;--fg:#f6efe2;--mute:#b8aecb;--card:#2b2140;--line:#0d0a12;--acc:#ff6f63;--acc2:#6aa8ff;--sun:#ffd23f;--ok:#3fd69a}}
:root[data-theme="dark"]{--bg:#1d1726;--stripe:#231c2e;--fg:#f6efe2;--mute:#b8aecb;--card:#2b2140;--line:#0d0a12;--acc:#ff6f63;--acc2:#6aa8ff;--sun:#ffd23f;--ok:#3fd69a}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;color:var(--fg);font:17px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg) repeating-linear-gradient(90deg,var(--bg) 0 56px,var(--stripe) 56px 112px)}
a{color:var(--acc2)}
.toon{font-family:"Luckiest Guy",Impact,system-ui,sans-serif;letter-spacing:.02em;font-weight:400}
header.top,main{max-width:1120px;margin:0 auto;padding:0 16px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:16px}
.brand{font-size:30px;text-decoration:none;color:var(--acc);-webkit-text-stroke:1.5px var(--line);paint-order:stroke}.brand span{color:var(--acc2)}
nav a{margin-left:14px;text-decoration:none;font-weight:700;color:var(--fg)}
h1{font-size:clamp(34px,6vw,64px);line-height:1.02;margin:28px 0 10px;color:var(--fg)}
h1 em{font-style:normal;color:var(--acc)}
h2{font-size:clamp(24px,3.4vw,34px);margin:34px 0 10px}
.lede{color:var(--mute);font-size:19px;max-width:760px}
.panel{background:var(--card);border:4px solid var(--line);border-radius:22px;box-shadow:6px 6px 0 var(--line);padding:18px;margin:18px 0}
.big{display:flex;gap:10px;flex-wrap:wrap}
.big input{flex:1 1 260px;font:700 22px/1.2 system-ui,sans-serif;padding:14px 16px;border:4px solid var(--line);border-radius:14px;background:var(--bg);color:var(--fg);min-width:0}
button,.btn{font-family:"Luckiest Guy",Impact,sans-serif;font-size:20px;letter-spacing:.03em;background:var(--sun);color:#16121a;border:4px solid var(--line);border-radius:14px;padding:10px 18px;cursor:pointer;box-shadow:4px 4px 0 var(--line);text-decoration:none;display:inline-block}
button:active,.btn:active{transform:translate(3px,3px);box-shadow:1px 1px 0 var(--line)}
button.go{background:var(--acc);color:#fff}
button:disabled{opacity:.6;cursor:progress}
.opts{display:flex;flex-wrap:wrap;gap:18px;margin-top:14px;align-items:flex-start}
.opts fieldset{border:0;padding:0;margin:0}.opts legend{font-weight:800;margin-bottom:6px}
.chip{display:inline-flex;align-items:center;gap:6px;border:3px solid var(--line);border-radius:999px;padding:4px 12px;margin:0 6px 6px 0;background:var(--bg);font-weight:700;cursor:pointer}
.chip input{accent-color:var(--acc)}
.castpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px;margin-top:8px}
.castpick label{display:block;text-align:center;border:3px solid var(--line);border-radius:16px;padding:8px;background:var(--bg);cursor:pointer;font-weight:800;font-size:14px}
.castpick input{position:absolute;opacity:0;pointer-events:none}
.castpick label:has(input:checked){background:var(--sun);color:#16121a;box-shadow:3px 3px 0 var(--line)}
.castpick img{width:100%;aspect-ratio:1;border-radius:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}
.ep{display:block;background:var(--card);border:4px solid var(--line);border-radius:18px;overflow:hidden;text-decoration:none;color:var(--fg);box-shadow:4px 4px 0 var(--line)}
.ep img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#2b2140}
.ep div{padding:8px 12px}.ep b{display:block}
.score{display:inline-block;background:var(--acc);color:#fff;border:3px solid var(--line);border-radius:10px;padding:0 8px;font-family:"Luckiest Guy",sans-serif}
.note{color:var(--mute);font-size:15px}.err{color:var(--acc);font-weight:700}
.players{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));align-items:start}
.player{background:var(--card);border:4px solid var(--line);border-radius:18px;padding:10px;box-shadow:4px 4px 0 var(--line)}
.player .stage{border-radius:10px;overflow:hidden;background:#000}
.player .stage video{width:100%;display:block}
.player .meta{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-weight:800;gap:8px;flex-wrap:wrap}
.bar{height:22px;border:3px solid var(--line);border-radius:999px;overflow:hidden;background:var(--bg)}
.bar i{display:block;height:100%;background:var(--acc);transition:width .6s}
.line{margin:6px 0}.line b{color:var(--acc2)}
.critic{display:grid;grid-template-columns:minmax(140px,260px) 1fr;gap:20px;align-items:start}
@media (max-width:640px){.critic{grid-template-columns:1fr}.critic img{max-width:220px}}
.critic img{width:100%;border-radius:22px;border:4px solid var(--line)}
dl.kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px}dl.kv dt{font-weight:800}dl.kv dd{margin:0}
pre{background:var(--card);border:3px solid var(--line);border-radius:12px;padding:14px;overflow:auto;white-space:pre-wrap;font-size:14px}
code{font-family:ui-monospace,Menlo,Consolas,monospace}
.foot{max-width:1120px;margin:40px auto 0;padding:0 16px;color:var(--mute)}
`;

export async function layout({ title, description, path = '/', image }, body, { scripts = '' } = {}) {
  const [site, pit] = await Promise.all([siteFooter(), pitWorldFooter()]);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)}</title>
<meta name="description" content="${h(description)}">
<link rel="canonical" href="${h(SITE() + path)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="web.critic">
<meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(description)}">
${image ? `<meta property="og:image" content="${h(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#ff5a4e">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt">
<style>${CSS}</style>
<script type="module" data-webmcp src="https://cdn.jsdelivr.net/npm/@profullstack/webmcp@0.2.1/src/embed.js" data-mcp="/mcp" data-pages='{"home":"/","cast":"/cast","docs":"/docs"}'></script>
</head>
<body>
<header class="top"><a class="brand toon" href="/">web<span>.critic</span></a><nav><a href="/">Review a site</a><a href="/cast">Cast</a><a href="/episodes">Episodes</a><a href="/docs">Docs</a></nav></header>
<main>${body}</main>
${site}
${pit}
<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});</script>
${scripts}
</body>
</html>`;
}

const epCard = (ep) => {
  const poster = ep.posters?.['16:9'] || ep.posters?.['1:1'] || ep.posters?.['9:16'];
  const score = Object.values(ep.scripts || {})[0]?.score;
  return `<a class="ep" href="/e/${h(ep.id)}">${poster ? `<img src="${h(poster)}" alt="" loading="lazy">` : '<img alt="">'}<div><b class="toon">${h(ep.domain)}</b>${score ? `<span class="score">${h(score)}/10</span> ` : ''}<span class="note">${h(ep.status === 'done' ? ep.cast_names?.join(' & ') : ep.stage)}</span></div></a>`;
};

export function homePage({ cast, recent, freePerDay }) {
  const picks = cast.slice(0, 12).map((c, i) => `<label><input type="checkbox" name="cast" value="${h(c.slug)}"${i < 2 ? ' checked' : ''}><img src="/cast/${h(c.slug)}.svg" alt="">${h(c.short)}</label>`).join('');
  return layout({
    title: 'web.critic: a cartoon couch reviews your website',
    description: 'Type a domain. Two cartoon critics read the site, review it on camera and hand you 5, 10 and 30 second promo videos in every shape.',
    path: '/',
    image: `${SITE()}/og.png`,
  }, `
<h1 class="toon">Type a domain.<br><em>The couch reviews it.</em></h1>
<p class="lede">Two cartoon critics read your site, argue about it on camera and hand you promo videos: 5, 10 and 30 seconds, vertical, wide and square, with voices, music and captions.</p>
<form class="panel" id="review" autocomplete="off">
  <div class="big"><input name="domain" placeholder="yourwebsite.com" aria-label="Domain to review" required inputmode="url" spellcheck="false"><button class="go" type="submit">Review it</button></div>
  <div class="opts">
    <fieldset><legend>Length</legend>${[5, 10, 30].map((n) => `<label class="chip"><input type="checkbox" name="lengths" value="${n}" checked> ${n}s</label>`).join('')}</fieldset>
    <fieldset><legend>Shape</legend>${[['9:16', 'Vertical'], ['16:9', 'Wide'], ['1:1', 'Square']].map(([v, l]) => `<label class="chip"><input type="checkbox" name="aspects" value="${v}" checked> ${l}</label>`).join('')}</fieldset>
    <fieldset><legend>Tone</legend><label class="chip"><input type="radio" name="tone" value="promo" checked> Review</label><label class="chip"><input type="radio" name="tone" value="roast"> Friendly roast</label></fieldset>
  </div>
  <fieldset style="border:0;padding:0;margin:14px 0 0"><legend style="font-weight:800">Pick two critics <a class="note" href="/cast">(or make a new one)</a></legend><div class="castpick">${picks}</div></fieldset>
  <p class="note" id="msg">${freePerDay} free reviews a day. After that, a CoinPay day pass. Everything the critics say comes from your site's own page.</p>
</form>
${recent.length ? `<h2 class="toon">Fresh off the couch</h2><div class="grid">${recent.map(epCard).join('')}</div>` : ''}
`, {
    scripts: `<script>
const f=document.getElementById('review'),msg=document.getElementById('msg');
f.addEventListener('change',e=>{if(e.target.name!=='cast')return;const on=[...f.querySelectorAll('input[name=cast]:checked')];if(on.length>2){on.find(x=>x!==e.target).checked=false}});
f.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(f);const body={domain:fd.get('domain'),cast:fd.getAll('cast'),lengths:fd.getAll('lengths').map(Number),aspects:fd.getAll('aspects'),tone:fd.get('tone')};
if(body.cast.length!==2){msg.textContent='Pick exactly two critics.';msg.className='err';return}
const b=f.querySelector('button');b.disabled=true;b.textContent='Booking the couch…';
try{const r=await fetch('/api/v1/review',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));
if(r.ok&&j.id){location.href='/e/'+j.id;return}
if(r.status===402||r.status===429){msg.innerHTML='Free reviews are used up for today. <a href="/crawl">Get a day pass</a> to keep going.';msg.className='err'}
else{msg.textContent=j.error||'That did not work. Try again.';msg.className='err'}}catch{msg.textContent='Network hiccup. Try again.';msg.className='err'}
b.disabled=false;b.textContent='Review it'});
</script>`,
  });
}

export function episodePage(ep) {
  const running = ep.status === 'queued' || ep.status === 'running';
  const byLength = {};
  for (const v of ep.videos || []) (byLength[v.length] ||= []).push(v);
  const order = ['9:16', '16:9', '1:1'];
  const players = Object.keys(byLength).sort((a, b) => a - b).map((len) => {
    const s = ep.scripts?.[len];
    return `<h2 class="toon">${h(len)} seconds ${s?.score ? `<span class="score">${h(s.score)}/10</span>` : ''}</h2>
${s?.verdict ? `<p class="lede">"${h(s.verdict)}"</p>` : ''}
<div class="players">${byLength[len].sort((a, b) => order.indexOf(a.aspect) - order.indexOf(b.aspect)).map((v) => `<div class="player"><div class="stage" data-src="${h(v.video)}" data-poster="${h(v.poster)}" data-id="${h(ep.id)}-${h(len)}-${h(v.aspect)}"><video src="${h(v.video)}" poster="${h(v.poster)}" controls playsinline preload="none"></video></div>
<div class="meta"><span>${h(v.aspect)} · ${h(v.width)}×${h(v.height)}</span><a class="btn" style="font-size:15px;padding:4px 10px" href="${h(v.video)}" download>Download</a></div></div>`).join('')}</div>
${s?.lines?.length ? `<details><summary>Script (${h(s.writer || '')})</summary>${s.lines.map((l) => `<p class="line"><b>${h(ep.cast_names?.[l.who] || '')}:</b> ${h(l.text)}</p>`).join('')}</details>` : ''}`;
  }).join('');
  const pct = Math.round((ep.percent || 0) * 100);
  return layout({
    title: `${ep.domain}, reviewed on web.critic`,
    description: `${(ep.cast_names || []).join(' and ')} review ${ep.domain} on the couch.`,
    path: `/e/${ep.id}`,
    image: ep.posters?.['16:9'],
  }, `
<h1 class="toon">${h(ep.domain)}</h1>
<p class="lede">Reviewed by ${h((ep.cast_names || []).join(' & '))}. <a href="${h(ep.site?.url || `https://${ep.domain}`)}" rel="noopener">Visit the site</a></p>
${running ? `<div class="panel" id="live"><p class="toon" style="font-size:24px;margin:0 0 8px" id="stage">${h(ep.stage || 'queued')}</p><div class="bar"><i id="pct" style="width:${pct}%"></i></div><p class="note" id="q">${ep.queue_position > 1 ? `${ep.queue_position - 1} ahead of you in the queue.` : 'Usually 2 to 6 minutes for all three lengths.'}</p></div>` : ''}
${ep.status === 'failed' ? `<p class="err">This one fell off the couch: ${h(ep.error || 'unknown error')}</p>` : ''}
${players}
${ep.status === 'done' ? `<h2 class="toon">Use it</h2><p>API: <code>GET ${h(SITE())}/api/v1/episodes/${h(ep.id)}</code> · <a href="/api/v1/episodes/${h(ep.id)}">JSON</a></p>` : ''}
`, {
    scripts: `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@profullstack/player@0.17.0/dist/player.css">
<script type="module">
${running ? `const id=${JSON.stringify(ep.id)};const tick=async()=>{try{const j=await (await fetch('/api/v1/episodes/'+id)).json();document.getElementById('stage').textContent=j.stage||j.status;document.getElementById('pct').style.width=Math.round((j.percent||0)*100)+'%';if(j.queue_position>1)document.getElementById('q').textContent=(j.queue_position-1)+' ahead of you in the queue.';if(j.status==='done'||j.status==='failed'){location.reload();return}}catch{}setTimeout(tick,3000)};setTimeout(tick,2500);` : ''}
try{const {createPlayer}=await import('https://cdn.jsdelivr.net/npm/@profullstack/player@0.17.0/+esm');
for(const el of document.querySelectorAll('.stage[data-src]')){const src=el.dataset.src;el.innerHTML='';createPlayer(el,{src,poster:el.dataset.poster,mediaId:el.dataset.id})}}catch(e){/* native <video> stays */}
</script>`,
  });
}

export function episodesPage(list) {
  return layout({ title: 'Episodes: web.critic', description: 'Every site the couch has reviewed.', path: '/episodes' },
    `<h1 class="toon">Episodes</h1><p class="lede">Every site the couch has reviewed lately.</p><div class="grid">${list.map(epCard).join('') || '<p class="note">Nothing yet. <a href="/">Be the first.</a></p>'}</div>`);
}

export function castPage(cast) {
  return layout({ title: 'The cast: web.critic', description: 'The cartoon critics of web.critic. Every one is an agent with an OpenAgent record, OpenProfile and OpenPersona.', path: '/cast' }, `
<h1 class="toon">The cast</h1>
<p class="lede">Every critic is an agent with an <a href="https://logicsrc.com/openagent">OpenAgent</a> record, an OpenProfile and an OpenPersona. Make a new one with one click: the look, voice and personality are generated, and it can review a site right away.</p>
<form class="panel" id="gen"><div class="big"><input name="hint" placeholder="Optional: a vibe, like 'retired pirate who loves dark mode'" maxlength="200"><button class="go" type="submit">Generate a critic</button></div><p class="note" id="gmsg"></p></form>
<div class="grid">${cast.map((c) => `<a class="ep" href="/cast/${h(c.slug)}"><img src="/cast/${h(c.slug)}.svg" alt="" loading="lazy" style="aspect-ratio:1;background:transparent"><div><b class="toon">${h(c.name)}</b><span class="note">${h(c.tagline)}</span></div></a>`).join('')}</div>
`, {
    scripts: `<script>
const g=document.getElementById('gen'),m=document.getElementById('gmsg');
g.addEventListener('submit',async e=>{e.preventDefault();const b=g.querySelector('button');b.disabled=true;b.textContent='Drawing…';m.textContent='Writing a personality and casting a voice. About a minute.';
try{const r=await fetch('/api/v1/cast/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({hint:new FormData(g).get('hint')})});const j=await r.json();if(r.ok&&j.slug){location.href='/cast/'+j.slug;return}m.textContent=j.error||'That did not work.';m.className='err'}catch{m.textContent='Network hiccup.';m.className='err'}
b.disabled=false;b.textContent='Generate a critic'});
</script>`,
  });
}

export function characterPage(c) {
  const p = c.personality;
  return layout({ title: `${c.name}: web.critic`, description: c.tagline, path: `/cast/${c.slug}`, image: c.urls.avatar_png }, `
<div class="critic" style="margin-top:28px"><img src="/cast/${h(c.slug)}.svg" alt="${h(c.name)}">
<div><h1 class="toon" style="margin-top:0">${h(c.name)}</h1><p class="lede">${h(c.tagline)}</p>
<dl class="kv"><dt>Role</dt><dd>${h(ROLES[c.role])}</dd><dt>Traits</dt><dd>${h(p.traits.join(', '))}</dd><dt>Humor</dt><dd>${h(p.humor)}</dd><dt>Speech</dt><dd>${h(p.speech)}</dd><dt>Says</dt><dd>${h(p.catchphrases.map((x) => `"${x}"`).join(' · '))}</dd><dt>Voice</dt><dd>c0mpute ${h(c.voice.c0mpute.engine)} ${h(c.voice.c0mpute.voice)} at ${h(c.voice.speed)}x</dd></dl>
<p><a class="btn" href="/?cast=${h(c.slug)}">Put ${h(c.short)} on the couch</a></p>
<p class="note">Agent records: <a href="/cast/${h(c.slug)}.json">OpenAgent</a> · <a href="/cast/${h(c.slug)}.md">OpenProfile</a> · <a href="/cast/${h(c.slug)}/openpersona.md">OpenPersona</a> · <a href="/cast/${h(c.slug)}.png">Avatar PNG</a> · DID <code>${h(c.slug)}.web.critic</code></p>
</div></div>`);
}

export function docsPage({ freePerDay, priceCents }) {
  const S = SITE();
  return layout({ title: 'Docs: web.critic', description: 'API, CLI and MCP for web.critic cartoon website reviews.', path: '/docs' }, `
<h1 class="toon">Docs</h1>
<p class="lede">Everything the page does is an API call, a CLI command and an MCP tool. ${freePerDay} free reviews a day per caller, then a $${(priceCents / 100).toFixed(2)} CoinPay day pass (x402) or a Profullstack Power Key.</p>
<h2 class="toon">API</h2>
<pre>POST ${S}/api/v1/review
{"domain":"example.com","cast":["gil","nubbs"],"lengths":[5,10,30],"aspects":["9:16","16:9","1:1"],"tone":"promo"}
-> 202 {"id":"…","url":"${S}/e/…","status":"queued"}

GET  ${S}/api/v1/episodes/&lt;id&gt;        status, stage, percent, scripts, videos (mp4 + poster + captions)
GET  ${S}/api/v1/episodes               recent public episodes
GET  ${S}/api/v1/cast                   every critic
POST ${S}/api/v1/cast/generate          {"hint":"optional vibe"} -> a new critic
GET  ${S}/cast/&lt;slug&gt;.json             OpenAgent
GET  ${S}/cast/&lt;slug&gt;.md               OpenProfile
GET  ${S}/cast/&lt;slug&gt;/openpersona.md   OpenPersona
GET  ${S}/cast/&lt;slug&gt;.svg | .png       avatar</pre>
<h2 class="toon">CLI</h2>
<pre>npx @profullstack/web-critic review example.com --lengths 5,10,30 --aspects 9:16 --cast gil,nubbs --out ./promos
npx @profullstack/web-critic cast
npx @profullstack/web-critic cast new "a grumpy lighthouse keeper"
npx @profullstack/web-critic mcp          # stdio MCP bridge to this server</pre>
<h2 class="toon" id="mcp">MCP</h2>
<p>Streamable HTTP at <code>${S}/mcp</code>. Tools: <code>review_site</code>, <code>episode_status</code>, <code>list_cast</code>, <code>generate_critic</code>, <code>list_episodes</code>.</p>
<pre>{"mcpServers":{"web-critic":{"url":"${S}/mcp"}}}</pre>
<h2 class="toon">How it is made</h2>
<p>The site is fetched (public addresses only) and screenshotted through TronBrowser. A script is written on c0mpute (Claude as the fallback) from the page's own words, voiced on c0mpute's speech network, mixed over the show's own synthesized music, loudness-normalised to -14 LUFS, and drawn frame by frame from the critics' parametric looks. Version ${h(VERSION)}.</p>
`);
}

export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#ff5a4e"/><circle cx="32" cy="30" r="17" fill="#ffd23f" stroke="#16121a" stroke-width="4"/><circle cx="26" cy="27" r="4" fill="#16121a"/><circle cx="38" cy="27" r="4" fill="#16121a"/><path d="M24 36 Q32 43 40 36" fill="none" stroke="#16121a" stroke-width="4" stroke-linecap="round"/><rect x="12" y="50" width="40" height="6" rx="3" fill="#16121a"/></svg>`;

export const MANIFEST = () => JSON.stringify({
  name: 'web.critic',
  short_name: 'web.critic',
  description: 'A cartoon couch reviews your website and hands you promo videos.',
  start_url: '/',
  display: 'standalone',
  background_color: '#fff3d6',
  theme_color: '#ff5a4e',
  icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
});

export const SW = `self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/media/')||u.pathname==='/mcp')return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))});`;
