// A picture that is turned covers a box that depends on its angle of the moment: Detour Coffee's "rotating-image"
// badge measured 312 px in the copy and 248 on the live page, the same 248 px picture at two moments of its turn,
// and read as "a picture shows at a different size" (Shopify round 3). Its laid-out size is compared; a turned
// picture that really is another size is still found. Usage: node test-layout-turned-picture.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}"><rect width="${w}" height="${w}" fill="#7a5"/></svg>`);
const page = (deg, w, svg) => `<!doctype html><title>Home</title><style>body{margin:0}section{height:600px;padding:80px}</style>
<section id="shopify-section-about" class="shopify-section"><p>Good coffee means something different to everyone.</p>
<div class="rotating-image" style="width:${w}px;transform:rotate(${deg}deg)">${svg ? `<svg viewBox="0 0 10 10" style="display:block;width:${w}px;height:${w}px"><rect width="10" height="10" fill="#7a5"/></svg>` : `<img src="${pic(w)}" style="display:block;width:${w}px;height:${w}px">`}</div></section>`;
const srv = http.createServer((q, r) => { const [deg, w, svg] = q.url.slice(1).split('-'); r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(+deg, +w, svg)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
process.env.PRESERVE_PLATFORM = 'shopify';
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/0-248`), copy = await probeLayout(b, `${u}/20-248`, { isCopy: true });
assert.deepEqual(compareLayout(live, copy)['picture-size-differs'], [], 'the same picture at another angle is the same size');
const big = await probeLayout(b, `${u}/20-330`, { isCopy: true });
assert.equal(compareLayout(live, big)['picture-size-differs'].length, 1, 'a turned picture of another size is still found');
// The badge as a drawing (Detour's footer logo is an <svg>, which has no offset size), caught at two angles.
const liveS = await probeLayout(b, `${u}/5-132-svg`), copyS = await probeLayout(b, `${u}/45-132-svg`, { isCopy: true });
assert.deepEqual(compareLayout(liveS, copyS)['picture-size-differs'], [], 'a turned drawing at another angle is the same size');
await b.close(); srv.close();
console.log('layout-turned-picture: ok');
process.exit(0);
