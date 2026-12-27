// A page slow to draw: Rebel Labs took about a second for each of some 225 scroll steps, seven minutes a layout, and
// the copy ran out of time before it was made (held-back custom sites, 2026-12-25). Once ten steps in a row have
// taken over 600 ms each, the steps are made longer, and what comes in as it is reached is still kept. With
// PRESERVE_OFF=revealSlowSteps they are not. Usage: node test-reveal-slow-steps.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1000px}.card{height:200px;margin:20px;background:#36c;opacity:0;transition:opacity 300ms ease}.card.in{opacity:1}</style>
<div class="gap"></div><div class="card" id="c"></div><div class="gap"></div>
<script>(function f(){var t=performance.now();while(performance.now()-t<320){}requestAnimationFrame(f)})();
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:0}).observe(document.getElementById('c'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const r = await page.evaluate(() => ({ wide: window.__pvRevealWide || 0, card: !!document.getElementById('c').getAttribute('data-pv-reveal') }));
  await page.close(); return r;
};
try {
  const on = await run();
  assert.ok(on.wide > 0, 'the steps were made longer: ' + JSON.stringify(on));
  assert.ok(on.card, 'and the card that fades in is still kept: ' + JSON.stringify(on));
  process.env.PRESERVE_OFF = 'revealSlowSteps';
  const off = await run();
  assert.equal(off.wide, 0, 'with the switch off they are not (the test sees what it means to)');
  console.log('reveal slow steps: ok');
} finally { await browser.close(); srv.close(); }
