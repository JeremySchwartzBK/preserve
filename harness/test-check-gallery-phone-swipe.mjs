// On a phone the check swipes a row with a finger, the way a visitor does: a row the browser scrolls sideways moves
// under a finger and counts as dragging, though a mouse held down on it does nothing. Spence's product row was held
// for "dragging a slideshow does nothing" in its phone copy (first Shopify round, 2026-12-09). Every platform but Squarespace for now.
// Usage: node test-check-gallery-phone-swipe.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM;
process.env.PRESERVE_PLATFORM = 'shopify'; // read when lib.mjs loads (Shopify's row names)
const { launch } = await import('./lib.mjs');
const { probeGalleries } = await import('./check.mjs');

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shop</title><style>body{margin:0}
.carousel{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory}.carousel>div{flex:0 0 260px;height:300px;scroll-snap-align:start;font:60px sans-serif;display:flex;align-items:center;justify-content:center}</style>
<div class="shopify-section" id="shopify-section-template--1__row"><div class="carousel">${['#c33', '#3a6', '#36c', '#c93', '#939', '#399'].map((c, i) => `<div class="slide" style="background:${c}">${i + 1}</div>`).join('')}</div></div>
<div style="height:1200px"></div>`;
// A grid that stays put, on a page a little wider than the screen: the swipe slides the whole page (Detour Coffee,
// Shopify round 2), which says nothing about the grid.
const WIDE = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shop</title><style>body{margin:0}
.carousel{display:flex;gap:10px}.carousel>div{flex:0 0 120px;height:300px;background:linear-gradient(90deg,#c33,#36c)}</style>
<div class="shopify-section" id="shopify-section-template--1__grid"><div class="carousel"><div class="slide"></div><div class="slide"></div><div class="slide"></div></div></div>
<div style="width:520px;height:30px;background:repeating-linear-gradient(90deg,#000 0 20px,#fff 20px 40px)"></div><div style="height:1200px"></div>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/wide' ? WIDE : PAGE); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}/`;
try {
  const shop = await probeGalleries(b, u, 'mobile');
  assert.equal(shop.length, 1, JSON.stringify(shop));
  assert.equal(shop[0].drag, 'pass', 'a finger moves the row: ' + JSON.stringify(shop[0]));
  // Such a page is now held to the phone's own width before it is looked at (lib.mjs phoneRootClip, as every copy's
  // phone page is), so it no longer slides and the grid is seen for what it is: nothing a finger moves.
  const held = await probeGalleries(b, u + 'wide', 'mobile');
  assert.equal(held[0]?.drag, 'fail', 'held to the phone\'s width, the grid does not move: ' + JSON.stringify(held[0]));
  process.env.PRESERVE_OFF = 'phoneRootClip';
  const wide = await probeGalleries(b, u + 'wide', 'mobile');
  delete process.env.PRESERVE_OFF;
  assert.equal(wide[0]?.drag, 'unknown', 'a page that slides sideways says nothing about its grid: ' + JSON.stringify(wide[0]));
  delete process.env.PRESERVE_PLATFORM;
  const other = await probeGalleries(b, u, 'mobile');
  assert.equal(other[0]?.drag, 'fail', 'unchanged on other platforms for now (a mouse drag): ' + JSON.stringify(other[0]));
  console.log('check gallery phone swipe: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await b.close(); srv.close(); }
process.exit(0);
