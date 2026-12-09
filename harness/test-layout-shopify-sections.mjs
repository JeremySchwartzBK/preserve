// A Shopify page names its parts as sections (<div id="shopify-section-..." class="shopify-section">), not as
// Squarespace's blocks. The part-by-part check compares them: a section that comes out a different height in the
// Preserve is found and named by its id, and a page whose sections match has nothing to report (first Shopify round,
// 2026-12-09: the check compared only the header and footer, and pinned everything else on "the whole page").
// Usage: node test-layout-shopify-sections.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const page = (heroH) => `<!doctype html><title>Shop</title><style>body{margin:0;font:16px sans-serif}.hero{height:${heroH}px;background:#234}.grid{height:400px;padding:20px}</style>
<div id="shopify-section-header" class="shopify-section"><header style="height:60px">Shop</header></div>
<main><div id="shopify-section-template--1__hero" class="shopify-section"><div class="hero"><h1 style="color:#fff">New season</h1></div></div>
<div id="shopify-section-template--1__grid" class="shopify-section"><div class="grid"><p>Four products</p></div></div></main>
<div id="shopify-section-footer" class="shopify-section"><footer style="height:120px">About</footer></div>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.includes('short') ? 300 : 600)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`);
const same = await probeLayout(b, `${u}/copy`, { isCopy: true });
const short = await probeLayout(b, `${u}/short`, { isCopy: true });
const hero = 'shopify-section-template--1__hero';
assert.ok(live.blocks[hero] && live.blocks['shopify-section-template--1__grid'], `sections are parts (${Object.keys(live.blocks || {})} ${live.error || ''})`);
assert.ok(live.blocks[hero].leaf, 'a section with no named parts inside is compared whole');
const none = compareLayout(live, same);
assert.deepEqual(Object.values(none).flat(), [], `matching sections: nothing to report (${JSON.stringify(none)})`);
const diff = compareLayout(live, short)['part-size-differs'];
assert.equal(diff.length, 1, `the short hero is found (${JSON.stringify(diff)})`);
assert.equal(diff[0].at.blockId, hero, 'and named by its section');
await b.close(); srv.close();
console.log('layout-shopify-sections: ok');
process.exit(0);
