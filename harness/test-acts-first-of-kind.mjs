// A long run of controls of one kind (a product's row of thumbnails) used up the time allowed for pressing, and the one
// control of another kind after them (a banner's "scroll down" arrow) was never pressed, so it did nothing in the copy
// (Shopify round 4, 2026-12-22). Past the time allowed, the first control of each kind is still pressed.
// Usage: node test-acts-first-of-kind.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
// (The parts of a kind that was kept get more tries since 2026-12-23, test-acts-kept-kind-more.mjs: left out here.)
process.env.PRESERVE_OFF = 'keptKindMore';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#banner{height:90vh;background:#234;position:relative}
.thumb{width:50px;height:50px;margin:4px;background:#888;border:0}#big{width:300px;height:200px;background:#c00}.arrow{position:absolute;left:50%;bottom:20px;width:60px;height:40px;background:#fc0;border:0}
section{height:900px;border-top:1px solid #999}</style></head><body>
<div id="banner"><div id="big"></div><div id="row">${Array.from({ length: 8 }, (_, i) => `<button class="thumb" data-i="${i}" aria-label="Go to item ${i}"></button>`).join('')}</div>
<button class="arrow" id="down" aria-label="Go to the section below"></button></div><section>One</section><section>Two</section>
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('.thumb').forEach(function (b) { b.addEventListener('click', function () { document.getElementById('big').style.background = 'hsl(' + (b.dataset.i * 40) + ' 80% 40%)'; }); });
  document.getElementById('down').addEventListener('click', function () { window.scrollTo({ top: document.getElementById('banner').offsetHeight, behavior: 'smooth' }); });
});`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  // No time at all: only the first control of each kind is pressed.
  const rec = await recordInteractions(page, 'desktop', { budgetMs: 1, overMs: 120000 });
  const down = await page.evaluate(() => document.getElementById('down').getAttribute('data-pv-goto'));
  assert.ok((rec.skipped || {})['out of time'] === 7, 'the run of thumbnails ran out of time: ' + JSON.stringify(rec.skipped));
  assert.ok(down, 'the one arrow after them was still pressed and is recorded as going somewhere: ' + JSON.stringify(rec));
  console.log('acts first of kind: ok');
} finally { await browser.close(); }
