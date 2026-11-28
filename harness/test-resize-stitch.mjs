// The other-widths check's whole-page pictures are put together from window-sized pictures, as a visitor scrolling sees
// the page (2026-11-28, One Mag): a browser's own whole-page picture doesn't scroll the page, and a section
// whose background is laid in by the page's script as it scrolls into view came out black.
// Usage: node test-resize-stitch.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { stitchedShot } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-st-'));
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
// Like Squarespace's moving backgrounds: the section is see-through, and its colour is a layer fixed to the window that
// the page's script lays behind the section as it scrolls into view. Without scrolling, the page behind shows: black.
await page.setContent(`<!doctype html><body style="margin:0;background:#000"><div style="position:relative;z-index:1;height:700px;background:#2a6"></div>
<section id="s" style="position:relative;z-index:1;height:900px"></section><div style="position:relative;z-index:1;height:800px;background:#36c"></div>
<div id="bg" style="position:fixed;left:0;right:0;top:0;height:100vh;background:#f3eee2;display:none"></div>
<script>function f(){var r=document.getElementById('s').getBoundingClientRect();document.getElementById('bg').style.display=r.bottom>0&&r.top<innerHeight?'block':'none'}addEventListener('scroll',f);f()</script></body>`);
const at = async (file, y) => { const { data } = await sharp(file).extract({ left: 200, top: y, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true }); return [...data.slice(0, 3)]; };
await stitchedShot(page, path.join(dir, 'st.png'));
await page.screenshot({ path: path.join(dir, 'fp.png'), fullPage: true });
const m = await sharp(path.join(dir, 'st.png')).metadata();
assert.equal(m.height, 2400, 'the whole page, once: ' + m.height);
assert.deepEqual(await at(path.join(dir, 'st.png'), 1100), [243, 238, 226], 'the section as a visitor sees it');
assert.deepEqual(await at(path.join(dir, 'st.png'), 300), [34, 170, 102], 'top');
assert.deepEqual(await at(path.join(dir, 'st.png'), 2300), [51, 102, 204], 'bottom');
assert.deepEqual(await at(path.join(dir, 'fp.png'), 1100), [0, 0, 0], 'the browser’s own whole-page picture turns it black (what this guards against)');
assert.equal(await page.evaluate(() => scrollY), 0, 'back at the top');
await browser.close();
console.log('resize stitch: ok');
