// An entrance that waits before it shows anything starts where the part stood when it was set off, not where the
// page had got to once the wait was over. Kidznbaby's long closing text (a reveal library's "slide up", delay 250 ms)
// is set off with its top near mid-window; its look changes a quarter second later, and by then the recorder had
// gone on up to half a window, so the copy kept the text unseen until its top reached the top of the screen
// (missing-on-scroll on the phone; Shopify working set, 2026-12-26).
// Made-up page: a tall block set off when a fifth of it is in the window, with a 900 ms wait.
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
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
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
  console.log('reveal delay top: ok');
} finally { await browser.close(); srv.close(); }
