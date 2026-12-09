// Squarespace blocks with a resting pose of their own (hidden, turned, larger) that show on hover and follow the
// pointer: the copy rests them as their settings say, shows them on hover, and shifts them after the pointer the way
// the live page does (capture.mjs markBlockHovers, build.mjs HOVER_FX_CSS and TRAIL_SCRIPT). Air Skydiving Club's four
// pictures, hidden until hovered, showed all the time in the copy (2026-12-03). Where Squarespace's script had written
// its motion settings on the block, its own transform rule still worked in the copy and the pose was applied twice
// (hello-world-kosa's Apply Now tab, set to 275deg, came out upside down, gap 115).
// Usage: node test-block-rest.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markBlockHovers } from './capture.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { HOVER_FX_CSS, TRAIL_SCRIPT, buildVariant } from './build.mjs';

const q = (value, unit) => ({ value, unit });
const pose = (rot, scale, opacity, x = 0, y = 0) => ({ rotation: { z: q(rot, 'deg') }, scale: { x: q(scale, '%'), y: q(scale, '%') }, opacity: q(opacity, '%'), offset: { x: q(x, 'px'), y: q(y, 'px') } });
const block = (id, json, st = '') => `<div class="fe-block" id="${id}" data-m-id="m-${id}" style="${st}"><script type="application/json" data-block-animations>${JSON.stringify(json)}</script><div class="in"></div></div>`;
const page = `<!doctype html><style>body{margin:0}.fe-block{position:absolute;top:300px;width:300px;height:200px}.in{width:100%;height:100%;background:#36c}#pic{left:400px}#tilt{left:900px}#plain{left:50px;top:700px}#side{left:400px;top:700px}#shift{left:900px;top:700px}div[data-m-id]{opacity:var(--m-opacity);transform:translate3d(calc(var(--m-offset-x) + var(--m-0-offset-x)),calc(var(--m-offset-y) + var(--m-0-offset-y)),0) rotateZ(var(--m-rotation-z)) scaleX(var(--m-scale-x)) scaleY(var(--m-scale-y))}</style>
${block('pic', { transforms: pose(0, 110, 0), animations: [
  { trigger: 'hover', triggerElement: 'self', duration: 0.2, ease: 'linear', transforms: [pose(0, 100, 100)] },
  { trigger: 'follow', triggerElement: 'self', radius: 100, snapBack: true, duration: 0.1, transforms: [pose(0, 100, 100, 100, 100)] }] })}
${block('tilt', { transforms: pose(10, 100, 100), animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.2, ease: 'linear', transforms: [pose(0, 120, 100)] }] })}
${block('plain', { transforms: pose(0, 100, 100), animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.2, ease: 'linear', transforms: [pose(5, 100, 100)] }] })}
${block('side', { transforms: pose(275, 100, 100), animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.2, ease: 'linear', transforms: [pose(270, 100, 100)] }] }, '--m-0-offset-x: 0px; --m-0-offset-y: 0px; --m-offset-x: 0px; --m-offset-y: 0px; --m-rotation-z: 275deg; --m-scale-x: 1; --m-scale-y: 1; --m-opacity: 1;')}
${block('shift', { transforms: pose(0, 100, 100), animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.2, ease: 'linear', transforms: [pose(5, 100, 100)] }] }, '--m-0-offset-x: 0px; --m-0-offset-y: 40px; --m-offset-x: 0px; --m-offset-y: 0px; --m-rotation-z: 0deg; --m-scale-x: 1; --m-scale-y: 1; --m-opacity: 1;')}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const cap = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await cap.setContent(page);
assert.equal(await cap.evaluate(markBlockHovers), 6, 'five hovers and one follow are read');
const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
await cap.close();
assert.ok(/id="pic"[^>]*data-pv-rest/.test(saved) && /id="pic"[^>]*data-pv-trail/.test(saved) && /id="tilt"[^>]*data-pv-rest/.test(saved));
assert.ok(!/id="plain"[^>]*data-pv-rest/.test(saved), 'a block that rests plain is left plain');
assert.ok(!/id="side"[^>]*--m-rotation-z/.test(saved), "Squarespace's motion settings go where ours stand in");
assert.ok(/id="shift"[^>]*--m-0-offset-y: 40px/.test(saved), 'settings holding a shift ours does not stand in for stay');
const copy = saved.replace('</body>', HOVER_FX_CSS + TRAIL_SCRIPT + '</body>');
// The build adds both as ours, never as the owner's code: later steps leave the owner's code out of some of their
// pictures of the page, and a block hidden at rest then showed in one picture and not the other.
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rest-'));
  for (const f of ['rendered-desktop.html', 'rendered-mobile.html']) fs.writeFileSync(path.join(dir, f), saved);
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
  buildVariant(dir, 'frozen-opt', { hosts: new Set(), siteHost: 'example.com' });
  const built = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', 'desktop.html'), 'utf8');
  for (const id of ['preserve-hover-fx', 'preserve-trail']) { const tag = new RegExp(`<script[^>]*id="${id}"[^>]*>`).exec(built); assert.ok(tag, `${id} is in the built page`); assert.ok(!/data-pv-owner/.test(tag[0]), `${id} is ours, not the owner's`); }
  fs.rmSync(dir, { recursive: true, force: true }); }

