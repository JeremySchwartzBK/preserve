// A box whose sets are traded by a framework that keeps its own record of what it put in (React): when it next
// changes the box and finds it changed under it, it fails and draws the whole page again from nothing. swaps() used to
// put the sets back into that box itself before taking it out, so the next trade failed and the page was drawn again,
// taking every mark the capture had put on it (Harvey's logo wall, 2026-12-22: all 22 scroll entrances lost). The box
// is now taken out as the site's code left it, which goes on working it unseen. No platform set.
// Usage: node test-swaps-framework.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { scenes, swaps, CHURN_INIT } = await import('./capture.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.grid{display:flex;gap:10px;width:640px;height:240px;margin:40px;background:#eee}.tile{position:relative;flex:1;background:#222}.in{position:absolute;inset:0;color:#fff;padding:20px}</style></head><body>
<div id="root"></div>
<script>
var SETS = [['Notion', 'Perplexity'], ['Poshmark', 'Barrys'], ['Webflow', 'Vanta']], k = 0, cur = [];
window.redraws = 0;
function draw() {
  document.getElementById('root').innerHTML = '<h1 class="head">Stories</h1><div class="grid" id="grid"><div class="tile"></div><div class="tile"></div></div><p class="after">More</p><div style="height:1200px"></div>';
  cur = [].map.call(document.querySelectorAll('.tile'), function (t, i) { var d = document.createElement('div'); d.className = 'in'; d.textContent = SETS[k][i]; t.appendChild(d); return d; });
}
draw();
setInterval(function () { k = (k + 1) % SETS.length;
  try { [].forEach.call(cur, function (old, i) { var t = old.parentNode === null ? null : old.parentNode; if (!t) throw new Error('gone');
    var d = document.createElement('div'); d.className = 'in'; d.textContent = SETS[k][i]; t.removeChild(old); t.appendChild(d); cur[i] = d; });
  } catch (e) { window.redraws++; draw(); } }, 1600);
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.addInitScript(CHURN_INIT);
  await page.goto('https://site.test/');
  await sleep(5500);
  await page.evaluate(() => { document.querySelector('.head').setAttribute('data-pv-reveal', 'up'); document.querySelector('.after').setAttribute('data-pv-reveal', 'up'); });
  await scenes(page);
  const r = await swaps(page);
  assert.equal(r.kept, 1, JSON.stringify(r));
  await sleep(4000);  // a few more trades by the site's code
  const st = await page.evaluate(() => ({ redraws: window.redraws, marks: document.querySelectorAll('[data-pv-reveal]').length, sets: document.querySelectorAll('#grid .in').length, at: document.querySelectorAll('[data-pv-at]').length > 0 }));
  assert.equal(st.redraws, 0, 'the site never had to draw the page again: ' + JSON.stringify(st));
  assert.equal(st.marks, 2, 'our marks are still on the page: ' + JSON.stringify(st));
  assert.ok(st.sets === 6 && st.at, 'the box in the page holds all three sets, marked: ' + JSON.stringify(st));
  console.log('swaps framework: ok', JSON.stringify(st));
} finally { await browser.close(); }
process.exit(0);
