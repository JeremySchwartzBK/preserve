// Pressing a copy's buy buttons must leave its rows where they stood. Bringing a button beyond a row's edge into view
// slid the row to its end; the row's "next" arrow, pressed afterwards, rightly did nothing in the copy while the live
// row, whose buy buttons are never pressed, moved: "moves it on the live page (43%), not in the copy (0%)" (Tilezone's
// product row, six "Quick look" buttons, Shopify, 2026-12-23). Usage: node test-controls-buy-row-back.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls } from './controls.mjs';
const cols = ['#c33', '#3c3', '#33c', '#cc3', '#3cc', '#c3c'];
const html = `<!doctype html><html><head><style>body{margin:0} section{padding:40px} .wrap{position:relative;width:1000px}
.row{display:flex;gap:20px;overflow-x:auto;width:1000px;margin:0;padding:0;list-style:none} .row li{flex:0 0 235px;height:300px}
.next{position:absolute;right:0;top:310px;width:40px;height:40px}</style></head><body>
<section data-section-id="s1"><div class="wrap" id="block-row"><ul class="row slider">${cols.map((c) => `<li style="background:${c}"><button type="button" class="buy" style="margin-top:250px">Add to cart</button></li>`).join('')}</ul>
<button type="button" class="next slider-button slider-button--next" aria-label="Slide right">›</button></div></section>
<script>var r=document.querySelector('.row');document.querySelector('.next').onclick=function(){r.scrollLeft+=255};
addEventListener('click',function(e){if(e.target.closest('.buy')){var n=document.createElement('div');n.id='preserve-replica-note';n.textContent='This is a replica';n.style.cssText='position:fixed;left:10px;bottom:10px';document.body.appendChild(n)}},true);</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buyrow-'));
fs.mkdirSync(path.join(root, 'c'), { recursive: true }); fs.writeFileSync(path.join(root, 'c', 'desktop.html'), html);
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const react = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const out = await probeControls(b, `${base}/c/desktop`, 'desktop', { isCopy: true });
    const n = Object.values(out.controls).find((c) => c.kind === 'next');
    assert.ok(n, 'the arrow is found: ' + JSON.stringify(Object.values(out.controls).map((c) => c.kind)));
    return n.reacted || 0;
  };
  const on = await react('');
  assert.ok(on > 0.1, `the arrow moves the row after the buy buttons were pressed: ${on}`);
  const off = await react('buyRowsBack');
  assert.ok(off < 0.04, `rule off: the row was left at its end and the arrow did nothing: ${off}`);
  console.log('controls buy row back: ok');
} finally { delete process.env.PRESERVE_OFF; await b.close(); srv.close(); }
process.exit(0);
