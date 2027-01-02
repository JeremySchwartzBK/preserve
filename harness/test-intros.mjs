// The first screen's opening animations (BetterPet Pro's hero circle and arrow drawing themselves as the page opens;
// Webflow spot check, Jeremy 2026-12-12): saved finished, so the copy opened with nothing moving. The capture now
// watches from the start of the page: the browser's own animations, what the site's script moves frame by frame, and
// SVG strokes; the copy plays each as it opens. A slideshow that steps on its own is not an opening animation.
// Usage: node test-intros.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { INTRO_INIT, markIntros } from './capture.mjs';
import { REVEAL_SCRIPT } from './build.mjs';

const live = `<!doctype html><style>body{margin:0;font:30px sans-serif}h1{animation:in 1s .2s both}@keyframes in{from{opacity:0;transform:translateY(30px)}}
#ring{stroke-dasharray:400;stroke-dashoffset:400;transition:stroke-dashoffset 1s}#ring.in{stroke-dashoffset:0}#slides div{height:40px}.preFade{opacity:0}.preFade.fadeIn{opacity:1;transition:opacity .6s}#stuck{opacity:1!important}#held.wait{animation:hold 2s linear both}@keyframes hold{0%,99%{opacity:0}100%{opacity:1}}</style>
<h1 id="h">Hello</h1><p id="p" style="opacity:0">Script slides me</p><h2 id="own" class="preFade">The platform's stand-in brings me in</h2><h2 id="stuck" class="preFade" style="animation:in2 1s .1s both">A rule holds me shown, so the stand-in cannot</h2><p id="held" class="wait">Held unseen until the script starts</p>
<svg width="200" height="160"><circle id="ring" cx="100" cy="80" r="60" fill="none" stroke="#000" stroke-width="4"/></svg>
<div id="slides"><div id="s" style="transform:translateX(0)">slide</div></div>
<div id="car" data-pv-gal="{}"><ul id="list" style="margin:0;padding:0;list-style:none"><li id="li0" data-pv-gi="0">one</li><li id="li1" data-pv-gi="1">two</li></ul></div>
<style>#list{opacity:0;transition:opacity .3s}#list.ready{opacity:1}#li1{opacity:0;transition:opacity .3s}#li1.on{opacity:1}</style><script>setTimeout(function(){document.getElementById('list').classList.add('ready');document.getElementById('li1').classList.add('on')},80)</script>
<style>@keyframes in2{from{transform:translateY(30px)}}</style><script>setTimeout(function(){document.getElementById('own').classList.add('fadeIn');document.getElementById('stuck').classList.add('fadeIn')},50);setTimeout(function(){document.getElementById('held').classList.remove('wait')},120);setTimeout(function(){document.getElementById('ring').classList.add('in')},300);
setTimeout(function(){var p=document.getElementById('p'),t0=performance.now();(function f(){var k=Math.min(1,(performance.now()-t0)/600);p.style.opacity=k;p.style.transform='translateX('+(80*(1-k))+'px)';if(k<1)requestAnimationFrame(f)})()},400);
var n=0;setInterval(function(){n++;document.getElementById('s').style.transform='translateX('+(n%3)*50+'px)'},1500);</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(INTRO_INIT);
const page = await ctx.newPage();
await page.goto(base + '/', { waitUntil: 'load' });
const n = await markIntros(page);
const got = Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal'))])));
assert.ok(got.h && got.p && got.ring, 'the heading, the scripted line and the ring are kept: ' + Object.keys(got));
assert.ok(got.own, 'the platform entrance is recorded too: ' + Object.keys(got));
assert.ok(!got.s, 'not the slideshow that steps on its own');
// A carousel our player runs: the whole set of slides fading in once as the page opens is kept, a slide's own fade is the player's.
assert.ok(got.list && +got.list.a[0].k[0].opacity === 0 && got.list.a[0].d >= 250 && got.list.a[0].d <= 400, 'the carousel\'s fade-in as it opens is kept: ' + JSON.stringify(got.list || null).slice(0, 200));
assert.ok(!got.li1, 'not a slide of it');
assert.ok(!got.held, 'nor a hold the site lifts before it has run (it never played as written)');
assert.ok(Math.abs(got.h.a[0].dl + got.h.st - 200) < 120, 'the heading keeps its delay: ' + JSON.stringify(got.h).slice(0, 200));
// Its length is read from the frames the browser drew: on a machine busy with other tests the last frames come late
// (one run in several on the test server measured just over a second), so the upper bound leaves room for that.
const pr = got.p.a[0];
assert.ok(got.p.st >= 300 && pr.d > 400 && pr.d < 1600, 'the scripted line starts late and runs about 0.6 s: ' + JSON.stringify({ st: got.p.st, d: pr.d, n: pr.k.length }));
const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
copy = '<!doctype html>' + html.replace('id="own" class="preFade fadeIn"', 'id="own" class="preFade"').replace('</body>', REVEAL_SCRIPT + '</body>');
const c = await browser.newPage({ viewport: { width: 1000, height: 700 } });
await c.goto(base + '/copy', { waitUntil: 'load' });
const st = () => c.evaluate(() => ({ h: +getComputedStyle(document.getElementById('h')).opacity, p: +getComputedStyle(document.getElementById('p')).opacity, ring: parseFloat(getComputedStyle(document.getElementById('ring')).strokeDashoffset) }));
const s0 = await st();
assert.ok(s0.h < 0.5 && s0.p < 0.3 && s0.ring > 200, 'the copy opens at the start of each: ' + JSON.stringify(s0));
await sleep(1800);
const s1 = await st();
assert.equal(await c.evaluate(() => getComputedStyle(document.getElementById('own')).opacity), '0', 'a part held unseen for another stand-in to bring in is left to it');
assert.ok(got.stuck, 'one a rule holds shown keeps its record: ' + Object.keys(got));
assert.ok(s1.h === 1 && s1.p === 1 && s1.ring === 0, 'and plays each to its end: ' + JSON.stringify(s1));
// Cards just below the first screen that rise as the page opens, whether or not anyone has scrolled (Burnside,
// 2026-12-30): kept where asked for; one a full window further down is not.
for (const below of [true, false]) {
  const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await c2.addInitScript(INTRO_INIT, { below }); const q = await c2.newPage();
  await q.setContent('<!doctype html><title>x</title>'); await q.route('http://cards.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><style>body{margin:0}div{height:200px;animation:up 1s both}@keyframes up{from{opacity:0;transform:translateY(400px)}}</style><p style="height:760px;margin:0">Shop</p><div id="near">Cards</div><p style="height:900px">.</p><div id="far">Later</div>' }));
  await q.goto('http://cards.test/', { waitUntil: 'load' }); await markIntros(q);
  assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id)), below ? ['near'] : [], `below the fold: ${below}`); await c2.close();
}
await browser.close(); srv.close();
console.log('intros: ok');
