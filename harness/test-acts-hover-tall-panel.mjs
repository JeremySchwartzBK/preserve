// A menu panel as tall as the window (an owner's mega menu, spot check 4, 2026-12-18): it opens when the pointer is on
// its link and stays open while the pointer is on the panel. The recorder moved the pointer "away" to the bottom of the
// window, which the panel covers, saw the menu still open, and left it out as "hover that does not undo"; the menu
// never opened in the copy. The pointer now goes where nothing that opened lies (here: out of the window), and the
// menu is kept as one that closes when the pointer leaves. A second panel that really never closes is still left out.
// No platform set: this is general. Usage: node test-acts-hover-tall-panel.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const site = (sticks) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
header{height:60px;background:#fff;display:flex;gap:40px;padding:0 40px;align-items:center;position:relative;z-index:5}
header a{padding:10px}
.panel{position:fixed;inset:0;z-index:3;background:#224;color:#fff;padding:120px 60px;opacity:0;visibility:hidden;transition:opacity .2s}
.panel.is-open{opacity:1;visibility:visible}
main{height:1400px;padding:40px;background:#eee}</style></head><body>
<header><a href="/a">About</a><a href="/more" id="more">More</a></header>
<div class="panel" id="panel"><p>Planner</p><p>Courses</p><p>Discount codes</p></div>
<main>Page</main>
<script>
var panel = document.getElementById('panel'), more = document.getElementById('more'), t = 0;
function shut() { ${sticks ? '' : "t = setTimeout(function () { panel.classList.remove('is-open'); }, 80);"} }
more.addEventListener('mouseenter', function () { clearTimeout(t); panel.classList.add('is-open'); });
more.addEventListener('mouseleave', shut); panel.addEventListener('mouseenter', function () { clearTimeout(t); }); panel.addEventListener('mouseleave', shut);
</script></body></html>`;

const browser = await launch();
try {
  for (const sticks of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: site(sticks) }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    if (!sticks) {
      assert.equal(rec.kept, 1, 'the menu as tall as the window is recorded: ' + JSON.stringify(rec));
      assert.ok(rec.states[0].k === 'h' && rec.states[0].u && rec.states[0].u.leave, 'as a hover that closes when the pointer leaves: ' + JSON.stringify(rec.states));
      assert.ok(!(await page.evaluate(() => document.getElementById('panel').classList.contains('is-open'))), 'and it is shut when the recorder is done');
    } else {
      assert.equal(rec.kept, 0, 'one that never closes is still left out: ' + JSON.stringify(rec));
      assert.ok((rec.skipped || {})['hover that does not undo'], JSON.stringify(rec.skipped));
    }
    await ctx.close();
  }
  // A menu that stays open wherever the pointer goes on the page and shuts once it passes over the header again
  // (Fiesta Factory, Shopify, 2027-01-01): recorded as such, and the copy does the same.
  process.env.PRESERVE_PLATFORM = 'shopify';
  const { ACT_SCRIPT } = await import('./build.mjs');
  const STAYS = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:120px;position:relative;z-index:5;background:#fff}nav{position:absolute;top:70px;left:0;right:0;display:flex;list-style:none;margin:0}
nav li{padding:14px 30px}.panel{position:absolute;top:120px;left:0;right:0;height:300px;background:#224;color:#fff;visibility:hidden}.panel.is-open{visibility:visible}main{height:1400px;background:#eee}</style></head><body>
<header><p>Shop</p><nav><li><a href="/new">New</a></li><li><a href="/a" class="t" aria-haspopup="true" aria-expanded="false">Plates</a></li><li><a href="/b" class="t" aria-haspopup="true" aria-expanded="false">Cups</a></li></nav><div class="panel">Plates here</div><div class="panel">Cups here</div></header><main>Page</main>
<script>var T = [].slice.call(document.querySelectorAll('.t')), P = document.querySelectorAll('.panel');
function show(k) { T.forEach(function (t, i) { t.setAttribute('aria-expanded', String(i === k)); P[i].classList.toggle('is-open', i === k); }); }
document.querySelector('header').addEventListener('mouseover', function (e) { if (e.target.closest('.panel')) return; var t = e.target.closest('li'); show(t ? T.indexOf(t.querySelector('a')) : -1); });</script></body></html>`;
  // A card under the spot the pointer waits on lights up while pointed at. Its going out as the pointer leaves for a
  // menu is no part of that menu: the copy's menu stayed open while the pointer stood on the card (Mini Mad Things).
  for (const off of ['', 'hoverLeftSpot']) {
    process.env.PRESERVE_OFF = off;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>body{margin:0;font:16px sans-serif}header{height:60px;position:relative;z-index:2}header div{display:inline-block;padding:20px}.sub{display:none;position:absolute;top:60px;left:0;width:300px;height:200px;background:#224;color:#fff}.on .sub{display:block}.cards{position:absolute;top:500px;left:0;right:0;height:600px;background:#ddd}.cards.play{background:#dde}</style><header><div id="t"><a href="/a">Shop</a><p class="sub">Everything</p></div></header><main style="height:2000px"><section class="cards" id="c">Films</section></main>
<script>[['t','on'],['c','play']].forEach(function (p) { var e = document.getElementById(p[0]); e.addEventListener('mouseenter', function () { e.classList.add(p[1]); }); e.addEventListener('mouseleave', function () { e.classList.remove(p[1]); }); });</script>` })); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(400); const rec = await recordInteractions(page, 'desktop');
    const d = await page.evaluate(() => { const c = document.getElementById('c').getAttribute('data-pv-at'); const m = JSON.parse(document.getElementById('preserve-acts-data')?.textContent || '[]').find((x) => x.t.includes(document.getElementById('t').getAttribute('data-pv-at'))); return { c, ch: m && Object.keys(m.ch) }; });
    assert.equal(!!(d.c && d.ch && d.ch.includes(d.c)), !!off, `${off || 'left spot'}: ${JSON.stringify([d, rec.states, rec.leftSpot])}`); await ctx.close();
  }
  // The check sees such menus, behind more plain links than it used to look at, and not a window that came by itself.
  const { probeHeaderMenus } = await import('./header-menus.mjs');
  for (const off of ['', 'menusSaidFirst']) {
    process.env.PRESERVE_OFF = off;
    const q = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await q.setContent(STAYS.replace('<p>Shop</p>', `<p>${Array.from({ length: 12 }, (_, i) => `<a href="/l${i}">Link ${i}</a> `).join('')}</p>`)); await sleep(200);
    const seen = await probeHeaderMenus(q);
    if (off) assert.equal(seen.plates, undefined); else assert.ok(seen.plates > 1 && seen.cups > 1 && seen['link 0'] === 0 && seen['link 11'] === 0, JSON.stringify(seen));
    await q.close();
  }
  // A small menu is seen wherever the header stands: under a bar on one page, at the window's top on the other (Grundig).
  for (const [top, off] of [[0, ''], [33, ''], [66, ''], [0, 'menuNearPoints']]) {
    process.env.PRESERVE_OFF = off;
    const q = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await q.setContent(`<style>body{margin:0;font:12px sans-serif}header{margin-top:${top}px;height:54px;padding:20px 460px;box-sizing:border-box;position:relative;z-index:2}li{list-style:none;position:relative;width:180px}ul ul,.sub{display:none;position:absolute;left:0;top:30px;width:250px;height:60px;background:#fff}li:hover .sub{display:block}</style><header><li><a href="/p">Parts</a><div class="sub">RV</div></li></header><main style="height:2000px">Page</main>`); await sleep(100);
    const n = (await probeHeaderMenus(q)).parts; assert.ok(off ? n < 2 : n >= 2, `${top} ${off}: ${n}`); await q.close();
  }
  for (const off of ['', 'hoverHeader']) {
    process.env.PRESERVE_OFF = off;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: STAYS })); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    if (off) { assert.ok(!rec.states.some((x) => (x.u || {}).head), JSON.stringify(rec.states)); await ctx.close(); continue; }
    assert.equal(rec.states.filter((x) => (x.u || {}).head).length, 2, 'both menus: ' + JSON.stringify(rec));
    const html = (await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script>var T[\s\S]*?<\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>'); await ctx.close();
    const copy = await browser.newPage({ viewport: { width: 1200, height: 700 } }); await copy.setContent(html); await sleep(200);
    const open = async (x, y) => { await copy.mouse.move(x, y, { steps: 4 }); await sleep(400); return copy.evaluate(() => [...document.querySelectorAll('.panel')].map((e) => +e.classList.contains('is-open')).join('')); };
    const [plates, cups] = await copy.evaluate(() => [...document.querySelectorAll('.t')].map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    assert.deepEqual([await open(...plates), await open(600, 300), await open(600, 600), await open(...cups), await open(600, 20), await open(...plates), await open(50, plates[1])], ['10', '10', '10', '01', '00', '10', '00']);
    await copy.close();
  }
  console.log('acts hover tall panel: ok');
} finally { await browser.close(); }
process.exit(0);
