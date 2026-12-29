// Two ways a row of pictures reads as "a picture shows at a different size" when every picture is the same size on
// both sides (Hikeep, Shopify round 5, 2026-12-26). One: a strip gliding by itself whose pictures load only as they
// come into the window, so the largest one drawn on the live page is not the largest in the copy, where all of them
// are loaded. Two: a row running past the side of the window whose first pictures are not drawn yet on the live
// page, so the largest one showing there is a slice at the window's edge. Neither is held; a strip or a row whose
// pictures really are another size still is. Usage: node test-layout-strip-loads-late.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#57a"/></svg>`);
// A word mark, wide and low, among square badges that are larger by area. late = the badges are not drawn yet.
const S = [[150, 150], [370, 42], [120, 150], [150, 150], [370, 42], [120, 150], [150, 150], [370, 42]];
const strip = (late, k, still) => `<div id="shopify-section-a" class="shopify-section"><h2>Smart, strong, speed</h2><div style="overflow:hidden;width:900px"><div class="row${still ? ' still' : ''}">${S.map(([w, h]) => (late && h > 100 ? `<img style="width:0;height:0">` : `<img src="${pic(w, h)}" style="width:${w * k}px;height:${h * k}px">`)).join('')}</div></div></div>`;
// Three cards, the third cut by the side of the window. late = the first two pictures are not drawn yet.
const row = (late, w) => `<div id="shopify-section-c" class="shopify-section"><h2>Blog posts</h2><div style="display:flex;gap:30px;margin-left:20px;overflow-x:auto;width:calc(100vw - 20px)">${[0, 1, 2].map((i) => `<div style="flex:none;width:${w}px;height:400px">${late && i < 2 ? '' : `<img src="${pic(w, 400)}" style="width:${w}px;height:400px;display:block">`}</div>`).join('')}</div></div>`;
// A row of logos stepped along on a timer, one showing at a time; at = which.
const turning = (at, k) => `<div id="shopify-section-d" class="shopify-section"><h2>As seen in</h2><div data-pv-gal='{"id":0,"auto":4000}' style="overflow:hidden;width:160px"><div style="display:flex;width:max-content;transform:translateX(${-160 * at}px)">${[[130, 36], [100, 76], [150, 36]].map(([w, h]) => `<div style="flex:none;width:160px"><img src="${pic(w, h)}" style="width:${w * k}px;height:${h * k}px"></div>`).join('')}</div></div></div>`;
const page = (what, late, k) => `<!doctype html><title>Home</title><style>body{margin:0;overflow-x:hidden}
@keyframes go{from{transform:translateX(0)}to{transform:translateX(-10px)}}.row{display:flex;gap:30px;align-items:center;width:max-content;animation:go 60s linear infinite}.still{animation:none}</style>
${what === 's' ? strip(late, k) : what === 'p' ? strip(late, k, 1) : what === 't' ? turning(late, k) : row(late, k)}
<div id="shopify-section-b" class="shopify-section" style="height:900px"><p>Bikes built for streets and trails.</p></div>`;
// A part far down that grows once it has come into the window; held = a sign-up pop-up keeps the page still.
const grows = (held) => `<!doctype html><title>Home</title><style>body{margin:0}.held{position:fixed;width:100%;overflow:hidden;height:100vh}</style><body${held ? ' class="held"' : ''}>
<div id="shopify-section-a" class="shopify-section" style="height:2600px"><p>Bikes built for streets and trails.</p></div>
<div id="shopify-section-b" class="shopify-section"><h2>Riding guides</h2><div id="g" style="height:140px"></div></div><div id="shopify-section-c" class="shopify-section" style="height:900px"><p>About the shop.</p></div>
${held ? '<div class="klaviyo-form klaviyo-popup" role="dialog" aria-modal="true" style="position:fixed;inset:0;z-index:9999;background:#fff"><h2>Get 10% off</h2><input type="email" placeholder="Email"><button aria-label="Close">x</button></div>' : ''}
<script>new IntersectionObserver((l)=>{if(l.some((x)=>x.isIntersecting))g.style.height='600px'}).observe(g)</script>`;
const srv = http.createServer((q, r) => { const [what, late, k] = q.url.slice(1).split('-'); r.writeHead(200, { 'content-type': 'text/html' }); r.end(what === 'g' ? grows(+late) : page(what, +late, +k)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const diff = (l, c) => compareLayout(l, c)['picture-size-differs'];
try {
  process.env.PRESERVE_PLATFORM = 'shopify';
  const live = await probeLayout(b, `${u}/s-1-1`), copy = await probeLayout(b, `${u}/s-0-1`, { isCopy: true });
  assert.deepEqual(diff(live, copy), [], 'a strip with some pictures not loaded yet on the live page');
  process.env.PRESERVE_OFF = 'picGlideAmong';
  assert.ok(diff(live, copy).length >= 1, 'with the rule off the strip is held again');
  delete process.env.PRESERVE_OFF;
  const big = await probeLayout(b, `${u}/s-0-1.5`, { isCopy: true });
  assert.ok(diff(live, big).length >= 1, 'a strip whose pictures are another size is still found');

  // A live page held still by its own pop-up is walked once the pop-up is gone, so a part that grows as it is reached
  // has its real size (Little Big Bikes, 2026-12-28).
  const size = (l, c) => compareLayout(l, c)['part-size-differs'].length, free = await probeLayout(b, `${u}/g-0-1`, { isCopy: true });
  assert.equal(size(await probeLayout(b, `${u}/g-1-1`), free), 0, 'a part of a page held by a pop-up has its real size');
  process.env.PRESERVE_OFF = 'layoutWalkFreed';
  assert.ok(size(await probeLayout(b, `${u}/g-1-1`), free) >= 1, 'with the rule off the part is held again');
  delete process.env.PRESERVE_OFF;

  // The live strip is standing still when it is read (it runs only in the window) and has pictures not drawn yet.
  const liveP = await probeLayout(b, `${u}/p-1-1`);
  assert.deepEqual(diff(liveP, copy), [], 'a strip standing still on the live page with some pictures not loaded yet');
  process.env.PRESERVE_OFF = 'picGlideOneSide';
  assert.ok(diff(liveP, copy).length >= 1, 'with the rule off the standing strip is held again');
  delete process.env.PRESERVE_OFF;
  assert.ok(diff(liveP, big).length >= 1, 'against a standing strip, pictures of another size are still found');

  const liveR = await probeLayout(b, `${u}/r-1-600`), copyR = await probeLayout(b, `${u}/r-0-600`, { isCopy: true });
  assert.deepEqual(diff(liveR, copyR), [], 'a row whose first pictures are not drawn yet on the live page');
  process.env.PRESERVE_OFF = 'picEdgeWhole';
  assert.ok(diff(liveR, copyR).length >= 1, 'with the rule off the row is held again');
  delete process.env.PRESERVE_OFF;
  const wide = await probeLayout(b, `${u}/r-0-900`, { isCopy: true });
  assert.ok(diff(liveR, wide).length >= 1, 'a row whose pictures are another size is still found');

  // The same row of logos at another step of its round.
  const t0 = await probeLayout(b, `${u}/t-0-1`), t1 = await probeLayout(b, `${u}/t-1-1`, { isCopy: true });
  assert.deepEqual(diff(t0, t1), [], 'a row stepping on a timer, met at another logo');
  process.env.PRESERVE_OFF = 'picRowTurn';
  assert.ok(diff(t0, t1).length >= 1, 'with the rule off it is held');
  delete process.env.PRESERVE_OFF;
  assert.ok(diff(t0, await probeLayout(b, `${u}/t-1-1.5`, { isCopy: true })).length >= 1, 'logos of another size are still found');
  console.log('layout strip loads late: ok');
} finally { await b.close(); srv.close(); }
