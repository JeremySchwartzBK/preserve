// A full-screen gallery reel that doesn't follow the finger but moves on a slide once a swipe is let go (Squarespace's
// reel on a phone, borrachito, Nov 30): the capture records it as strip.swipe, and the copy's player steps one slide per
// sideways swipe (build.mjs GALLERY_SCRIPT). The fixture is the reel as saved in that copy, without its player.
// Also: a pop-up that sets its own display with !important on the element is still hidden by the checks' rule
// (lib.mjs OVERLAY_HIDE_CSS; inKind's offer drawer covered every picture of borrachito's live phone page).
// Usage: node test-reel-swipe.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch, PROFILES, OVERLAY_HIDE_CSS } from './lib.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const html = fs.readFileSync(new URL('./fixtures/reel-swipe.html', import.meta.url), 'utf8').replace('<!--player-->', GALLERY_SCRIPT);
assert.match(html, /&quot;swipe&quot;:1/, 'the reel was recorded as answering a swipe');
const b = await launch();
const ctx = await b.newContext(PROFILES.mobile.context);
const page = await ctx.newPage();
await page.setContent(html); await page.waitForTimeout(800);
const shown = () => page.evaluate(() => [...document.querySelectorAll('.gallery-reel-item')].findIndex((e) => { const r = e.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }));
assert.equal(await shown(), 0, 'starts on the first slide');
const cdp = await ctx.newCDPSession(page);
const swipe = async (from, to) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y: 300 }] });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + (to - from) * k / 8, y: 300 }] }); await page.waitForTimeout(25); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1200);
};
await swipe(320, 70);
assert.equal(await shown(), 1, 'a swipe to the left shows the next slide');
await swipe(70, 320);
assert.equal(await shown(), 0, 'a swipe to the right goes back');
// A finger swipe ends with no click: an arrow tapped right after it must still work (its tap did nothing once after a
// swipe on Kintsugi Health's quotes, Dec 10). Clicked from script, since the reel's arrows don't show on a phone.
await swipe(320, 70);
assert.equal(await shown(), 1, 'swiped to the second slide');
await page.evaluate(() => document.querySelector('[data-pv-gal-next]').click()); await page.waitForTimeout(1200);
assert.equal(await shown(), 2, 'an arrow pressed right after a swipe moves on');
await page.setContent(`<div id="pop" style="display:block !important;position:fixed;inset:0;background:red"></div>`);
const hidden = await page.evaluate((css) => { const p = document.getElementById('pop'); p.className = 'x'; const st = document.createElement('style'); st.textContent = css.replace(/^[^{]*/, '#pop'); document.head.appendChild(st); const s = getComputedStyle(p); return s.display === 'none' || s.visibility === 'hidden'; }, OVERLAY_HIDE_CSS);
assert.ok(hidden, 'a pop-up with its own display:block!important is hidden');
await b.close();
console.log('reel swipe: ok');
process.exit(0);
