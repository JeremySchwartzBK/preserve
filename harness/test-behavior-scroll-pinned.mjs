// The scroll check pictures a section without the parts pinned over it, however they are named: Goondiwindi Cotton's
// header is a "page-header" in a box that sticks to the top, so it slid over each section between the two pictures and
// a short strip of Instagram pictures read as changing with the scroll (Shopify round 2). A part pinned inside the
// section itself is part of what is pictured and still counts. Usage: node test-behavior-scroll-pinned.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior } from './behavior.mjs';

const PAGE = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}.top{position:sticky;top:0;z-index:5}page-header{display:block;height:80px;background:#fcfbf9;border-bottom:1px solid #000}
section{height:900px;background:#fff}#feed{height:260px;background:repeating-linear-gradient(90deg,#27c 0 200px,#c72 200px 400px)}
#own{position:relative}#own .badge{position:sticky;top:0;height:120px;background:#0a0}</style>
<div class="top"><page-header>GOONDIWINDI</page-header></div>
<section data-section-id="a1"></section><section data-section-id="feed" id="feed"></section>
<section data-section-id="own" id="own"><div class="badge">stays as the section passes</div></section><section data-section-id="a4"></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGE); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const got = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
await b.close(); srv.close();
assert.ok(got.scroll['section:feed'], `the strip is pictured: ${JSON.stringify(got.scroll)} ${got.error || ''}`);
assert.ok(got.scroll['section:feed'].scrolled < 0.05, `and reads as not changing, the pinned header left out: ${JSON.stringify(got.scroll)}`);
assert.ok(got.scroll['section:own']?.scrolled >= 0.05, `a part pinned inside a section still counts: ${JSON.stringify(got.scroll)}`);
console.log('behavior scroll pinned: ok');
process.exit(0);
