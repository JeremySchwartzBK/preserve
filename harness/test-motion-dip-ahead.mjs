// When the first screen has something that came in, the check goes a quarter screen down and back to ask whether it
// moves with the scroll. That detour is our own scroll, and it brings in whatever waits just below the window: the part
// then met the next screen already in place and its entrance was never counted, on whichever side took the detour.
// Spence's tab headings, 92 px below a phone's first screen, were held as "lost" in a copy that played them exactly as
// the live page does (Shopify working set, 2026-12-22). A part that came in during the detour goes on to the next
// screen as it stood before it.
// Usage: node test-motion-dip-ahead.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { probeMotion } = await import('./check.mjs');
const { serve } = await import('./gate.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-dip-'));
// "opens": a heading that slides in as the page opens (what sends the check on its detour).
const page = (opens) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;position:relative}
#head{position:absolute;left:80px;top:200px;width:500px;height:80px;background:#225;color:#fff${opens ? ';animation:in 1s ease both' : ''}}@keyframes in{from{transform:translateX(-300px);opacity:0}to{transform:none;opacity:1}}
#tab{position:absolute;left:80px;top:60px;width:400px;height:60px;background:#933;color:#fff;opacity:0;transform:translateY(15px);transition:opacity .6s ease,transform .6s ease}#tab.on{opacity:1;transform:none}</style>
<section><div id="head">Welcome</div></section><section><div id="tab">Mens Womens</div></section><section>More</section><section>End</section>
<script>new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.add('on')})}).observe(document.getElementById('tab'))</script>`;
for (const [n, o] of [['opens', 1], ['plain', 0]]) { fs.mkdirSync(path.join(root, n)); fs.writeFileSync(path.join(root, n, 'desktop.html'), page(o)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (p) => `http://127.0.0.1:${srv.address().port}/${p}/desktop`;
  const below = (m) => Object.values(m.__entrances || {}).filter((e) => (e.at?.pageY || 0) > 900).length;
  const plain = await probeMotion(browser, at('plain'), 'desktop');
  assert.equal(below(plain), 1, 'with no detour the part below the first screen is seen coming in: ' + JSON.stringify(plain.__entrances));
  const opens = await probeMotion(browser, at('opens'), 'desktop');
  assert.equal(below(opens), 1, 'and with the detour too: ' + JSON.stringify(opens.__entrances));
  process.env.PRESERVE_OFF = 'dipKeepsAhead';
  const old = await probeMotion(browser, at('opens'), 'desktop');
  assert.equal(below(old), 0, 'rule off: the detour spends it, as before: ' + JSON.stringify(old.__entrances));
  console.log('motion dip ahead: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
