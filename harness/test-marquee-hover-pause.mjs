// Scrolling text set to "pause on hover" stops while the mouse is over it and carries on when it leaves; without the
// setting it keeps sliding (17 of 62 showcase homepages carry the setting; Part A effect review, Dec 3).
// Usage: node test-marquee-hover-pause.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MOTION_SCRIPT } from './build.mjs';

const block = (id, pause) => `<div id="${id}" class="Marquee" data-animation-speed="1" data-animation-direction="left" data-paused-on-hover="${pause}" style="height:100px"><svg class="Marquee-svg" style="height: 95px;" width="1200">
<path class="Marquee-path" d="M0,60 L2400,60" id="p${id}"></path>
<text><textPath class="Marquee-svg-text" href="#p${id}" startOffset="0"><tspan x="0">Hello</tspan><tspan x="300">Hello</tspan><tspan x="600">Hello</tspan></textPath></text>
<text><textPath class="Marquee-svg-group" visibility="hidden" href="#p${id}"><tspan>Hello</tspan></textPath></text></svg></div>`;
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1200, height: 400 } });
await page.setContent(`<style>body{margin:0;font:40px sans-serif}</style>${block('a', 'true')}${block('b', 'false')}${MOTION_SCRIPT}`);
const off = () => page.evaluate(() => ['a', 'b'].map((id) => parseFloat(document.querySelector(`#${id} textPath.Marquee-svg-text`).getAttribute('startOffset'))));
await page.waitForTimeout(300);
await page.mouse.move(600, 50);
await page.waitForTimeout(200);
const s0 = await off(); await page.waitForTimeout(600); const s1 = await off();
assert.equal(s1[0], s0[0], `the paused strip holds still under the mouse: ${s0[0]} -> ${s1[0]}`);
await page.mouse.move(600, 150);
await page.waitForTimeout(200);
const t0 = await off(); await page.waitForTimeout(600); const t1 = await off();
assert.ok(Math.abs(t1[0] - t0[0]) > 10, `it carries on once the mouse leaves: ${t0[0]} -> ${t1[0]}`);
assert.ok(Math.abs(t1[1] - s0[1]) > 10, `a strip without the setting slides under the mouse: ${s0[1]} -> ${t1[1]}`);
await page.mouse.move(600, 50); await page.waitForTimeout(200);
const u0 = await off(); await page.waitForTimeout(500); const u1 = await off();
assert.ok(Math.abs(u1[1] - u0[1]) > 10, `and keeps sliding while hovered: ${u0[1]} -> ${u1[1]}`);
await b.close();
console.log('marquee hover pause: ok');
process.exit(0);
