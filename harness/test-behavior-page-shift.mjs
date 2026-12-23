// A part the page itself moves while the probe looks (a self-playing slideshow above it changing height every few
// seconds) is not a part that reacts to the mouse, nor one that changes as you scroll: Minnie Bird's hero carried the
// whole "get the app" section down 8 px at each slide, and its pictures and shapes read as hover and scroll effects
// lost in the copy, where the hero stood still (Preserve d6886ztw, 2026-12-21). A real hover effect still counts, also
// one that lifts the block it is on (a transform: where the block is laid out doesn't change).
// Usage: node test-behavior-page-shift.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, REACT, SCROLL_REACT } from './behavior.mjs';

const stripes = 'repeating-linear-gradient(0deg,#c30 0 20px,#fd9 20px 40px)';
const page = `<!doctype html><title>Home</title><body style="margin:0;background:#fff">
<section data-section-id="hero" style="background:#fd9"><div id="grow" style="height:300px;transition:height .4s;background:#2a4"></div></section>
<section data-section-id="app" style="position:relative;height:1200px;background:#fff">
<div id="block-phones" style="position:absolute;left:80px;top:40px;width:500px;height:400px;background:${stripes}"></div>
<div id="block-lift" style="position:absolute;left:700px;top:120px;width:300px;height:200px;background:${stripes};transition:transform .1s"></div>
</section><section data-section-id="foot" style="height:1400px;background:#eee"></section>
<style>#block-lift:hover{transform:translateY(-30px)}</style>
<script>var big=false;setInterval(function(){big=!big;document.getElementById('grow').style.height=big?'312px':'300px'},4500);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const r = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
await b.close(); srv.close();
assert.ok((r.hover['block-phones'] ?? 0) < REACT, `a part the page moved doesn't react to the mouse: ${JSON.stringify(r.hover)}`);
assert.ok((r.hover['block-lift'] ?? 0) >= REACT, `a hover that lifts its block still counts: ${JSON.stringify(r.hover)}`);
assert.ok((r.scroll['section:app']?.scrolled ?? 0) < SCROLL_REACT, `a plain section the page moved doesn't change with the scroll: ${JSON.stringify(r.scroll)}`);
console.log('behavior-page-shift: ok', JSON.stringify({ hover: r.hover, scroll: r.scroll['section:app'] }));
process.exit(0);
