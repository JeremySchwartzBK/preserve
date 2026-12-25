// A part a script brings in a little at a time while the part carries a transition of its own: each step the script
// writes eases in over that transition, so the first transition the browser lists ends barely on its way. protected.eu's
// phone cards (a Webflow interaction on parts under "transition: all 200ms") were kept as a fade from 0 to 0.065, and
// the copy held them all but unseen (Webflow thread, 2026-12-24). Now a part moved only by transitions is read frame by
// frame until it holds still, and its entrance ends fully shown. A plain transition (a class switched once) still ends
// where it does, and alike parts so read start where they reach the window's foot, never below it. With PRESERVE_OFF=revealTransitionsTracked the first is cut short again.
// Usage: node test-reveal-transition-steps.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.card{height:200px;margin:20px;background:#36c;opacity:0;transition:all 200ms ease}
#plain.on{opacity:1}.pic{height:150px;margin:20px;background:#c63;opacity:0;transition:opacity 300ms ease-in-out}.pic.in{opacity:1}</style>
<div class="gap"></div><div class="card" id="steps"></div><div class="card" id="plain"></div><div class="gap"></div>
<div class="pic" id="p1"></div><div class="gap"></div><div class="pic" id="p2"></div><div class="gap"></div><div class="pic" id="p3"></div><div class="gap"></div>
<script>var s=document.getElementById('steps'),p=document.getElementById('plain');
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__on)return;var g=x.target;g.__on=1;
if(g===p){g.classList.add('on');return}
var t0=performance.now();(function f(){var k=Math.min(1,(performance.now()-t0)/900);g.style.opacity=String(k*k);if(k<1)requestAnimationFrame(f)})()})},{threshold:0.2}).observe(s);
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting&&!p.__on){p.__on=1;p.classList.add('on')}})},{threshold:0.2}).observe(p);
var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:0});
[].forEach.call(document.querySelectorAll('.pic'),function(e){io.observe(e)});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const got = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pv-reveal]')].map((e) => { const r = JSON.parse(e.getAttribute('data-pv-reveal')); const k = r.a[0].k; return [e.id, +k[k.length - 1].opacity]; })));
  got.f = await page.evaluate(() => [...document.querySelectorAll('.pic[data-pv-reveal]')].map((e) => JSON.parse(e.getAttribute('data-pv-reveal')).f));
  await page.close(); return got;
};
const on = await run();
// Alike pictures that fade in as they reach the window's foot start there, at 0: read one by one they came out a
// hair either side, and one a hair below 0 is taken by the copy for an opening and is simply there (insitro's phone
// pictures, custom-built sites, round 7, 2026-12-24).
assert.equal(on.f.length, 3, 'all three pictures are kept: ' + JSON.stringify(on));
assert.ok(on.f.every((f) => f >= 0), 'none starts below 0: ' + JSON.stringify(on));
assert.ok(on.steps >= 0.95, 'the card brought in step by step ends fully shown: ' + JSON.stringify(on));
assert.ok(on.plain >= 0.95, 'the card with one plain transition ends fully shown too: ' + JSON.stringify(on));
process.env.PRESERVE_OFF = 'revealTransitionsTracked';
const off = await run();
assert.ok(!(off.steps >= 0.95), 'with the switch off the step-by-step card is cut short again (the test sees what it means to): ' + JSON.stringify(off));
await browser.close(); srv.close();
console.log('reveal transition steps: ok');
