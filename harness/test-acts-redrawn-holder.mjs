// A menu panel a press adds goes back into its holder even when the site has drawn that holder anew by the end of the
// recording. Altos Labs' phone menu (custom-built sites, round 3, 2026-12-23): the press added the panel inside the
// header, the site's framework drew the whole header again on a later change of state, the panel's old holder was no
// longer in the page, and the copy's burger turned into a cross over nothing.
// Usage: node test-acts-redrawn-holder.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;display:flex;justify-content:flex-end}
.panel{position:fixed;left:0;top:60px;width:100%;height:500px;background:#222;color:#fff}.box{height:40px;background:#ccc}.box.big{height:200px;background:#c33}.gap{height:2000px}</style></head>
<body><header class="top"><button class="burger" aria-label="Open menu">Menu</button></header><p><button class="more" aria-expanded="false">More</button></p><div class="box">Box</div><div class="gap"></div>
<script>(function () {
  var open = false;
  // Like a framework: the panel is added inside the header on opening and taken out on closing.
  var toggle = function () { open = !open; var h = document.querySelector('header');
    if (open) { var p = document.createElement('div'); p.className = 'panel'; p.innerHTML = '<a href="#a">Work</a> <a href="#b">About</a>'; h.appendChild(p); }
    else { var q = h.querySelector('.panel'); if (q) q.remove(); setTimeout(redraw, 1500); } };
  // A while after the menu closes the header is drawn again from nothing, while the recorder is busy with the next
  // control (a box further down that opens and closes).
  var redraw = function () { var o = document.querySelector('header'); var n = document.createElement('header'); n.className = 'top'; n.innerHTML = '<button class="burger" aria-label="Open menu">Menu</button>'; o.replaceWith(n); n.querySelector('.burger').addEventListener('click', toggle); };
  document.querySelector('.more').addEventListener('click', function () { document.querySelector('.box').classList.toggle('big'); });
  document.querySelector('.burger').addEventListener('click', toggle);
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  const st = (rec.states || []).find((s) => /burger/.test(s.what));
  assert.ok(st, 'the menu button was kept: ' + JSON.stringify(rec).slice(0, 300));
  assert.equal(st.added, 1, 'with the panel it opens: ' + JSON.stringify(st));
  const where = await page.evaluate(() => { const p = document.querySelector('.panel'); return p && p.parentElement === document.querySelector('header') && p.style.display === 'none'; });
  assert.ok(where, 'the panel waits, hidden, in the header the page has now');
} finally { await browser.close(); }
console.log('acts-redrawn-holder: ok');
