// Tiles that trade their content on a timer (ramp.com's customer stories: every few seconds the site's code takes
// three tiles' content out of the page and puts the next customers' in, fading it up). The copy, without that code,
// showed one set for ever. scenes() hands the box to swaps(), which keeps every set and the fade that brings it in;
// our stand-in opens them in turn (build.mjs ACT_SCRIPT, states of kind 't'). No platform set.
// Usage: node test-swaps.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { scenes, swaps, CHURN_INIT } = await import('./capture.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.grid{display:flex;gap:10px;width:640px;height:240px;margin:40px;background:#eee}.tile{position:relative;flex:1;background:#222}.in{position:absolute;inset:0;color:#fff;padding:20px}</style></head><body>
<h1>Stories</h1><div class="grid" id="grid"><div class="tile"><div class="in"><b>Notion</b> $1M+</div></div><div class="tile"><div class="in"><b>Perplexity</b> 97%</div></div></div>
<div style="height:1200px"></div>
<script>
var SETS = [['Notion $1M+', 'Perplexity 97%'], ['Poshmark 50%', 'Barrys 400 hrs'], ['Webflow 75%', 'Vanta 75%']], k = 0;
setInterval(function () { k = (k + 1) % SETS.length; [].forEach.call(document.querySelectorAll('.tile'), function (t, i) {
  t.removeChild(t.firstElementChild); var d = document.createElement('div'); d.className = 'in'; var p = SETS[k][i].split(' '); d.innerHTML = '<b>' + p[0] + '</b> ' + p.slice(1).join(' '); d.style.opacity = '0'; t.appendChild(d);
  var s = performance.now(); (function f(now) { var q = Math.min(1, (now - s) / 400); d.style.opacity = String(q.toFixed(3)); if (q < 1) requestAnimationFrame(f); })(s); }); }, 1600);
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.addInitScript(CHURN_INIT);
  await page.goto('https://site.test/');
  await sleep(5500);  // (a capture has spent minutes on the page by the time scenes() runs)
  const sc = await scenes(page);
  assert.equal(sc.kept, 0, 'not a scene: ' + JSON.stringify(sc));
  const r = await swaps(page);
  assert.equal(r.kept, 1, JSON.stringify(r));
  const s = r.sets[0];
  assert.equal(s.sets, 3, 'three sets, come round: ' + JSON.stringify(s));
  assert.ok(s.looped && s.ms.every((m) => Math.abs(m - 1600) < 250), 'each stays about 1.6 s: ' + JSON.stringify(s));
  assert.ok(s.moves.some((n) => n >= 2), 'the fade in is kept: ' + JSON.stringify(s));
  // The page as saved: the site's own code gone, ours in.
  const html = await page.evaluate(() => { document.querySelectorAll('script:not([id^="preserve-"])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
  assert.equal((html.match(/class="in"/g) || []).length, 6, 'all six tile contents are in the page');
  const copy = await ctx.newPage();
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: html.replace('</body>', ACT_SCRIPT + '</body>') }));
  await copy.goto('https://copy.test/');
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.in')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent.trim()).join(' / '));
  const seen = [], t0 = Date.now(); let faded = false;
  while (Date.now() - t0 < 5600) { const v = await shown(); if (seen[seen.length - 1] !== v) seen.push(v);
    if (!faded) faded = await copy.evaluate(() => [...document.querySelectorAll('.in')].some((e) => { const o = +getComputedStyle(e).opacity; return getComputedStyle(e).display !== 'none' && o > 0.05 && o < 0.95; }));
    await sleep(40); }
  const sets = [...new Set(seen.filter((v) => v.split(' / ').length === 2))];
  assert.equal(sets.length, 3, 'the copy shows the three sets in turn, two tiles each: ' + JSON.stringify(seen));
  assert.ok(seen.every((v) => v.split(' / ').length <= 4 && v), 'never empty: ' + JSON.stringify(seen));
  assert.ok(faded, 'the new set fades in');
  // Held still (the check's photographs, a visitor who asked for less motion): one set, staying.
  const still = await ctx.newPage(); await still.addInitScript(() => { window.__pvStill = true; });
  await still.goto('https://copy.test/'); const a = await still.evaluate(() => [...document.querySelectorAll('.in')].filter((e) => getComputedStyle(e).display !== 'none').length); await sleep(2200);
  const b = await still.evaluate(() => [...document.querySelectorAll('.in')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent.trim()));
  assert.equal(a, 2); assert.equal(b.length, 2, JSON.stringify(b));
  console.log('swaps: ok', JSON.stringify(r.sets));
} finally { await browser.close(); }
process.exit(0);
