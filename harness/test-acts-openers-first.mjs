// A press on a control that says what it opens (aria-controls, aria-expanded) gets a place in the list of things to
// try and an early turn (interact.mjs, "pressOpenersFirst"). SoccerMaxx's "Check availability at other stores" button
// came after more kinds of part than the list has places, each a link that lights up under the pointer: it was never
// tried and did nothing in the copy (Shopify working set, 2026-12-25). The made-up page has 45 kinds of lit link and
// the button last in the markup. Rule off: the list fills with the links, as before.
// Usage: node test-acts-openers-first.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:240px;background:#234}
#grid{display:flex;flex-wrap:wrap;gap:10px;padding:10px}.card{width:180px;height:120px;background:#ddd}.card.lit{background:#9c9}
#panel{display:none;position:fixed;right:0;top:0;bottom:0;width:60%;background:#fff;z-index:9}#panel.open{display:block}</style></head><body>
<header>Shop</header><div id="grid">${Array.from({ length: 45 }, (_, i) => `<div class="card kind${i}">Card ${i}</div>`).join('')}</div>
<button id="pick" type="button" aria-controls="panel" aria-expanded="false">Check availability at other stores</button>
<div id="panel"><h3>Pickup availability</h3><p>Maple: ready in 4 hours.</p></div>
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('.card').forEach(function (c) { c.addEventListener('mouseenter', function () { c.classList.add('lit'); }); c.addEventListener('mouseleave', function () { c.classList.remove('lit'); }); });
  var p = document.getElementById('panel'), b = document.getElementById('pick');
  b.addEventListener('click', function () { p.classList.add('open'); b.setAttribute('aria-expanded', 'true'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { p.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); } });
});`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(600);
    const rec = await recordInteractions(page, 'desktop', { budgetMs: 8000 });
    await ctx.close(); delete process.env.PRESERVE_OFF;
    return { pick: (rec.states || []).some((s) => /^button/.test(s.what) && s.k === 'c'), rec };
  };
  const a = await run(null);
  assert.ok(a.pick, 'the button that says what it opens is tried and its press recorded: ' + JSON.stringify(a.rec).slice(0, 600));
  const b = await run('pressOpenersFirst');
  assert.ok(!b.pick, 'switch off: the list fills with lit links and the button is never tried: ' + JSON.stringify(b.rec).slice(0, 400));
  console.log('acts openers first: ok');
} finally { await browser.close(); }
process.exit(0);
