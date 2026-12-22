// A drawing (svg) inside something pinned to the window is pinned too, though it has no offsetParent to say so: a
// badge of words turning in a circle, which the window's corner brings in once the page is scrolled, read as a part that "slides in" on
// six screens of Escale Designs' live phone page and held a copy that had lost nothing (Shopify reruns, 2026-12-22).
// Usage: node test-motion-pinned-drawing.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-pinned-drawing-'));
fs.mkdirSync(path.join(root, 'site')); const PAGE = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}section:nth-child(odd){background:#eef}</style>
<section>One</section><section>Two</section><section>Three</section><section>Four</section>
<a href="#" id="top" style="position:fixed;right:20px;bottom:20px;width:120px;height:120px;transform:translateX(200px);transition:transform .4s"><svg id="badge" viewBox="0 0 100 100" width="120" height="120" style="animation:turn 9s linear infinite"><circle cx="50" cy="50" r="45" fill="none" stroke="#000" stroke-width="6" stroke-dasharray="20 9"/><rect x="40" y="5" width="20" height="20"/></svg></a>
<style>@keyframes turn{to{transform:rotate(360deg)}}</style>
<script>addEventListener('scroll',function(){document.getElementById('top').style.transform=scrollY>300?'none':'translateX(200px)'},{passive:true})</script>`;
for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(root, 'site', f), PAGE);
const srv = await serve(root), browser = await launch();
try {
  const prof = process.env.PROF || 'mobile'; const r = await probeMotion(browser, `http://127.0.0.1:${srv.address().port}/site/${prof}`, prof);
  assert.deepEqual(Object.keys(r.__entrances || {}), [], 'the pinned badge is not a part that comes in: ' + JSON.stringify(r.__entrances));
  console.log('motion pinned drawing: ok');
} finally { await browser.close(); srv.close(); }
