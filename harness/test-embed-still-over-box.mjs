// A frame laid over a box that gets its height from padding (padding-top 56.25%, the frame absolute at 100%): the still
// picture that stands in for it is laid over the box the same way, so the box keeps its height at any width (it came
// out twice as tall: Diane Hill's film, 2026-12-22). A frame in the page's flow keeps the picture in the flow.
// Usage: node test-embed-still-over-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { overBox, stillPlace } from './embed-still.mjs';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.setContent(`<body style="margin:0"><div id="box" style="position:relative;padding-top:56.25%"><iframe id="f" style="border:0;position:absolute;top:0;height:100%;width:100%"></iframe></div>
<div id="flow" style="width:600px"><iframe id="g" width="600" height="300" style="border:0"></iframe></div></body>`);
  const over = await page.$eval('#f', overBox), none = await page.$eval('#g', overBox);
  assert.ok(over && over.t === 0 && over.l === 0 && over.wp === 100 && over.hp === 100, 'the frame over a padded box is seen as such: ' + JSON.stringify(over));
  assert.equal(none, null, 'a frame in the flow is not');
  const h0 = await page.$eval('#box', (e) => e.offsetHeight);
  await page.evaluate(([a, b]) => { for (const [id, st] of [['f', a], ['g', b]]) { const i = document.createElement('img'); i.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="563"/>'; i.setAttribute('style', 'display:block;' + st); document.getElementById(id).replaceWith(i); i.id = id; } },
    [stillPlace({ over, w: 1000, h: 563 }), stillPlace({ over: none, w: 600, h: 300 })]);
  const at = async () => page.evaluate(() => [document.getElementById('box').offsetHeight, document.getElementById('f').offsetHeight, document.getElementById('g').offsetHeight]);
  const [h1, p1, g1] = await at();
  assert.equal(h1, h0, `the box keeps its height: ${h1} vs ${h0}`); assert.equal(p1, h0, 'the picture fills it'); assert.equal(g1, 300, 'the picture in the flow keeps its shape');
  await page.setViewportSize({ width: 500, height: 800 });
  const [h2, p2] = await at(); assert.ok(Math.abs(h2 - 281) <= 1 && p2 === h2, `and at another width: ${h2}, ${p2}`);
  console.log('embed still over box: ok');
} finally { await browser.close(); }
