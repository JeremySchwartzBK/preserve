// A layer a press opened that our ways of closing could not close again, and that the site's code owns, is hidden
// where it is: Gensler's phone menu left its page-wide dimming layer in the page (jQuery's, so not ours to take out),
// and the copy opened dimmed under it (custom-built sites, round 3, 2026-12-23).
// Usage: node test-acts-left-open.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px}
.dim{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:9}.gap{height:2000px}</style></head>
<body><header><button class="opener" aria-label="Open">Open</button></header><div class="gap"></div>
<script>document.querySelector('.opener').addEventListener('click', function () {
  if (document.querySelector('.dim')) return;
  // Like a library: the layer it adds carries the library's own note, and nothing closes it again.
  var d = document.createElement('div'); d.className = 'dim'; d.__lib = { owner: 'site' };
  for (var i = 0; i < 30; i++) { var p = document.createElement('p'); p.textContent = 'Line ' + i + ' of the menu'; d.appendChild(p); }
  document.body.appendChild(d);
});</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  assert.equal(rec.leftOpen, 1, 'the layer could not be closed: ' + JSON.stringify(rec).slice(0, 300));
  const left = await page.evaluate(() => { const d = document.querySelector('.dim'); return d && [d.checkVisibility(), d.hasAttribute('data-pv-leftopen')]; });
  assert.deepEqual(left, [false, true], 'it stays in the page, hidden and marked');
} finally { await browser.close(); }
console.log('acts-left-open: ok');
