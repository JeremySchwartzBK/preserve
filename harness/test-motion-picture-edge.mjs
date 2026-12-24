// A page whose stylesheet gives every picture an empty ::before, with pictures that load late. A picture
// draws no such edge, but it was passed over only while loading, so the edge "appeared" as each picture arrived and
// the live page read as having entrances the copy had lost (Little Cup Coffee, Shopify working set, 2026-12-23).
// A heading whose line really is drawn in still counts. Usage: node test-motion-picture-edge.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-picedge-'));
const svg = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c}"/></svg>`);
const page = (line) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}img::before,img::after{content:"";display:block;width:100%}
section{height:900px;padding:40px}.tile{position:relative;width:300px;height:300px;display:inline-block}.tile img{position:absolute;inset:0;width:300px;height:300px}
h2{position:relative;display:inline-block}${line ? 'h2::after{content:"";position:absolute;left:0;bottom:-4px;height:3px;width:0;background:#000;transition:width .5s}h2.in::after{width:100%}' : ''}</style>
<section>Hero</section><section>More</section><section><h2 id="h">Follow along</h2><br><div class="tile"><img id="a" alt=""></div> <div class="tile"><img id="b" alt=""></div></section><section>End</section>
<script>new IntersectionObserver(function(en,o){if(!en[0].isIntersecting)return;o.disconnect();setTimeout(function(){document.getElementById('a').src=${JSON.stringify(svg('#c33'))};document.getElementById('b').src=${JSON.stringify(svg('#36c'))};document.getElementById('h').classList.add('in')},250)}).observe(document.getElementById('h'))</script>`;
for (const [n, l] of [['plain', 0], ['line', 1]]) { fs.mkdirSync(path.join(root, n)); fs.writeFileSync(path.join(root, n, 'desktop.html'), page(l)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (p) => `http://127.0.0.1:${srv.address().port}/${p}/desktop`;
  const ins = (m) => Object.keys(m.__entrances || {}).filter((k) => /^in:/.test(k));
  assert.deepEqual(ins(await probeMotion(browser, at('plain'), 'desktop')), [], 'pictures arriving are not drawn in, whatever edge their styles name');
  assert.ok(ins(await probeMotion(browser, at('line'), 'desktop')).length, 'a heading line that grows across still is');
  process.env.PRESERVE_OFF = 'replacedNoEdge';
  assert.ok(ins(await probeMotion(browser, at('plain'), 'desktop')).length, 'rule off: as before');
  console.log('motion picture edge: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
