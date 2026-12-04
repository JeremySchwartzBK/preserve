// A fixed header follows the live rules measured on Dec 4 (backbipoc, Mei Wen See, Myrtle Green, Hotel Weekend):
// the scrolled look starts past 10 px of scroll, not at the first pixel; set to "scroll back" it slides away on a
// downward scroll and comes back only after more than 200 px of unbroken upward scroll, not on any upward nudge.
// Usage: node test-header-scroll.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { HEADER_SCRIPT } from './build.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
const doc = (cls) => `<body class="${cls}" style="margin:0"><header class="header" style="position:fixed;top:0;left:0;right:0;height:70px;background:#000"></header><div style="height:6000px"></div>${HEADER_SCRIPT}</body>`;
const st = () => page.evaluate(() => { const h = document.querySelector('header'); return { shrink: h.classList.contains('shrink'), hidden: /translateY/.test(h.style.transform) }; });
const to = async (y, wait = 60) => { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(wait); };

await page.setContent(doc('tweak-fixed-header'));
await to(10); assert.equal((await st()).shrink, false, 'no scrolled look at 10 px');
await to(11); assert.equal((await st()).shrink, true, 'scrolled look past 10 px');
await to(10); assert.equal((await st()).shrink, false, 'and gone again at 10 px');

await page.setContent(doc('tweak-fixed-header tweak-fixed-header-style-scroll-back'));
for (let y = 100; y <= 3000; y += 100) await to(y, 10);
assert.equal((await st()).hidden, true, 'slides away while scrolling down');
let y = 3000;
for (let i = 0; i < 15; i++) { y -= 10; await to(y, 30); }
assert.equal((await st()).hidden, true, 'stays away after 150 px up');
await to(y + 10, 100);
for (let i = 0; i < 15; i++) { y -= 10; await to(y, 30); }
assert.equal((await st()).hidden, true, 'a downward nudge starts the count again');
await page.waitForTimeout(700);
for (let i = 0; i < 10; i++) { y -= 10; await to(y, 30); }
assert.equal((await st()).hidden, true, 'a pause starts the count again');
for (let i = 0; i < 12; i++) { y -= 10; await to(y, 30); }
assert.equal((await st()).hidden, false, 'comes back past 200 px of unbroken upward scroll');
await to(y + 5); assert.equal((await st()).hidden, true, 'any downward scroll hides it again');
await to(5); assert.equal((await st()).hidden, false, 'at the top it always shows');
await b.close();
console.log('header scroll: ok');
process.exit(0);
