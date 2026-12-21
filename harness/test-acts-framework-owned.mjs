// A page drawn by an app framework survives the hover and press tests. The framework keeps its own notes on every part
// it drew and counts on each staying where it put it: our undo used to take out what a press added and put back what
// it removed, the framework's next redraw failed ("the node to be removed is not a child of this node"), and the site
// replaced itself with its own error screen, which is what got saved (gap row 194, two public sites). Now such parts
// are left to the page, and what still shows is closed the visitor's way (here: Escape) before we go on.
// Usage: node test-acts-framework-owned.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';

// A small stand-in for such a framework: it marks what it draws, swaps a menu's parts on a press, and takes them out
// itself on Escape or a second press, by reference, as a real one does. Any failure there shows its error screen.
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;background:#123}
#menu{position:absolute;left:300px;top:10px;width:120px;height:40px}.panel{position:absolute;left:0;top:60px;width:100%;height:300px;background:#2a6;color:#fff}
.gap{height:1500px}</style></head><body><header><button id="menu" aria-expanded="false">Product</button><span id="slot"><i class="rest">Closed for now, with enough words here to count as part of the page</i></span></header><main><h1>Words</h1><div class="gap"></div></main>
<script>(function () {
  var mark = function (n) { n['__fwNode$x1'] = { owner: 1 }; return n; };
  var slot = mark(document.getElementById('slot')), rest = mark(slot.firstChild), btn = mark(document.getElementById('menu')), panel = null;
  var fail = function () { document.body.innerHTML = '<h1>This page could not load</h1>'; };
  var draw = function (open) {
    try {
      if (open && !panel) { slot.removeChild(rest); panel = mark(document.createElement('div')); panel.className = 'panel'; panel.textContent = 'Everything in the product, with pictures and words to fill the panel out.'; slot.appendChild(panel); btn.setAttribute('aria-expanded', 'true'); }
      else if (!open && panel) { slot.removeChild(panel); panel = null; slot.appendChild(rest); btn.setAttribute('aria-expanded', 'false'); }
    } catch (e) { fail(); }
  };
  btn.addEventListener('click', function () { draw(!panel); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') draw(false); });
  // A redraw a little later, as frameworks do on any change of state: it too counts on its parts being in place.
  setInterval(function () { try { if (panel && panel.parentNode !== slot) throw 0; if (!panel && rest.parentNode !== slot) throw 0; } catch (e) { fail(); } }, 200);
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  await sleep(500);
  const now = await page.evaluate(() => ({ text: document.body.innerText.slice(0, 40), panel: [...document.querySelectorAll('.panel')].some((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })), rest: document.querySelectorAll('#slot .rest').length, open: document.getElementById('menu')?.getAttribute('aria-expanded') }));
  assert.ok(rec.tried >= 1, 'the menu button was pressed: ' + JSON.stringify(rec));
  assert.ok(!/could not load/.test(now.text), 'the site did not fall over: ' + JSON.stringify(now));
  assert.deepEqual([now.panel, now.rest, now.open], [false, 1, 'false'], 'and its menu is closed again, by the site itself: ' + JSON.stringify(now));
  await page.evaluate(PUT_BACK_TAPS); await sleep(400);
  assert.ok(!/could not load/.test(await page.evaluate(() => document.body.innerText)), 'still standing after the last put-back');
} finally { await browser.close(); }
console.log('acts-framework-owned: ok');
