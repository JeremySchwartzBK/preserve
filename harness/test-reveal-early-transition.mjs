// A part already in a transition as the scroll step begins: what earlier steps leave behind (pressed parts easing
// back, a width tour) can start a transition in the very first frame, before each part's starting look is noted, and
// reading it frame by frame then failed on that missing look. The whole step ended in an error and the copy kept
// no entrances at all (linker-agency.com's desktop: 21 kept on Dec 24, none on main; Webflow thread, 2026-12-25).
// Now such a part waits until its starting look is noted. Usage: node test-reveal-early-transition.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.pulse{height:100px;margin:20px;background:#c36;opacity:0.4;transition:opacity 200ms linear}
.pulse.b{opacity:0.6}.card{height:200px;margin:20px;background:#36c;opacity:0;transition:opacity 300ms ease}.card.in{opacity:1}</style>
<div class="gap"></div><div class="pulse" id="p"></div><div class="gap"></div><div class="card" id="c"></div><div class="gap"></div>
<script>var p=document.getElementById('p');(function f(){p.classList.toggle('b');requestAnimationFrame(f)})();
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:0}).observe(document.getElementById('c'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  const n = await scrollReveals(page);
  const card = await page.evaluate(() => document.getElementById('c').getAttribute('data-pv-reveal'));
  assert.ok(card, 'the card that fades in as it is reached is kept: ' + JSON.stringify(n));
  console.log('reveal early transition: ok');
} finally { await browser.close(); srv.close(); }
