// The still that takes a frame's place stays where the frame was when the frame was held out of the flow
// (embed-still.mjs stillHtml with s.pin; export-static.mjs stillOutOfFlow). Jane Street, held-back custom sites,
// 2026-12-26: the hero film frame is placed 822 px in from its holder's edge by the site's rule for the frame; its
// still, put in the flow, lay over the headline at the holder's left edge. A frame in the flow keeps its in-flow
// still as before.
// Usage: node test-embed-still-out-of-flow.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { heldOutOfFlow, stillHtml } from './embed-still.mjs';

const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="red"/></svg>');
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<!doctype html><body style="margin:0"><style>#hero{position:absolute;left:822px;top:-160px;width:985px;height:700px;border:0}</style>
    <div id="hold" style="position:absolute;left:-268px;top:60px;width:1976px;height:0"><iframe id="hero" src="about:blank"></iframe></div>
    <div style="height:1200px"></div><iframe id="flow" src="about:blank" width="300" height="90" style="display:block;border:0"></iframe></body>`);
  const before = await page.$eval('#hero', (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
  const pin = await page.$eval('#hero', heldOutOfFlow), flow = await page.$eval('#flow', heldOutOfFlow);
  assert.deepEqual(pin, { pos: 'absolute', l: 822, t: -160 }); assert.equal(flow, null);
  // The site's rule names the frame (here by id), so it no longer applies to the still.
  await page.evaluate(([a, b]) => { document.getElementById('hero').outerHTML = a; document.getElementById('flow').outerHTML = b; },
    [stillHtml({ file: PIC, w: 985, h: 700, pin }), stillHtml({ file: PIC, w: 300, h: 90 })]);
  const r = await page.evaluate(() => [...document.querySelectorAll('.preserve-embed-still')].map((e) => { const q = e.getBoundingClientRect(); return [getComputedStyle(e).position, Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)]; }));
  assert.deepEqual(r[0], ['absolute', ...before], 'the still is where the frame was: ' + JSON.stringify(r[0]) + ' vs ' + JSON.stringify(before));
  assert.deepEqual(r[1].slice(0, 2), ['static', 0], 'a frame in the flow keeps an in-flow still: ' + JSON.stringify(r[1]));
  console.log('ok: a still for a frame held out of the flow stays where the frame was');
} finally { await browser.close(); }
