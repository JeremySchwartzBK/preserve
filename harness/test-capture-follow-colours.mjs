// The glow that follows the pointer keeps its two colours whichever way the section names them: a hex name (newer
// pages) or hue, saturation and lightness (older ones). A hex name used to give no colour, both ends came out as the
// section's text colour, and the copy's background went black the first time the pointer moved (capture.mjs
// canvasStills; gap rows 233 and 235). Made-up page. Usage: node test-capture-follow-colours.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

const gen = (a, b) => JSON.stringify({ backgroundMode: 'generative', generative: { type: 'gradient', gradientType: 'radial', radialGradientFollowCursor: true, radialGradientRadius: 70, startColor: a, endColor: b } }).replace(/"/g, '&quot;');
const sec = (id, a, b) => `<section data-current-styles="${gen(a, b)}"><div class="section-background"><canvas id="${id}" width="800" height="300"></canvas></div></section>`;
const page = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;color:#111}section{position:relative;height:300px}canvas{position:absolute;left:0;top:0;width:100%;height:100%}</style>
${sec('hex', { type: 'CUSTOM_COLOR', customColor: '#030891' }, { type: 'CUSTOM_COLOR', customColor: '#30CAF9' })}
${sec('hsl', { customColor: { hue: 0, saturation: 100, lightness: 50 } }, { customColor: { hue: 120, saturation: 100, lightness: 25 } })}
<script>for(const id of ['hex','hsl']){const c=document.getElementById(id),g=c.getContext('2d'),l=g.createRadialGradient(400,150,0,400,150,400);l.addColorStop(0,'#30caf9');l.addColorStop(1,'#030891');g.fillStyle=l;g.fillRect(0,0,800,300)}</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvfol-'));
await capture(`http://127.0.0.1:${srv.address().port}/`, out);
srv.close();
const html = fs.readFileSync(path.join(out, 'rendered-desktop.html'), 'utf8');
const got = [...html.matchAll(/data-preserve-follow="([^"]+)"/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"')));
assert.equal(got.length, 2, 'both glows are noted');
assert.deepEqual([got[0].c0, got[0].c1], ['rgb(3, 8, 145)', 'rgb(48, 202, 249)'], 'hex names are read');
assert.deepEqual([got[1].c0, got[1].c1], ['rgb(255, 0, 0)', 'rgb(0, 128, 0)'], 'hue, saturation and lightness still are');
console.log('ok');
process.exit(0);
