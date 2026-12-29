// An entrance that waits before it shows anything starts where the part stood when it was set off, not where the
// page had got to once the wait was over. Kidznbaby's long closing text (a reveal library's "slide up", delay 250 ms)
// is set off with its top near mid-window; its look changes a quarter second later, and by then the recorder had
// gone on up to half a window, so the copy kept the text unseen until its top reached the top of the screen
// (missing-on-scroll on the phone; Shopify working set, 2026-12-26).
// Made-up page: a tall block set off when a fifth of it is in the window, with a 900 ms wait.
// And tiles set off just before they reach the window's edge are recorded at the edge, never below it, where the player
// would take them for an opening of the page (Mini Mad Things, 2026-12-26).
// Usage: node test-reveal-delay-top.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');
const live = `<!doctype html><style>body{margin:0}.gap{height:1800px}
#text{height:1000px;background:#36c;opacity:0;transform:translateY(60px);transition:opacity 1s linear .9s,transform 1s linear .9s}
#text.in{opacity:1;transform:none}</style>
<div class="gap"></div><div id="text">A long text</div><div class="gap"></div>
<script>var c=document.getElementById('text');
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting&&!window.__at){window.__at=(innerHeight-(c.offsetTop-scrollY))/innerHeight;c.classList.add('in')}})},{threshold:0.2}).observe(c);</script>`;
const tiles = `<!doctype html><style>body{margin:0;height:4000px;position:relative}
.t{position:absolute;width:20px;height:300px;background:#36c;opacity:.001}.t.in{animation:up 1s both}
@keyframes up{0%{opacity:.001;transform:translateY(15px)}100%{opacity:1;transform:none}}</style>
${Array.from({ length: 16 }, (_, i) => `<div class="t" style="left:${i * 24}px;top:${1700 + i * 37}px"></div>`).join('')}
<script>var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{rootMargin:'0px 0px 16px 0px'});
document.querySelectorAll('.t').forEach(function(e){io.observe(e)});</script>`;
// A card that comes in once its photo has arrived, 0.6 s after it was asked for, beside a heading
// still fading in, which keeps the recorder at that step (Dorina's product cards, 2026-12-29).
const photo = `<!doctype html><style>body{margin:0}.gap{height:1800px}
#card{height:400px;opacity:0;transition:opacity .5s linear .3s}#card.in{opacity:1}#card img{width:300px;height:300px}
#head{height:40px;opacity:0;transition:opacity 1s linear}#head.in{opacity:1}</style>
<div class="gap"></div><div id="head">Best sellers</div><div id="card"><img alt=""></div><div class="gap"></div>
<script>var c=document.getElementById('card'),i=c.firstChild;i.onload=function(){c.classList.add('in')};
new IntersectionObserver(function(es,o){es.forEach(function(x){if(x.isIntersecting){o.disconnect();document.getElementById('head').className='in';i.src='/slow.svg'}})}).observe(c);</script>`;
// The same card set off after four frames of 250 ms each, as on a machine with too much to do (SoccerMaxx, 2026-12-29).
const busy = photo.replace(/<script>[\s\S]*<\/script>/, `<script>var c=document.getElementById('card'),n=0;
function frame(){var t=performance.now();while(performance.now()-t<250);if(++n<4)requestAnimationFrame(frame);else c.classList.add('in')}
new IntersectionObserver(function(es,o){es.forEach(function(x){if(x.isIntersecting){o.disconnect();document.getElementById('head').className='in';requestAnimationFrame(frame)}})}).observe(c);</script>`);
const srv = http.createServer((q, r) => {
  if (q.url === '/slow.svg') return void setTimeout(() => { r.writeHead(200, { 'content-type': 'image/svg+xml' }); r.end('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#36c"/></svg>'); }, 600);
  if (q.url === '/busy') { r.writeHead(200, { 'content-type': 'text/html' }); return void r.end(busy); }
  if (q.url === '/photo') { r.writeHead(200, { 'content-type': 'text/html' }); return void r.end(photo); } r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/tiles' ? tiles : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
    await scrollReveals(page);
    const r = await page.evaluate(() => { const e = document.querySelector('#text[data-pv-reveal]'); return { rec: e ? JSON.parse(e.getAttribute('data-pv-reveal')) : null, at: window.__at }; });
    await page.close(); delete process.env.PRESERVE_OFF; return r;
  };
  const on = await run();
  assert.ok(on.rec && on.at > 0.2, 'the entrance is recorded: ' + JSON.stringify(on).slice(0, 300));
  assert.ok(Math.abs(on.rec.f - on.at) < 0.08, `it starts where the page set it off (${on.at.toFixed(3)}), not later: f ${on.rec.f}`);
  const wait = on.rec.st + Math.max(...on.rec.a.map((x) => x.dl || 0));   // kept as the transition's own delay, or as the entrance's start time when read frame by frame
  assert.ok(wait >= 400 && wait <= 1500, `and keeps its wait: ${wait} ms`);
  const off = await run('revealDelayTop');
  assert.ok(off.rec && off.rec.f - off.at > on.rec.f - on.at + 0.05, `the rule off: recorded further up the window, as before: f ${off.rec && off.rec.f} against ${off.at.toFixed(3)}`);
  const edge = async (off) => {
    if (off) process.env.PRESERVE_OFF = off;
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await page.goto(base + '/tiles', { waitUntil: 'load' }); await sleep(300);
    await scrollReveals(page);
    const f = await page.evaluate(() => [...document.querySelectorAll('.t[data-pv-reveal]')].map((e) => JSON.parse(e.getAttribute('data-pv-reveal')).f));
    await page.close(); delete process.env.PRESERVE_OFF; return f;
  };
  const at = await edge(), was = await edge('revealFootZero');
  assert.ok(at.length >= 14 && at.every((f) => f === 0), 'tiles set off just below the edge start at the edge: ' + at.join());
  assert.ok(was.length >= 14 && was.some((f) => f < 0 && f > -0.05), 'the rule off: below it, as before: ' + was.join());
  const slow = async (off, path = '/photo') => {
    if (off) process.env.PRESERVE_OFF = off;
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await page.goto(base + path, { waitUntil: 'load' }); await sleep(300);
    await scrollReveals(page);
    const r = await page.evaluate(() => { const e = document.querySelector('#card[data-pv-reveal]'); return e ? JSON.parse(e.getAttribute('data-pv-reveal')) : null; });
    await page.close(); delete process.env.PRESERVE_OFF; return r && r.st + Math.max(...r.a.map((x) => x.dl || 0));
  };
  const own = await slow(), net = await slow('revealAfterPhoto');
  assert.ok(own !== null && own >= 150 && own < 500, `the card keeps its own wait, not the photo's: ${own} ms`);
  assert.ok(net >= 700, `the rule off: the photo's way here is in it: ${net} ms`);
  const calm = await slow('', '/busy'), lost = await slow('revealLostFrames', '/busy');
  assert.ok(calm !== null && calm >= 150 && calm < 550, `the machine's slow frames are not in the wait: ${calm} ms`);
  assert.ok(lost >= 900, `the rule off: they are: ${lost} ms`);
  console.log('reveal delay top: ok');
} finally { await browser.close(); srv.close(); }
