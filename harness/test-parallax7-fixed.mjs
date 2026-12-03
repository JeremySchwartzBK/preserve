// Squarespace's fixed parallax items (desktop) follow the page as Squarespace moves them: with their section while it
// is on screen, parked off to the left otherwise, the picture inside moving half the scroll distance. The recorded
// scroll samples swept One Mag's last picture in diagonally between samples (Jeremy's review 2026-11-30).
// Usage: node test-parallax7-fixed.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { PARALLAX7_SCRIPT } from './build.mjs';

const html = `<!doctype html><style>body{margin:0}.it{position:fixed;overflow:hidden}.wr{position:absolute;left:0;right:0;top:0;background:#c96}</style>
<div style="height:1500px"></div><section data-parallax-original-element data-parallax-id="p1" style="height:500px"></section><div style="height:1500px"></div>
<div class="it" data-parallax-item data-parallax-id="p1" data-pv-scroll="x"><div class="wr" data-parallax-image-wrapper data-pv-scroll="y"></div></div>${PARALLAX7_SCRIPT}`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.setContent(html); await p.waitForTimeout(200);
assert.equal(await p.evaluate(() => document.querySelectorAll('[data-pv-scroll]').length), 0, 'recorded samples dropped for fixed items');
const at = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(150); return p.evaluate(() => { const it = document.querySelector('.it').getBoundingClientRect(), s = document.querySelector('section').getBoundingClientRect(), f = getComputedStyle(document.querySelector('.wr')).transform; return { dx: Math.round(it.left), dy: Math.round(it.top - s.top), st: Math.round(s.top), f }; }); };
const off = await at(0);
assert.ok(off.dx < -1000, 'parked off to the left while its section is off screen: ' + JSON.stringify(off));
for (const y of [1000, 1300, 1600]) {
  const r = await at(y);
  assert.equal(r.dx, 0, `${y}: on screen with its section`);
  assert.equal(r.dy, 0, `${y}: moves with its section`);
  const ty = r.f === 'none' ? 0 : +r.f.match(/-?[\d.e-]+/g)[5];
  assert.ok(Math.abs(ty - (-r.st / 2)) < 1, `${y}: picture moved half the distance: ${ty} vs ${-r.st / 2}`);
}
await b.close();
console.log('parallax7 fixed: ok');
process.exit(0);
