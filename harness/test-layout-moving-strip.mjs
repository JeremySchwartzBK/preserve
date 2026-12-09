// A part that travels by itself (a strip of repeated words running across the page) isn't reported as sitting in a
// different place: it is somewhere else at every moment on both pages. A still part that really moved is still
// reported. Girlfriend's "Loved by over 860,000 customers" strip (first Shopify round, 2026-12-09).
// Usage: node test-layout-moving-strip.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const page = (delay, pad) => `<!doctype html><title>Home</title><style>body{margin:0}@keyframes run{to{transform:translateX(-4000px)}}
.strip{display:flex;width:max-content;animation:run 20s linear infinite;animation-delay:${delay}s}.strip div{width:400px;height:60px;flex:none}
.still{width:300px;height:200px;margin-left:${pad}px;background:#ccd}</style>
<section data-section-id="s1" style="overflow:hidden;width:1200px"><div class="strip">${Array.from({ length: 20 }, () => '<div data-block-id="word">Loved by over 860,000 customers</div>').join('')}</div></section>
<section data-section-id="s2" style="width:1200px;height:240px"><div data-block-id="card" class="still">A card that stands still in its section</div></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('copy-moved') ? page(-9, 500) : q.url.includes('copy') ? page(-9, 0) : page(0, 0)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`), copy = await probeLayout(b, `${u}/copy`, { isCopy: true }), moved = await probeLayout(b, `${u}/copy-moved`, { isCopy: true });
await b.close(); srv.close();
assert.equal(live.blocks.word?.moves, true, 'the strip is seen to travel: ' + JSON.stringify(live.blocks.word) + (live.error || ''));
assert.ok(!live.blocks.card?.moves);
assert.deepEqual(compareLayout(live, copy)['part-moved'], [], 'a travelling strip has no place to compare');
const m = compareLayout(live, moved)['part-moved'];
assert.equal(m.length, 1, 'a still part that moved is still reported: ' + JSON.stringify(m));
console.log('layout-moving-strip: ok');
process.exit(0);
