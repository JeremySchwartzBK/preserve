// Parallax set on an image block (not a section) moves its picture in the copy: the capture notes the block's settings
// the way it does for a section, and the section's script drifts and zooms the picture as the block travels up the
// window (Air Skydiving Club's opening picture, Dec 4; before, the copy held it still).
// A block's effect is measured from where the block enters at the window's bottom, also when the block is on screen as
// the page opens (a section's then starts at the top of the page): a block near the top opened shifted (2026-12-22).
// Usage: node test-block-parallax.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mediaBackgrounds } from './capture.mjs';
import { PARALLAX_SCRIPT } from './build.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#38c"/><circle cx="200" cy="150" r="60" fill="#fff"/></svg>');
await page.setContent(`<body style="margin:0"><div style="height:200px"></div><div class="image-block"><div class="content-fill" style="position:relative;width:800px;height:500px">
<img src="${pic}" data-image-focal-point="0.5,0.5" style="width:100%;height:100%;object-fit:cover;visibility:hidden">
<div class="imageEffectContainer" data-effect='{"type":"parallax","intensity":20,"rotation":90,"zoomStart":2,"zoomEnd":0}'><canvas></canvas></div></div></div><div style="height:3000px"></div></body>`);
const found = await mediaBackgrounds(page, null, '/tmp', {});
const st = await page.evaluate(() => { const im = document.querySelector('img'); return { set: JSON.parse(im.getAttribute('data-pv-parallax') || 'null'), vis: im.style.visibility, canvases: document.querySelectorAll('canvas').length }; });
const off = (process.env.PRESERVE_OFF || '').split(',').includes('blockParallaxStart');
assert.deepEqual(st.set, { a: 20, r: 90, z0: 2, z1: 0, fx: 0.5, fy: 0.5, ...(off ? {} : { b: 1 }) }, 'the block\'s settings are noted on its picture, and that it is a block');
assert.equal(st.vis, 'visible', 'the picture itself is shown');
assert.equal(st.canvases, 0, 'the live drawing is dropped');
await page.addScriptTag({ content: PARALLAX_SCRIPT.replace(/^<script[^>]*>|<\/script>$/g, '') });
const tf = async (y) => { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(100); return page.evaluate(() => document.querySelector('img').style.transform); };
const t0 = await tf(0), t1 = await tf(400);
assert.match(t0, /scale\(1\.\d+\)/, `the picture is enlarged to have room to move: ${t0}`);
assert.notEqual(t0, t1, `and moves as the page scrolls: ${t0} -> ${t1}`);
// On screen when the page opens (200 px down an 800 px window), the block is already part way through its travel from
// the window's bottom, as on live: its picture sits near the middle of its drift, not at the start of it (28 px off).
const ty = Math.abs(+((t0.match(/translate\([^,]+,\s*(-?[\d.]+)px/) || [])[1]));
if (off) assert.ok(ty > 20, `switched off: measured from the top of the page as before: ${t0}`);
else assert.ok(ty < 6, `the block starts where live has it: ${t0}`);
await b.close();
console.log('block parallax: ok', found.parallax);
process.exit(0);
