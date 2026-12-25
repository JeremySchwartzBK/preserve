// The parts of a kind of which one was already kept get more tries: Capital Group's three service rows each change
// the picture beside them under the pointer; the first was kept, the other two were left out for time, and in the
// copy one row answered and two did not (2026-12-23). Up to five more of a kept kind are tried, past the hovers'
// share of the time and into the extra half. PRESERVE_OFF=keptKindMore
// Usage: node test-acts-kept-kind-more.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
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
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'keptKindMore'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  // No time at all, and half as much again for what is no guess.
  const rec = await recordInteractions(page, 'desktop', { budgetMs: 1, overMs: 120000 });
  await ctx.close(); return rec;
};
try {
  const rec = await record(false);
  assert.equal((rec.skipped || {})['out of time'], 2, 'of eight thumbnails the first and five more are pressed: ' + JSON.stringify(rec.skipped));
  assert.equal(rec.states.filter((s) => s.what.startsWith('button.thumb')).reduce((n, s) => n + s.triggers, 0), 6, JSON.stringify(rec.states.map((s) => [s.what, s.triggers])));
  const old = await record(true);
  assert.equal((old.skipped || {})['out of time'], 7, 'with the rule off only the first is: ' + JSON.stringify(old.skipped));
  console.log('ok: more parts of a kind that was kept are tried');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
