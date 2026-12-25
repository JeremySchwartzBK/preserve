// The hover check's waiting picture follows a block the page carried while we waited (behavior.mjs,
// "idleFollowsShift"). On a page whose slideshow changes height often, the change fell between the still picture and
// the waiting one, every block below read as "moves by itself" and was dropped, and the hover pass came back empty:
// a real hover effect was not seen at all. It is how test-behavior-page-shift failed twice running on the slow test
// machines once the pass before it took three seconds longer (2026-12-25). Here the page changes every 1.3 s, so the
// change falls inside the wait on any machine. Rule off: the pass is empty, as before.
// Usage: node test-behavior-idle-shift.mjs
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
<script>var big=false;setInterval(function(){big=!big;document.getElementById('grow').style.height=big?'312px':'300px'},1300);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const r = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
process.env.PRESERVE_OFF = 'idleFollowsShift';
const off = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
delete process.env.PRESERVE_OFF;
await b.close(); srv.close();
assert.ok((r.hover['block-phones'] ?? 0) < REACT, `a part the page moved doesn't react to the mouse: ${JSON.stringify(r.hover)}`);
assert.ok((r.hover['block-lift'] ?? 0) >= REACT, `the hover that lifts its block is seen though the page keeps shifting: ${JSON.stringify(r.hover)}`);
assert.ok(off.hover['block-lift'] == null, `rule off: the block is dropped as moving by itself (the old behaviour): ${JSON.stringify(off.hover)}`);
console.log('behavior-idle-shift: ok', JSON.stringify(r.hover));
process.exit(0);
