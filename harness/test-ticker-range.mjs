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

// A strip whose script slides it by its left and never touches its transform (B2B Lifelikes, Shopify, 2026-12-27) is
// recorded like any other, and the player runs it from left 0 so that it covers its holder all the way round.
process.env.PRESERVE_PLATFORM = 'shopify';
const { timedMotion } = await import('./capture.mjs');
const b2 = await launch();
const words = ['New', 'Offers', 'New', 'Offers', 'New', 'Offers', 'New', 'Offers'].map((w) => `<b style="flex:0 0 200px">${w}</b>`).join('');
const live = `<body style="margin:0"><div style="overflow:hidden;width:600px"><div id="s" style="position:relative;display:flex;width:400px;height:30px;left:-90px">${words}</div></div></body>`;
const run = async (off) => {
  process.env.PRESERVE_OFF = off;
  const q = await b2.newPage({ viewport: { width: 800, height: 600 } }); await q.setContent(live);
  await q.evaluate(() => { let t0 = performance.now(); const s = document.getElementById('s'); (function f(t) { s.style.left = -((90 + (t - t0) * 0.06) % 400) + 'px'; window.__raf = requestAnimationFrame(f); })(t0); });
  await timedMotion(q, { hover: false });
  const mark = await q.evaluate(() => { cancelAnimationFrame(window.__raf); return document.getElementById('s').getAttribute('data-pv-tick'); });
  if (!mark) { await q.close(); return null; }
  await q.setContent(live.replace('<div id="s"', `<div id="s" data-pv-tick='${mark}'`).replace('</body>', TICKER_SCRIPT + '</body>'));
  const o = await q.evaluate(() => { const e = document.getElementById('s'), a = e.getAnimations()[0]; a.pause(); const at = (t) => { a.currentTime = t; return Math.round(e.getBoundingClientRect().left); }; const T = a.effect.getTiming().duration; return { start: at(0), all: [0.1, 0.4, 0.76, 0.99].map((k) => at(T * k)) }; });
  await q.close(); return { c: JSON.parse(mark), ...o };
};
const on = await run('');
assert.ok(on && on.c.k === 'x' && on.c.pr === 'left' && on.c.p === 400 && Math.abs(on.c.v + 60) < 4, `recorded: ${JSON.stringify(on)}`);
assert.ok(Math.abs(on.start + 90) <= 2 && on.all.every((x) => x <= 0 && x >= -401), `starts where it was saved and stays over its holder: ${JSON.stringify(on)}`);
assert.equal(await run('tickByPlace'), null, 'with the rule off it is left frozen, as before');
await b2.close();
console.log('ticker-range: ok');
