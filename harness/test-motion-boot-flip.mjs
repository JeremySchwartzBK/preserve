// A part that looks different only in the very first instant, and stands as it settles a moment later, is the page
// putting itself together, not an opening animation: a theme's script switches a class on as it starts and the
// header's backdrop (a pseudo-element) and its links' underlines take their look at once. The live page read as
// having "drawn in" its header, and a copy that opens as the page settles was held for losing it (Kidznbaby,
// Shopify round 4, 2026-12-22). A real opening, still under way a moment in, counts as before.
// Usage: node test-motion-boot-flip.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-boot-flip-'));
const page = (extra, script) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
#bar{position:relative;height:120px}#bar::after{content:"";position:absolute;inset:0;background:#dde;opacity:0}html.js #bar::after{opacity:1}
#menu{display:inline-block;width:400px;height:60px;opacity:0}html.js #menu{opacity:1}#menu{position:relative}html.js #menu::after{content:"";position:absolute;left:0;bottom:0;height:3px;width:100%;background:#000;transform:scaleX(0);transition:transform .3s}#word{position:relative;display:inline-block;width:300px;height:60px}#word::after{content:"";position:absolute;left:0;bottom:0;height:3px;width:0;background:#000}html.js #word::after{width:300px}${extra}</style>
<div id="bar">Shop name <span id="word">Strollers</span> <span id="menu">Prams Cots Toys Clothes</span></div><section>Hero</section><section>More</section>
<script>document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){document.documentElement.classList.add('js')},${script})})</script>`;
fs.mkdirSync(path.join(root, 'flip')); fs.writeFileSync(path.join(root, 'flip', 'desktop.html'), page('', 20));
// The same line, drawn in over 0.6 s: an opening.
fs.mkdirSync(path.join(root, 'draw')); fs.writeFileSync(path.join(root, 'draw', 'desktop.html'), page('#word::after{transition:width .6s linear}#bar::after{transition:opacity .6s linear}', 20));
// The switch 0.6 s in (a script that ran late): still one instant, since the drawn edges have no transition at all.
fs.mkdirSync(path.join(root, 'late')); fs.writeFileSync(path.join(root, 'late', 'desktop.html'), page('', 600));
fs.mkdirSync(path.join(root, 'drawlate')); fs.writeFileSync(path.join(root, 'drawlate', 'desktop.html'), page('#menu{transition:opacity .6s linear}', 600));
const srv = await serve(root), browser = await launch();
try {
  const at = (p) => `http://127.0.0.1:${srv.address().port}/${p}/desktop`;
  const flip = await probeMotion(browser, at('flip'), 'desktop');
  assert.deepEqual(Object.keys(flip.__entrances || {}).filter((k) => /^in:0:/.test(k)), [], 'a look taken in an instant as the page starts is not an opening: ' + JSON.stringify(flip.__entrances));
  const late = await probeMotion(browser, at('late'), 'desktop');
  assert.deepEqual(Object.keys(late.__entrances || {}).filter((k) => /^in:0:/.test(k)), [], 'nor is the same switch when it comes late: ' + JSON.stringify(late.__entrances));
  const drawLate = await probeMotion(browser, at('drawlate'), 'desktop');
  assert.ok(Object.keys(drawLate.__entrances || {}).some((k) => /^in:0:/.test(k)), 'a line drawn in late still counts: ' + JSON.stringify(drawLate.__entrances));
  const draw = await probeMotion(browser, at('draw'), 'desktop');
  assert.ok(Object.keys(draw.__entrances || {}).some((k) => /^in:0:/.test(k)), 'a line drawn in as the page opens still counts: ' + JSON.stringify(draw.__entrances));
  console.log('motion boot flip: ok');
} finally { await browser.close(); srv.close(); }
