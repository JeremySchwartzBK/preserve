// A page of product cards that each listen for the pointer filled the list of things to try with hovers of one
// kind, and the one press after them in the markup, a floating "Reviews" tab that opens the store's reviews over
// the page, was never tried: it did nothing in the copy (Glacier PC Gaming, Shopify working set, 2026-12-23). The
// limit now takes the first three of each kind before any fourth, the first of each kind is tried before repeats,
// and a hover below the top of the page gives way to waiting presses once six tenths of the time is spent.
// Usage: node test-acts-kinds-first.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:240px;background:#234}
#grid{display:flex;flex-wrap:wrap;gap:10px;padding:10px}.card{width:180px;height:220px;background:#ddd}.card.lit{background:#9c9}
#revs{position:fixed;right:0;top:300px;width:48px;height:150px;background:#fc0}
#panel{display:none;position:fixed;inset:0;background:#fff;z-index:9}#panel.open{display:block}</style></head><body>
<header>Shop</header><div id="grid">${Array.from({ length: 45 }, (_, i) => `<div class="card">Card ${i}</div>`).join('')}</div>
<div id="revs" role="button" tabindex="0" aria-label="Open the reviews">Reviews</div><div id="panel"><h3>Let customers speak for us</h3><p>Lovely keycaps.</p></div>
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('.card').forEach(function (c) { c.addEventListener('mouseenter', function () { c.classList.add('lit'); }); c.addEventListener('mouseleave', function () { c.classList.remove('lit'); }); });
  var p = document.getElementById('panel');
  document.getElementById('revs').addEventListener('click', function () { p.classList.add('open'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') p.classList.remove('open'); });
});`;

const browser = await launch();
try {
  const run = async (off, opts) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(600);
    const rec = await recordInteractions(page, 'desktop', opts);
    await ctx.close();
    return { tab: (rec.states || []).some((s) => /revs|div\./.test(s.what) && s.k === 'c'), rec };
  };
  const a = await run(null, { budgetMs: 8000 });
  assert.ok(a.tab, 'the tab after 45 cards is tried in time and its press recorded: ' + JSON.stringify(a.rec).slice(0, 600));
  const b = await run('pressKindsFirst', { budgetMs: 8000 });
  assert.ok(!b.tab && b.rec.candidates === 36, 'the old limit fills with cards and the tab is never tried: ' + JSON.stringify(b.rec).slice(0, 400));
  const c = await run('hoversLeaveTime,firstOfKind', { budgetMs: 8000 });
  assert.ok(!c.tab, 'with hovers taking all the time the tab\'s turn never comes (the old behaviour): ' + JSON.stringify(c.rec).slice(0, 400));
  // Every menu of the header opens, though they are all of one kind and the page has more kinds of part than places
  // (four of Sharge's seven were never tried, Shopify 2026-12-27).
  const MENUS = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{position:relative;height:60px;background:#eee}header details{display:inline-block;width:110px}summary{height:60px;list-style:none}.pan{position:absolute;left:0;top:60px;width:100%;height:300px;background:#246}
#grid{display:flex;flex-wrap:wrap;gap:10px;padding:320px 10px 10px}#grid div{width:180px;height:220px;background:#ddd}#grid .lit{background:#9c9}</style></head><body><header>${[1, 2, 3, 4, 5, 6].map((i) => `<details><summary>Menu ${i}</summary><div class="pan"><a href="/a${i}">One</a> <a href="/b${i}">Two</a></div></details>`).join('')}</header>
<div id="grid">${Array.from({ length: 45 }, (_, i) => `<div class="k${i % 15}">Card ${i}</div>`).join('')}</div><script src="https://theme.test/site.js"></script></body></html>`;
  const MTHEME = `document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('details').forEach(function(d){d.addEventListener('mouseenter',function(){d.open=true});d.addEventListener('mouseleave',function(){d.open=false})});document.querySelectorAll('#grid div').forEach(function(c){c.addEventListener('mouseenter',function(){c.classList.add('lit')});c.addEventListener('mouseleave',function(){c.classList.remove('lit')})})});`;
  const menus = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: MENUS }));
    await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: MTHEME }));
    await ctx.addInitScript(LISTEN_INIT); const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop', { budgetMs: 25000 }); await ctx.close();
    return (rec.states || []).filter((s) => s.k === 'h' && /^details/.test(s.what)).length;
  };
  assert.equal(await menus(null), 6, 'all six menus are recorded');
  assert.equal(await menus('headerMenusAll'), 3, 'with the rule off only the first three are');
  delete process.env.PRESERVE_OFF;
  console.log('acts kinds first: ok');
} finally { await browser.close(); }
