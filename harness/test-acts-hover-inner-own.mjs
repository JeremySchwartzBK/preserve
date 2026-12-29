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
  // A small panel over a picture that never holds still: the hover is undone when its marks are off, whatever the picture
  // shows by then (Tote Label, Little Big Bikes).
  // (Which of the two rules it takes hangs on when the picture turned: both are switched off for the old way.)
  PAGES.film = [MENU(`<nav style="position:relative;z-index:2">${item('m1', '').replace('class="sub"', 'class="sub" style="left:40px;width:150px;height:90px"')}</nav>`).replace('</header>', '</header><canvas id="film" width="1200" height="700" style="display:block"></canvas>'),
    `var m = document.getElementById('m1'), g = document.getElementById('film').getContext('2d'), n = 0; setInterval(function () { n++; for (var i = 0; i < 24; i++) { g.fillStyle = 'hsl(' + ((n * 47 + i * 83) % 360) + ',80%,' + (30 + (n * 13 + i * 7) % 50) + '%)'; g.fillRect((i % 6) * 200, Math.floor(i / 6) * 175, 200, 175); } }, 900);
      m.addEventListener('mouseenter', function () { m.setAttribute('data-open', '1'); }); m.addEventListener('mouseleave', function () { m.setAttribute('data-open', '0'); });`, 'hoverUndoneByPoints,openedOverMoving'];
  PAGES.busy = [PAGES.film[0], PAGES.film[1].replace('}, 900);', '}, 120);'), 'openedOverMoving'];
  // A slideshow behind the menu that moves on once while the first menu stands open: that menu is tried again.
  PAGES.once = [MENU(`<nav>${['m1', 'm2'].map((id) => `<div class="it" id="${id}"><a href="/shop/${id}">Menu ${id}</a></div>`).join('')}</nav>${['m1', 'm2'].map((id) => `<div class="sub" id="p${id}" data-open="0" style="z-index:2">Things in ${id}</div>`).join('')}`)
    .replace('</header>', '</header><style>.sub[data-open="1"]{display:block}#hero{position:relative;height:600px}.slide{position:absolute;inset:0;visibility:hidden}.slide.on{visibility:visible}</style><div id="hero"><div class="slide on" style="background:#a33">One</div><div class="slide" style="background:#36c">Two</div></div>'),
    `var h = document.querySelectorAll('.slide'), T = 0, moved = 0; ['m1', 'm2'].forEach(function (id) { var m = document.getElementById(id), p = document.getElementById('p' + id);
      m.addEventListener('mouseenter', function () { p.setAttribute('data-open', '1'); p.style.left = '240px'; clearTimeout(T); T = setTimeout(function () { if (moved++) return; h[0].classList.remove('on'); h[1].classList.add('on'); }, 250); });
      m.addEventListener('mouseleave', function () { clearTimeout(T); p.setAttribute('data-open', '0'); });
      // (The site writes the menu's place again whenever it is taken away: Little Big Bikes.)
      new MutationObserver(function () { if (p.style.left !== '240px') p.style.left = '240px'; }).observe(p, { attributes: true, attributeFilter: ['style'] }); });`, 'hoverTwice'];
  // Two menus in one panel: the header puts the hovered one's list in the place of the last (Primitive Skate).
  PAGES.shared = [MENU(`<nav>${[1, 2].map((i) => `<div class="it" id="m${i}"><a href="/shop/${i}">Menu ${i}</a></div>`).join('')}</nav><div id="hold"><div id="panel" class="sub"><div id="in"></div></div></div>`),
    `var P = document.getElementById('panel'), I = document.getElementById('in'), H = document.getElementById('hold');
      ['m1', 'm2'].forEach(function (id) { var m = document.getElementById(id);
        m.addEventListener('mouseenter', function () { if (I.getAttribute('data-of') !== id) { var d = document.createElement('div'); d.className = 'sub list'; d.style.cssText = 'position:static;width:880px;height:240px'; d.textContent = 'A long enough list of the many things that are to be found in ' + id; I.appendChild(d); if (d.previousElementSibling) d.previousElementSibling.remove(); H.appendChild(P); I.setAttribute('data-of', id); } d = I.firstElementChild; d.style.display = 'block'; P.style.display = 'block'; });
        m.addEventListener('mouseleave', function () { P.style.display = 'none'; }); });`, 'sharedMenuPanel'];
  const menus = async ([html, js, off], old, where) => {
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
    const open = () => copy.evaluate(() => (document.getElementById('in') ? (document.elementFromPoint(300, 150)?.textContent.match(/found in (m\d)$/) || [0, '-'])[1] : [...document.querySelectorAll('.sub')].map((e) => +(getComputedStyle(e).display !== 'none')).join('')));
    if (where) { const q = await copy.evaluate(() => { document.querySelectorAll('.sub').forEach((e) => e.removeAttribute('style')); const r = document.querySelector('#m1>a').getBoundingClientRect(); return [r.x + 20, r.y + 20]; }); await copy.mouse.move(...q, { steps: 3 }); await sleep(500); const x = await copy.evaluate(() => Math.round(document.getElementById('pm1').getBoundingClientRect().left)); await ctx.close(); return x; }
    const got = [];
    for (const id of ['m1', 'm2']) { const q = await copy.evaluate((id) => { const r = document.querySelector('#' + id + '>a')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + 20] : null; }, id); if (!q) continue; await copy.mouse.move(...q, { steps: 3 }); await sleep(500); got.push(await open()); await copy.mouse.move(600, 700); await sleep(500); got.push(await open()); }
    await ctx.close(); return got.join(' ');
  };
  const [n1, n0, x1, x0, f1, f0, s1, s0] = await (async () => { const o = []; for (const k of ['named', 'boxed', 'film', 'shared']) o.push(await menus(PAGES[k]), await menus(PAGES[k], true)); return o; })();
  delete process.env.PRESERVE_OFF;
  assert.equal(n1, '10 00 01 00', 'both menus of a header the page listens for open and shut');
  assert.equal(n0, '00 00 00 00', 'switched off, neither opens');
  assert.equal(x1, '1 0', 'the one menu inside a header box that listens too opens and shuts');
  assert.notEqual(x0, '1 0', 'switched off, it does not');
  assert.equal(f1, '1 0', 'a small menu over a moving picture opens and shuts');
  assert.notEqual(f0, '1 0', 'switched off, it does not');
  // The same with a picture that turns without a pause, so that every look before the hover meets another one.
  assert.equal(await menus(PAGES.busy), '1 0', 'and over one that never rests');
  assert.notEqual(await menus(PAGES.busy, true), '1 0', 'switched off, it does not');
  assert.equal(await menus(PAGES.once), '10 00 01 00', 'a menu whose background moved on while it stood open is tried again');
  assert.notEqual(await menus(PAGES.once, true), '10 00 01 00', 'switched off, it opens nothing');
  assert.equal(await menus(PAGES.once, false, true), 240, 'and opens where the site had put it');
  assert.equal(await menus([PAGES.once[0], PAGES.once[1], 'twiceKeepsPlace'], true, true), 0, 'switched off, in the corner');
  assert.equal(s1, 'm1 - m2 -', 'two menus that share one panel each show their own list');
  assert.notEqual(s0, 'm1 - m2 -', 'switched off, the second is lost');
  // A header that listens for the pointer, its menus marking the page's body as they open ("a menu is open": the page
  // dims). The middle of the header is a menu word, yet pointing at the logo dims nothing (SoccerMaxx, Sharge). What the
  // header itself does wherever it is pointed at stays ("solid").
  const DIM = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{position:relative;z-index:2;display:flex;height:70px;align-items:center;background:#eee}.solid header{background:#fff}nav{display:flex;margin-left:300px}.it{padding:20px}
.sub{display:none;position:absolute;left:0;top:70px;width:900px;height:240px;background:#c9d}[data-open="1"]>.sub{display:block}#shade{position:fixed;inset:0;background:rgba(0,0,0,.4);opacity:0}.menu-on #shade{opacity:1}</style></head><body>
<header id="head"><a id="logo" href="/" style="padding:20px 40px">Logo</a><nav>${[1, 2, 3, 4, 5].map((i) => `<div class="it" id="i${i}"><a href="/shop/${i}">Menu ${i}</a><div class="sub">Things in ${i}</div></div>`).join('')}</nav></header>${'<p>More of the page.</p>'.repeat(60)}<div id="shade"></div><script src="https://theme.test/menu.js"></script></body></html>`;
  const DIMJS = `var B = document.body, h = document.getElementById('head'); h.addEventListener('mouseenter', function () { B.classList.add('solid'); }); h.addEventListener('mouseleave', function () { B.classList.remove('solid'); });
    document.querySelectorAll('.it').forEach(function (m) { m.addEventListener('mouseenter', function () { m.setAttribute('data-open', '1'); B.classList.add('menu-on'); }); m.addEventListener('mouseleave', function () { m.setAttribute('data-open', '0'); B.classList.remove('menu-on'); }); });`;
  const dim = async (off, js = DIMJS) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await ctx.addInitScript(LISTEN_INIT);
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: DIM })); await ctx.route('https://theme.test/menu.js', (r) => r.fulfill({ contentType: 'text/javascript', body: js }));
    const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(300); const rec = await recordInteractions(page, 'desktop');
    const out = (await page.content()).replace(/<script src="https:\/\/theme.test[^>]*><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    const copy = await ctx.newPage(); await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: out })); await copy.goto('https://copy.test/'); await sleep(300);
    const at = async (x, y) => { await copy.mouse.move(600, 700); await sleep(600); await copy.mouse.move(x, y); await sleep(600); return copy.evaluate(() => document.body.className.split(' ').filter(Boolean).sort().join(' ')); };
    const q = await copy.evaluate(() => { const r = document.querySelector('#i2>a').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 8]; });
    const r = [await at(60, 35), await at(...q)]; await ctx.close(); return [r, rec.notOwnSpot || 0];
  };
  const d1 = await dim(), d0 = await dim('hoverOwnSpot'); delete process.env.PRESERVE_OFF;
  assert.equal(d1[0][0], 'solid', 'the logo dims nothing, and the header turns solid: ' + JSON.stringify([d1, d0]));
  assert.match(d1[0][1], /menu-on/, 'a menu word does');
  assert.match(d0[0][0], /menu-on/, 'switched off, the logo dimmed the page: ' + JSON.stringify(d0));
  console.log('acts hover inner own: ok');
} finally { await browser.close(); }
