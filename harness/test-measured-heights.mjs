// A height a theme writes on a part itself from the window's height is marked at capture and written again in the
// copy (capture.mjs MEASURE_HEIGHTS, build.mjs MEASURED_VARS_SCRIPT): Little Howdy's hero is "the window less the
// announcement bar" in pixels; the copy drops the bar, so the hero stopped 42 px short of the window's foot, and kept
// the capture window's height in every other window. A written height that does not follow the window is left alone.
// Usage: node test-measured-heights.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { markMeasuredVars } = await import('./capture.mjs');
const { MEASURED_VARS_SCRIPT } = await import('./build.mjs');

const PAGE = `<!doctype html><html><body style="margin:0"><div id="announcement-bar" class="announcement-bar" style="height:42px">Free shipping</div>
<div id="hero" style="background:#ccc">hero</div><div id="half" style="background:#aaa">half</div><div id="fixed" style="height:500px">a set height</div>
<script>function size(){var bar=document.querySelector('.announcement-bar'),b=bar&&getComputedStyle(bar).display!=='none'?bar.offsetHeight:0;document.getElementById('hero').style.height=(innerHeight-b)+'px';document.getElementById('half').style.minHeight=(innerHeight/2)+'px'}size();addEventListener('resize',size)</script></body></html>`;
const b = await launch();
try {
  const page = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
  await page.setContent(PAGE);
  assert.equal(await page.evaluate(() => document.getElementById('hero').style.height), '758px');
  assert.equal(await markMeasuredVars(page), 2, 'two written heights follow the window');
  assert.equal(await page.evaluate(() => document.getElementById('hero').getAttribute('data-pv-mh')), 'height:1:0', 'the hero is the whole window once the bar is gone');
  assert.equal(await page.evaluate(() => document.getElementById('half').getAttribute('data-pv-mh')), 'min-height:0.5:0');
  assert.equal(await page.evaluate(() => document.getElementById('fixed').getAttribute('data-pv-mh')), null, 'a height that does not follow the window is left alone');
  assert.deepEqual(page.viewportSize(), { width: 1000, height: 800 }, 'the window is back as it was');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-mhc]').length), 0, 'no working marks left');
  // The copy: bar dropped, the site's script gone, ours runs.
  await page.evaluate((s) => { removeEventListener('resize', window.size); document.querySelectorAll('.announcement-bar,script').forEach((e) => e.remove()); const x = document.createElement('script'); x.textContent = /<script[^>]*>([\s\S]*)<\/script>/.exec(s)[1]; document.body.appendChild(x); }, MEASURED_VARS_SCRIPT);
  const h = () => page.evaluate(() => [document.getElementById('hero').style.height, document.getElementById('half').style.minHeight, document.getElementById('fixed').style.height]);
  assert.deepEqual(await h(), ['800px', '400px', '500px'], 'the hero reaches the window’s foot');
  await page.setViewportSize({ width: 1000, height: 3000 }); await page.waitForTimeout(250);
  assert.deepEqual(await h(), ['800px', '400px', '500px'], 'a change of height alone is left alone');
  await page.setViewportSize({ width: 700, height: 600 }); await page.waitForTimeout(250);
  assert.deepEqual(await h(), ['600px', '300px', '500px'], 'another window, another height');
  console.log('measured heights: ok');
} finally { await b.close(); }
