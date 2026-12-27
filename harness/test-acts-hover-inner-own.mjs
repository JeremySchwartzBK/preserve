// A row of product cards that listens for the pointer itself (to show its arrows) holds cards that each listen too
// (to slide to their second picture). The row's own turn, with the pointer on one of its cards, recorded that
// card's pictures sliding, and in the copy pointing anywhere at the row, its arrows included, slid that card
// (Cranks and Coffee, Shopify working set, 2026-12-23). What changes inside an inner part with a hover turn of its
// own is left out of the outer part's record. Usage: node test-acts-hover-inner-own.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const card = (i) => `<div class="card" id="c${i}"><div class="row" id="r${i}"><div class="pic" style="background:#c33"></div><div class="pic" style="background:#36c"></div><div class="pic" style="background:#3a6"></div></div><p>Card ${i}</p></div>`;
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#list{position:relative;width:1000px;height:360px;margin:40px;display:flex}.card{width:280px;flex:none}
.row{display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;scrollbar-width:none;width:280px;height:280px}.pic{flex:none;width:280px;height:280px;scroll-snap-align:start}
#arr{position:absolute;right:0;top:120px;width:60px;height:60px;background:#111;opacity:0}#list[data-on="1"] #arr{opacity:1}</style></head><body>
<div id="list">${[0, 1, 2].map(card).join('')}<div id="arr"></div></div>
${'<p>More of the page under the row.</p>'.repeat(60)}
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  var l = document.getElementById('list');
  l.addEventListener('mouseenter', function () { l.setAttribute('data-on', '1'); }); l.addEventListener('mouseleave', function () { l.setAttribute('data-on', '0'); });
  [0, 1, 2].forEach(function (i) { var c = document.getElementById('c' + i), r = document.getElementById('r' + i);
    c.addEventListener('mouseenter', function () { r.scrollTo({ left: 280, behavior: 'smooth' }); c.setAttribute('data-pic', '1'); });
    c.addEventListener('mouseleave', function () { r.scrollTo({ left: 0, behavior: 'smooth' }); c.setAttribute('data-pic', '0'); }); });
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
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const html = (await page.content()).replace(/<script src="https:\/\/theme.test\/site.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    const copy = await ctx.newPage();
    await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await copy.goto('https://copy.test/'); await sleep(300);
    const rows = () => copy.evaluate(() => [[0, 1, 2].map((i) => Math.round(document.getElementById('r' + i).scrollLeft)), document.getElementById('list').getAttribute('data-on')]);
    await copy.mouse.move(1010, 190); await sleep(900); const onArrow = await rows();   // on the arrow, inside the row, on no card
    await copy.mouse.move(460, 190); await sleep(900); const onCard = await rows();     // on the second card
    await copy.mouse.move(5, 700); await sleep(900); const away = await rows();
    await ctx.close();
    return { rec, onArrow, onCard, away };
  };
  const a = await run();
  assert.equal(a.onArrow[1], '1', 'pointing at the row shows its arrows in the copy: ' + JSON.stringify(a));
  assert.deepEqual(a.onArrow[0], [0, 0, 0], 'and leaves every card on its first picture: ' + JSON.stringify(a.onArrow));
  assert.ok(Math.abs(a.onCard[0][1] - 280) <= 4 && a.onCard[0][0] === 0 && a.onCard[0][2] === 0, 'pointing at a card slides that card: ' + JSON.stringify(a.onCard));
  assert.deepEqual(a.away[0], [0, 0, 0], 'and everything is back once the pointer has gone: ' + JSON.stringify(a.away));
  const b = await run('hoverInnerOwn');
  assert.ok(b.onArrow[0].some((x) => x > 4), 'the old record slides a card when the row is pointed at: ' + JSON.stringify(b.onArrow));
  delete process.env.PRESERVE_OFF;

  // Header menus (2026-12-27). A theme that calls its desktop menu "header-menu", writes "on:pointerenter" on the items
  // and hears it on the document (Cranks and Coffee), and a header box that listens itself around its one menu item
  // (Girlfriend): each menu opens in the copy. The names in PRESERVE_OFF bring the old passing over back.
  const MENU = (inner) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif} nav{display:flex;gap:40px;height:60px;padding:0 40px;align-items:center}
nav a{display:block;padding:20px 10px;color:#111} .sub{display:none;position:absolute;left:0;top:60px;width:900px;height:260px;background:#c9d} [data-open="1"]>.sub{display:block}</style></head><body><header>${inner}</header>
${'<p>More of the page.</p>'.repeat(60)}<script src="https://theme.test/menu.js"></script></body></html>`;
  const item = (id, at) => `<div class="it" id="${id}" ${at}><a href="/shop/${id}" ${at ? '' : 'aria-haspopup="true"'}>Menu ${id}</a><div class="sub">Things in ${id}</div></div>`;
  const PAGES = {
    named: [MENU(`<nav class="header-menu">${item('m1', '')}${item('m2', '')}</nav>`), `var set = function (e, v) { var t = e.target && e.target.closest ? e.target.closest('.it') : null; if (t && e.target === t) t.setAttribute('data-open', v); };
      document.addEventListener('pointerenter', function (e) { set(e, '1'); }, true); document.addEventListener('pointerleave', function (e) { set(e, '0'); }, true);`, 'headerMenuName,headerMenuLinks'],
    boxed: [MENU(`<nav id="box">${item('m1', 'aria-haspopup="true" aria-expanded="false"')}<a href="/about">About</a></nav>`), `var b = document.getElementById('box'), m = document.getElementById('m1');
      b.addEventListener('mouseenter', function () { b.setAttribute('data-near', '1'); }); b.addEventListener('mouseleave', function () { b.setAttribute('data-near', '0'); });
      m.addEventListener('mouseenter', function () { m.setAttribute('data-open', '1'); }); m.addEventListener('mouseleave', function () { m.setAttribute('data-open', '0'); });`, 'headerMenuLinks'] };
  const menus = async ([html, js, off], old) => {
    if (old) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await ctx.route('https://theme.test/menu.js', (r) => r.fulfill({ contentType: 'text/javascript', body: js }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(300);
    await recordInteractions(page, 'desktop');
    const out = (await page.content()).replace(/<script src="https:\/\/theme.test[^>]*><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    const copy = await ctx.newPage(); await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: out }));
    await copy.goto('https://copy.test/'); await sleep(300);
    const open = () => copy.evaluate(() => [...document.querySelectorAll('.sub')].map((e) => +(getComputedStyle(e).display !== 'none')).join(''));
    const got = [];
    for (const id of ['m1', 'm2']) { const q = await copy.evaluate((id) => { const r = document.querySelector('#' + id + '>a')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + 20] : null; }, id); if (!q) continue; await copy.mouse.move(...q, { steps: 3 }); await sleep(500); got.push(await open()); await copy.mouse.move(600, 700); await sleep(500); got.push(await open()); }
    await ctx.close(); return got.join(' ');
  };
  const [n1, n0, x1, x0] = [await menus(PAGES.named), await menus(PAGES.named, true), await menus(PAGES.boxed), await menus(PAGES.boxed, true)];
  delete process.env.PRESERVE_OFF;
  assert.equal(n1, '10 00 01 00', 'both menus of a header the page listens for open and shut');
  assert.equal(n0, '00 00 00 00', 'switched off, neither opens');
  assert.equal(x1, '1 0', 'the one menu inside a header box that listens too opens and shuts');
  assert.notEqual(x0, '1 0', 'switched off, it does not');
  console.log('acts hover inner own: ok');
} finally { await browser.close(); }
