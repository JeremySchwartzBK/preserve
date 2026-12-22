// A loader that takes a film's address off the element while it is out of the window (keeping it in "data-src") left
// the copy with empty boxes: the page is saved with most such films out of the window (an Instagram feed app's row
// of short films on Little Cup Coffee, Shopify round 4, 2026-12-22). The address is put back for the copy and a file
// the page never asked for is fetched. A film that has its own address is left alone.
// Usage: node test-capture-emptied-video.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORMS = 'shopify';
const { capture } = await import('./capture.mjs');

const clip = Buffer.alloc(40000, 7); let asked = 0;
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/clips/')) { asked++; r.writeHead(200, { 'content-type': 'video/mp4', 'content-length': clip.length }); return r.end(clip); }
  if (q.url !== '/') { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><title>Shop</title><meta name="viewport" content="width=device-width"><style>body{margin:0}.gap{height:2400px}video{display:block;width:260px;height:460px;background:#ccc}</style>
<h1>Shop</h1><div class="gap"></div>
<div id="row"><video id="a" class="lazy" loop muted playsinline preload="none" data-src="/clips/a.mp4"></video><video id="b" class="lazy" loop muted playsinline preload="none" data-src="/clips/b.mp4"></video></div>
<video id="own" muted playsinline preload="none" src="/clips/own.mp4" data-src="/clips/other.mp4"></video><div class="gap"></div>
<script>/* the loader: an address only while the film is in the window */
var io=new IntersectionObserver(function(es){es.forEach(function(x){var v=x.target;if(x.isIntersecting&&v.id==='a'){v.src=v.getAttribute('data-src')}else{v.removeAttribute('src');try{v.load()}catch(e){}}})});
[].forEach.call(document.querySelectorAll('video.lazy'),function(v){io.observe(v)});</script>`);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const url = `http://127.0.0.1:${srv.address().port}/`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvev-'));
const { info } = await capture(url, out);
const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
for (const l of ['desktop', 'mobile']) {
  const h = fs.readFileSync(path.join(out, `rendered-${l}.html`), 'utf8');
  for (const id of ['a', 'b']) { const tag = (h.match(new RegExp(`<video id="${id}"[^>]*>`)) || [''])[0]; assert.ok(new RegExp(`src="${url}clips/${id}\\.mp4"`).test(tag) && /data-pv-vsrc/.test(tag), `${l}: film ${id} has its address back: ${tag}`); }
  const own = (h.match(/<video id="own"[^>]*>/) || [''])[0]; assert.ok(/own\.mp4/.test(own) && !/data-pv-vsrc/.test(own), `${l}: a film with its own address is left alone: ${own}`);
}
for (const id of ['a', 'b']) { const m = manifest[`${url}clips/${id}.mp4`]; assert.ok(m && m.size === clip.length && !m.partial, `the file of film ${id} is saved whole: ${JSON.stringify(m)}`); }
assert.ok(info.emptiedVideos && info.emptiedVideos.desktop === 2, 'noted in the capture record: ' + JSON.stringify(info.emptiedVideos));
srv.close();
console.log('capture emptied video: ok');
process.exit(0);
