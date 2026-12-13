// The motion check watches the whole page, whatever it is built with (Jeremy, 2026-12-12: "a robust check ... must
// include motion"; no general part may depend on a platform). On ramp.com, which has no Squarespace blocks, it saw
// nothing move on either the live page or the copy, though the copy had frozen marquees far down the page; and on any
// site it never looked below the third screen. Now every screen is cut into cells, at the same places on both pages.
// Usage: node test-motion-cells.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-cells-'));
const page = (moving) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:20px sans-serif}section{height:900px;border-top:1px solid #ccc}
.strip{display:flex;gap:20px;width:max-content}.strip i{display:block;width:160px;height:120px;background:#c33}.strip i:nth-child(2n){background:#36c}</style>
<section>First screen, still</section><section>Second</section><section>Third</section>
<section><div style="overflow:hidden;width:100%;margin-top:300px"><div class="strip" id="s">${'<i></i>'.repeat(30)}</div></div></section><section>End</section>
${moving ? `<script>var s=document.getElementById('s'),t0=performance.now();(function f(){s.style.transform='translateX(-'+((performance.now()-t0)/1000*90%360)+'px)';requestAnimationFrame(f)})()</script>` : ''}`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const live = await probeMotion(browser, at('live'), 'desktop', { isCopy: true }), copy = await probeMotion(browser, at('copy'), 'desktop', { isCopy: true });
  const moving = Object.keys(live).filter((k) => live[k].moving);
  assert.ok(moving.length >= 2 && moving.every((k) => k.startsWith('cell:')), 'the strip on the fourth screen moves on the live page: ' + moving.join(' '));
  assert.ok(moving.every((k) => live[k].at.pageY > 2700), 'and nothing else does: ' + moving.map((k) => live[k].at.pageY).join(','));
  assert.ok(moving.every((k) => copy[k] && !copy[k].moving), 'the same cells are watched in the copy, and found still: ' + moving.map((k) => JSON.stringify(copy[k])).join(' '));
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: motion is watched over the whole page, with or without blocks');
