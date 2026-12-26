// A card carried along by an endless row keeps its own look while the row's transform changes: the check's "moves by
// itself" watch compared each part's own transform, so it never found such a card moving, and a sticker on one read as
// an entrance lost wherever the copy's row stood elsewhere in its round (homeup.nl's hero house cards, Webflow clean
// test, 2026-12-26). What moves the boxes holding a part counts too (check.mjs movesByItself, PRESERVE_OFF=selfCarried).
// Usage: node test-motion-self-carried.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { movesByItself } = await import('./check.mjs');
const { serve } = await import('./gate.mjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-self-carried-'));
const cards = Array.from({ length: 30 }, (_, j) => `<div style="flex:0 0 280px;height:200px;margin-right:16px;background:#ddd"><span style="display:block;width:120px;height:30px;background:#c33">New ${j}</span></div>`).join('');
fs.writeFileSync(path.join(root, 'desktop.html'), `<!doctype html><style>body{margin:0}</style><div style="height:120px"></div><div style="overflow:hidden"><div id="row" style="display:flex;width:max-content">${cards}</div></div><div style="height:2000px"></div>
<script>var r=document.getElementById('row'),t0=performance.now();(function f(now){r.style.transform='translate3d('+(-((now-t0)*0.07)%8880).toFixed(2)+'px,0,0)';requestAnimationFrame(f)})(t0)</script>`);
const srv = await serve(root), browser = await launch();
try {
  const at = `http://127.0.0.1:${srv.address().port}/desktop`;
  const on = await movesByItself(browser, at, 'desktop', ['in:0:1'], { ms: 4000, settle: 500 });
  assert.ok(on.has('in:0:1'), 'a card carried by the drifting row moves by itself');
  process.env.PRESERVE_OFF = 'selfCarried';
  const off = await movesByItself(browser, at, 'desktop', ['in:0:1'], { ms: 4000, settle: 500 });
  assert.ok(!off.has('in:0:1'), 'with the switch off it is not found');
  console.log('motion self carried: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
