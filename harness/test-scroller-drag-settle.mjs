// A row let go half way between two items settles on the next one in the direction it was pulled, as the sites' own
// code does, not back where it began: a product card's pictures, each as wide as the card, sprang back after a pull
// of half the card and the check found the live one moved and the copy not (a Horizon store, Shopify round 2). A
// small nudge still returns. Usage: node test-scroller-drag-settle.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { SCROLLER_SCRIPT } from './scrollers.mjs';

const slide = (c) => `<div style="flex:0 0 600px;height:300px;scroll-snap-align:start;background:${c}"></div>`;
const PAGE = `<!doctype html><body style="margin:0"><div id="row" data-pv-scr='{"id":0,"drag":1}' style="display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;width:600px;height:300px">${slide('#c33')}${slide('#3c3')}${slide('#33c')}</div>${SCROLLER_SCRIPT}</body>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(PAGE);
  const x = () => page.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
  const pull = async (from, to) => { await page.mouse.move(from, 150); await page.mouse.down(); await page.mouse.move(to, 150, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(1200); };
  await pull(450, 150);
  assert.equal(await x(), 600, 'pulled half a slide to the left: the next slide');
  await pull(150, 450);
  assert.equal(await x(), 0, 'pulled half a slide back: the one before');
  await pull(450, 420);
  assert.equal(await x(), 0, 'a small nudge returns');
  // A row whose items stop only at the first of each group of three (a theme that pages its products three at a time):
  // let go after a pull of less than a group, it went to the nearest item, where the row's own stops then pulled it
  // all the way back, and "dragging does nothing" held the copy (Weingut Fürst's two rows, Shopify round 4,
  // 2026-12-22). The row settles on its own stops: the next group.
  const item = (i) => `<div style="flex:0 0 300px;height:200px;scroll-snap-align:${i % 3 ? 'none' : 'start'};background:hsl(${i * 40},60%,50%)"></div>`;
  await page.setContent(`<!doctype html><body style="margin:0"><div id="row" data-pv-scr='{"id":0,"drag":1}' style="display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;width:900px;height:200px">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(item).join('')}</div>${SCROLLER_SCRIPT}</body>`);
  await page.mouse.move(700, 100); await page.mouse.down(); await page.mouse.move(280, 100, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(1500);
  assert.equal(await x(), 900, 'pulled a little over one item of a row that stops by threes: the next group, not back to the start');
  console.log('scroller drag settle: ok');
} finally { await browser.close(); }
