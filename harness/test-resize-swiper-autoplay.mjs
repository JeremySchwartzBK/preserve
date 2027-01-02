// The size check at other widths leaves a Swiper that plays by itself out of the live-against-copy comparison, as it
// does our own timed slideshows: the copy keeps time with the live one, and the two pictures land either side of a
// change (De Bildung Academie's fading hero, a slide every 6.5 s: the first screen read as 58% different at 1024 wide;
// Webflow, 2026-12-11). Its place and size still count, and a carousel that only moves when asked is compared as before.
// Usage: node test-resize-swiper-autoplay.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rsw-'));
const page = (colour, cfg, attr = 'data-pv-swiper') => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;font:20px sans-serif}
.hero{height:600px}.slide{height:600px}</style>
<div class="hero swiper"${cfg ? ` ${attr}='${cfg}'` : ''}><div class="slide" style="background:${colour}"></div></div>
<section style="background:#48f;height:400px"></section>`;
fs.mkdirSync(path.join(dir, 'live'));
// Live is on its second slide (green); the copy on its first (red).
fs.writeFileSync(path.join(dir, 'live', 'index.html'), page('#3a6'));
const run = async (name, cfg, attr) => {
  fs.mkdirSync(path.join(dir, name));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, name, l + '.html'), page('#c33', cfg, attr));
  const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
  const r = (await resizeCheck(`${base}/live/index.html`, `${base}/${name}`, path.join(dir, 'out-' + name), { widths: { desktop: [1024] } })).desktop[0];
  srv.close(); return r;
};
const auto = await run('auto', '{"id":0,"effect":"fade","autoplay":6500}');
assert.ok(auto.firstScreen.pct < 3 && auto.slideshowsLeftOut === 1, `a self-playing Swiper is left out: ${JSON.stringify(auto.firstScreen)}`);
const still = await run('still', '{"id":0,"effect":"slide","autoplay":0}');
assert.ok(still.firstScreen.pct > 50, `one that only moves when asked is compared as before: ${JSON.stringify(still.firstScreen)}`);
// A row that slides along by itself (our strip with a drift) is never at the same point live and in the copy.
const drift = await run('drift', '{"id":0,"auto":0,"strip":{"drift":23.9}}', 'data-pv-gal');
assert.ok(drift.firstScreen.pct < 3 && drift.slideshowsLeftOut === 1, `a self-moving row is left out: ${JSON.stringify(drift.firstScreen)}`);
const row = await run('row', '{"id":0,"auto":0,"strip":{"drift":0}}', 'data-pv-gal');
assert.ok(row.firstScreen.pct > 50, `a row that stays put is compared as before: ${JSON.stringify(row.firstScreen)}`);
// A row that steps along on a timer (a theme's hero built as a scrolling row; Tilezone, 2026-12-22) is the same case.
const scr = await run('scr', '{"id":0,"auto":5500,"autoBy":"n:1"}', 'data-pv-scr');
assert.ok(scr.firstScreen.pct < 3 && scr.slideshowsLeftOut === 1, `a row that steps along by itself is left out: ${JSON.stringify(scr.firstScreen)}`);
const scr0 = await run('scr0', '{"id":0,"drag":1}', 'data-pv-scr');
assert.ok(scr0.firstScreen.pct > 50, `a row that only moves when asked is compared as before: ${JSON.stringify(scr0.firstScreen)}`);
// Slides of different heights: live stands on a short one, the copy on one 220 px taller, and all below moves by it, at 360
// wide further than the comparison lines up by itself (Dos Foxes, 2026-12-30).
{ const cols = ['#c33', '#3a6', '#48f', '#fc0', '#222', '#a3c', '#0aa', '#f80'];
  const tall = (h, attr) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}</style><div style="height:${h}px;background:#888" ${attr}></div>${Array.from({ length: 16 }, (_, i) => `<div style="height:${60 + (i * 37) % 90}px;background:${cols[(i * 5 + (i >> 3)) % 8]}"></div>`).join('')}`;
  const gal = (h2) => `data-pv-gal='${JSON.stringify({ id: 1, auto: 8000, steps: [[['v', 'height: 420px; left: 0px;', '', 0]], [['v', `height: ${h2}px; left: 0px;`, '', 0]]] })}'`;
  fs.mkdirSync(path.join(dir, 'live3')); fs.writeFileSync(path.join(dir, 'live3', 'index.html'), tall(200, ''));
  const at = async (name, h2, off) => {
    fs.mkdirSync(path.join(dir, name)); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, name, l + '.html'), tall(420, gal(h2)));
    const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`; process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off;
    const r = (await resizeCheck(`${base}/live3/index.html`, `${base}/${name}`, path.join(dir, 'out-' + name), { widths: { mobile: [360] } })).mobile[0];
    delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF; srv.close(); return r.fullPage.pct; };
  const ok = await at('tall', 200), off = await at('talloff', 200, 'widthsSlideHeights'), same = await at('tallsame', 420);
  assert.ok(ok < 8, `the slides' own heights are allowed for: ${ok}`); assert.ok(off > 15, `that rule off: ${off}`); assert.ok(same > 15, `slides all as tall: the difference counts: ${same}`); }
console.log('resize swiper autoplay: ok');
process.exit(0);
