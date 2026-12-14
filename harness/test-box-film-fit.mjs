// A film laid over a box of a set size (box-films.mjs) follows the window: where the part that cuts the box off gets
// narrower and lower, the film takes its height and sits in its middle, as the site's own code placed the box
// (ramp.com's hero stage: the film stayed full size at the left edge, Jeremy's review 2026-12-14). A box that follows
// the window by itself is left alone.
// Usage: node test-box-film-fit.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { BOX_FILM_FIT } from './box-films.mjs';

const V = '<video data-pv-film="1" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover"></video>';
const PAGE = `<!doctype html><html><body style="margin:0">
<div id="strip" style="position:relative;width:100%;aspect-ratio:4/1;max-height:360px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:1440px;height:360px"><div id="set" data-pv-boxfilm="1" style="position:absolute;inset:0">${V}</div></div></div>
<div style="overflow:hidden"><div id="own" data-pv-boxfilm="1" style="position:relative;width:80%;height:200px">${V}</div></div>
${BOX_FILM_FIT}</body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  await page.setContent(PAGE);
  const at = async (w) => { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(250); return page.evaluate(() => ['set', 'own'].map((i) => { const r = document.querySelector('#' + i + '>video').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })); };
  assert.deepEqual(await at(1440), [[0, 0, 1440, 360], [0, 360, 1152, 200]], 'at the width of the capture nothing moves');
  // 1000 wide: the strip is 250 high, so the film is 1000 x 250 and fills it; 800 wide: 800 x 200.
  assert.deepEqual(await at(1000), [[0, 0, 1000, 250], [0, 250, 800, 200]], 'the film takes the strip\'s height and its middle');
  assert.deepEqual((await at(800))[0], [0, 0, 800, 200]);
  // A strip that only gets narrower (same height): the film keeps its size and shows its middle.
  await page.evaluate(() => { document.getElementById('strip').style.aspectRatio = 'auto'; document.getElementById('strip').style.height = '360px'; });
  assert.deepEqual((await at(1000))[0], [-220, 0, 1440, 360], 'same height: the middle of the film shows');
  assert.deepEqual((await at(1440))[0], [0, 0, 1440, 360], 'and back');
} finally { await browser.close(); }
console.log('box film fit: ok');
