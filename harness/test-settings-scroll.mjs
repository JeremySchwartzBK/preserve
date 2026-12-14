// A scroll effect whose settings the page carries as data is rebuilt from those settings, not from samples taken at
// the capture window's size: the piece follows the centre of its block through the window (0 at the bottom edge, 100
// at the top) in straight lines between the places its settings name, in window heights, window widths and degrees,
// at any window size; amounts set for a narrower window win there. A block whose settings hold a kind that was never
// measured (a blur) keeps the sampled record.
// Usage: node test-settings-scroll.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markSettingsScroll } from './capture.mjs';
import { SETTINGS_FX_SCRIPT } from './build.mjs';

const cfg = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const marker = (id, t, e) => `<div class="fx" data-subject="#${id}" data-config="${cfg({ id: '#' + id, t: [{ id: 0, t }], e })}"></div>`;
const P = (a, b, c) => [[{ id: 0, value: a }], [{ id: 0, value: b }], [{ id: 0, value: c }]];
const block = (id, top, style = '') => `<div id="${id}" style="position:absolute;left:100px;top:${top}px;width:300px;height:200px"><div class="in" style="${style}">words</div></div>`;
const html = `<!doctype html><style>body{margin:0;height:6000px;position:relative}</style>
${block('a', 1500, 'transform: translateX(91vw);')}${block('b', 2500, 'transform: rotateZ(-180deg);')}${block('c', 3500, 'transform: translateY(40vh) translateX(0vw);')}${block('d', 4500, 'filter: blur(6px);')}${block('gone-elsewhere', 5200)}
<div id="foot">${marker('a', [0, 50, 50, 100], [{ id: 'h', p: P(91, 0, 0) }])}${marker('b', [0, 50, 50, 100], [{ id: 'r', p: P(-180, 0, 180) }])}
<div class="fx" data-subject="#c" data-config="${cfg({ id: '#c', t: [{ id: 0, t: [10, 40, 60, 90] }], e: [{ id: 'v', p: [[{ id: 0, value: 40 }, { id: 3, value: 0 }], [{ id: 0, value: 0 }], [{ id: 0, value: -20 }, { id: 3, value: 0 }]] }] })}"></div>
${marker('d', [0, 50, 50, 100], [{ id: 'b', p: P(0, 0, 6) }])}${marker('not-on-this-page', [0, 50, 50, 100], [{ id: 'v', p: P(40, 0, 0) }])}<div class="fx" data-subject="#a" data-config="not base64 json"></div></div>
<script>window.limits=[{"id":"1","value":"1400"},{"id":"2","value":"1024"},{"id":"3","value":"767"}];</script>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.setContent(html);
assert.equal(await page.evaluate(markSettingsScroll), 3, 'three blocks are read from their settings');
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-pv-sfx]')].map((e) => e.parentElement.id)), ['a', 'b', 'c']);
assert.equal(await page.evaluate(() => document.querySelector('#d [data-pv-sfx], #d[data-pv-sfx-box]')), null, 'a blur was never measured: left to the sampled record');
assert.equal(await page.evaluate(markSettingsScroll), 0, 'a second look changes nothing');
// The copy: same marks, our player in place of the site's code.
await page.evaluate((s) => { const d = document.createElement('div'); d.innerHTML = s; const o = d.querySelector('script'), n = document.createElement('script'); n.textContent = o.textContent; document.body.appendChild(n); }, SETTINGS_FX_SCRIPT);
const tf = async (id, centrePct) => {
  // Put the block's centre centrePct of the way up the window.
  await page.evaluate(([id, pct]) => { const b = document.getElementById(id), top = b.offsetTop, h = b.offsetHeight; scrollTo(0, top + h / 2 - innerHeight * (1 - pct / 100)); }, [id, centrePct]);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate((id) => document.querySelector(`#${id} .in`).style.transform, id);
};
const n = (s) => +/-?[\d.]+/.exec(s)[0];
// Sideways, start to middle: the numbers a live page gave (91 at the start, 73.69 with the centre 9.509 of the way up).
assert.equal(await tf('a', -30), 'translateX(91vw)');
assert.ok(Math.abs(n(await tf('a', 9.509)) - 73.694) < 0.3, 'a straight line from the start amount');
assert.equal(await tf('a', 50), 'translateX(0vw)');
assert.equal(await tf('a', 80), 'translateX(0vw)');
// A turn through all three amounts.
assert.ok(Math.abs(n(await tf('b', 25)) + 90) < 0.5 && Math.abs(n(await tf('b', 75)) - 90) < 0.5 && (await tf('b', 120)) === 'rotateZ(180deg)');
// Places of its own, held between the second and third.
assert.equal(await tf('c', 5), 'translateY(40vh)');
assert.ok(Math.abs(n(await tf('c', 25)) - 20) < 0.3);
assert.equal(await tf('c', 50), 'translateY(0vh)');
assert.ok(Math.abs(n(await tf('c', 75)) + 10) < 0.3);
// Another window size: the same rule, no pixels from the capture.
await page.setViewportSize({ width: 1700, height: 500 });
assert.ok(Math.abs(n(await tf('a', 25)) - 45.5) < 0.3, 'the same at another window size');
// A narrow window: the amounts set for it win.
await page.setViewportSize({ width: 700, height: 800 });
assert.equal(await tf('c', 5), 'translateY(0vh)');
assert.equal(await tf('c', 95), 'translateY(0vh)');
assert.ok(Math.abs(n(await tf('c', 75))) < 0.01);
await browser.close();
console.log('settings-scroll: ok');
