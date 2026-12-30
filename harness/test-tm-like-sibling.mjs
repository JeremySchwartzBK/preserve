// Two strips of the same kind side by side, gliding at the same speed: the repeat found for one is taken over for the
// other, whichever is looked at first. Uptut's logos run in two such rows; the watch for the first row's jump back used
// up the recorder's time, the second was left without a repeat and was saved standing still beside a gliding one
// (widget-frozen; redo round, 2026-12-25). Here the second row's own jump back is too far off to be seen in the watch,
// so only the first row can give the repeat. A strip at another speed takes nothing over.
// Usage: node test-tm-like-sibling.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedMotion } from './capture.mjs';
const b = await launch();
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const pic = (n) => `<img src="${px}#${n}" style="width:100px;height:40px;flex:none;background:#${n}${n}${n}">`;
const row = (id, pics) => `<div id="${id}" class="row" style="display:flex;width:max-content;will-change:transform">${pics.map(pic).join('')}</div>`;
const run = async (first, speedB) => {
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  const A = row('a', [1, 2, 3, 4, 5, 6, 7, 8, 9, 'a']), B = row('b', ['b', 'c', 'd', 'e', 'f', 1, 3, 5, 7, 9]);
  await p.setContent(`<!doctype html><body style="margin:0"><div style="height:100px"></div><div style="overflow:hidden;width:600px">${first === 'a' ? A + B : B + A}</div>
<script>var t0=performance.now();(function f(){var t=(performance.now()-t0)/1000;
document.getElementById('a').style.transform='translate3d(-'+((t*200)%400)+'px,0,0)';
document.getElementById('b').style.transform='translate3d(-'+((t*${speedB})%400000)+'px,0,0)';requestAnimationFrame(f)})()</script></body>`);
  // The second strip looked at gets what is left of the watch; the test keeps that short.
  await timedMotion(p, { hover: false });
  const c = await p.evaluate(() => ['a', 'b'].map((i) => JSON.parse(document.getElementById(i).getAttribute('data-pv-tick') || 'null')).concat(document.querySelectorAll('[data-preserve-tm-k]').length));
  await p.close(); return c;
};
const [a1, b1, left1] = await run('a', 200);
assert.ok(a1 && Math.abs(a1.p - 400) <= 12, 'the first row gives its own repeat: ' + JSON.stringify(a1));
assert.ok(b1 && b1.p === a1.p && b1.k === 'x' && b1.v < 0, 'the row like it takes the repeat over: ' + JSON.stringify(b1));
assert.equal(left1, 0, 'no working mark is left in the page');
// The far-off row first: it is watched in vain, and takes the repeat over once the row after it has given one.
const [a2, b2, left2] = await run('b', 200);
assert.ok(a2 && b2 && b2.p === a2.p, 'the other way round: ' + JSON.stringify([a2, b2]));
assert.equal(left2, 0, 'no working mark is left in the page');
// Strips alike in one row go at one speed, not each at its own measured one (they drifted into each other: Mini Mad
// Things' message strips, 2026-12-29); where the site's own endless animation states the round, at exactly that speed.
process.env.PRESERVE_PLATFORM = 'shopify';
const [a3, b3] = await run('a', 206);
assert.ok(a3 && b3 && a3.v === b3.v && a3.v < 0, 'one speed for the row: ' + JSON.stringify([a3, b3]));
process.env.PRESERVE_OFF = 'tickRowSpeed';
const [a4, b4] = await run('a', 206);
assert.ok(a4 && b4 && a4.v !== b4.v, 'the rule off: each its own: ' + JSON.stringify([a4, b4]));
delete process.env.PRESERVE_OFF;
const q = await b.newPage({ viewport: { width: 600, height: 500 } });
await q.setContent(`<!doctype html><body style="margin:0"><style>@keyframes go{to{transform:translate(-100%)}}.s{flex:none;width:400px;animation:go 4s linear infinite}</style><div style="display:flex;overflow:hidden;width:600px;margin-top:100px">${[1, 2, 3, 4].map((n) => `<div class="s" style="display:flex">${pic(n)}${pic(5)}</div>`).join('')}</div></body>`);
await timedMotion(q, { hover: false });
const own = await q.evaluate(() => [...document.querySelectorAll('.s')].map((e) => (JSON.parse(e.getAttribute('data-pv-tick') || 'null') || {}).v));
assert.deepEqual(own, [-100, -100, -100, -100], 'the round the site states, exactly');
await b.close();
console.log('tm like sibling: ok');
