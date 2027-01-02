// A control whose press takes the visitor to another place on the page, wired up by the site's own script (a banner's
// "scroll down" arrow that glides to the end of the banner), opens nothing, so nothing was recorded and it did nothing
// in the copy (shared-fix cause no-stand-in:page-banner-scroll-down-arrow, 2026-12-14). The recorder now keeps where
// the page came to rest (interact.mjs pressScroll) and our stand-in goes there (build.mjs GOTO_SCRIPT), found again at
// another window size, under a header that follows the scroll if the live page stopped there. A "to the top" button works the same way; a link to a named place on the page is left alone.
// Usage: node test-acts-press-scroll.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';
import { GOTO_SCRIPT, ACT_SCRIPT, dirScript } from './build.mjs';
import { scrollDirection } from './capture.mjs';

const SITE = `<!doctype html><html><head><style>html{scroll-behavior:smooth}body{margin:0;font:16px sans-serif}
#bar{position:fixed;top:0;left:0;right:0;height:8vh;background:#fff;z-index:5}#banner{height:90vh;background:#234;position:relative}.arrow{position:absolute;left:50%;bottom:20px;width:60px;height:40px;margin-left:-30px;background:#fc0;cursor:pointer}
section{height:700px;border-top:1px solid #999}#up{display:block;width:120px;height:40px;margin:20px auto;background:#c33}#named{display:inline-block;margin:20px;padding:10px}</style></head><body>
<div id="bar">Site</div><div id="banner"><div class="arrow" id="down"></div></div>
<section id="one">One <a id="named" href="#three">To three</a></section><section id="two">Two</section><section id="three">Three <span id="up" role="button"></span></section>
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('down').addEventListener('click', function () { var b = document.getElementById('banner'); window.scrollTo({ top: b.getBoundingClientRect().bottom + window.pageYOffset - document.getElementById('bar').offsetHeight, behavior: 'smooth' }); });
  document.getElementById('up').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
});`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  const rec = await recordInteractions(page, 'desktop');
  const marks = await page.evaluate(() => ({ down: document.getElementById('down').getAttribute('data-pv-goto'), up: document.getElementById('up').getAttribute('data-pv-goto'), named: document.getElementById('named').getAttribute('data-pv-goto'), at: [...document.querySelectorAll('[data-pv-goto-at]')].map((e) => e.id), y: scrollY }));
  assert.ok(marks.down, 'the arrow is recorded as going somewhere: ' + JSON.stringify(rec));
  assert.deepEqual(JSON.parse(marks.up), { top: 1 }, 'the button back to the top is recorded as such');
  assert.equal(marks.named, null, 'a link to a named place is left to the browser');
  assert.equal(marks.at.length, 1, 'one part of the page is marked as the place to go: ' + marks.at);
  await page.evaluate(PUT_BACK_TAPS);
  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/theme\.test\/site\.js"><\/script>/, '').replace('</body>', GOTO_SCRIPT + '</body>');
  // The copy at another window size: the banner is a different height there, and the arrow still ends at its end.
  const copy = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  await copy.setContent(html); await sleep(200);
  assert.equal(await copy.evaluate(() => scrollY), 0);
  await copy.click('#down'); await sleep(1500);
  const got = await copy.evaluate(() => ({ y: scrollY, want: document.getElementById('banner').getBoundingClientRect().bottom + scrollY - document.getElementById('bar').offsetHeight }));
  assert.ok(Math.abs(got.y - got.want) <= 2 && got.y > 400, `the arrow stops with the banner's end under the bar that stays at the top, at this window's sizes: ${got.y} vs ${got.want}`);
  await copy.evaluate(() => document.getElementById('up').scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(200);
  await copy.click('#up'); await sleep(1500);
  assert.equal(await copy.evaluate(() => scrollY), 0, 'the other button goes back to the top');
  // An arrow the site puts away as soon as the page has scrolled (an older Squarespace template): below the window's
  // edge, so bringing it into view scrolls the page. It is pressed from the top instead (2026-12-29).
  const AWAY = SITE.replace('theme.test', 'static1.squarespace.com').replace('class="arrow"', 'class="arrow scroll-indicator"').replace('height:90vh', 'height:110vh').replace('</style>', '.away{opacity:0;pointer-events:none}</style>');
  const HIDES = THEME.replace("DOMContentLoaded', function () {", "DOMContentLoaded', function () { addEventListener('scroll', function () { document.getElementById('down').classList.toggle('away', scrollY > 0); });");
  for (const off of ['', 'scrollArrowAtTop']) {
    process.env.PRESERVE_OFF = off;
    const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: AWAY }));
    await c2.route('https://static1.squarespace.com/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: HIDES }));
    await c2.addInitScript(LISTEN_INIT);
    const p2 = await c2.newPage(); await p2.goto('https://site.test/'); await sleep(600);
    const r2 = await recordInteractions(p2, 'desktop'), m = await p2.evaluate(() => document.getElementById('down').getAttribute('data-pv-goto'));
    assert.equal(!!m, !off, `${off || 'the arrow that hides'}: ${m} ${JSON.stringify(r2.skipped)}`);
    await c2.close();
  }
  delete process.env.PRESERVE_OFF;
  // A menu button in a header at the foot of the first screen: the menu opens under it and the page moves up with it
  // (Little Amps, Shopify, 2026-12-30). The copy does both, and shuts the menu without moving.
  const LOW = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}#hero{height:700px;background:#246}header{position:relative;height:60px;background:#fff}#burger{position:absolute;left:150px;top:10px;width:60px;height:40px;background:#fc0}
