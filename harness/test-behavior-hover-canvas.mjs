// The hover pictures leave out drawings that cover a good part of the window: Fils de Graphiste's 3D bird chases the
// pointer across the page, and where it was when each picture was taken read as the links under it reacting (58-site
// run m8, 2026-11-30). A real hover effect still counts, and a small drawing (a button-sized canvas) is still looked at.
// Usage: node test-behavior-hover-canvas.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior, hoverAgain, REACT } from './behavior.mjs';

// A window-sized drawing that changes whenever the mouse moves (a stand-in for something chasing the pointer).
const page = `<!doctype html><title>Home</title><body style="margin:0;background:#fff">
<style>#block-hov{position:absolute;left:600px;top:500px;width:300px;height:120px;background:#eee;font:30px sans-serif}#block-hov:hover{background:#c33}</style>
<section data-section-id="c1" style="position:relative;height:900px"><canvas id="c" width="1280" height="800" style="position:absolute;left:0;top:0;width:1280px;height:800px;pointer-events:none"></canvas>
<div id="block-over" style="position:absolute;left:40px;top:100px;width:400px;height:200px;color:#000;font:40px sans-serif">Selected projects</div>
<div id="block-hov">Hover me</div></section>
<script>var x=document.getElementById('c').getContext('2d');
addEventListener('mousemove',function(){var n=Math.floor(performance.now()/300);x.clearRect(0,0,1280,800);x.fillStyle=n%2?'#e94':'#2a4';x.fillRect(0,0,500,350)});</script>`;
// A button that answers the mouse on both pages, 60 px higher in the copy, where the hover pass's fixed places miss it
// (two sites of a 60-site test, 2026-12-28); two parts share one name, as some builders write them.
const btn = (top, hov = 1) => `<!doctype html><title>Home</title><body style="margin:0;background:#fff"><style>.b{position:absolute;left:310px;top:150px;width:110px;height:56px;background:#111;color:#fff}${hov ? '.b:hover{background:#4af}' : ''}</style>
<section data-section-id="s" style="position:relative;height:900px"><div id="block-same" style="position:absolute;left:700px;top:20px;width:200px;height:50px">Text</div><div id="block-same" style="position:absolute;left:0;top:${top}px;width:500px;height:200px;font:20px sans-serif"><a class="b">Book</a></div></section>`;
const PAGES = { '/btn': btn(160), '/btn-copy': btn(100), '/btn-dead': btn(100, 0) };
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGES[q.url] || page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const r = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
const at = `http://127.0.0.1:${srv.address().port}`;
const [live, copy] = [await probeBehavior(b, at + '/btn', 'desktop'), await probeBehavior(b, at + '/btn-copy', 'desktop', { isCopy: true })];
const again = await hoverAgain(b, at + '/btn-copy', live, ['block-same']), dead = await hoverAgain(b, at + '/btn-dead', live, ['block-same']);
process.env.PRESERVE_OFF = 'hoverAgain'; const off = await hoverAgain(b, at + '/btn-copy', live, ['block-same']); delete process.env.PRESERVE_OFF;
await b.close(); srv.close();
assert.equal(compareBehavior(live, copy, 'desktop')['hover-effect-lost'].length, 1, `the pass alone misses the copy's button: ${JSON.stringify([live.hover, copy.hover])}`);
assert.ok(again['block-same'] >= live.hover['block-same'] / 3, `pointed at again, the copy's button answers: ${JSON.stringify(again)}`);
assert.ok(dead['block-same'] < REACT / 3, `a copy that really lost it still reads as lost: ${JSON.stringify(dead)}`);
assert.deepEqual(off, {}, 'rule off: no second pointing');
assert.ok((r.hover['block-over'] ?? 0) < REACT, `text over a big drawing doesn't react to the mouse: ${JSON.stringify(r.hover)}`);
assert.ok((r.hover['block-hov'] ?? 0) >= REACT, `a real hover effect still counts: ${JSON.stringify(r.hover)}`);
console.log('behavior-hover-canvas: ok');
process.exit(0);
