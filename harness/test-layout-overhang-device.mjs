// A phone page with a picture wider than the screen gets a wider layout window on the live site (it can be dragged
// sideways), while the copy's window stays the phone's width. Overhang is measured against the device's width on both
// sides: the same picture is the store's own overhang, not a part cut off in the copy; a part that overhangs more in
// the copy is still found (Gaia Baby, Shopify working set, 2026-12-22). Usage: node test-layout-overhang-device.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#57a"/></svg>`);
// w = the picture's width on phones, clip = whether the page clips sideways at its root (as our copies do).
const page = (w, clip) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Home</title><style>${clip ? 'html,body{overflow-x:clip}' : ''}body{margin:0}
.media{position:relative;height:300px}.media img{position:absolute;left:0;top:0;height:300px;width:100%}@media(max-width:700px){.media,.media img{width:${w}px}}</style>
<div id="shopify-section-a" class="shopify-section"><div class="media"><img src="${pic(960, 600)}"></div><h2>Meet Lyra, our first electric recliner.</h2></div>
<div id="shopify-section-b" class="shopify-section" style="height:900px"><p>Real wood furniture.</p></div>`;
const srv = http.createServer((q, r) => { const [w, c] = q.url.slice(1).split('-').map(Number); r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(w, c)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
try {
  process.env.PRESERVE_PLATFORM = 'shopify';
  const live = await probeLayout(b, `${u}/480-0`, { prof: 'mobile' }), copy = await probeLayout(b, `${u}/480-1`, { prof: 'mobile', isCopy: true });
  assert.deepEqual(compareLayout(live, copy)['part-cut-off'], [], 'the store\'s own overhang, the same in the copy');
  const wide = await probeLayout(b, `${u}/600-1`, { prof: 'mobile', isCopy: true });
  assert.ok(compareLayout(live, wide)['part-cut-off'].length >= 1, 'a part that overhangs more in the copy is still found');
  console.log('layout overhang device: ok');
} finally { await b.close(); srv.close(); }
