// The hover pictures leave videos out: a video that moves on while the mouse is over the text laid on it is not that text
// reacting to the mouse (State of Sage's hero collage, 58-site run m8 2026-11-30). A real hover effect still counts.
// Usage: node test-behavior-hover-video.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, REACT } from './behavior.mjs';

// The video's picture changes whenever the mouse moves (a stand-in for a video that happens to move on mid-sweep).
const page = `<!doctype html><title>Home</title><body style="margin:0;background:#fff">
<style>#block-hov{position:absolute;left:600px;top:500px;width:300px;height:120px;background:#eee;font:30px sans-serif}#block-hov:hover{background:#c33}</style>
<section data-section-id="v1" style="position:relative;height:900px"><video id="v" muted autoplay playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
<div id="block-over" style="position:absolute;left:40px;top:100px;width:400px;height:200px;color:#fff;font:40px sans-serif">Brand studio</div>
<div id="block-hov">Hover me</div></section>
<script>var c=document.createElement('canvas');c.width=320;c.height=240;var x=c.getContext('2d'),n=0;x.fillStyle='#234';x.fillRect(0,0,320,240);
document.getElementById('v').srcObject=c.captureStream(30);
addEventListener('mousemove',function(){n=Math.floor(performance.now()/300);x.fillStyle=n%2?'#e94':'#2a4';x.fillRect(0,0,320,240)});setInterval(function(){x.fillRect(0,0,1,1)},50);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const r = await probeBehavior(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
await b.close(); srv.close();
assert.ok((r.hover['block-over'] ?? 0) < REACT, `text over a video doesn't react to the mouse: ${JSON.stringify(r.hover)}`);
assert.ok((r.hover['block-hov'] ?? 0) >= REACT, `a real hover effect still counts: ${JSON.stringify(r.hover)}`);
console.log('behavior-hover-video: ok');
process.exit(0);
