// The press recorder as a whole has a time cap besides its press budget: one step that waits on something that never
// comes, with the tab still answering, held Sendwave's and Ro's captures until they were stopped at 30 minutes
// (custom-built sites, round 2, 2026-12-22). Past the cap the recorder gives up with STALLED, and the capture takes
// that layout again without presses. Here the cap is set short so that a page with a few slow menus runs past it.
// Usage: node test-interact-stalled.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, STALLED } from './interact.mjs';

const btns = Array.from({ length: 6 }, (_, i) => `<button class="b${i}" style="display:block;margin:40px;width:200px;height:50px">Menu ${i}</button><div class="p${i}" hidden style="height:200px;background:#39c">Panel ${i}</div>`).join('');
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body>${btns}
<script>document.querySelectorAll('button').forEach(function (b, i) { b.addEventListener('click', function () { var p = document.querySelector('.p' + i); setTimeout(function () { p.hidden = !p.hidden; }, 400); }); });</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const t0 = Date.now();
  const rec = await recordInteractions(page, 'desktop', { capMs: 1500 }).then((r) => ({ r }), (e) => ({ e: e.message }));
  const s = (Date.now() - t0) / 1000;
  assert.equal(rec.e, STALLED, 'the recorder gave up past its cap: ' + JSON.stringify(rec).slice(0, 300));
  assert.ok(s < 10, 'soon after the cap: ' + s + ' s');
  // With its usual cap it records the menus.
  await page.goto('https://site.test/'); await sleep(500);
  const ok = await recordInteractions(page, 'desktop').then((r) => r, (e) => ({ error: e.message }));
  assert.ok(!ok.error && ok.candidates === 6 && ok.tried >= 1, 'menus recorded with the usual cap: ' + JSON.stringify(ok).slice(0, 200));
  await Promise.race([ctx.close(), sleep(20000)]);
} finally { await Promise.race([browser.close(), sleep(20000)]); }
console.log('interact-stalled: ok');
process.exit(0);
