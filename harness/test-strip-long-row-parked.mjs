// A photo strip that glides by itself and is far longer than 9999 px (29 photos, each 500 wide). The player parks the
// photos that are out of view by moving each one 9999 px to the left of where it sits in the row, so the ones past
// 9999 px landed back in the window and lay still on top of the moving ones: the strip looked frozen and the check
// said a slideshow that plays by itself stays still (2026-12-22, seen once the site's own animation was no longer
// left running under the player). A parked photo is now out of the window wherever it sits in the row.
// Usage: node test-strip-long-row-parked.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const N = 29;
const slides = Array.from({ length: N }, (_, j) => `<li data-pv-gi="${j}" style="flex:none;width:500px;height:300px;background:hsl(${j * 12},70%,50%)">${j}</li>`).join('');
const cfg = { id: 0, auto: 0, w: 1200, strip: { sl: Array.from({ length: N }, (_, j) => j), gap: 0, al: 's', x0: 0, pw: 1200, by: 1, inf: true, cur: [0], max: 0, drift: 40, vh: 300 }, steps: [Array.from({ length: N }, () => ['', '', '', 0])] };
const html = `<!doctype html><html><head><style>ul{margin:0;padding:0;list-style:none;display:flex;font:40px sans-serif;color:#fff}</style></head><body style="margin:0">
<div style="width:1200px;overflow:hidden"><div data-pv-gal='${JSON.stringify(cfg)}'><ul>${slides}</ul></div></div>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 600 } });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html); await p.waitForTimeout(600);
  const inView = () => p.evaluate(() => [...document.querySelectorAll('[data-pv-gi]')].map((e) => [+e.getAttribute('data-pv-gi'), Math.round(e.getBoundingClientRect().left)]).filter((v) => v[1] < 1200 && v[1] + 500 > 0));
  const a = await inView(); await p.waitForTimeout(1500); const b = await inView();
  assert.deepEqual(errors, [], 'the player runs without errors');
  assert.ok(a.length <= 4, `only the photos passing the window are in it, none parked there: ${JSON.stringify(a)}`);
  for (let i = 1; i < a.length; i++) assert.equal(a[i][1] - a[i - 1][1], 500, `no photo lies over another: ${JSON.stringify(a)}`);
  const top = await p.evaluate(() => document.elementFromPoint(600, 150).getAttribute('data-pv-gi'));
  assert.ok(a.some((v) => String(v[0]) === top && v[0] < 4), `the photo on top in the window is one of the moving ones (photo ${top})`);
  const stay = b.filter((v) => a.some((w) => w[0] === v[0] && w[1] === v[1]));
  assert.deepEqual(stay, [], 'every photo in the window moves');
  console.log('strip long row parked: ok');
} finally { await browser.close(); }
process.exit(0);
