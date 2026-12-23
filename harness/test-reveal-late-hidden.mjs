// Parts a script sets to their start only as the page nears them, inside a holder that merely carries a transform that
// moves nothing (Betterment's chart: bars and labels put at nothing a screen ahead and brought in frame by frame, while
// the row around them carries matrix(1, 0, 0, 1, 0, 0); custom-built sites, round 4, 2026-12-23). None was hidden when
// the capture made its list, so the copy had the chart simply there. Now each joins the watch as the page nears it and
// its entrance is kept. With PRESERVE_OFF=revealLateHidden none is. Usage: node test-reveal-late-hidden.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}#row{transform:matrix(1,0,0,1,0,0);padding:20px}</style>
<div class="gap"></div><div id="row"><svg width="600" height="300"><g id="b1"><rect x="20" y="100" width="80" height="180" fill="#36c"/></g>
<g id="b2"><rect x="140" y="60" width="80" height="220" fill="#36c"/></g><g id="t1"><text x="20" y="40" font-size="28">Growth</text></g></svg></div><div class="gap"></div>
<script>var ps=['b1','b2','t1'].map(function(i){return document.getElementById(i)});
// Each part is set to its start half a screen ahead, then brought in by script when half in view.
setTimeout(function(){ var o=new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__set)return;var g=x.target;g.__set=1;g.style.opacity=0;g.style.transform='translate(0px,24px)';
var io=new IntersectionObserver(function(e2){if(!e2[0].isIntersecting)return;io.disconnect();var t0=performance.now();(function s(){var p=Math.min(1,(performance.now()-t0)/800),e=1-Math.pow(1-p,3);g.style.opacity=e;g.style.transform='translate(0px,'+(24*(1-e))+'px)';if(p<1)requestAnimationFrame(s)})()},{threshold:.5});io.observe(g)})},{rootMargin:'0px 0px 50% 0px'}); ps.forEach(function(p){o.observe(p)}); }, 50);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id).filter(Boolean));
  await page.close(); return got;
};
const on = await run();
assert.ok(['b1', 'b2', 't1'].every((i) => on.includes(i)), 'each bar and the label, hidden only as the page neared them, keep their entrance: ' + on);
process.env.PRESERVE_OFF = 'revealLateHidden';
const off = await run();
assert.ok(!['b1', 'b2', 't1'].some((i) => off.includes(i)), 'with the switch off none is kept (the test sees what it means to): ' + off);
await browser.close(); srv.close();
console.log('reveal late hidden: ok');
