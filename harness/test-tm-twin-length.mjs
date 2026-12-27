// A gliding strip made of two or more lists alike, set side by side and each carried along the same way: what shows
// repeats once they have gone the distance from one list to the next. Sapporo's row of social photos (Webflow,
// 2026-12-25) is three lists of photos, each alone in a wrapper of its own, 14,976 px long and moved at 125 px a
// second: two minutes to the jump back, far past the watch, so the row was saved standing still and the copy held
// for it. The distance to the twin is the repeat, with no wait, and every list of the row gets one mark: one speed.
// A strip with no twin is still watched for its jump back as before.
// Usage: node test-tm-twin-length.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedMotion } from './capture.mjs';
const b = await launch();
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const pic = (n) => `<img src="${px}#${n}" style="width:100px;height:40px;flex:none;background:#${n}${n}${n}">`;
const list = `<div class="wrap" style="flex:none"><div class="list" style="display:flex;width:max-content;will-change:transform">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'a', 'b', 'c'].map(pic).join('')}</div></div>`;
const run = async (lists, env) => {
  if (env) process.env.PRESERVE_OFF = env; else delete process.env.PRESERVE_OFF;
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  // (The jump back is 100 minutes off: nothing the watch could see.)
  await p.setContent(`<!doctype html><body style="margin:0"><div style="height:100px"></div><div style="overflow:hidden;width:600px;display:flex">${list.repeat(lists)}</div>
<script>var t0=performance.now();(function f(){var t=(performance.now()-t0)/1000;[].forEach.call(document.querySelectorAll('.list'),function(e){e.style.transform='translate3d(-'+((t*200)%1200000)+'px,0,0)'});requestAnimationFrame(f)})()</script></body>`);
  const t0 = Date.now(); await timedMotion(p, { hover: false });
  const c = await p.evaluate(() => [[...document.querySelectorAll('.list')].map((e) => JSON.parse(e.getAttribute('data-pv-tick') || 'null')), document.querySelectorAll('[data-preserve-tm-tw]').length]);
  await p.close(); delete process.env.PRESERVE_OFF; return [...c, Date.now() - t0];
};
const [T, left, ms] = await run(3);
assert.ok(T.every((c) => c && c.k === 'x' && c.v < 0 && Math.abs(c.p - 1200) <= 1), 'each of the three lists is marked with the distance to its twin: ' + JSON.stringify(T));
assert.ok(new Set(T.map((c) => c.v)).size === 1, 'and all three have one speed: ' + JSON.stringify(T.map((c) => c.v)));
assert.equal(left, 0, 'no working mark is left in the page');
// One list alone has no twin to read: nothing is made up.
const [one] = await run(1);
assert.ok(one.every((c) => !c), 'a strip with no twin is not given a repeat it does not show: ' + JSON.stringify(one));
// The rule off: as before, no repeat within the watch.
const [off] = await run(3, 'tickTwinLen');
assert.ok(off.every((c) => !c), 'off: ' + JSON.stringify(off));
await b.close();
console.log('tm twin length: ok (' + ms + ' ms)');
