// A custom cursor (Fils de Graphiste's, Nov 28 re-run: a small button drawn under the pointer) is left out of the hover
// pictures, so blocks it passes over don't read as reacting to the mouse, by a different amount on the live page and in
// the copy. A real hover effect is still caught, and a copy whose cursor no longer follows the mouse still fails.
// Usage: node test-behavior-cursor.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior } from './behavior.mjs';

const page = (cursor) => `<!doctype html><title>Home</title><style>body{margin:0;font:40px sans-serif}
.blk{position:absolute;width:300px;height:200px;background:#eee}#block-hov:hover{background:#c33}
#cur{position:fixed;left:0;top:0;width:60px;height:60px;border-radius:50%;background:#123;pointer-events:none;z-index:9}</style>
<div class="blk" id="block-a" style="left:40px;top:60px">ARCHIVES</div><div class="blk" id="block-b" style="left:480px;top:300px">STORE</div>
<div class="blk" id="block-hov" style="left:900px;top:80px;height:320px">HOVER</div>
${cursor ? `<button id="cur"></button><script>addEventListener('mousemove',function(e){var c=document.getElementById('cur');c.style.transform='translate('+(e.clientX-30)+'px,'+(e.clientY-30)+'px)'})</script>` : ''}`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(!q.url.includes('nocursor'))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
const live = await probeBehavior(b, `${base}/live`, 'desktop');
assert.equal(live.followers, 1, `the cursor is found (${live.followers}) ${live.error || ''}`);
for (const k of ['block-a', 'block-b']) assert.ok((live.hover[k] || 0) < 0.04, `${k} doesn't read as reacting to the mouse (${live.hover[k]})`);
assert.ok(live.hover["block-hov"] >= 0.3, `the real hover effect is still caught (${live.hover["block-hov"]}) ${JSON.stringify(live.hover)}`);
const copy = await probeBehavior(b, `${base}/copy`, 'desktop', { isCopy: true });
assert.deepEqual(compareBehavior(live, copy, 'desktop')['hover-effect-lost'], [], 'a copy with the same cursor loses nothing');
const bare = await probeBehavior(b, `${base}/nocursor`, 'desktop', { isCopy: true });
assert.ok(compareBehavior(live, bare, 'desktop')['hover-effect-lost'].some((x) => /follows the mouse/.test(x.detail)), 'a copy whose cursor is gone fails');
await b.close(); srv.close();
console.log('behavior-cursor: ok');
process.exit(0);
