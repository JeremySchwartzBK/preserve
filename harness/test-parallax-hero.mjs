// A parallax section already on screen when the page opens (a hero) starts its effect at the top of the page and
// finishes as it leaves the window, as live does; measured from its entry at the window's bottom, it started half way
// through and moved at about half the live speed (Ballroom at the Reserve, Dec 7). A section further down is unchanged.
// And a picture whose parent box has no height is measured from its own size (first copies, 2026-12-26).
// Usage: node test-parallax-hero.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PARALLAX_SCRIPT } from './build.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1000, height: 800 } });
const cfg = JSON.stringify({ a: 0, z0: 0, z1: 50 }).replace(/"/g, '&quot;');
const sec = (id) => `<section id="${id}" style="height:600px;position:relative"><div style="position:absolute;inset:0"><img data-pv-parallax="${cfg}" style="width:100%;height:100%;display:block" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div></section>`;
await page.setContent(`<body style="margin:0">${sec('hero')}<div style="height:1400px"></div>${sec('low')}<div style="height:1600px"></div>${sec('empty').replace('position:absolute;inset:0', 'height:0').replace('display:block', 'display:block;position:absolute;left:0;top:0')}<div style="height:1600px"></div>${PARALLAX_SCRIPT}</body>`);
// Zoom from 0 to 50%: scale 1/(1-0.5p), so progress p = 2 - 2/scale.
const prog = (id) => page.evaluate((id) => { const m = getComputedStyle(document.querySelector(`#${id} img`)).transform.match(/matrix\(([^,]+)/); return 2 - 2 / parseFloat(m[1]); }, id);
const at = async (y) => { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(80); };
await at(0);
assert.ok(Math.abs(await prog('hero')) < 0.01, `the hero starts at the start of its effect: ${await prog('hero')}`);
await at(300);
assert.ok(Math.abs(await prog('hero') - 0.5) < 0.01, `half way through when half scrolled past: ${await prog('hero')}`);
await at(600);
assert.ok(Math.abs(await prog('hero') - 1) < 0.01, `done as it leaves the window: ${await prog('hero')}`);
// The lower section (top at 2000): from its entry at the window's bottom (scroll 1200) to its exit (scroll 2600).
await at(1900);
assert.ok(Math.abs(await prog('low') - 0.5) < 0.01, `a section further down is as before: ${await prog('low')}`);
// A picture whose parent box has no height (it is placed from the section) is measured from its own size: top at
// 4200, so half way at scroll 4100. From the empty box it would already be done there.
await at(4100);
assert.ok(Math.abs(await prog('empty') - 0.5) < 0.01, `a picture in a box with no height is measured from its own size: ${await prog('empty')}`);
await page.evaluate(() => { window.__pvPxBox0 = 1; dispatchEvent(new Event('resize')); });
assert.ok(Math.abs(await prog('empty') - 0.5) > 0.1, `switch off: measured from the empty box, as before: ${await prog('empty')}`);
await b.close();
console.log('parallax hero: ok');
process.exit(0);
