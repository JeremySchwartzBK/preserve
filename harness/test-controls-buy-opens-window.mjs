// A buy button whose press opens a window the capture recorded ("Quick look" with the real product in it) has
// answered the press, and no note is due. The check held Tilezone's copy for it, and for the five buttons after it,
// pressed with that window still in the way (Shopify working set, 2026-12-24).
// Made-up copy. Usage: node test-controls-buy-opens-window.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls } from './controls.mjs';
const html = `<!doctype html><html><head><style>body{margin:0} section{padding:40px;display:flex;gap:20px} .card{width:300px;height:400px;background:#cde}
.win{position:fixed;inset:60px;background:#fff;border:2px solid #000;z-index:9;display:none}.win.on{display:block}</style></head><body>
<section data-section-id="s1">${[0, 1, 2].map((i) => `<div class="card"><button type="button" class="q" id="q${i}" style="margin-top:340px">${i ? 'Add to cart' : 'Quick look'}</button></div>`).join('')}</section>
<div class="win" id="w"><h2>Marble tile</h2><p>Polished, for floors and walls.</p></div>
<script>var w=document.getElementById('w');document.getElementById('q0').onclick=function(){w.classList.toggle('on')};
addEventListener('keydown',function(e){if(e.key==='Escape')w.classList.remove('on')});
addEventListener('click',function(e){var b=e.target.closest('.q');if(b&&b.id!=='q0'){var n=document.createElement('div');n.id='preserve-replica-note';n.textContent='You are viewing a snapshot of how this page looks and feels.';n.style.cssText='position:fixed;left:10px;bottom:10px;z-index:99';document.body.appendChild(n)}},true);</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buywin-'));
fs.mkdirSync(path.join(root, 'c'), { recursive: true }); fs.writeFileSync(path.join(root, 'c', 'desktop.html'), html);
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const notes = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const out = await probeControls(b, `${base}/c/desktop`, 'desktop', { isCopy: true });
    return (out.buy || []).map((x) => +!!x.note).join('');
  };
  assert.equal(await notes(''), '111', 'the button that opens its window has answered, and so have the two that show the note');
  assert.equal(await notes('buyOpensWindow'), '011', 'rule off: the window did not count as an answer');
  // The same window sealed inside an element with no box of its own (Mackage's product window, 2026-12-28).
  const sealed = html.replace('<div class="win" id="w"><h2>', '<div id="w" class="host" style="display:contents"><h2>').replace("w.classList.toggle('on')", "w.shadowRoot.firstChild.classList.toggle('on')").replace("w.classList.remove('on')", "w.shadowRoot.firstChild.classList.remove('on')")
    .replace("var w=document.getElementById('w');", "var w=document.getElementById('w');w.attachShadow({mode:'open'}).innerHTML='<div class=\"win\"><slot></slot></div><style>.win{position:fixed;inset:60px;background:#fff;z-index:9;display:none}.win.on{display:block}</style>';");
  fs.writeFileSync(path.join(root, 'c', 'desktop.html'), sealed);
  assert.equal(await notes(''), '111', 'a window sealed inside its element answers too');
  // An arrow nobody can see on a phone, on either page, is not compared (no browser).
  process.env.PRESERVE_PLATFORM = 'shopify';
  const side = (opacity, gap) => ({ controls: { 'a|b|next|1': { kind: 'arrow', label: 'Next', reacted: 0.4, idle: 0, gap, style: { opacity } } } }), gaps = (o, prof) => compareControls(side(o, 0), side(o, 0.5), prof)['control-moves-differently'].length;
  assert.deepEqual([gaps(0, 'mobile'), gaps(1, 'mobile'), gaps(0, 'desktop')], [0, 1, 1]);
  console.log('controls buy opens window: ok');
} finally { delete process.env.PRESERVE_OFF; await b.close(); srv.close(); }
process.exit(0);
