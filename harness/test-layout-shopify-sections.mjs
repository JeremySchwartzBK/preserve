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
// A long section with no named parts inside (a whole home page built as one section: Element Matcha) is split into
// the parts its markup shows, named by where they sit, the same on both sides.
const one = (h2) => `<!doctype html><title>Shop</title><style>body{margin:0;font:16px sans-serif}.a{height:700px;background:#234}.b{height:${h2}px;background:#eee}.c{height:900px}</style>
<main><section id="shopify-section-template--1__home" class="shopify-section"><style>.x{}</style><div class="wrap"><div class="a"><h1 style="color:#fff">New season</h1></div><div class="b"><p>Our story</p></div><div class="c"><p>Journal</p></div></div></section></main>`;
const srv2 = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(one(q.url.includes('short') ? 300 : 600)); }).listen(0);
await new Promise((o) => srv2.once('listening', o));
const u2 = `http://127.0.0.1:${srv2.address().port}`;
const live2 = await probeLayout(b, `${u2}/live`), short2 = await probeLayout(b, `${u2}/short`, { isCopy: true });
const part = 'el:#shopify-section-template--1__home > div:nth-of-type(1) > div:nth-of-type(2)';
assert.ok(live2.blocks[part]?.leaf, `the long section is split into its parts (${Object.keys(live2.blocks || {}).join(' | ')})`);
const d2 = compareLayout(live2, short2)['part-size-differs'].filter((f) => f.leaf);
assert.deepEqual(d2.map((f) => f.at.blockId), [part], `the short part is found and named (${JSON.stringify(d2)})`);
await b.close(); srv.close(); srv2.close();
console.log('layout-shopify-sections: ok');
process.exit(0);
