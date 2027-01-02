// A header the live page holds at the top of the window all the way down (it takes a class on the first scroll and
// sticks from then on) and the copy lets scroll away. Every picture the check takes is lined up on the part itself,
// so such a copy read as matching (Escale Designs, Shopify working set, seen by eye 2026-12-22). The check now looks,
// at two depths, for a bar held across the window's top on the live page and in the copy.
// Usage: node test-behavior-top-bar.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { serve } = await import('./gate.mjs');
const { launch } = await import('./lib.mjs');
const { probeBehavior, compareBehavior } = await import('./behavior.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-topbar-'));
// held: 1 the header sticks once scrolled, 0 it never does; short: a page under three screens.
const html = (held, short) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:20px sans-serif}
#hd{height:70px;background:#fff;border-bottom:1px solid #ccc;position:relative;z-index:3}#hd.stuck{position:sticky;top:0}
section{height:${short ? 300 : 900}px}section:nth-child(odd){background:#eee}</style></head><body>
<div id="hd"><a href="/">Store</a></div>
<section data-section-id="a"><p>One</p></section><section data-section-id="b"><p>Two</p></section><section data-section-id="c"><p>Three</p></section><section data-section-id="d"><p>Four</p></section><section data-section-id="e"><p>End</p></section>
<script>${held === 2 ? "hd.style.cssText='position:fixed;top:0;left:0;right:0;transform:translateY(-100%)';hd.setAttribute('data-pv-dir','{}');hd.textContent='Store'" : held === 6 ? "hd.classList.add('stuck');hd.setAttribute('data-pv-dir','{}')" : held === 3 ? "addEventListener('scroll',function(){hd.classList.toggle('stuck',scrollY>810)},{passive:true})" : held === 5 ? "var y0=0;addEventListener('scroll',function(){var up=scrollY<y0;y0=scrollY;hd.style.cssText=up&&scrollY>0?'position:sticky;top:0':''},{passive:true})" : held === 4 ? "addEventListener('scroll',function(){if(scrollY>0)hd.classList.add('stuck');hd.style.background='none';hd.style.pointerEvents='none';hd.firstElementChild.style.cssText=scrollY>1200?'display:block;transform:translateY(-100px)':''},{passive:true})" : held ? "addEventListener('scroll',function(){if(scrollY>0)hd.classList.add('stuck')},{passive:true})" : ''}</script></body></html>`;
for (const [name, held, short] of [['live', 1, 0], ['good', 1, 0], ['lost', 0, 0], ['liveshort', 1, 1], ['lostshort', 0, 1], ['lostdir', 2, 0], ['livelate', 3, 0], ['liveslid', 4, 0], ['liveback', 5, 0], ['dirstuck', 6, 0]]) { fs.mkdirSync(path.join(dir, name)); for (const f of ['index.html', 'desktop.html']) fs.writeFileSync(path.join(dir, name, f), html(held, short)); }
for (const [name, css] of [['liveheader', ''], ['awayheader', 'header{transform:translateY(-100%)}'], ['fadeheader', '@keyframes in{from{opacity:0}to{opacity:1}}header{animation:in 1s 1.3s both}']]) { fs.mkdirSync(path.join(dir, name)); for (const f of ['index', 'desktop']) fs.writeFileSync(path.join(dir, name, f + '.html'), `<!doctype html><style>body{margin:0}header{height:70px}section{height:400px}${css}</style><header><a href="/">Store</a> <button>Menu</button></header><section>One</section><section>Two</section>`); }
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  // Each page is looked at once and three are looked at side by side: a look takes most of a minute.
  const looks = new Map(), look = (name, isCopy) => probeBehavior(browser, `${base}/${name}/${isCopy ? 'desktop' : 'index'}.html`, 'desktop', { isCopy });
  const todo = [['live', false], ['good', true], ['lost', true], ['livelate', false], ['liveslid', false], ['liveback', false], ['liveheader', false], ['awayheader', true], ['dirstuck', true], ['lostdir', true], ['liveshort', false], ['lostshort', true]];
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) { const [name, isCopy] = todo.shift(); looks.set(name + isCopy, await look(name, isCopy)); } }));
  const probe = async (name, isCopy) => (!process.env.PRESERVE_OFF && looks.get(name + isCopy)) || look(name, isCopy);
  const live = await probe('live', false), good = await probe('good', true), lost = await probe('lost', true);
  assert.ok(!live.error && !good.error && !lost.error, 'the probes run: ' + [live.error, good.error, lost.error]);
  assert.equal(live.top.held, true, 'the live header is held at both depths: ' + JSON.stringify(live.top));
  assert.equal(live.top.h, 71);
  assert.deepEqual(compareBehavior(live, good, 'desktop')['top-bar-not-held'], [], 'a copy that holds it passes');
  assert.equal(compareBehavior(live, lost, 'desktop')['top-bar-not-held'].length, 1, 'a copy that lets it go is found: ' + JSON.stringify(lost.top));
  assert.deepEqual(compareBehavior(lost, live, 'desktop')['top-bar-not-held'], [], 'a bar only the copy holds is not this finding');
  // One that takes hold only further down than the first look (Bezier Games, 810 px, 2026-12-27).
  const late = await probe('livelate', false);
  assert.equal(late.top.held, true, 'a bar that takes hold further down is held: ' + JSON.stringify(late.top));
  assert.equal(compareBehavior(late, lost, 'desktop')['top-bar-not-held'].length, 1, 'and a copy without it is found');
  // The holder stays pinned and the header slides out of it as the page goes down (Glacier, 2026-12-28).
  const slid = await probe('liveslid', false);
  assert.equal(slid.top.down, false, 'an empty holder is no bar: ' + JSON.stringify(slid.top));
  assert.equal(compareBehavior(slid, good, 'desktop')['top-bar-stays'].length, 1, 'and a copy whose header never leaves is found');
  // Gone going down, back on the way up (Tote Label, 2026-12-28): a copy that never brings it back is found.
  const back = await probe('liveback', false), gone = await probe('lost', true);
  assert.deepEqual([back.top.down, back.top.back, gone.top.back], [false, true, false], JSON.stringify([back.top, gone.top]));
  assert.equal(compareBehavior(back, gone, 'desktop')['top-bar-not-back'].length, 1, 'found');
  assert.deepEqual([compareBehavior(back, back, 'desktop'), compareBehavior(gone, back, 'desktop'), compareBehavior(back, good, 'desktop')].map((r) => r['top-bar-not-back'].length), [0, 0, 0], 'alike, only in the copy, or held all along: not this');
  // A header that is there as the live page opens and out of the window as the copy does (Contourkin, 2026-12-28).
  const opens = { ...live, atTop: { n: 4, at: null } }, shut = { ...good, atTop: { n: 0, at: null } };
  assert.equal(live.atTop.n, 0, 'the first test pages name no header: ' + JSON.stringify(live.atTop));
  const [hd, away] = [await probe('liveheader', false), await probe('awayheader', true)];
  assert.deepEqual([hd.atTop.n, away.atTop.n], [2, 0], JSON.stringify([hd.atTop, away.atTop]));
  assert.equal(compareBehavior(hd, away, 'desktop')['top-bar-missing'].length, 1, 'found');
  assert.deepEqual([compareBehavior(opens, opens, 'desktop'), compareBehavior(shut, opens, 'desktop'), compareBehavior(shut, shut, 'desktop')].map((r) => r['top-bar-missing'].length), [0, 0, 0], 'there on both, only in the copy, or on neither: not this');
  process.env.PRESERVE_OFF = 'topBarMissing'; assert.deepEqual(compareBehavior(hd, away, 'desktop')['top-bar-missing'], [], 'rule off'); delete process.env.PRESERVE_OFF;
  // A header that fades in as the page opens, on both alike, is read once its opening has played: Oscar Health's comes
  // in 1.3 s after the page opens, and the copy, served in an instant, was read before it began (2026-12-30).
  const fade = await probe('fadeheader', true);
  assert.equal(fade.atTop.n, 2, 'read after its opening: ' + JSON.stringify(fade.atTop));
  assert.equal(compareBehavior(hd, fade, 'desktop')['top-bar-missing'].length, 0, 'not held');
  process.env.PRESERVE_OFF = 'topBarOpening'; assert.equal((await probe('fadeheader', true)).atTop.n, 0, 'switch off: read at once'); delete process.env.PRESERVE_OFF;
  // It is its own: a header that leaves on the live page and stays over the copy all the way down (Lobie, 2026-12-23).
  assert.equal(compareBehavior(lost, live, 'desktop')['top-bar-stays'].length, 1, 'a bar only the copy holds is found');
  assert.deepEqual(compareBehavior(live, good, 'desktop')['top-bar-stays'], [], 'one both hold is not');
  assert.deepEqual(compareBehavior(live, lost, 'desktop')['top-bar-stays'], [], 'nor one only the live page holds');
  process.env.PRESERVE_OFF = 'topBarStays'; assert.deepEqual(compareBehavior(lost, live, 'desktop')['top-bar-stays'], [], 'rule off'); delete process.env.PRESERVE_OFF;
  // A bar the live page shows near the top and takes away further down, kept showing all the way down by the copy
  // (Tote Label's phone copy, Shopify round 5, 2026-12-25): found two screens down, where only the copy holds one.
  {
    const goes = { ...live, top: { ...live.top, held: false, any: true, down: false } }, stays = { ...good, top: { ...good.top, held: true, any: true, down: true } };
    assert.equal(compareBehavior(goes, stays, 'mobile')['top-bar-stays'].length, 1, 'a bar the copy keeps showing where the live page took it away is found');
    assert.deepEqual(compareBehavior(goes, { ...stays, top: { ...stays.top, held: false, down: false } }, 'mobile')['top-bar-stays'], [], 'a copy that takes it away too passes');
    assert.deepEqual(compareBehavior({ ...goes, top: { ...goes.top, down: true } }, stays, 'mobile')['top-bar-stays'], [], 'a bar the live page still holds further down is not this');
    // A copy that turns its bar with the scroll's direction is excused, unless the bar is still there after a few more
    // steps down (Mycurestore, 2026-12-28).
    const turns = { ...stays, top: { ...stays.top, dirAny: true } };
    assert.deepEqual(compareBehavior(goes, turns, 'mobile')['top-bar-stays'], [], 'one jump does not tell which way it was going');
    assert.equal(compareBehavior(goes, { ...turns, top: { ...turns.top, stepped: true } }, 'mobile')['top-bar-stays'].length, 1, 'still there after steps down');
    process.env.PRESERVE_OFF = 'topBarStaysDown'; assert.deepEqual(compareBehavior(goes, stays, 'mobile')['top-bar-stays'], [], 'rule off'); delete process.env.PRESERVE_OFF;
  }
  // A copy whose bar the capture saw turn with the scroll's direction, away at both depths (Altos Labs, 2026-12-24).
  assert.equal((await probe('dirstuck', true)).top.stepped, true, 'a copy whose bar turns in name only still shows it after steps down');
  const ld = await probe('lostdir', true);
  assert.equal(ld.top.dir, true, 'the direction bar is seen: ' + JSON.stringify(ld.top));
  assert.deepEqual(compareBehavior(live, ld, 'desktop')['top-bar-not-held'], [], 'a bar that turns with the direction is not this finding');
  process.env.PRESERVE_OFF = 'topBarDirection'; assert.equal(compareBehavior(live, ld, 'desktop')['top-bar-not-held'].length, 1, 'rule off'); delete process.env.PRESERVE_OFF;
  const ls = await probe('liveshort', false), cs = await probe('lostshort', true);
  assert.deepEqual(compareBehavior(ls, cs, 'desktop')['top-bar-not-held'], [], 'a page too short to look twice is left alone');
  process.env.PRESERVE_OFF = 'topBarHeld';
  const l2 = await probe('live', false); assert.equal(l2.top, undefined, 'rule off: not looked for');
  assert.deepEqual(compareBehavior(l2, lost, 'desktop')['top-bar-not-held'], []);
  // Header menus (header-menus.mjs, 2026-12-27): hovered on both sides, and one that opens on the live page only is found.
  const { probeHeaderMenus } = await import('./header-menus.mjs');
  const menus = async (open) => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(`<style>body{margin:0;height:3000px}header{display:flex;gap:40px;height:70px;align-items:center;padding:0 40px}.sub{display:none;position:absolute;left:0;top:70px;width:1200px;height:300px;background:#cde}${open.map((i) => `#m${i}:hover .sub{display:block}`).join('')}</style><header>${[1, 2].map((i) => `<div id="m${i}"><a href="/${i}">Menu ${i}</a><div class="sub">Things</div></div>`).join('')}<a href="/about">About</a></header><main>Page</main>`);
    const r = await probeHeaderMenus(p); await p.close(); return r; };
  const both = await menus([1, 2]), one = await menus([1]);
  assert.ok(both['menu 1'] >= 2 && both['menu 2'] >= 2 && both.about === 0, 'two menus open, a plain link does not: ' + JSON.stringify(both));
  // A window that comes by itself while an item is pointed at, and stays, is no menu of that item's (Fiesta Factory).
  const popup = async () => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(`<style>body{margin:0;height:3000px}header{display:flex;gap:40px;height:70px;align-items:center;padding:0 40px}.sub{display:none;position:absolute;left:0;top:70px;width:600px;height:300px;background:#cde}#m2:hover .sub{display:block}.pop{position:fixed;right:0;top:100px;width:700px;height:500px;background:#fed}</style><header><a href="/log">Log in</a><div id="m2"><a href="/2">Menu 2</a><div class="sub">Things</div></div><a href="/about">About</a></header><main>Page</main><script>document.querySelector('a').addEventListener('mouseenter',()=>setTimeout(()=>{const d=document.createElement('div');d.className='pop dropdown-like';d.textContent='Join';document.body.append(d)},300))</script>`);
    const r = await probeHeaderMenus(p); await p.close(); return r; };
  const pop = await popup(); assert.ok(pop['log in'] === 0 && pop.about === 0 && pop['menu 2'] >= 2, 'the window is no menu, the menu still is: ' + JSON.stringify(pop));
  process.env.PRESERVE_OFF = 'menusLeave'; const pop0 = await popup(); delete process.env.PRESERVE_OFF; assert.ok(pop0['log in'] >= 2, 'rule off: ' + JSON.stringify(pop0));
  const said = (l, c) => compareBehavior({ ...live, menus: l }, { ...good, menus: c }, 'desktop')['dropdown-broken'];
  assert.ok(/menu 2/.test(said(both, one)[0]?.detail) && !/menu 1/.test(said(both, one)[0].detail), 'the one shut in the copy is named');
  assert.deepEqual([said(both, both), said(one, both), said(both, {}), said(null, one)], [[], [], [], []], 'alike, live shut, no such item, not looked at: nothing said');
  // One that opens on both, in the corner of the copy's window instead of under its link, is found too (Little Big Bikes).
  const { strayHeaderMenus } = await import('./header-menus.mjs');
  assert.deepEqual(strayHeaderMenus({ guide: [30, 31, 32], faqs: [30, 31], about: [] }, { guide: [0, 1, 2], faqs: [31, 32], about: [] }), ['guide']);
  const stray = (l, c) => compareBehavior({ ...live, menuPlaces: l }, { ...good, menuPlaces: c }, 'desktop')['menu-misplaced'];
  assert.ok(/guide/.test(stray({ guide: [30, 31] }, { guide: [0, 1] })[0]?.detail));
  assert.deepEqual([stray({ guide: [30, 31] }, { guide: [31, 36] }), stray({ guide: [30, 31] }, {}), stray(undefined, { guide: [0, 1] })], [[], [], []], 'overlapping, missing or not looked at: nothing said');
  // One that opens in the right place with another menu's list beside its own is found as well (Primitive Skate).
  const { mixedHeaderMenus } = await import('./header-menus.mjs');
  const listed = async (mix) => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), ul = (k) => `<div class="l${k}">${[1, 2, 3, 4].map((i) => `<a href="/${k}${i}">${k} link ${i}</a><br>`).join('')}</div>`;
    await p.setContent(`<style>body{margin:0;height:3000px}header{display:flex;gap:40px;height:70px;align-items:center;padding:0 40px}.sub{display:none;position:absolute;left:0;top:70px;width:1200px;background:#cde}header>div:hover .sub{display:block}</style><header><div><a href="/s">Shop</a><div class="sub">${ul('shop')}<p style="height:200px">.</p></div></div><div><a href="/c">Collections</a><div class="sub">${mix ? ul('shop') : ''}${ul('coll')}<p style="height:200px">.</p></div></div></header><main><a href="/m">Page</a></main>`);
    const lists = {}; await probeHeaderMenus(p, {}, lists); await p.close(); return lists; };
  const [own, mix] = await Promise.all([listed(false), listed(true)]);
  assert.ok(own.shop?.length === 4 && own.collections?.length === 4, JSON.stringify(own));
  assert.deepEqual([mixedHeaderMenus(own, mix), mixedHeaderMenus(own, own), mixedHeaderMenus(mix, own), mixedHeaderMenus(undefined, mix)], [['collections'], [], [], []], JSON.stringify(mix));
  assert.ok(/collections/.test(compareBehavior({ ...live, menuLists: own }, { ...good, menuLists: mix }, 'desktop')['dropdown-broken'][0]?.detail));
  // The same links standing elsewhere in the menu (Primitive Skate's columns, pushed together): a finding of its own. Not
  // the whole menu 40 px higher, as where an announcement bar is left out of the copy.
  const { shiftedHeaderMenus } = await import('./header-menus.mjs');
  const spread = async (gap, top) => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(`<style>body{margin:0;height:3000px}header{padding:${top}px 40px 0;height:70px}.sub{display:none;position:absolute;left:0;top:${top + 50}px;width:1200px;height:300px;background:#cde}header>div:hover .sub{display:block}.c{float:left;width:100px;margin-right:${gap}px}</style><header><div><a href="/s">Shop</a><div class="sub">${[1, 2, 3, 4, 5, 6].map((i) => `<div class="c"><a href="/${i}">Link ${i}</a></div>`).join('')}</div></div></header><main><a href="/m">Page</a></main>`);
    const spots = {}; await probeHeaderMenus(p, {}, {}, {}, spots); await p.close(); return spots; };
  const [wide, tight, higher] = await Promise.all([spread(80, 50), spread(0, 50), spread(80, 10)]);
  assert.equal(Object.keys(wide.shop || {}).filter(Boolean).length, 6, JSON.stringify(wide));
  assert.deepEqual([shiftedHeaderMenus(wide, tight), shiftedHeaderMenus(wide, higher), shiftedHeaderMenus(wide, wide), shiftedHeaderMenus(wide, undefined)], [['shop'], [], [], []], JSON.stringify([tight, higher]));
  const aside = { shop: Object.fromEntries(Object.entries(wide.shop).map(([w, [x, y]]) => [w, [x - 155, y]])) };
  assert.deepEqual([shiftedHeaderMenus(wide, aside), shiftedHeaderMenus(wide, { shop: { ...aside.shop, '': wide.shop[''] } })], [[], ['shop']], 'a menu that moved with its item is where it belongs');
  assert.ok(/stand in other places/.test(compareBehavior({ ...live, menuSpots: wide }, { ...good, menuSpots: tight }, 'desktop')['menu-misplaced'].at(-1)?.detail));
  console.log('top bar held: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
