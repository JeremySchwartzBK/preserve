// An image block set to open in a lightbox does so in the copy, the way Myrtle Green's does live (Dec 4): the picture
// large over a dark screen, fitted inside the window's edges; a click on the picture leaves it open, the X, Escape or a
// click beside it closes it, and the page doesn't scroll behind it.
// Usage: node test-lightbox.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { LIGHTBOX_SCRIPT } from './build.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><rect width="1000" height="1000" fill="#3a6"/></svg>');
await page.setContent(`<body style="margin:0"><div style="height:300px"></div><button data-pv-lightbox-btn="dark" style="display:block;width:300px;height:300px;padding:0;border:0"><img src="${pic}" style="width:100%;height:100%"></button><div style="height:3000px"></div>${LIGHTBOX_SCRIPT}</body>`);
const open = () => page.evaluate(() => !!document.querySelector('[data-pv-lightbox]'));
await page.click('[data-pv-lightbox-btn]'); await page.waitForTimeout(300);
const st = await page.evaluate(() => { const l = document.querySelector('[data-pv-lightbox]'); const im = l.querySelector('img'); const r = im.getBoundingClientRect(); const x = l.querySelector('button').getBoundingClientRect();
  return { op: getComputedStyle(l).opacity, bg: getComputedStyle(l.firstChild).backgroundColor, bgOp: getComputedStyle(l.firstChild).opacity, pic: [r.x, r.y, r.width, r.height], x: [x.right, x.top, x.width], ov: document.body.style.overflow }; });
assert.equal(st.op, '1', 'shown after the fade');
assert.equal(st.bg, 'rgb(0, 0, 0)'); assert.equal(st.bgOp, '0.95', 'a dark screen at 95%');
assert.deepEqual(st.pic, [29, 18, 1382, 864], 'the picture fills the window less 18 px top and bottom and 29 px each side');
assert.deepEqual(st.x, [1411, 18, 24], 'a 24 px X at the top right');
assert.equal(st.ov, 'hidden', 'the page does not scroll behind it');
await page.mouse.click(720, 450); await page.waitForTimeout(300); assert.equal(await open(), true, 'a click on the picture leaves it open');
await page.mouse.click(100, 450); await page.waitForTimeout(300); assert.equal(await open(), false, 'a click beside the picture closes it');
assert.equal(await page.evaluate(() => document.body.style.overflow), '', 'and the page scrolls again');
await page.click('[data-pv-lightbox-btn]'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
assert.equal(await open(), false, 'Escape closes it');
await page.click('[data-pv-lightbox-btn]'); await page.waitForTimeout(300); await page.mouse.click(1399, 30); await page.waitForTimeout(300);
assert.equal(await open(), false, 'the X closes it');
await b.close();
console.log('lightbox: ok');
process.exit(0);
