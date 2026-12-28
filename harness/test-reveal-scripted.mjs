// Entrances the browser does not list as animations, and ones drawn by a pseudo-element or an SVG stroke (Webflow spot
// check, Jeremy 2026-12-12: Kaka Home's figures slide up and fade in by script, BetterPet Pro's underline and circle
// draw themselves; every one was saved finished). The capture reads a scripted one frame by frame while it plays and
// keeps that as the animation; the copy plays each where the live page did. Usage: node test-reveal-scripted.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';
import { REVEAL_SCRIPT } from './build.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:1400px}
#fig{height:200px;background:#36c;opacity:0;transform:translateY(60px)}
h2{position:relative;display:inline-block;font:40px sans-serif}h2::after{content:"";position:absolute;left:0;bottom:-6px;height:4px;width:100%;background:#c33;transform:scaleX(0);transform-origin:left;transition:transform .9s}h2.in::after{transform:none}
#ring{stroke-dasharray:400;stroke-dashoffset:400;transition:stroke-dashoffset 1.2s}#ring.in{stroke-dashoffset:0}</style>
<div class="gap"></div><div id="fig">Figures</div><div class="gap"></div><h2 id="h">Underlined</h2><div class="gap"></div>
<svg width="200" height="200"><circle id="ring" cx="100" cy="100" r="60" fill="none" stroke="#000" stroke-width="4"/></svg><div class="gap"></div>
<script>var f=document.getElementById('fig'),go=0;
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting)return;var t=x.target;if(t===f&&!go){go=1;var t0=performance.now();(function s(){var p=Math.min(1,(performance.now()-t0)/700),e=1-Math.pow(1-p,3);f.style.opacity=e;f.style.transform='translateY('+(60*(1-e))+'px)';if(p<1)requestAnimationFrame(s)})()}else t.classList.add('in')})},{threshold:.3}).observe(f);
var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:.3});io.observe(document.getElementById('h'));io.observe(document.getElementById('ring'));</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
const n = await scrollReveals(page);
const got = Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal'))])));
assert.ok(got.fig && got.h && got.ring, `the scripted slide-up, the underline and the ring are kept (got ${n}: ${Object.keys(got)})`);
const fa = got.fig.a[0];
assert.ok(fa.d > 500 && fa.d < 1000 && fa.k.length >= 4 && +fa.k[0].opacity < 0.2 && +fa.k[fa.k.length - 1].opacity === 1, 'the slide-up is read frame by frame: ' + JSON.stringify(fa).slice(0, 300));
assert.equal(got.h.a[0].pe, '::after', 'the underline is its ::after');
assert.ok(got.ring.a[0].k.some((f) => f.strokeDashoffset), 'the ring is drawn by its stroke');
// The copy: saved finished (as the site's code leaves them), our script plays them.
const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
copy = '<!doctype html>' + html.replace('</body>', REVEAL_SCRIPT + '</body>');
const c = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await c.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
const st = () => c.evaluate(() => ({ fig: +getComputedStyle(document.getElementById('fig')).opacity, h: getComputedStyle(document.getElementById('h'), '::after').transform, ring: parseFloat(getComputedStyle(document.getElementById('ring')).strokeDashoffset) }));
let s0 = await st();
assert.ok(s0.fig < 0.2 && s0.ring > 300, 'below the window each waits at its start: ' + JSON.stringify(s0));
for (const id of ['fig', 'h', 'ring']) { await c.evaluate((id) => document.getElementById(id).scrollIntoView({ block: 'center' }), id); await sleep(1600); }
const s1 = await st();
assert.ok(s1.fig === 1 && (s1.h === 'none' || /matrix\(1, 0, 0, 1/.test(s1.h)) && s1.ring === 0, 'scrolled to, each plays to its end: ' + JSON.stringify(s1));
// A drawn line thinner than 8 px (its box leaves the stroke's own width out) is one too, off Squarespace: SoccerMaxx's
// hand-drawn underline on a phone (Shopify, 2026-12-28; rule thinDrawn).
{
  const plat = process.env.PRESERVE_PLATFORM; process.env.PRESERVE_PLATFORM = 'shopify';
  for (const off of ['', 'thinDrawn']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await p.setContent(`<!doctype html><style>body{margin:0}.gap{height:1400px}#l{opacity:0;stroke-dasharray:1;stroke-dashoffset:1}.in #l{animation:d .8s forwards}@keyframes d{0%{opacity:0;stroke-dashoffset:1}1%{opacity:1}100%{opacity:1;stroke-dashoffset:0}}</style><div class="gap"></div><h2 id="t">Soccer<svg width="120" height="20" viewBox="0 0 120 20" fill="none" stroke="#c00"><path id="l" pathLength="1" stroke-width="5" d="M2 10c40-4 80-4 116-1"/></svg></h2><div class="gap"></div><script>new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:.5}).observe(document.getElementById('t'))</script>`); await sleep(200);
    await scrollReveals(p);
    assert.equal(await p.evaluate(() => document.getElementById('l').hasAttribute('data-pv-reveal')), !off, 'the thin drawn line ' + (off || 'is kept')); await p.close();
  }
  delete process.env.PRESERVE_OFF; if (plat === undefined) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = plat;
}
await browser.close(); srv.close();
console.log('reveal scripted: ok');
