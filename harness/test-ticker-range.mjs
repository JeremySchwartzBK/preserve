// A strip that slides sideways forever stays between one repeat to the left and none, both ways, starting where it was
// saved: one sliding rightwards ran a whole repeat right of where it was saved and left a growing gap on its left, so
// most of Breathpod's second testimonial row was off screen (Jeremy's review, 2026-11-30).
// Usage: node test-ticker-range.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { TICKER_SCRIPT } from './build.mjs';
const strip = (id, v, at) => `<div style="overflow:hidden;width:400px"><div id="${id}" data-pv-tick='{"k":"x","v":${v},"p":1640,"hp":0}' style="width:3280px;height:20px;transform:translateX(${at}px)"></div></div>`;
const b = await launch();
const p = await b.newPage();
await p.setContent('<body style="margin:0">' + strip('right', 29.15, -1538.5) + strip('left', -29.76, -300) + TICKER_SCRIPT + '</body>');
const r = await p.evaluate(() => ['right', 'left'].map((id) => {
  const a = document.getElementById(id).getAnimations()[0], ks = a.effect.getKeyframes().map((k) => +k.transform.match(/-?[\d.]+/)[0]);
  const T = a.effect.getComputedTiming(), at = ks[0] + (ks[1] - ks[0]) * (T.progress ?? 0);
  return { ks, at: Math.round(at) };
}));
await b.close();
for (const x of r) for (const k of x.ks) assert.ok(k <= 0.01 && k >= -1640.01, `stays between a repeat to the left and none: ${JSON.stringify(r)}`);
assert.ok(r[0].ks[1] > r[0].ks[0] && r[1].ks[1] < r[1].ks[0], `each goes its own way: ${JSON.stringify(r)}`);
assert.ok(Math.abs(r[0].at + 1538.5) < 3 && Math.abs(r[1].at + 300) < 3, `each starts where it was saved: ${JSON.stringify(r)}`);
console.log('ticker-range: ok');
