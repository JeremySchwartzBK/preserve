// A section background drawing that the site hides (display:none) while its section is off screen is still kept: the
// page sits wherever the header's look is saved when drawings are photographed, so a drawing above that was skipped and
// the copy showed a plain band (capture.mjs canvasStills; The Garret Group's top section, 2026-11-28).
// Usage: node test-capture-canvas-asleep.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { canvasStills } from './capture.mjs';

// A drawing at the top that hides off screen, photographed with the page scrolled down.
const page = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}
section{position:relative;height:300px}canvas{position:absolute;left:0;top:0;width:100%;height:100%}.pad{height:6000px;background:#fff}</style>
<section><div class="section-background"><canvas id="c" width="800" height="300"></canvas></div></section><div class="pad"></div>
<script>var c=document.getElementById('c'),g=c.getContext('2d'),l=g.createLinearGradient(0,0,0,300);l.addColorStop(0,'#000');l.addColorStop(1,'#eee');g.fillStyle=l;g.fillRect(0,0,800,300);
new IntersectionObserver(function(es){c.style.display=es[es.length-1].isIntersecting?'block':'none'}).observe(c.parentNode);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsleep-'));
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const [l, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const p = await browser.newPage({ viewport: vp });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(() => scrollTo(0, 3000)); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('c')).display), 'none', `${l}: the site hid its drawing`);
  const info = {};
  await canvasStills(p, out, l, info);
  const c = await p.evaluate(() => { const c = document.getElementById('c'); return { f: c.getAttribute('data-preserve-canvas'), box: c.getAttribute('data-preserve-cbox'), d: c.style.display, y: scrollY }; });
  assert.ok(c.f && c.f.endsWith('.png'), `${l}: the hidden drawing's photo is kept`);
  assert.equal(c.box, '0.000,0.000,100.000,100.000', `${l}: placed over its whole section`);
  assert.equal(c.d, 'none', `${l}: the site's own hiding is left as it was`);
  assert.equal(c.y, 3000, `${l}: the page stays where it was`);
  const st = await sharp(path.join(out, 'stills', c.f)).stats();
  assert.ok(st.channels[0].max - st.channels[0].min > 100, `${l}: the photo shows the drawing`);
  await p.close();
}
await browser.close();
srv.close();
console.log('capture-canvas-asleep: ok');
process.exit(0);
