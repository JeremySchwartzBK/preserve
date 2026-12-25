// "17 / 31" under a row of cards says where the row stands; it is not a figure the site counts up. The site's code
// rewrote it as our recorder moved the row, those moves read as a count-up, and Steeltown Garage's phone copy counted
// its page number up on arrival and stood at "31 / 31" over a row on its first card (Shopify round 5, 2026-12-25).
// A number whose box reads "N / M" or "N of M" is left out of the count-ups and set back to the first value it
// showed, its spoken label too. A real count-up beside it is still marked. Flag off: as before.
// Usage: node test-count-not-pager.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { COUNT_INIT, noteCountUps } = await import('./capture.mjs');
const SITE = `<!doctype html><html><body style="font:16px sans-serif">
<div class="pager" aria-label="Page 1 of 31"><span id="cur">1</span> <span>/</span> <span>31</span></div>
<p class="pager2"><b id="cur2">1</b> of 12</p>
<h2><span id="fig">0</span></h2>
<script>
var c = document.getElementById('cur'), c2 = document.getElementById('cur2'), f = document.getElementById('fig'), box = c.parentElement;
window.move = function (n) { c.textContent = String(n); box.setAttribute('aria-label', 'Page ' + n + ' of 31'); };
window.move2 = function (n) { c2.textContent = String(n); };
window.count = function () { var k = 0; var t = setInterval(function () { k += 50; f.textContent = String(k); if (k >= 700) clearInterval(t); }, 60); };
</script></body></html>`;
const browser = await launch();
try {
  const run = async (flag) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(COUNT_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(300);
    // The recorder moves the first row card by card (a run of rising numbers), the second only twice.
    for (let n = 18; n <= 31; n++) { await page.evaluate((n) => window.move(n), n); await sleep(90); }
    await page.evaluate(() => window.move2(5)); await sleep(100); await page.evaluate(() => window.move2(9));
    await page.evaluate(() => window.count()); await sleep(1300);
    const n = await page.evaluate(noteCountUps, flag);
    const r = await page.evaluate(() => ({ cur: cur.textContent, mark: cur.hasAttribute('data-pv-count'), label: cur.parentElement.getAttribute('aria-label'), cur2: cur2.textContent, fig: fig.hasAttribute('data-pv-count') || !!fig.closest('[data-pv-count]') }));
    await ctx.close(); return { n, ...r };
  };
  const a = await run(true);
  assert.deepEqual(a, { n: 1, cur: '1', mark: false, label: 'Page 1 of 31', cur2: '1', fig: true }, 'page counters are set back and not counted; the real figure is: ' + JSON.stringify(a));
  const b = await run(false);
  assert.ok(b.mark && b.cur === '31' && b.cur2 === '9' && b.n === 2, 'flag off: as before, the counter is taken for a count-up: ' + JSON.stringify(b));
  console.log('count not pager: ok');
} finally { await browser.close(); }
process.exit(0);
