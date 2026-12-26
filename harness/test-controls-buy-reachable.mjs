// A buy button that cannot be reached where it stands, on a slide of a row that has not come round, is not pressed in
// the copy: the press would land on whatever lies there, and "does nothing" would be said of a button no visitor can
// press yet. Primitive Skate's product rows hold twelve "Add To Cart" buttons with four on show; the rest read "a buy
// button does nothing" seven times over (Shopify working set, 2026-12-24). Usage: node test-controls-buy-reachable.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls } from './controls.mjs';
const html = `<!doctype html><html><head><style>body{margin:0} section{padding:40px} .row{position:relative;width:700px;height:420px;overflow:clip} .card{position:absolute;top:0;width:300px;height:400px;background:#cde}</style></head><body>
<section data-section-id="s1"><div class="row">${[0, 1, 2, 3].map((i) => `<div class="card" style="transform:translateX(${i * 340}px)"><button type="button" class="q" style="margin-top:340px">Add to cart</button></div>`).join('')}</div></section>
<script>addEventListener('click',function(e){if(e.target.closest('.q')){var n=document.createElement('div');n.id='preserve-replica-note';n.textContent='You are viewing a snapshot of how this page looks and feels.';n.style.cssText='position:fixed;left:10px;bottom:10px;z-index:99';document.body.appendChild(n);setTimeout(function(){n.remove()},1200)}},true);</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buyreach-'));
fs.mkdirSync(path.join(root, 'c'), { recursive: true }); fs.writeFileSync(path.join(root, 'c', 'desktop.html'), html);
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const notes = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const out = await probeControls(b, `${base}/c/desktop`, 'desktop', { isCopy: true });
    return (out.buy || []).map((x) => +!!x.note).join('');
  };
  assert.equal(await notes(''), '11', 'the two buttons on show are pressed and show the note; the two on slides not on show are left alone');
  assert.equal(await notes('buyReachable'), '1100', 'rule off: the two out of reach were pressed and read as doing nothing');
  console.log('controls buy reachable: ok');
} finally { delete process.env.PRESERVE_OFF; await b.close(); srv.close(); }
process.exit(0);
