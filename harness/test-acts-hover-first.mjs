// A control that opens the same thing on hover and on a press is hovered first and then not pressed. Pressed first,
// ramp.com's menu bar was left holding parts of the pressed menu, its first menu then kept no hover state at all and
// the others were recorded over that leftover (2026-12-14). With a mouse the visitor gets there by hovering.
// Usage: node test-acts-hover-first.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;background:#eee}
#m{position:absolute;left:300px;top:10px;width:120px;height:40px}#p{display:none;position:absolute;left:0;top:60px;width:100%;height:240px;background:#2a6;color:#fff}
#p.open{display:block}#q{margin:320px 300px 20px;width:160px;height:50px}#r{display:none;width:400px;height:200px;background:#a42;color:#fff}#r.open{display:block}.gap{height:900px}</style></head>
<body><header><button id="m">Products</button><div id="p">Everything in the product, with enough words here to fill the panel out.</div></header>
<button id="q">More about it</button><div id="r">More words about it, enough of them to count as something that opened.</div><div class="gap"></div>
<script>(function () {
  var m = document.getElementById('m'), p = document.getElementById('p'), q = document.getElementById('q'), r = document.getElementById('r');
  m.addEventListener('mouseenter', function () { p.classList.add('open'); });
  document.querySelector('header').addEventListener('mouseleave', function () { p.classList.remove('open'); });
  m.addEventListener('click', function () { p.classList.toggle('open'); });
  q.addEventListener('click', function () { r.classList.toggle('open'); });
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const acts = await page.evaluate(() => JSON.parse((document.getElementById('preserve-acts-data') || {}).textContent || '[]').map((d) => [d.k, d.t.map((t) => document.querySelector('[data-pv-at="' + t + '"]').id).join()]));
  assert.deepEqual(acts.filter((a) => a[1] === 'm'), [['h', 'm']], 'the menu is kept as a hover only: ' + JSON.stringify([acts, rec]));
  assert.equal(rec.skipped['opens on hover already'], 1, 'its press was left out: ' + JSON.stringify(rec.skipped));
  assert.ok(acts.some((a) => a[0] === 'c' && a[1] === 'q'), 'a control that only listens for presses is still pressed: ' + JSON.stringify([acts, rec]));
} finally { await browser.close(); }
console.log('acts-hover-first: ok');
