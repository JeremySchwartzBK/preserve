// A header that is see-through until the page passes the strip above it (its switch is tied to the header's own
// section, zero window heights in). The copy leaves the strip out, so the section starts at the very top and the
// switch was "reached" with the page at rest: the copy opened with a solid header (Yellowbox Shoes, 2026-12-23).
// A switch the live page reached only after scrolling does not fire at scroll zero. Usage: node test-scroll-spy-top-rest.mjs
import assert from 'node:assert/strict';
const { launch, sleep } = await import('./lib.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.setContent(`<!doctype html><html><body style="margin:0"><header id="h" class="clear" style="position:sticky;top:0;height:60px" data-pv-spyt="0"
 data-pv-spy='{"v":["clear"],"s0":["clear"],"b":[[0,0,[],36]]}'>Shop</header><div style="height:3000px"></div>${SPY_SCRIPT}</body></html>`);
  await sleep(200);
  const seen = [];
  for (const y of [0, 40, 600, 0]) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(150); seen.push(await page.evaluate(() => document.getElementById('h').classList.contains('clear'))); }
  assert.deepEqual(seen, [true, false, false, true], 'see-through at the top, solid once scrolled, see-through again at the top: ' + seen);
  console.log('scroll spy top rest: ok');
} finally { await browser.close(); }