#drawer{display:none;position:absolute;left:0;top:0;width:100%;height:800px;background:#fed;z-index:5}#drawer.active{display:block}#x{position:absolute;right:10px;top:10px;width:60px;height:40px}section{height:900px;border-top:1px solid #999}</style></head><body>
<div id="hero"></div><header><div id="burger" class="burger" role="button" aria-label="Menu"></div><div id="drawer"><button id="x" aria-label="Close">Close</button><p>${'<i>row</i> '.repeat(40)}</p></div></header><main>${'<section><p>words</p><p>more</p></section>'.repeat(4)}</main><script src="https://theme.test/site.js"></script></body></html>`;
  const OPENS_LOW = `document.getElementById('burger').addEventListener('click', function () { document.getElementById('drawer').classList.add('active'); scrollTo({ top: document.querySelector('header').offsetTop, behavior: 'smooth' }); });
document.getElementById('x').addEventListener('click', function () { document.getElementById('drawer').classList.remove('active'); });`;
  process.env.PRESERVE_PLATFORM = 'shopify';
  for (const off of ['', 'opensAndGoes']) {
    process.env.PRESERVE_OFF = off;
    const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await c4.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LOW }));
    await c4.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: OPENS_LOW }));
    await c4.addInitScript(LISTEN_INIT);
    const p4 = await c4.newPage(); await p4.goto('https://site.test/'); await sleep(500);
    const r4 = await recordInteractions(p4, 'mobile'); await p4.evaluate(PUT_BACK_TAPS);
    const h4 = (await p4.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script src="https:[^>]*><\/script>/, '').replace('</body>', ACT_SCRIPT + GOTO_SCRIPT + '</body>');
    await c4.close();
    const v4 = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage(); await v4.setContent(h4); await sleep(200);
    const at = () => v4.evaluate(() => [Math.round(document.querySelector('header').getBoundingClientRect().top), getComputedStyle(document.getElementById('drawer')).display]);
    await v4.evaluate(() => scrollTo(0, 100)); await v4.click('#burger'); await sleep(1300);
    assert.deepEqual(await at(), [off ? 600 : 0, 'block'], `${off || 'opens and goes'}: ${JSON.stringify(r4.skipped)}`);
    await v4.click('#x'); await sleep(900); assert.deepEqual(await at(), [off ? 600 : 0, 'none'], 'shut, and the page stays');
    // The same header slides away as the page goes down. It stays for the menu button's own move, and leaves for the visitor's.
    if (!off) {
      const v5 = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage();
      const turn = { y: 50, hold: { on: [], off: [], top: '0px', z: 'auto' }, dn: { d: 100, k: [{ transform: 'none' }, { transform: 'translateY(-100%)' }] }, up: { d: 100, k: [{ transform: 'translateY(-100%)' }, { transform: 'none' }] } };
      await v5.setContent(h4.replace('<header', `<header data-pv-dir='${JSON.stringify(turn)}'`).replace('</body>', dirScript() + '</body>')); await sleep(200);
      const top = () => v5.evaluate(() => Math.round(document.querySelector('header').getBoundingClientRect().top));
      await v5.click('#burger'); await sleep(1700); assert.equal(await top(), 0, 'the header stays with the menu it opened');
      await v5.click('#x'); await v5.evaluate(() => scrollTo(0, 1200)); await sleep(700); assert.equal(await top(), -60, 'and leaves as the visitor goes on down');
      await v5.context().close();
    }
    await v4.context().close();
  }
  delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  // The same arrow on a page whose phone menu, pressed before it, is left standing open: the arrow does nothing while
  // the menu is open, so it is pressed before the menu (2026-12-30).
  const MENU = SITE.replace('</body>', '<div id="panel" hidden style="position:fixed;inset:0;background:#345;z-index:9">All pages</div></body>')
    .replace('>Site</div>', '><button id="menu" style="width:60px;height:40px">Pages</button></div>').replace('</body>', '<script src="https://static1.squarespace.com/site.js"></script></body>').replace('class="arrow"', 'class="arrow scroll-indicator"');
  const OPENS = `document.getElementById('menu').addEventListener('click', function () { document.getElementById('panel').hidden = false; window.open1 = 1; });`;
  const GOES = `document.addEventListener('DOMContentLoaded', function () { document.getElementById('down').addEventListener('click', function () { if (!window.open1) window.scrollTo({ top: 600, behavior: 'smooth' }); }); });`;
  for (const off of ['', 'scrollArrowFirst']) {
    process.env.PRESERVE_OFF = off;
    const c3 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c3.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: MENU }));
    await c3.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: OPENS }));
    await c3.route('https://static1.squarespace.com/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: GOES }));
    await c3.addInitScript(LISTEN_INIT);
    const p3 = await c3.newPage(); await p3.goto('https://site.test/'); await sleep(600);
    const r3 = await recordInteractions(p3, 'desktop'), m = await p3.evaluate(() => [document.getElementById('down').getAttribute('data-pv-goto'), window.open1]);
    assert.equal(m[1], 1, 'the menu was pressed in this run'); assert.equal(!!m[0], !off, `${off || 'the arrow beside a menu left open'}: ${m} ${JSON.stringify(r3.skipped)}`);
    await c3.close();
  }
  delete process.env.PRESERVE_OFF;
  // A header that hides while the page goes down was hiding as a tab far down the page was tried: its "bar-hidden" is
  // the scroll's doing, not the tab's (SoccerMaxx, Shopify, 2026-12-28; interact.mjs barNamesAside).
  const BAR = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#h{position:sticky;top:0;height:60px;background:#fff;z-index:5;transition:transform .2s}#h.bar-hidden{transform:translateY(-100%)}
section{height:900px;border-top:1px solid #999}button{width:160px;height:44px}.p{height:200px;background:#246}#p2{background:#c62}.p[hidden]{display:none}.on{background:#fc0}</style></head><body>
<header id="h" class="bar">Shop</header><section>One</section><section>Two</section><section>Three <div role="tablist"><button id="t1" class="on" role="tab" aria-controls="p1">New</button><button id="t2" role="tab" aria-controls="p2">All</button></div><div class="p" id="p1">New things</div><div class="p" id="p2" hidden>All things</div></section><section>Four</section><section>Five</section>
<script src="https://theme.test/bar.js"></script></body></html>`;
  const BARJS = `document.addEventListener('DOMContentLoaded', function () { var h = document.getElementById('h'), y0 = 0;
  addEventListener('scroll', function () { var y = scrollY; if (y > y0 && y > 100) h.classList.add('bar-hidden'); else if (y < y0) h.classList.remove('bar-hidden'); y0 = y; if (window.rests) setTimeout(function () { h.classList.remove('bar-hidden'); }, 60); });
  ['1', '2'].forEach(function (n) { document.getElementById('t' + n).addEventListener('click', function () { h.classList.add('bar-hidden'); ['1', '2'].forEach(function (k) { document.getElementById('t' + k).classList.toggle('on', k === n); document.getElementById('p' + k).hidden = k !== n; }); }); }); });`;
  process.env.PRESERVE_PLATFORM = 'shopify';
  const barActs = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'barNamesAside'; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: BAR }));
    await c.route('https://theme.test/bar.js', (r) => r.fulfill({ contentType: 'text/javascript', body: BARJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(500);
    const d = await scrollDirection(p); assert.ok(d.kept, 'the bar that hides on the way down is recorded: ' + JSON.stringify(d));
    await p.evaluate(() => { window.rests = true; });   // the bar is back in view when a press starts, as a step up leaves it
    const rec = await recordInteractions(p, 'desktop');
    const html = await p.content(); await c.close();
    return { rec: JSON.stringify(rec), tab: /All things/.test(html), data: (html.match(/id="preserve-acts-data"[^>]*>([^<]*)</) || [])[1] || '' };
  };
  const kept = await barActs(false), old = await barActs(true);
  assert.ok(/hidden/.test(kept.data), 'the tab itself is still recorded: ' + kept.rec);
  assert.ok(!/bar-hidden/.test(kept.data), 'the header keeps its own look when the tab is pressed: ' + kept.data.slice(0, 600));
  assert.ok(/bar-hidden/.test(old.data), 'with the rule off the tab takes the header along (the fault): ' + old.data.slice(0, 600));
  // A header under a message strip that leaves with the page writes where it ends into a setting as its menu opens, and
  // the menu is the window less that. Recorded part way down, the copy measures it again at each press (Glacier Gaming,
  // Shopify, 2026-12-28; interact.mjs barFoot, build.mjs ACT_SCRIPT).
  const FOOT = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#strip{height:50px;background:#123}#h{position:sticky;top:0;height:60px;background:#fff;z-index:5}
#m{display:none;position:absolute;top:100%;left:0;width:300px;height:calc(100vh - var(--foot, 100px));background:#dde}#h.open #m{display:block}#b{width:60px;height:60px}section{height:900px;border-top:1px solid #999}</style></head><body>
<div id="strip">Free shipping</div><header id="h"><button id="b" aria-label="Menu">=</button><div id="m"><a href="#a">Shop</a></div></header><section>One</section><section>Two</section><section>Three</section>
<script src="https://theme.test/foot.js"></script></body></html>`;
  const FOOTJS = `document.addEventListener('DOMContentLoaded', function () { var h = document.getElementById('h'), r = document.documentElement;
  document.getElementById('b').addEventListener('click', function () { if (h.classList.toggle('open')) r.style.setProperty('--foot', parseInt(h.getBoundingClientRect().bottom) + 'px'); else r.style.removeProperty('--foot'); }); });`;
  for (const off of ['', 'barFoot']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: FOOT }));
    await c.route('https://theme.test/foot.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FOOTJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    await p.evaluate(() => { const s = document.getElementById('strip'); s.style.marginTop = '-50px'; });   // the strip is out of the way while the press is recorded
    const rec = await recordInteractions(p, 'desktop');
    await p.evaluate(() => document.getElementById('strip').removeAttribute('style')); await p.evaluate(PUT_BACK_TAPS);
    const html = (await p.content()).replace(/<script src="https:\/\/theme\.test\/foot\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>'); await c.close();
    const q = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); await q.setContent(html); await sleep(200);
    const foot = () => q.evaluate(() => Math.round(document.getElementById('m').getBoundingClientRect().bottom));
    await q.click('#b'); await sleep(300);
    assert.equal(await foot(), off ? 850 : 800, (off || 'at the top') + ' ' + JSON.stringify(rec));
    if (!off) { await q.click('#b'); await sleep(200); await q.evaluate(() => scrollTo(0, 400)); await sleep(200); await q.click('#b'); await sleep(300); assert.equal(await foot(), 800, 'and with the strip scrolled away'); }
    await q.context().close();
  }
  // The same, where the theme writes the header's beginning and the room left under it (Milu, Shopify, 2027-01-01;
  // barHeadLeft). A setting of 0 that is not named for a place stays as recorded.
  const HEAD = FOOT.replace('height:calc(100vh - var(--foot, 100px))', 'height:var(--menu-h);margin-top:calc(var(--head-top) - var(--head-top) + var(--bar-width))');
  const HEADJS = FOOTJS.replace("r.style.setProperty('--foot', parseInt(h.getBoundingClientRect().bottom) + 'px')", "{ var q = h.getBoundingClientRect(); r.style.setProperty('--head-top', q.top + 'px'); r.style.setProperty('--menu-h', (innerHeight - q.bottom) + 'px'); r.style.setProperty('--bar-width', '0px'); }").replace('; else r', ' else r');
  for (const off of ['', 'barHeadLeft']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HEAD }));
    await c.route('https://theme.test/foot.js', (r) => r.fulfill({ contentType: 'text/javascript', body: HEADJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    await p.evaluate(() => { document.getElementById('strip').style.marginTop = '-50px'; });
    const rec = await recordInteractions(p, 'desktop');
    await p.evaluate(() => document.getElementById('strip').removeAttribute('style')); await p.evaluate(PUT_BACK_TAPS);
    const html = (await p.content()).replace(/<script src="https:\/\/theme\.test\/foot\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>'); await c.close();
    const q = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); await q.setContent(html); await sleep(200);
    await q.click('#b'); await sleep(300);
    const got = await q.evaluate(() => [Math.round(document.getElementById('m').getBoundingClientRect().bottom), ...['--head-top', '--bar-width'].map((v) => document.documentElement.style.getPropertyValue(v))]);
    assert.deepEqual(got, off ? [850, '0px', '0px'] : [800, '50px', '0px'], (off || 'at the top') + ' ' + JSON.stringify(rec)); await q.context().close();
  }
  // The dark layer behind a menu is an empty link that the site's code keeps from leading anywhere (Yellowbox, 2027-01-02).
  {
    const SH = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#h{position:sticky;top:0;height:60px;background:#fff;z-index:5}#m{display:none;position:fixed;top:60px;left:0;width:300px;height:400px;background:#dde;z-index:9}#s{display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:8}.on #m,.on #s,.on #x{display:block}#x{display:none;position:fixed;top:0;left:400px;width:60px;height:60px;z-index:9}#b{width:60px;height:60px}section{height:900px;border-top:1px solid #999}</style></head><body>
<header id="h"><button id="b" aria-label="Menu">=</button></header><div id="m"><a href="#a">Shop</a></div><a id="s" href="#"></a><a id="x" class="mobile-nav-toggle" aria-label="Close" href="#">x</a><section>One</section><section>Two</section><section>Three</section><script src="https://theme.test/sh.js"></script></body></html>`;
    const SHJS = `document.addEventListener('DOMContentLoaded', function () { var B = document.body; document.getElementById('b').addEventListener('click', function () { B.classList.add('on'); }); ['s', 'x'].forEach(function (i) { document.getElementById(i).addEventListener('click', function (e) { e.preventDefault(); B.classList.remove('on'); }); }); });`;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SH }));
    await c.route('https://theme.test/sh.js', (r) => r.fulfill({ contentType: 'text/javascript', body: SHJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(p, 'desktop'); await p.evaluate(PUT_BACK_TAPS);
    const html = (await p.content()).replace(/<script src="https:\/\/theme\.test\/sh\.js"><\/script>/, ''); await c.close();
    // (And the menu's own X, a small link of the same kind, standing beside the menu.)
    // (What was recorded on Squarespace carries no "np": there the X stays as it was, and only the layer is held.)
    assert.ok(html.includes('"np":1'));
    for (const off of ['', '<script>window.__pvNoShadeStays=1</script>', '<!-- squarespace -->']) for (const at of [[800, 600], [430, 30]]) {
      const q = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); await q.setContent((/squarespace/.test(off) ? html.replaceAll(',"np":1', '') : html).replace('</body>', off + ACT_SCRIPT + '</body>')); await sleep(200);
      await q.evaluate(() => scrollTo(0, 700)); await q.click('#b'); await sleep(250);
      const open = await q.evaluate(() => [scrollY, getComputedStyle(document.getElementById('m')).display]); await q.mouse.click(...at); await sleep(300);
      const shut = await q.evaluate(() => [scrollY, getComputedStyle(document.getElementById('m')).display]);
      assert.deepEqual([open, shut], [[700, 'block'], [off && !(/squarespace/.test(off) && at[0] === 800) ? 0 : 700, 'none']], 'a press on the layer shuts the menu and leaves the visitor in place: ' + JSON.stringify([at, open, shut, off, rec]));
      await q.context().close();
    }
  }
  // A menu that pins the page under it where the visitor stands, and puts them back there as it shuts (Little Big Bikes,
  // Shopify, 2027-01-01; interact.mjs and build.mjs pinKeepsPlace).
  const PIN = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}body.held{position:fixed;width:100%}#h{position:sticky;top:0;height:60px;background:#fff;z-index:5}#m{display:none;position:fixed;top:60px;left:0;width:300px;height:400px;background:#dde}.held #m{display:block}#b{width:60px;height:60px}section{height:900px;border-top:1px solid #999}</style></head><body>
