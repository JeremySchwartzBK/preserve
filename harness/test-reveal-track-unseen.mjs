// A part whose only transition is one its own look doesn't show: betterpetpro.com's "Get Started" underline comes in
// as the part reaches the window, and frame by frame nothing it reads seemed to change (here, a width that eases from 0
// while a least width holds the part at its full size, so the width read back never changes). Since the rule that reads parts moved only by
// transitions frame by frame (revealTransitionsTracked), it was dropped as never moving and was simply there in the
// copy (Webflow thread, 2026-12-25). Now, when that reading sees nothing half way through, the browser's own list of
// the transition is kept, as before that rule. With PRESERVE_OFF=revealTrackSeen it is dropped again.
// Usage: node test-reveal-track-unseen.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.under{display:inline-block;width:0;min-width:174px;height:20px;background:#000;transition:width 300ms ease;transform:translateX(0)}
.under.on{width:174px}</style>
<div class="gap"></div><p><span class="under" id="u">Get Started</span></p><div class="gap"></div>
<script>var u=document.getElementById('u');new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)u.classList.add('on')})},{threshold:0}).observe(u);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const got = await page.evaluate(() => document.getElementById('u').getAttribute('data-pv-reveal'));
  await page.close(); return got;
};
const on = await run();
assert.ok(on && /"width"/.test(on), 'the underline is kept with its width easing in: ' + on);
process.env.PRESERVE_OFF = 'revealTrackSeen';
const off = await run();
assert.ok(!off, 'with the switch off it is dropped again (the test sees what it means to): ' + off);
await browser.close(); srv.close();
console.log('reveal track unseen: ok');
