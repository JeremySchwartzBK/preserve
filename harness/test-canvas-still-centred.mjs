// The picture of a canvas that its own style centres over its section ("top: 50%; left: 50%; transform:
// translate(-50%, -50%)") lands on the box the canvas had: the box was measured after that shift, and the shift, left in
// place, moved the picture a second time (Mobility Lab's hero showed only its lower right corner on desktop and
// nothing on a phone; Webflow held-back run, 2026-12-11). lib.mjs canvasStillFill, used by export-static.mjs.
// Usage: node test-canvas-still-centred.mjs
import assert from 'node:assert/strict';
import { launch, canvasStillFill } from './lib.mjs';
const style = 'position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); min-width: 101%; min-height: 101%; height: 100%; width: auto;';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 664 } });
  // The live page: a 16:9 canvas covering a tall phone section, centred by its style.
  await p.setContent(`<!doctype html><body style="margin:0"><div id="s" style="position:relative;height:600px;overflow:hidden"><canvas id="c" width="1920" height="1080" style="${style}"></canvas></div></body>`);
  const live = await p.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(), q = document.getElementById('s').getBoundingClientRect(); return { box: [r.left, r.top, r.width, r.height].map(Math.round), cbox: [r.left - q.left, r.top - q.top].map((v, i) => (100 * v / (i ? q.height : q.width)).toFixed(3)).concat([(100 * r.width / q.width).toFixed(3), (100 * r.height / q.height).toFixed(3)]).join(',') }; });
  assert.ok(live.box[0] < -100 && live.box[2] > 900, `the canvas overhangs the phone section on both sides (${live.box})`);
  const fill = canvasStillFill(style, live.cbox, null);
  await p.setContent(`<!doctype html><body style="margin:0"><div id="s" style="position:relative;height:600px;overflow:hidden"><img id="c" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="${style}${fill};object-fit:fill"></div></body>`);
  const copy = await p.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
  assert.deepEqual(copy, live.box, 'the picture stands where the canvas stood');
  // The site's limits on pictures ("img { max-width: 100% }") do not hold the picture to less than the canvas's box:
  // squeezed to its section's width it stood off the left edge and, loaded only when near the window, never loaded.
  await p.setContent(`<!doctype html><body style="margin:0"><style>img{max-width:100%;height:auto}</style><div id="s" style="position:relative;height:600px;overflow:hidden"><img id="c" loading="lazy" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="${style}${fill};object-fit:fill"></div></body>`);
  const held = await p.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
  assert.deepEqual(held, live.box, "the site's rules for pictures do not squeeze the canvas's picture");
  assert.ok(fill.endsWith(';max-width:none;max-height:none'));
  // Any other transform stays, and so does the picture's place when there is no measured box or the canvas follows the pointer.
  assert.ok(!/transform:none/.test(canvasStillFill('position:absolute;transform:rotate(10deg)', '0,0,100,100', null)), 'a turn is kept');
  assert.equal(canvasStillFill('position:absolute;inset:0', '', null), ';left:0;top:0;width:100%;height:100%;max-width:none;max-height:none');
  assert.equal(canvasStillFill('position:absolute', '0,0,100,100', '{"x":1}'), '');
  assert.equal(canvasStillFill('position:relative', '0,0,100,100', null), '');
  console.log('canvas still centred: ok');
} finally { await b.close(); }
