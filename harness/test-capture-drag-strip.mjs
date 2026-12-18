// A strip the page's own code lets visitors pull sideways with the mouse is recorded on every platform, not only
// off Squarespace: a hand-built row on a Squarespace page followed a pull on the live site and not in the copy
// (capture.mjs calls scrollers.mjs for all sites; spot check 2, 2026-12-16, gap row 240). Made-up page, full capture
// with no platform named. Usage: node test-capture-drag-strip.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

delete process.env.PRESERVE_PLATFORM;
const page = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}h1{margin:40px}#strip{display:flex;gap:20px;overflow-x:auto;width:100%;height:260px;user-select:none}
.card{flex:0 0 320px;height:240px;background:#246}.card:nth-child(2n){background:#a52}</style>
<h1>Watch an episode</h1><div id="strip">${'<div class="card"></div>'.repeat(12)}</div><p style="height:900px"></p>
<script>(function(){var s=document.getElementById('strip'),d=null;s.addEventListener('mousedown',function(e){d={x:e.clientX,l:s.scrollLeft}});
addEventListener('mousemove',function(e){if(d)s.scrollLeft=d.l-(e.clientX-d.x)});addEventListener('mouseup',function(){d=null})})();</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvdrag-'));
await capture(`http://127.0.0.1:${srv.address().port}/`, out);
srv.close();
const html = fs.readFileSync(path.join(out, 'rendered-desktop.html'), 'utf8');
const m = html.match(/id="strip"[^>]*data-pv-scr="([^"]+)"|data-pv-scr="([^"]+)"[^>]*id="strip"/);
assert.ok(m, 'the strip is marked as one the copy must move itself');
assert.equal(JSON.parse((m[1] || m[2]).replace(/&quot;/g, '"')).drag, 1, 'and as one a mouse pull moves');
console.log('ok');
process.exit(0);
