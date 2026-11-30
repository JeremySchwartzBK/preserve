// A block laid over a playing video counts as moving (check.mjs probeMotion): which part of a video changes in a few
// seconds is up to the video (State of Sage, 2026-11-30). One over a video that doesn't play does not.
// Usage: node test-motion-video.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';

// A video that plays but whose picture never changes (a still canvas as its stream), and one that never plays.
const page = (play) => `<!doctype html><body style="margin:0;background:#fff">
<section style="position:relative;height:600px"><video id="v" muted autoplay playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
<div id="block-over" style="position:absolute;left:40px;top:300px;width:300px;height:80px;color:#fff;font:40px sans-serif">Brand studio</div></section>
<div id="block-plain" style="height:200px;font:20px sans-serif">Plain text</div>
<script>var c=document.createElement('canvas');c.width=320;c.height=240;var x=c.getContext('2d');x.fillStyle='#345';x.fillRect(0,0,320,240);
var v=document.getElementById('v');${play ? "v.srcObject=c.captureStream(10);setInterval(function(){x.fillRect(0,0,1,1)},100);" : ''}</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(!q.url.includes('still'))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const on = await probeMotion(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop', { isCopy: true });
const off = await probeMotion(b, `http://127.0.0.1:${srv.address().port}/still`, 'desktop', { isCopy: true });
await b.close(); srv.close();
assert.equal(on['block-over']?.moving, true, `over a playing video: ${JSON.stringify(on['block-over'])}`);
assert.equal(on['block-plain']?.moving, false);
assert.equal(off['block-over']?.moving, false, `over a video that doesn't play: ${JSON.stringify(off['block-over'])}`);
console.log('motion-video: ok');
process.exit(0);
