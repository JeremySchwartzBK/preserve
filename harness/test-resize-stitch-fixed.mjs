// The stitched whole-page picture draws what is pinned to the window (the header) once, at the top, as on the page
// itself, not again at the top of every screen (resize.mjs stitchedShot; We Are Sunnie's header, which hides on the
// way down and comes back on the way up, was in some screens and not others after a resize, Nov 29 showcase re-run).
// Usage: node test-resize-stitch-fixed.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { stitchedShot, zoomBack, FILM_RECTS } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-sf-'));
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 400, height: 600 } });
await page.setContent(`<style>body{margin:0;height:3000px;background:#ddd}header{position:fixed;top:0;left:0;right:0;height:50px;background:#f00}</style><header></header>`);
const file = path.join(dir, 'full.png');
await stitchedShot(page, file);
const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
const redRows = [];
for (let y = 0; y < info.height; y++) { const i = (y * info.width + 200) * info.channels; if (data[i] > 200 && data[i + 1] < 60) redRows.push(y); }
assert.ok(redRows.length > 0 && redRows[0] === 0, 'the header is drawn at the top');
assert.ok(redRows.every((y) => y < 60), `and nowhere else (red at rows ${redRows.filter((y) => y >= 60).slice(0, 3)})`);
assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('header')).visibility), 'visible', 'and is shown again after');
// So is a header that sticks inside a section named for it, on other platforms (Almada, Shopify, 2027-01-01); a film's
// place is known, cut to the box that clips it, and one set by the scroll place is not in the list.
for (const [plat, off] of [['shopify', ''], ['shopify', 'stitchStuckHeader']]) {
  process.env.PRESERVE_PLATFORM = plat; process.env.PRESERVE_OFF = off;
  await page.setContent(`<style>body{margin:0;height:3000px;background:#ddd}.x-header-group{position:sticky;top:0;height:50px;background:#f00}.side{position:sticky;top:0;width:100px;height:60px;background:#00f}</style><div class="x-header-group"><b style="visibility:visible">Shop</b></div><div class="side"></div>`);
  await stitchedShot(page, file); const q = await sharp(file).raw().toBuffer({ resolveWithObject: true }); let red = 0;
  for (let y = 60; y < q.info.height; y++) { const i = (y * q.info.width + 300) * q.info.channels; if (q.data[i] > 200 && q.data[i + 1] < 60) red++; }
  assert.equal(red > 0, !!off, `${off || 'a header that sticks is drawn once'}: ${red}`);
}
delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
await page.setContent('<style>body{margin:0}video{display:block;width:200px;height:300px}</style><div style="height:100px;overflow:hidden"><video></video></div><video data-pv-sfilm="1"></video><video></video>');
assert.deepEqual(await page.evaluate(FILM_RECTS), [{ x: 0, y: 0, w: 200, h: 100 }, { x: 0, y: 400, w: 200, h: 300 }]);
// A phone page wider than its window (SoccerMaxx's slideshow dots, 2026-12-27) is not left zoomed out by the resize.
const phone = await (await b.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true })).newPage();
await phone.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:2000px}i{display:block;width:380px;height:20px;background:#00f}</style><i></i>');
await phone.setViewportSize({ width: 360, height: 700 }); await new Promise((r) => setTimeout(r, 500));
const zoom = () => phone.evaluate(() => +visualViewport.scale.toFixed(3));
process.env.PRESERVE_OFF = 'resizeZoomBack'; await zoomBack(phone); assert.ok(await zoom() < 0.96, 'the rule off: the page stays zoomed out, as before: ' + await zoom());
delete process.env.PRESERVE_OFF; await zoomBack(phone); assert.equal(await zoom(), 1, 'the page is back at its own size');
await b.close();
console.log('resize stitch fixed: ok');
