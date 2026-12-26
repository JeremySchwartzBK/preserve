// A box that only holds a film is not a strip to drag (behavior.mjs probeBehavior, "dragFilmBox"). The copy's stand-in
// for a background film, a poster and a video where the live page has the player's frame, is a little wider than its
// box; the box "scrolled" in the copy alone, came first in its block and was dragged in place of the slideshow further
// down that the live page's drag had moved. onboard.nl was held as drag-lost on both layouts with a slideshow that
// drags (third Webflow clean test, 2026-12-26). Rule off: the film box is dragged, as before.
// Usage: node test-behavior-drag-film-box.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';

const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const row = '<div style="flex:0 0 240px;height:200px;background:linear-gradient(90deg,#c33,#33c)"></div>'.repeat(4);
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}.row{display:flex;overflow-x:auto;height:200px}.tall{height:1400px}</style></head><body>
<section id="hero" data-section-id="hero"><div class="hide" style="position:relative;height:300px;overflow:hidden"><img alt="" src="${px}" style="position:absolute;top:0;left:-60px;width:calc(100% + 160px);height:100%;background:#369"><video muted style="position:absolute;top:0;left:-60px;width:calc(100% + 160px);height:100%"></video></div></section>
<div class="tall" style="height:600px"></div><section id="s1" data-section-id="s1"><div class="row">${row}</div></section><div class="tall"></div></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGE); }).listen(0);
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'dragFilmBox'; else delete process.env.PRESERVE_OFF;
  const { probeBehavior } = await import('./behavior.mjs');
  const browser = await launch();
  try { return (await probeBehavior(browser, `http://localhost:${srv.address().port}/`, 'mobile')).drag; } finally { await browser.close(); }
};
try {
  const key = (d, re) => Object.keys(d).find((k) => re.test(k));
  let d = await run(false);
  assert.ok(!key(d, /hero/), 'the film\'s box is not dragged: ' + JSON.stringify(d));
  assert.ok(key(d, /s1/) && d[key(d, /s1/)].dragged > 0.05, 'the row that scrolls under the finger still is: ' + JSON.stringify(d));
  d = await run(true);
  assert.ok(key(d, /hero/), 'with the rule off the film\'s box is dragged as a strip: ' + JSON.stringify(d));
  console.log('ok: a box that only holds a film is not dragged as a strip');
} finally { srv.close(); }
process.exit(0);
