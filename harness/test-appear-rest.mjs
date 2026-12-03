// A block with a resting pose of its own (turned, larger, moved) and an animation that plays as it comes into view:
// the copy plays the appear into that pose and rests there, as live, where Squarespace adds turns and shifts to the
// resting ones and multiplies sizes and fades (capture.mjs markBlockAppears, build.mjs APPEAR_SCRIPT and HOVER_FX_CSS).
// Found while building Air Skydiving Club's block animations: such a block rested plain in the copy (gap 109, 2026-12-03).
// Usage: node test-appear-rest.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markBlockAppears } from './capture.mjs';
import { HOVER_FX_CSS, APPEAR_SCRIPT } from './build.mjs';

const q = (value, unit) => ({ value, unit });
const pose = (rot, scale, opacity, x = 0, y = 0) => ({ rotation: { z: q(rot, 'deg') }, scale: { x: q(scale, '%'), y: q(scale, '%') }, opacity: q(opacity, '%'), offset: { x: q(x, 'px'), y: q(y, 'px') } });
const block = (id, json) => `<div class="fe-block" id="${id}"><script type="application/json" data-block-animations>${JSON.stringify(json)}</script><div class="in"></div></div>`;
const appear = (start) => ({ trigger: 'appear', triggerElement: 'self', action: 'plays', appearPoint: 'bottom', duration: 0.2, delay: 0, ease: 'linear', transforms: [start] });
const page = `<!doctype html><style>body{margin:0;height:3000px;position:relative}.fe-block{position:absolute;top:1500px;width:300px;height:200px}.in{width:100%;height:100%;background:#36c}#tilt{left:100px}#plain{left:600px}#still{left:1000px}</style>
${block('tilt', { transforms: pose(10, 110, 100, 40, 0), animations: [appear(pose(0, 50, 0, 0, 100))] })}
${block('plain', { transforms: pose(0, 100, 100), animations: [appear(pose(0, 50, 0, 0, 100))] })}
${block('still', { transforms: pose(-5, 100, 100), animations: [appear(pose(0, 100, 100))] })}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const cap = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await cap.setContent(page);
assert.equal(await cap.evaluate(markBlockAppears), 2, 'two appears to play (the third starts at rest)');
const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
await cap.close();
assert.ok(/id="tilt"[^>]*data-pv-rest/.test(saved) && /id="still"[^>]*data-pv-rest/.test(saved), 'resting poses kept');
assert.ok(!/id="plain"[^>]*data-pv-rest/.test(saved), 'a block that rests plain is left plain');
const copy = saved.replace('</body>', HOVER_FX_CSS + APPEAR_SCRIPT + '</body>');

const rd = (p, id) => p.evaluate((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { x: r.x + r.width / 2 + scrollX, y: r.y + r.height / 2 + scrollY, w: r.width, o: +getComputedStyle(e).opacity }; }, id);
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m} (${a} vs ${b})`);
const tilted = (k) => k * (300 * Math.cos(Math.PI / 18) + 200 * Math.sin(Math.PI / 18));
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await p.setContent(copy); await p.waitForTimeout(100);
// Before it appears: the start added to the resting pose (half size of a tenth larger, hidden, a hundred lower, shifted 40).
let r = await rd(p, 'tilt'); assert.equal(r.o, 0, 'hidden before it appears'); near(r.w, tilted(0.55), 0.6, 'starts at half its resting size, tilted'); near(r.y, 1700, 0.6, 'starts lower'); near(r.x, 290, 0.6, 'with its resting shift');
await p.evaluate(() => scrollTo(0, 1100)); await p.waitForTimeout(2000);
r = await rd(p, 'tilt'); assert.equal(r.o, 1, 'shown'); near(r.w, tilted(1.1), 0.6, 'rests tilted and a tenth larger'); near(r.y, 1600, 0.6, 'rests in place'); near(r.x, 290, 0.6, 'keeps its resting shift');
r = await rd(p, 'plain'); assert.equal(r.o, 1); near(r.w, 300, 0.5, 'plain block rests plain'); near(r.y, 1600, 0.5, 'plain block rests in place');
r = await rd(p, 'still'); near(r.w, 300 * Math.cos(Math.PI / 36) + 200 * Math.sin(Math.PI / 36), 0.6, 'a block with nothing to play still rests turned');
await p.close();
// Less motion asked for: nothing plays, every block in its resting pose.
{ const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const m = await c.newPage(); await m.setContent(copy); await m.waitForTimeout(100);
  const z = await rd(m, 'tilt'); assert.equal(z.o, 1); near(z.w, tilted(1.1), 0.6, 'resting pose for visitors who ask for less motion'); near(z.x, 290, 0.6, 'resting shift'); }
await browser.close();
console.log('appear-rest: ok');
