// Scrolling text (Squarespace's Marquee block) keeps its size and shows every word in the copy, even when the capture
// saw some copies of the words hidden: Squarespace hides the ones off screen. Our stand-in measured those as zero long,
// shrank Frankly Good Coffee's "seen at..." strip to two thirds (words ran into the pictures between them), and would
// have slid the hidden ones past as gaps (Nov 29 showcase re-run).
// Usage: node test-build-marquee-hidden.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MOTION_SCRIPT } from './build.mjs';

const items = ['seen at...', '*', 'pop-up grocer', '*', 'the goods mart', '*'];
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1440, height: 800 } });
const head = `<style>body{margin:0;font:60px sans-serif}</style>`;
// Each item's length in this font, as Squarespace wrote it into the path at capture.
await page.setContent(`${head}<svg width="2000" height="100"><text>${items.map((t) => `<tspan>${t}</tspan>`).join('')}</text></svg>`);
const len = await page.evaluate(() => [...document.querySelectorAll('tspan')].map((t) => t.getComputedTextLength()));
const gap = 34, xs = []; let x = 0;
for (let r = 0; r < 3; r++) len.forEach((l) => { xs.push(x); x += l + gap; });
const tspans = xs.map((x, i) => `<tspan class="Marquee-svg-text" x="${x}"${i < 4 ? ' style="display: none;"' : ''}>${items[i % items.length]}</tspan>`).join('');
const copy = `${head}<div class="Marquee" data-animation-speed="1" data-animation-direction="left"><svg class="Marquee-svg" style="height: 95px; transform: translateY(9.5px); overflow: visible;" width="1440">
<path class="Marquee-path" d="M-550,62.89 L2200,62.89" stroke-dasharray="${len.map((l) => `${l} ${gap}`).join(' ')}" id="mq"></path>
<text><textPath class="Marquee-svg-text" href="#mq" startOffset="-500">${tspans}</textPath></text>
<text><textPath class="Marquee-svg-group" visibility="hidden" href="#mq">${items.map((t) => `<tspan class="Marquee-svg-text">${t}</tspan>`).join('')}</textPath></text></svg></div>${MOTION_SCRIPT}`;
await page.goto('about:blank'); await page.setContent(copy); await page.waitForTimeout(500);
const st = await page.evaluate(() => ({ h: parseFloat(document.querySelector('svg.Marquee-svg').style.height), hidden: [...document.querySelectorAll('textPath.Marquee-svg-text tspan')].filter((t) => getComputedStyle(t).display === 'none').length, x4: parseFloat(document.querySelectorAll('textPath.Marquee-svg-text tspan')[4].getAttribute('x')) }));
await b.close();
assert.ok(Math.abs(st.h - 95) < 2, `the strip keeps its height: ${st.h}`);
assert.ok(Math.abs(st.x4 - xs[4]) < 2, `and its spacing: ${st.x4} vs ${xs[4]}`);
assert.equal(st.hidden, 0, 'every copy of the words is shown');
console.log('build marquee hidden: ok');
process.exit(0);
