// The hover pictures leave out drawings that cover a good part of the window: Fils de Graphiste's 3D bird chases the
// pointer across the page, and where it was when each picture was taken read as the links under it reacting (58-site
// run m8, 2026-11-30). A real hover effect still counts, and a small drawing (a button-sized canvas) is still looked at.
// Usage: node test-behavior-hover-canvas.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, REACT } from './behavior.mjs';

// A window-sized drawing that changes whenever the mouse moves (a stand-in for something chasing the pointer).
const page = `<!doctype html><title>Home</title><body style="margin:0;background:#fff">
<style>#block-hov{position:absolute;left:600px;top:500px;width:300px;height:120px;background:#eee;font:30px sans-serif}#block-hov:hover{background:#c33}</style>
<section data-section-id="c1" style="position:relative;height:900px"><canvas id="c" width="1280" height="800" style="position:absolute;left:0;top:0;width:1280px;height:800px;pointer-events:none"></canvas>
<div id="block-over" style="position:absolute;left:40px;top:100px;width:400px;height:200px;color:#000;font:40px sans-serif">Selected projects</div>
<div id="block-hov">Hover me</div></section>
<script>var x=document.getElementById('c').getContext('2d');
addEventListener('mousemove',function(){var n=Math.floor(performance.now()/300);x.clearRect(0,0,1280,800);x.fillStyle=n%2?'#e94':'#2a4';x.fillRect(0,0,500,350)});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const r = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
await b.close(); srv.close();
assert.ok((r.hover['block-over'] ?? 0) < REACT, `text over a big drawing doesn't react to the mouse: ${JSON.stringify(r.hover)}`);
assert.ok((r.hover['block-hov'] ?? 0) >= REACT, `a real hover effect still counts: ${JSON.stringify(r.hover)}`);
console.log('behavior-hover-canvas: ok');
process.exit(0);