<header id="h"><button id="b" aria-label="Menu">=</button><div id="m"><a href="#a">Shop</a></div></header><section>One</section><section>Two</section><section>Three</section><script src="https://theme.test/pin.js"></script></body></html>`;
  const PINJS = `document.addEventListener('DOMContentLoaded', function () { var y = 0, B = document.body; document.getElementById('b').addEventListener('click', function () {
  if (B.classList.contains('held')) { B.classList.remove('held'); B.style.removeProperty('top'); scrollTo(0, y); } else { y = scrollY; B.classList.add('held'); if (y) B.style.top = -y + 'px'; } }); });`;
  for (const off of ['', 'pinKeepsPlace']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PIN }));
    await c.route('https://theme.test/pin.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PINJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(p, 'desktop'); await p.evaluate(PUT_BACK_TAPS);
    const html = (await p.content()).replace(/<script src="https:\/\/theme\.test\/pin\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>'); await c.close();
    const q = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); await q.setContent(html); await sleep(200);
    await q.evaluate(() => scrollTo(0, 700)); await sleep(150);
    const look = () => q.evaluate(() => [scrollY, Math.round(document.querySelector('section').getBoundingClientRect().top), getComputedStyle(document.body).position, document.body.style.top]);
    await q.click('#b'); await sleep(250); const open = await look(); await q.click('#b'); await sleep(250); const shut = await look();
    if (off) assert.equal(shut[0], 0, 'without the rule the visitor is left at the top: ' + JSON.stringify([open, shut, rec]));
    else assert.deepEqual([open, shut], [[0, -640, 'fixed', '-700px'], [700, -640, 'static', '']], 'the page is held where it stood and comes back there: ' + JSON.stringify([open, shut, rec]));
    await q.context().close();
  }
  // The same where the site fixes the box around its whole page, not the body: the page has no length left while the menu
  // is open, and the visitor comes back to their place as it shuts (Premiata, 2027-01-02; pinBox).
  const BOXED = PIN.replace('<body>', '<body><div id="all">').replace('<script src', '</div><script src').replace('body.held{position:fixed;width:100%}', '.held #all{position:fixed;inset:0;overflow:hidden}');
  const BOXJS = PINJS.replace(" if (y) B.style.top = -y + 'px';", '').replace("B = document.body", "B = document.body, A = document.getElementById('all')").replace("B.classList.add('held');", "B.classList.add('held'); A.style.left = '0px';").replace("B.classList.remove('held');", "B.classList.remove('held'); A.style.left = '';");
  for (const off of ['', 'pinBox']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: BOXED }));
    await c.route('https://theme.test/pin.js', (r) => r.fulfill({ contentType: 'text/javascript', body: BOXJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(p, 'desktop'); await p.evaluate(PUT_BACK_TAPS);
    const html = (await p.content()).replace(/<script src="https:\/\/theme\.test\/pin\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>'); await c.close();
    const q = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); await q.setContent(html); await sleep(200);
    await q.evaluate(() => scrollTo(0, 700)); await sleep(150);
    await q.click('#b'); await sleep(250); const open = await q.evaluate(() => [scrollY, getComputedStyle(document.getElementById('all')).position]); await q.click('#b'); await sleep(250); const shut = await q.evaluate(() => scrollY);
    assert.deepEqual([open, shut], [[0, 'fixed'], off ? 0 : 700], (off || 'on') + ': the place comes back as the menu shuts: ' + JSON.stringify(rec));
    await q.context().close();
  }
  // A window an earlier step left half open is shut by the first press on the page, which puts the page back where it
  // was then: the menu button does not scroll the page, the arrow under it does (Guests on Earth, 2026-12-29).
  const LEFT = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}button{display:block;width:60px;height:60px;margin-bottom:200px}#m{display:none;position:fixed;top:70px;left:0;width:300px;height:500px;background:#dde}#m.open{display:block}section{height:900px;border-top:1px solid #999}</style></head><body>
<button id="b" aria-label="Menu" aria-expanded="false">=</button><button id="down">v</button><div id="m"><a href="/a">Shop</a></div><section>One</section><section>Two</section><section>Three</section><script src="https://theme.test/left.js"></script></body></html>`;
  const LEFTJS = `document.addEventListener('DOMContentLoaded', function () { var left = true, b = document.getElementById('b'), m = document.getElementById('m');
  b.addEventListener('click', function () { if (left) { left = false; scrollTo(0, 1500); return; } b.setAttribute('aria-expanded', String(m.classList.toggle('open'))); });
  document.getElementById('down').addEventListener('click', function () { document.querySelector('section').scrollIntoView(); }); });`;
  for (const off of ['', 'goesTwice']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LEFT }));
    await c.route('https://theme.test/left.js', (r) => r.fulfill({ contentType: 'text/javascript', body: LEFTJS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(p, 'desktop');
    const got = await p.evaluate(() => [document.getElementById('b').hasAttribute('data-pv-goto'), document.getElementById('down').hasAttribute('data-pv-goto'), /"open"/.test((document.getElementById('preserve-acts-data') || {}).textContent || '')]);
    assert.deepEqual(got, off ? [true, true, false] : [false, true, true], (off || 'on') + ' ' + JSON.stringify(rec)); await c.close();
  }
  delete process.env.PRESERVE_OFF;
  console.log('acts press scroll: ok');
} finally { await browser.close(); }
