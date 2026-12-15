// A strip that glides by itself shows a different slice of its pictures at every moment: the strip's edge cut the
// same 347 px picture to 249 px in the copy and 176 px on the live page, and Beachapalooza's photo strip read as "a
// picture shows at a different size" (2026-12-15). In a part that travels by itself the pictures' whole sizes are
// compared; a picture there that really is another size is still found. Usage: node test-layout-gliding-picture.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="300"><rect width="${w}" height="300" fill="#7a5"/></svg>`);
// x = how far the strip has come, w = the pictures' width, glide = whether it is moving now.
const page = (x, w, glide) => `<!doctype html><title>Home</title><style>body{margin:0;overflow-x:hidden}section{padding:40px 0}
@keyframes go{from{transform:translateX(0)}to{transform:translateX(-10px)}}.row{display:flex;gap:20px;width:max-content;margin-left:${-x}px;${glide ? 'animation:go 60s linear infinite' : ''}}</style>
<section data-section-id="s1"><div style="overflow:hidden"><div class="row">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div id="block-yui_${i}" class="sqs-block image-block"><img src="${pic(w)}" style="display:block;width:${w}px;height:300px"></div>`).join('')}</div></div></section>
<section data-section-id="s2" style="height:900px"><p>Three days of music on the sand.</p></section>`;
const srv = http.createServer((q, r) => { const [x, w, g] = q.url.slice(1).split('-').map(Number); r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(x, w, g)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/170-347-0`), copy = await probeLayout(b, `${u}/98-347-1`, { isCopy: true });
assert.deepEqual(compareLayout(live, copy)['picture-size-differs'], [], 'the same pictures at another moment of the glide');
const big = await probeLayout(b, `${u}/98-450-1`, { isCopy: true });
assert.ok(compareLayout(live, big)['picture-size-differs'].length >= 1, 'a gliding picture of another size is still found');
const still = await probeLayout(b, `${u}/98-347-0`, { isCopy: true });
assert.ok(compareLayout(live, still)['picture-size-differs'].length >= 1, 'a strip that does not move is compared as it shows');
await b.close(); srv.close();
console.log('layout-gliding-picture: ok');
process.exit(0);
