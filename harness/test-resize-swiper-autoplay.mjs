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
console.log('resize swiper autoplay: ok');
process.exit(0);