const rd = (p, id) => p.evaluate((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, o: +getComputedStyle(e).opacity }; }, id);
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m} (${a} vs ${b})`);
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await p.setContent(copy); await p.waitForTimeout(100);
// At rest: hidden and a tenth larger; the tilted one tilted (its box is wider and taller than 300 by 200).
let r = await rd(p, 'pic'); assert.equal(r.o, 0, 'hidden until hovered'); near(r.w, 330, 0.5, 'rests a tenth larger'); near(r.x, 550, 0.5, 'rests in place');
r = await rd(p, 'tilt'); near(r.w, 300 * Math.cos(Math.PI / 18) + 200 * Math.sin(Math.PI / 18), 0.5, 'rests tilted');
// Pointer on its middle: shown, at its hover size, not shifted.
await p.mouse.move(550, 400); await p.waitForTimeout(600);
r = await rd(p, 'pic'); assert.equal(r.o, 1, 'shown on hover'); near(r.w, 300, 0.5, 'hover size'); near(r.x, 550, 0.5, 'pointer on the middle: no shift');
// Pointer off the middle: shifted by the pointer's share of reach (half the diagonal of the resting box) times the set shift.
const R = Math.hypot(330, 220) / 2;
await p.mouse.move(610, 430); await p.waitForTimeout(600);
r = await rd(p, 'pic'); near(r.x, 550 + 60 / R * 100, 0.6, 'follows across'); near(r.y, 400 + 30 / R * 100, 0.6, 'follows down'); assert.equal(r.o, 1);
// Pointer off the block but within reach: hidden again, still following. Out of reach: back to rest.
await p.mouse.move(550, 400 + 150); await p.waitForTimeout(600);
r = await rd(p, 'pic'); assert.equal(r.o, 0); near(r.y, 400 + 150 / R * 100, 0.6, 'keeps following within reach');
await p.mouse.move(5, 5); await p.waitForTimeout(600);
r = await rd(p, 'pic'); assert.equal(r.o, 0); near(r.x, 550, 0.5, 'back to rest out of reach'); near(r.y, 400, 0.5, 'back to rest out of reach'); near(r.w, 330, 0.5, 'resting size again');
// The tilted block straightens and grows on hover, and tilts back.
await p.mouse.move(1050, 400); await p.waitForTimeout(600); r = await rd(p, 'tilt'); near(r.w, 360, 0.5, 'hover pose replaces the resting one');
await p.mouse.move(5, 5); await p.waitForTimeout(600); r = await rd(p, 'tilt'); near(r.w, 300 * Math.cos(Math.PI / 18) + 200 * Math.sin(Math.PI / 18), 0.5, 'tilts back');
// Turned once, not twice: at 275deg the 300 by 200 box stands on its end (twice would be 190deg, lying flat).
const side = (d) => 300 * Math.abs(Math.cos(d * Math.PI / 180)) + 200 * Math.abs(Math.sin(d * Math.PI / 180));
r = await rd(p, 'side'); near(r.w, side(275), 0.5, 'side tab turned once');
await p.mouse.move(r.x, r.y); await p.waitForTimeout(600); r = await rd(p, 'side'); near(r.w, side(270), 0.5, 'hover turn replaces the resting one');
await p.mouse.move(5, 5); await p.waitForTimeout(600);
await p.close();
// Less motion asked for: the resting pose holds (it is the page's look), nothing follows the pointer.
{ const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const m = await c.newPage(); await m.setContent(copy); await m.waitForTimeout(100);
  assert.equal((await rd(m, 'pic')).o, 0); await m.mouse.move(610, 430); await m.waitForTimeout(300); const z = await rd(m, 'pic'); assert.equal(z.o, 1); near(z.x, 550, 0.5, 'no following for visitors who ask for less motion'); }
await browser.close();
console.log('block-rest: ok');
