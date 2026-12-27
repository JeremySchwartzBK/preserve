// What a part does under a resting pointer is not a drag (behavior.mjs probeBehavior, "dragRestsFirst"). With a mouse
// the pointer is still on the part when the check's drag ends; SoccerMaxx's product cards show a second picture under
// it, the grid takes no drag at all, and its copy was held as drag-lost (2026-12-25). The made-up grid's cards change
// colour under the pointer and nothing follows a drag; the row below it really scrolls when dragged. Rule off: the
// hover counts as following the drag, as before.
// Usage: node test-behavior-drag-rests.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';

const cards = '<div class="card"></div>'.repeat(4);
const row = '<div style="flex:0 0 520px;height:200px;background:linear-gradient(90deg,#c33,#33c)"></div>'.repeat(4);
const PAGE = `<!doctype html><html><head><style>body{margin:0}.slider{display:flex;height:320px}.card{flex:1;background:#ddd}.card:hover{background:#136}
.row{display:flex;overflow:hidden;height:200px;cursor:grab}.tall{height:1400px}</style></head><body>
<section id="grid" data-section-id="grid"><div class="slider">${cards}</div></section>
<section id="s1" data-section-id="s1"><div class="row carousel" id="row">${row}</div></section><div class="tall"></div>
<script>var r=document.getElementById('row'),x0=null,l0=0;r.addEventListener('mousedown',function(e){x0=e.clientX;l0=r.scrollLeft;e.preventDefault()});
addEventListener('mousemove',function(e){if(x0!==null)r.scrollLeft=l0-(e.clientX-x0)});addEventListener('mouseup',function(){x0=null});</script></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGE); }).listen(0);
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'dragRestsFirst'; else delete process.env.PRESERVE_OFF;
  const { probeBehavior } = await import('./behavior.mjs');
  const browser = await launch();
  try { return (await probeBehavior(browser, `http://localhost:${srv.address().port}/`, 'desktop')).drag; } finally { await browser.close(); }
};
try {
  let d = await run(false);
  const key = (d, re) => Object.keys(d).find((k) => re.test(k));
  assert.ok(key(d, /grid/) && d[key(d, /grid/)].dragged < 0.02, 'the hover under the resting pointer is not a drag: ' + JSON.stringify(d));
  assert.ok(key(d, /s1/) && d[key(d, /s1/)].dragged > 0.05, 'the row that follows the drag is still found: ' + JSON.stringify(d));
  d = await run(true);
  assert.ok(d[key(d, /grid/)].dragged >= 0.1, 'with the rule off the hover counts as following the drag: ' + JSON.stringify(d));
  console.log('ok: a hover under the resting pointer is not taken for a drag');
} finally { srv.close(); delete process.env.PRESERVE_OFF; }
process.exit(0);
