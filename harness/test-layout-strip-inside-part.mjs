// A section with a heading and, inside it, a row of brand logos of different widths that glides across by itself.
// The largest logo showing at one moment is not the largest showing at the next, and the part read as "a picture is
// 142×80 px, 213×80 on the live page" although every logo is the same size in both (Workgroup Store, Shopify
// held-back stores, 2026-12-22). The strip's pictures are compared whole, whichever of them is showing; a strip whose
// pictures really are another size is still found. Usage: node test-layout-strip-inside-part.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#57a"/></svg>`);
const W = [142, 135, 142, 80, 142, 128, 213, 142, 135, 142, 80, 142, 128, 213];
// x = how far the strip has come, k = how much larger its pictures are drawn.
const page = (x, k, ours) => `<!doctype html><title>Home</title><style>body{margin:0;overflow-x:hidden}
@keyframes go{from{transform:translateX(0)}to{transform:translateX(-10px)}}.row{display:flex;gap:30px;width:max-content;margin-left:${-x}px;animation:go 60s linear infinite}</style>
<div id="shopify-section-a" class="shopify-section"><h2>Our trusted brands</h2><div style="overflow:hidden;width:600px"><div class="row" ${ours ? `style="animation:none" data-pv-gal='{"id":0,"auto":0,"strip":{"drift":92.6}}'` : ''}>${W.map((w) => `<img src="${pic(w, 80)}" style="height:${80 * k}px">`).join('')}</div></div></div>
<div id="shopify-section-b" class="shopify-section" style="height:900px"><p>Computers built for work.</p></div>`;
const srv = http.createServer((q, r) => { const [x, k, ours] = q.url.slice(1).split('-').map(Number); r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(x, k, ours)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
try {
  process.env.PRESERVE_PLATFORM = 'shopify';
  const live = await probeLayout(b, `${u}/700-1`), copy = await probeLayout(b, `${u}/0-1`, { isCopy: true });
  assert.deepEqual(compareLayout(live, copy)['picture-size-differs'], [], 'the same logos at another moment of the glide');
  const big = await probeLayout(b, `${u}/0-1.5`, { isCopy: true });
  assert.ok(compareLayout(live, big)['picture-size-differs'].length >= 1, 'a strip whose logos are another size is still found');
  // The copy's strip drifted by our gallery player (no stylesheet animation on it) is a gliding strip too.
  const ours = await probeLayout(b, `${u}/0-1-1`, { isCopy: true });
  assert.deepEqual(compareLayout(live, ours)['picture-size-differs'], [], 'a strip our player drifts, at another moment of the glide');
  console.log('layout strip inside part: ok');
} finally { await b.close(); srv.close(); }
