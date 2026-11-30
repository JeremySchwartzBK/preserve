// A gallery reel marks a picture data-visible while any of it is on screen, and the site's own CSS fades it in from the
// section colour as it slides in. Our strip player now keeps that mark up to date as pictures move, not only at rest
// (Borrachito's back rooms, Jeremy's review 2026-11-30). Fixture: borrachito's phone reel as saved (test-reel-swipe).
// Usage: node test-reel-visible.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch, PROFILES } from './lib.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const html = fs.readFileSync(new URL('./fixtures/reel-swipe.html', import.meta.url), 'utf8').replace('<!--player-->', GALLERY_SCRIPT);
const b = await launch();
const ctx = await b.newContext(PROFILES.mobile.context);
const page = await ctx.newPage();
await page.setContent(html); await page.waitForTimeout(800);
const marks = () => page.evaluate(() => [...document.querySelectorAll('.gallery-reel-item')].map((e) => {
  const r = e.getBoundingClientRect(), q = e.querySelector('[data-visible]');
  return { on: r.right > 1 && r.left < innerWidth - 1, v: q ? q.getAttribute('data-visible') : null };
}));
const ok = (m) => m.every((x) => x.v === null || (x.v === 'true') === x.on);
assert.ok(ok(await marks()), 'at rest, marks match what is on screen: ' + JSON.stringify(await marks()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 300 }] });
for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 - 200 * k / 8, y: 300 }] }); await page.waitForTimeout(25); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
let mid = false;
for (let k = 0; k < 12; k++) {
  await page.waitForTimeout(50);
  const m = await marks();
  if (m.filter((x) => x.on).length > 1) { assert.ok(ok(m), 'while moving, every picture on screen is marked visible: ' + JSON.stringify(m)); mid = true; }
}
assert.ok(mid, 'two pictures were on screen at once during the slide');
await page.waitForTimeout(1200);
assert.ok(ok(await marks()), 'after the slide, marks match what is on screen: ' + JSON.stringify(await marks()));
await b.close();
console.log('reel visible: ok');
process.exit(0);
