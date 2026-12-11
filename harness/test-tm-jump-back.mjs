// A strip that runs its length and jumps back to the start, with no repeated items to measure a repeat from, and with
// its items a box down from the part that moves (Zalcore's client logos: a Webflow interaction slides a wrapper whose
// only child is a list of 22 different pictures; held-back run 2, 2026-12-11). It was saved frozen where it stood,
// far enough along that the phone's band was empty. The recorder now watches for the jump and takes the distance it
// covers as the repeat; and where items do repeat as bare pictures, the repeat is where the first picture comes again,
// not the gap to the second. Usage: node test-tm-jump-back.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedMotion } from './capture.mjs';
const b = await launch();
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const pic = (n) => `<img src="${px}#${n}" style="width:100px;height:40px;flex:none;background:#${n}${n}${n}">`;
const run = async (pics, speed, span) => {
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  await p.setContent(`<!doctype html><body style="margin:0"><div style="height:100px"></div><div style="overflow:hidden;width:600px">
<div id="w" style="will-change:transform"><div style="display:flex;width:max-content">${pics.map(pic).join('')}</div></div></div>
<script>var t0=performance.now();(function f(){var x=((performance.now()-t0)/1000*${speed})%${span};document.getElementById('w').style.transform='translate3d(-'+x+'px,0,0)';requestAnimationFrame(f)})()</script></body>`);
  await timedMotion(p, { hover: false });
  const c = await p.evaluate(() => JSON.parse(document.getElementById('w').getAttribute('data-pv-tick') || 'null'));
  await p.close(); return c;
};
// Ten different pictures, sliding 400 px and starting over.
const jump = await run([1, 2, 3, 4, 5, 6, 7, 8, 9, 'a'], 200, 400);
assert.ok(jump && jump.k === 'x' && jump.v < 0 && Math.abs(jump.p - 400) <= 12, 'the jump back gives the repeat: ' + JSON.stringify(jump));
// Five pictures twice over, moving one set's width: the repeat is one set (500), found without waiting for the jump.
const twice = await run([1, 2, 3, 4, 5, 1, 2, 3, 4, 5], 100, 500);
assert.ok(twice && twice.p === 500, 'bare pictures that repeat: ' + JSON.stringify(twice));
await b.close();
console.log('tm jump back: ok');
