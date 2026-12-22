// A press that sets the site's own script running without end freezes the tab: every look into the page then waits
// for ever. insitro.com's capture stood still that way until it was stopped at 30 minutes (custom-built sites, round 1,
// 2026-12-22). The press recorder gives up with FROZEN instead, in well under two minutes.
// Usage: node test-interact-frozen.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, FROZEN } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#go{margin:200px 300px;width:200px;height:60px}
.panel{width:600px;height:300px;margin:0 300px;background:#c33}.gap{height:1500px}</style></head>
<body><button id="go">Open the panel</button><div id="slot"></div><div class="gap"></div>
<script>document.getElementById('go').addEventListener('click', function () {
  var d = document.createElement('div'); d.className = 'panel'; document.getElementById('slot').appendChild(d);
  setTimeout(function () { for (;;) {} }, 300);
});</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const t0 = Date.now();
  const rec = await recordInteractions(page, 'desktop').then((r) => ({ r }), (e) => ({ e: e.message }));
  const s = (Date.now() - t0) / 1000;
  assert.equal(rec.e, FROZEN, 'the recorder gave up on the frozen page: ' + JSON.stringify(rec).slice(0, 300));
  assert.ok(s < 120, 'in under two minutes: ' + s + ' s');
  await Promise.race([ctx.close(), sleep(20000)]);
} finally { await Promise.race([browser.close(), sleep(20000)]); }
console.log('interact-frozen: ok');
