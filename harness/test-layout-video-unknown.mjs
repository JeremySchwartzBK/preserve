// A video that didn't play on the live page in our browser (Helen Keeble, audit 2026-12-07: the player's "not
// available" message filled the whole wide box) has no known picture size, so a copy showing the video's tall still
// isn't called a picture at a different size. Real pictures at different sizes still are.
// Usage: node test-layout-video-unknown.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const tall = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="270" height="480"><rect width="270" height="480" fill="#7a5"/></svg>');
const page = (what) => `<!doctype html><title>Home</title><style>body{margin:0}section{position:relative;height:900px;padding:40px}
#block-vid{width:830px;height:480px;background:#000}#block-vid video{width:830px;height:480px;display:block}#block-vid img{width:270px;height:480px;display:block;margin:0 auto}</style>
<section data-section-id="s1"><div id="block-vid" class="sqs-block">${
  what === 'broken' ? '<video muted src="/nothing.mp4"></video>' : what === 'wide' ? `<img src="${tall}" style="width:830px">` : `<img src="${tall}">`}</div></section>`;
const srv = http.createServer((q, r) => {
  if (q.url.endsWith('.mp4')) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.slice(1)));
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const copy = await probeLayout(b, `${u}/still`, { isCopy: true });
const broken = await probeLayout(b, `${u}/broken`);
assert.ok(broken.blocks['block-vid']?.picUnknown, `the broken video's size is unknown (${JSON.stringify(broken.blocks['block-vid'])} ${broken.error || ''})`);
assert.deepEqual(compareLayout(broken, copy)['picture-size-differs'], [], 'a live video with no picture is not compared');
const wide = await probeLayout(b, `${u}/wide`);
assert.equal(compareLayout(wide, copy)['picture-size-differs'].length, 1, 'a real picture at a different size still is');
await b.close(); srv.close();
console.log('layout-video-unknown: ok');
process.exit(0);
