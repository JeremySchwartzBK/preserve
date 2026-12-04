// Content a template fades or slides in the first time it comes into view (gap 4: Caylon Hackwith's project pictures,
// La Playa's gallery tiles). The capture reads each one's own animation as the browser starts it, and where on the
// screen it was (capture.mjs scrollReveals); the copy plays the same animation at the same point (build.mjs
// REVEAL_SCRIPT). A test page does both kinds: a scroll listener that fades pictures in once their top is a fifth of
// the window up, and tiles set going one after another, 60 ms apart, by a script watching for them to enter.
// Usage: node test-reveal.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';
import { REVEAL_SCRIPT } from './build.mjs';

const live = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}
.gap{height:1400px}.pic{height:500px;background:#36c;opacity:0;transition:opacity 1s cubic-bezier(.33,0,.2,1)}.pic.in{opacity:1}
.row{display:flex;gap:10px}.tile{flex:1;height:200px;background:#c63;opacity:0}.tile.go{animation:up .8s both}
@keyframes up{from{opacity:0;transform:translateY(25px)}to{opacity:1;transform:none}}</style>
<div class="gap"></div><div class="pic" id="p1"></div><div class="gap"></div><div class="pic" id="p2"></div><div class="gap"></div>
<div class="row"><div class="tile"></div><div class="tile"></div><div class="tile"></div><div class="tile"></div></div><div class="gap"></div>
<script>addEventListener('scroll',function(){document.querySelectorAll('.pic:not(.in)').forEach(function(e){if(e.getBoundingClientRect().top<innerHeight*0.8)e.classList.add('in')})},{passive:true});
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){this.unobserve(x.target);[].forEach.call(x.target.children,function(t,i){setTimeout(function(){t.classList.add('go')},60*i)})}},this)}).observe(document.querySelector('.row'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
const n = await scrollReveals(page);
const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => ({ id: e.id, cls: e.className, c: JSON.parse(e.getAttribute('data-pv-reveal')) })));
assert.equal(n, 6, `two pictures and four tiles are kept (got ${n})`);
for (const p of got.filter((g) => g.cls.startsWith('pic'))) {
  const a = p.c.a[0];
  assert.equal(a.d, 1000, 'the picture keeps its 1 s');
  assert.match(a.e, /cubic-bezier\(0\.33, 0, 0\.2, 1\)/, 'and its curve');
  assert.ok(Math.abs(p.c.f - 0.2) < 0.08, `it starts with its top a fifth of the window up (got ${p.c.f})`);
}
const tiles = got.filter((g) => g.cls.startsWith('tile'));
assert.ok(tiles.every((t) => t.c.a[0].d === 800 && t.c.a[0].k.some((f) => /translateY\(25px\)|matrix\(1, 0, 0, 1, 0, 25\)/.test(f.transform || ''))), 'each tile keeps the fade-up keyframes');
const st = tiles.map((t) => t.c.st);
for (let i = 1; i < 4; i++) assert.ok(Math.abs(st[i] - st[i - 1] - 60) < 25, `tiles start 60 ms apart (got ${st.join(', ')})`);
// The copy: everything shown as saved, our script playing them.
const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
var copy = '<!doctype html>' + html.replace('</body>', REVEAL_SCRIPT + '</body>').replace('.pic{height:500px;background:#36c;opacity:0', '.pic{height:500px;background:#36c;opacity:1').replace('.tile{flex:1;height:200px;background:#c63;opacity:0}', '.tile{flex:1;height:200px;background:#c63;opacity:1}');
const c = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await c.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
const op = () => c.evaluate(() => +getComputedStyle(document.getElementById('p1')).opacity);
assert.equal(await op(), 0, 'below the window, the picture waits at its first frame');
const top0 = await c.evaluate(() => document.getElementById('p1').offsetTop);
await c.evaluate((y) => scrollTo(0, y), top0 - 800 + 100); await sleep(300);
assert.equal(await op(), 0, 'its top only an eighth of the window up: still waiting');
await c.evaluate((y) => scrollTo(0, y), top0 - 800 + 200); await sleep(500);
const mid = await op(); assert.ok(mid > 0.3 && mid < 1, `a fifth up: fading in (${mid})`);
await sleep(800);
assert.equal(await op(), 1, 'then shown, on its own styles');
assert.equal(await c.evaluate(() => document.getElementById('p1').getAnimations().length), 0, 'our animation is gone once played');
// Our checks and our own stylesheet see everything at rest.
const s = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await s.addInitScript(() => { window.__pvStill = true; });
await s.goto(base + '/copy', { waitUntil: 'load' });
assert.equal(await s.evaluate(() => +getComputedStyle(document.getElementById('p1')).opacity), 1, 'at rest in a still');
await browser.close(); srv.close();
console.log('reveal: ok');
process.exit(0);
