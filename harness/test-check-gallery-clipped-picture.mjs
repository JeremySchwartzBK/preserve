// A picture waiting beside the one that shows, cut off by its own card, is not a blank slide: the browser rightly never
// loads it until it slides in, and the check counted it because its place overlapped the row (Cranks & Coffee's
// product cards, each a small slideshow, Shopify round 2). One that shows and never draws still counts.
// Usage: node test-check-gallery-clipped-picture.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM;
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { probeGalleries } = await import('./check.mjs');

const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#36c"/></svg>');
const page = (second) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shop</title><style>body{margin:0}
.carousel{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory}.card{flex:0 0 200px;height:300px;scroll-snap-align:start}
.pics{display:flex;width:200px;height:200px;${second ? '' : 'overflow:hidden'}}.pics img{flex:0 0 200px;width:200px;height:200px}</style>
<div class="shopify-section" id="shopify-section-template--1__row"><div class="carousel">${[1, 2, 3, 4, 5, 6].map((i) => `<div class="card"><div class="pics"><img src="${PIC}"><img src="/missing-${i}.jpg"></div>card ${i}</div>`).join('')}</div></div>
<div style="height:1200px"></div>`;
const srv = http.createServer((q, r) => { if (/missing/.test(q.url)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url === '/shows')); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}/`;
try {
  const cut = await probeGalleries(b, u, 'mobile');
  assert.equal(cut.length, 1, JSON.stringify(cut));
  assert.equal(cut[0].blankSlides, 0, 'a picture cut off by its card is not a blank slide: ' + JSON.stringify(cut[0]));
  const shows = await probeGalleries(b, u + 'shows', 'mobile');
  assert.ok(shows[0]?.blankSlides > 0, 'one that shows and never draws still counts: ' + JSON.stringify(shows[0]));
  console.log('check gallery clipped picture: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await b.close(); srv.close(); }
process.exit(0);
