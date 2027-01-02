// A small line held see-through at no width by its own style until the page reaches it, then faded in as it grows to
// its size (Webflow interactions on Think-e's subtitle lines above each heading). Too narrow to look at, it was passed
// over, and the copy had it simply there: an entrance held as lost on the phone (custom-built sites, 2026-12-26). It
// is looked at, and its fade and growth kept (capture.mjs scrollReveals, PRESERVE_OFF=revealShutToo).
// Usage: node test-reveal-shut-grows.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0;font:14px sans-serif}.gap{height:1600px}.sub{overflow:hidden;white-space:nowrap}</style>
<div class="gap"></div><div class="sub" id="s" style="opacity:0;width:0px;height:16px">Our approach</div><i id="d" style="display:block;width:24px;height:24px;background:#c33;transform:scale(0)"></i><div class="gap"></div>
<script>new IntersectionObserver(function(es){es.forEach(function(x){var e=x.target;if(!x.isIntersecting||e.__go)return;e.__go=1;e.animate({transform:['scale(0)','scale(1)']},{duration:600,delay:150,fill:'both'}).finished.then(function(){e.style.transform='scale(1)'})})}).observe(document.getElementById('d'));
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__go)return;var e=x.target;e.__go=1;var t0=performance.now();
(function f(){var p=Math.min(1,(performance.now()-t0)/800);e.style.width=(120*p).toFixed(2)+'px';e.style.opacity=String(p);if(p<1)requestAnimationFrame(f);else{e.style.width='';}})()})},{threshold:0}).observe(document.getElementById('s'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async (off, id = 's') => {
  if (off) process.env.PRESERVE_OFF = 'revealShutToo,revealScaleNone'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const r = JSON.parse(await page.evaluate((id) => document.getElementById(id).getAttribute('data-pv-reveal'), id) || 'null');
  await page.close(); return r;
};
try {
  const on = await run(false);
  assert.ok(on, 'the line is kept as an entrance');
  const k = on.a[0].k;
  assert.ok(k[0].opacity === '0' && parseFloat(k[0].width) < 1, 'it starts unseen at no width: ' + JSON.stringify(k[0]));
  assert.ok(parseFloat(k[k.length - 1].opacity) > 0.95, 'and ends shown: ' + JSON.stringify(k[k.length - 1]));
  const off = await run(true);
  assert.equal(off, null, 'switched off, it is passed over');
  // A dot its own style shrinks to nothing (Cober Collective's lookbook, 2026-12-30).
  const dot = await run(false, 'd');
  assert.ok(dot, 'the dot is kept as an entrance'); assert.match(JSON.stringify(dot.a[0].k[0]), /scale\(0|matrix\(0/, 'it grows from nothing: ' + JSON.stringify(dot));
  assert.equal(await run(true, 'd'), null, 'switched off, it is passed over');
  console.log('reveal shut grows: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
