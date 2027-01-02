// A size the site's code hands a part through a named value it writes on the part (a menu panel as tall as the menu
// showing) is kept by name in the rule our stylesheet writes for each recorded state. ramp.com's three kinds of menu
// share one panel: each state left a rule with its own height under the same open mark, the last one won, and every
// menu opened cut off at the shortest menu's height (2026-12-13).
// A panel the hover adds, sized by such a value alone with no mark of its own changing, gets its rule too: route.com's
// menus opened 0 by 0 without it (2026-12-13).
// Usage: node test-own-css-act-var.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { ACT_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoav-'));
fs.mkdirSync(path.join(stage, 'a'));
const acts = [300, 500, 200].map((h, i) => ({ k: 'h', t: ['t' + i], ch: { vp: { a: { 'data-state': ['closed', 'open'] }, s: { '--menu-height': [null, h + 'px'] } } }, add: [], u: { leave: true } }));
acts.push({ k: 'h', t: ['t3'], ch: { t3: { a: { 'data-state': ['closed', 'open'] } }, ap: { s: { '--panel-height': [null, '260px'] } } }, add: ['ap'], u: { leave: true } });
const page = `<!doctype html><html><head><style>body{margin:120px 0 0 200px;font:16px sans-serif}button{width:100px;height:40px}
.vp{height:var(--menu-height);overflow:hidden;background:#eee;width:600px}.vp[data-state=closed]{height:0}.ap{height:var(--panel-height);width:300px;background:#ddd;overflow:hidden}</style></head><body>
<button data-pv-at="t0">One</button><button data-pv-at="t1">Two</button><button data-pv-at="t2">Three</button><button data-pv-at="t3" data-state="closed">Four</button>
<div class="vp" data-pv-at="vp" data-state="closed"><div style="height:800px">menu</div></div>
<div class="ap" data-pv-at="ap" data-pv-hide="" style="display:none!important"><div style="height:700px">panel</div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
// (The pointer is kept off the links: resting on one, it opens that menu by itself.)
await p.mouse.move(700, 500);
const tall = [];
for (let i = 0; i < 3; i++) {
  await p.evaluate((i) => window.__pvAct(i, 1), i);
  tall.push(await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="vp"]').getBoundingClientRect().height)));
  await p.evaluate((i) => window.__pvAct(i, 0), i);
}
tall.push(await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="vp"]').getBoundingClientRect().height)));
await p.evaluate(() => window.__pvAct(3, 1));
const added = await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="ap"]').getBoundingClientRect().height));
// A box the script gives one inline style while a class on <html> moves it aside: only the script's own style is left out
// of our rules, not the move (Bezier Games' phone menu opened behind the page, 2026-12-27).
process.env.PRESERVE_PLATFORM = 'shopify';
const aside = [];
for (const off of ['', 'inlineOnlyItsOwn']) {
  process.env.PRESERVE_OFF = off;
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoai-')); fs.mkdirSync(path.join(st, 'a'));
  const act = [{ k: 'c', t: ['b'], ch: { html: { c: [['open'], []] }, box: { s: { 'min-height': [null, '500px'] } } }, add: [], u: { out: true } }];
  const pg = `<!doctype html><html data-pv-at="html"><head><style>body{margin:0}.box{height:300px;background:#cde}html.open .box{transform:translate(200px,0)}</style></head><body><button data-pv-at="b">Menu</button><div class="box" data-pv-at="box">page</div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(act)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), pg);
  await ownCss(st); await p.goto('file://' + path.join(st, 'desktop.html')); await p.evaluate(() => window.__pvAct(0, 1));
  aside.push(await p.evaluate(() => { const r = document.querySelector('[data-pv-at="box"]').getBoundingClientRect(); return [r.left, r.height]; }));
}
// Menus inside a header that carries the open one's height, each cut to it: every menu opens to its own height; one that
// only happens to measure the same keeps its number (Cranks and Coffee, 2026-12-28).
const inside = [];
for (const off of ['', 'actVarsInside,actsMarkElsewhere']) {
  process.env.PRESERVE_OFF = off;
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvovi-')); fs.mkdirSync(path.join(st, 'a'));
  const act = [172, 400, 202].map((h, i) => ({ k: 'h', t: ['w' + i], ch: { hd: { a: { 'aria-expanded': ['false', 'true'] }, s: { '--sub-height': ['0px', h + 'px'] } }, ['m' + i]: { a: { 'data-active': [null, ''] } } }, add: [], u: { leave: true } }));
  const pg = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.hd{height:40px;position:relative}.m{position:absolute;top:40px;left:0;width:600px;height:500px;visibility:hidden;clip-path:rect(0 100% var(--sub-height) 0);transition:clip-path .2s}.m[data-active]{visibility:visible}.hd::after{content:"";position:absolute;top:40px;left:0;width:100%;height:var(--sub-height);background:#eee}.same{width:50px;height:10px}.hd[aria-expanded=true] .same{height:172px}</style></head><body>
<div class="hd" data-pv-at="hd" aria-expanded="false" style="--sub-height:0px">${[0, 1, 2].map((i) => `<a data-pv-at="w${i}">Word ${i}</a><div class="m" data-pv-at="m${i}">menu ${i}</div>`).join('')}<div class="same"></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(act)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), pg);
  await ownCss(st); await p.goto('file://' + path.join(st, 'desktop.html')); await p.mouse.move(700, 700); const got = [];
  for (let i = 0; i < 3; i++) {
    await p.evaluate((i) => window.__pvAct(i, 1), i); await p.waitForTimeout(350);
    got.push(await p.evaluate((i) => [getComputedStyle(document.querySelector(`[data-pv-at="m${i}"]`)).clipPath, getComputedStyle(document.querySelector('[data-pv-at="hd"]'), '::after').height, document.querySelector('[data-pv-at="hd"]').lastElementChild.offsetHeight], i));
    await p.evaluate((i) => window.__pvAct(i, 0), i);
  }
  inside.push(got);
}
// A menu that takes the pointer only while its header is pointed at: the copy's menu does too once it is open, and lets
// it through while shut (Sharge, 2026-12-28).
const takes = []; let takesRep = '';
for (const off of ['', 'menuTakesPointer']) {
  process.env.PRESERVE_OFF = off;
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoap-')); fs.mkdirSync(path.join(st, 'a'));
  const act = [{ k: 'h', t: ['li'], ch: { d: { a: { 'data-open': [null, ''] } } }, add: [], u: { leave: true } }];
  const pg = `<!doctype html><html><head><style>body{margin:0}header{height:60px}.li{width:100px;height:60px}.d{position:absolute;top:60px;left:0;width:400px;height:200px;background:#cde;opacity:0;pointer-events:none}.d[data-open]{opacity:1}header:hover .d[data-open]{pointer-events:auto}</style></head><body><header><div class="li" data-pv-at="li">Menu<div class="d" data-pv-at="d"><a href="#">Inside</a></div></div></header>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(act)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), pg);
  // (With a pointer resting on the menu's word while we measure, as the runner's older Chromium has it by itself.)
  process.env.PV_TEST_CORNER = '1'; const rep = await ownCss(st); delete process.env.PV_TEST_CORNER; if (!off) takesRep = JSON.stringify(rep).slice(0, 700); await p.mouse.move(700, 500); await p.goto('file://' + path.join(st, 'desktop.html')); await p.waitForTimeout(200);
  const hit = () => p.evaluate(() => document.elementFromPoint(300, 200)?.getAttribute('data-pv-at') || '');
  const shut = await hit(); await p.mouse.move(40, 30, { steps: 4 });
  // (Read once the menu is open, however long a busy machine takes over it.)
  await p.waitForSelector('.d[data-open]', { state: 'attached', timeout: 20000 }); await p.waitForTimeout(500); takes.push([shut, await hit()]);
  await p.mouse.move(700, 500);
}
// One panel serving two states that share their nearest mark (both hide the box beside it) and differ by a class on
// the holder: each opens in its own place (Tenn Travel's menu opened where its search bar does, 2026-12-27).
const place = [];
for (const off of ['', 'actsOwnMark']) {
  process.env.PRESERVE_OFF = off;
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoam-')); fs.mkdirSync(path.join(st, 'a'));
  const act = ['as-search', 'as-side'].map((c, i) => ({ k: 'c', t: ['b' + i], ch: { pop: { c: [[c], []] }, near: { a: { hidden: [null, ''] } } }, add: [], u: { esc: true } }));
  const pg = `<!doctype html><html><head><style>body{margin:0}.pop{position:relative;width:600px;height:400px}.stage{position:absolute;inset:0}.panel{position:relative;width:100px;height:100px;background:#cde}.as-search .panel{top:32px;margin:0 auto;width:200px}.as-side .panel{margin-left:auto;width:300px}</style></head><body><button data-pv-at="b0">Search</button><button data-pv-at="b1">Menu</button><div class="pop" data-pv-at="pop"><i data-pv-at="near">x</i><div class="stage"><div class="panel" id="p">panel</div></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(act)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), pg);
  await ownCss(st); await p.goto('file://' + path.join(st, 'desktop.html')); const at = [];
  for (const i of [0, 1]) { await p.evaluate((i) => window.__pvAct(i, 1), i); at.push(await p.evaluate(() => { const r = document.getElementById('p').getBoundingClientRect(), q = document.querySelector('.stage').getBoundingClientRect(); return [r.left, r.top - q.top, r.width].map(Math.round).join(); })); await p.evaluate((i) => window.__pvAct(i, 0), i); }
  place.push(at);
}
await b.close();
assert.deepEqual(inside[0], [172, 400, 202].map((h) => [`inset(0px 0% calc(100% - ${h}px) 0px)`, `${h}px`, 172]), 'menus inside: ' + JSON.stringify(inside[0]));
assert.ok(inside[1].some((x, i) => !x[0].includes([172, 400, 202][i] + 'px')), 'rule off: ' + JSON.stringify(inside[1]));
assert.deepEqual(aside, [[200, 500], [0, 500]], 'the box moves aside and takes its height; without the rule it stays: ' + JSON.stringify(aside));
assert.deepEqual(takes, [['', 'd'], ['', '']], 'the opened menu takes the pointer, the shut one does not; without the rule neither: ' + JSON.stringify(takes) + takesRep);
assert.equal(added, 260, 'a panel the hover adds opens to the height it was handed: ' + added);
assert.deepEqual(tall, [300, 500, 200, 0], 'each menu opens the panel to its own height, and it closes: ' + JSON.stringify(tall));
assert.deepEqual(place[0], ['200,32,200', '300,0,300'], 'each state puts the panel in its own place: ' + JSON.stringify(place));
assert.notDeepEqual(place[1], place[0], 'the rule off: they mix, as before');
// A phone menu the theme sizes by a page setting it writes from the window ("--viewport-height: 844px") less the
// header's foot (Ecostrong, 2026-12-28): the copy's menu is the window's height in every window, and ends at its foot
// although the header's foot was measured with an announcement bar, left out of the copy, still over it.
{
  process.env.PRESERVE_PLATFORM = 'shopify';
  const { actsWindowTall } = await import('./build.mjs'); const cheerio = await import('cheerio');
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoat-')); fs.mkdirSync(path.join(st, 'a'));
  const H = { desktop: 900, mobile: 844 };
  // (And one whose script writes the number itself on the menu, "max-height: 706px", beside it: Grundig; and one whose theme reckons the window itself, "--vh: 8.44px": Tote Label, the same day.)
  for (const l of ['desktop', 'mobile']) {
    const D = [{ k: 'c', t: ['b'], ch: { b: { a: { 'aria-expanded': ['false', 'true'] } }, r: { s: { '--viewport-height': [null, `${H[l]}px`], '--head': [null, '138px'], '--other-height': [null, '300px'] } } }, add: [], u: {} }, { k: 'c', t: ['b2'], ch: { m2: { c: [['open'], []], s: { 'max-height': [null, `${H[l] - 138}px`] } }, m3: { c: [['open'], []], s: { 'max-height': [null, `${H[l] - 138}px`] } } }, add: [], u: {} }, { k: 'c', t: ['b3'], ch: { b3: { a: { 'aria-expanded': ['false', 'true'] } }, r: { s: { '--foot': [null, '138px'] } } }, add: [], u: {} }];
    const $ = cheerio.load(`<!doctype html><html data-pv-at="r" style="--vh:${H[l] / 100}px;--page-head:100px"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:100px;position:relative;background:#036}header button{width:44px;height:44px}
.dr{position:absolute;top:100%;left:0;width:100%;height:0;overflow:hidden;background:#fff}button[aria-expanded=true]~.dr{height:calc(var(--viewport-height,100dvh) - var(--head))}main{height:3000px;background:#ccc}.mm{position:fixed;top:100px;left:0;width:100%;height:100vh;background:#fff;visibility:hidden}.mm.short{height:200px}.mm.open{visibility:visible}.vv{position:fixed;top:100px;left:0;width:100%;height:0;background:#fff}button[aria-expanded=true]~#m4{height:calc(var(--vh,1vh)*100 - var(--foot))}button[aria-expanded=true]~#m5{height:620px}button[aria-expanded=true]~#m6{height:calc(var(--vh,1vh)*100 - var(--page-head))}</style></head><body>
<header><button data-pv-at="b" aria-expanded="false">=</button><div class="dr"><p>menu</p></div></header><button data-pv-at="b2">2</button><div class="mm" id="m2" data-pv-at="m2">menu two</div><div class="mm short" id="m3" data-pv-at="m3">menu three</div><button data-pv-at="b3" aria-expanded="false">3</button><div class="vv" id="m4"><p>four</p></div><div class="vv" id="m5"><p>five</p></div><div class="vv" id="m6"><p>six</p></div><main>page</main><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(D)}</script></body></html>`);
    assert.equal(actsWindowTall($, H[l]), 1, 'the one setting that is the window');
    const s = JSON.parse($('#preserve-acts-data').html())[0].ch.r.s; assert.equal(s['--viewport-height'][1], '100dvh'); assert.equal(s['--other-height'][1], '300px');
    $('body').append(ACT_SCRIPT); fs.writeFileSync(path.join(st, `${l}.html`), $.html());
  }
  const r2 = await ownCss(st); for (const [l, x] of Object.entries(r2.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const b2 = await launch(), feet = [];
  for (const h of [700, 844, 1000]) { const q = await b2.newPage({ viewport: { width: 390, height: h } }); await q.goto('file://' + path.join(st, 'mobile.html')); await q.evaluate(() => window.__pvAct(0, 1)); await q.waitForTimeout(400); feet.push(await q.evaluate(() => Math.round(document.querySelector('header button ~ div').getBoundingClientRect().bottom))); }
  const two = [];
  for (const h of [700, 1000]) { const q = await b2.newPage({ viewport: { width: 390, height: h } }); await q.goto('file://' + path.join(st, 'mobile.html')); await q.evaluate(() => window.__pvAct(1, 1)); await q.waitForTimeout(400); two.push(await q.evaluate(() => [...document.querySelectorAll('[data-pv-at="m2"],[data-pv-at="m3"]')].map((e) => Math.round(e.getBoundingClientRect().bottom)).join())); }
  const three = [];
  for (const h of [700, 1000]) { const q = await b2.newPage({ viewport: { width: 390, height: h } }); await q.goto('file://' + path.join(st, 'mobile.html')); await q.evaluate(() => window.__pvAct(2, 1)); await q.waitForTimeout(400); three.push(await q.evaluate(() => [...document.querySelectorAll('[data-pv-at="b3"] ~ div')].map((e) => Math.round(e.getBoundingClientRect().bottom)).join())); }
  await b2.close(); delete process.env.PRESERVE_PLATFORM;
  assert.deepEqual(three, ['700,720,700', '1000,720,1000'], 'a menu whose number is the window less a setting reaches the foot, one of its own height keeps it');
  assert.deepEqual(two, ['700,300', '1000,300'], 'a menu held back by the number alone reaches the foot, one that is short stays short');
  assert.deepEqual(feet, [700, 844, 1000], 'the opened menu reaches the foot of every window');
}
// A menu three lists deep whose second list stands "current: false" both at rest and with the third one open (Dorina's
// phone menu opened two places off to the left, empty, 2026-12-29): the third list's look waits for the third list.
{
  process.env.PRESERVE_PLATFORM = 'shopify';
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoal-')); fs.mkdirSync(path.join(st, 'a'));
  const D = [{ k: 'c', id: 'p0', t: ['b'], ch: { d: { a: { open: [null, ''] } } }, add: [], u: {} },
    { k: 'n', id: 'n0', in: 'p0', t: ['r1'], ch: { y: { s: { '--lvl': [null, '1'] } }, l1: { a: { 'aria-current': ['true', 'false'] } }, l2: { a: { 'aria-current': ['false', 'true'] } } }, add: [], u: {} },
    { k: 'n', id: 'n1', in: 'n0', t: ['r2'], ch: { y: { s: { '--lvl': ['1', '2'] } }, l2: { a: { 'aria-current': ['true', 'false'] } }, l3: { a: { 'aria-current': ['false', 'true'] } } }, add: [], u: {} }];
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:2000px}.d{position:fixed;inset:60px auto 0 0;width:300px;background:#fff;visibility:hidden;overflow:hidden}.d[open]{visibility:visible}.y{--lvl:0}ul{margin:0;padding:0;list-style:none}.a{transform:translate(calc(var(--lvl) * -100%))}.a button{display:block;width:300px;height:50px}.a ul{position:absolute;top:0;left:100%;width:100%;display:none}.a ul[aria-current=true],.a ul:has([aria-current=true]){display:block}</style></head><body><button data-pv-at="b" style="width:50px;height:50px">=</button>
<div class="d" data-pv-at="d"><div class="y" data-pv-at="y"><ul class="a" data-pv-at="l1" aria-current="true"><li><button data-pv-at="r1">Women</button><ul data-pv-at="l2" aria-current="false"><li><button data-pv-at="r2">Shoes</button><ul data-pv-at="l3" aria-current="false"><li><button>Boots</button></li></ul></li></ul></li></ul></div></div><script type="application/json" id="preserve-acts-data">${JSON.stringify(D)}</script>${ACT_SCRIPT}</body></html>`);
  const lefts = async (off) => {
    const t = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoam-')); fs.cpSync(st, t, { recursive: true }); if (off) process.env.PRESERVE_OFF = off; await ownCss(t); delete process.env.PRESERVE_OFF;
    const b3 = await launch(), q = await b3.newPage({ viewport: { width: 390, height: 844 } }), out = []; await q.goto('file://' + path.join(t, 'mobile.html'));
    for (const i of [0, 1, 2]) { await q.evaluate((i) => window.__pvAct(i, 1), i); await q.waitForTimeout(600); out.push(await q.evaluate(() => Math.round(document.querySelector('[data-pv-at="l1"],.d ul').getBoundingClientRect().left)));
    out.push(await q.evaluate(() => [...document.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 50 && r.width && r.left >= 0 && r.left < 300; }).map((e) => e.textContent).join())); }
    await b3.close(); return out;
  };
  const [on, off] = [await lefts(), await lefts('levelRestMarks')];
  assert.deepEqual(on, [0, 'Women', -300, 'Shoes', -600, 'Boots'], 'each list stands where its level puts it, and is drawn');
  assert.notEqual((await lefts('levelCarries')).at(-1), 'Boots', 'with that rule off the third list goes with the second');
  assert.equal(off[0], -600, 'with the rule off the menu opened with its first list out of sight');
  delete process.env.PRESERVE_PLATFORM;
}
const b2 = await launch();
// A shade two states mark alike, switched off for one of them by a rule that asks for a part further down the page (Almada's
// menu and cart, 2026-12-30): shown with the cart, not over the open menu.
for (const off of ['', 'actsMarkElsewhere']) {
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoms-')); fs.mkdirSync(path.join(st, 'a'));
  const D = ['menu', 'cart'].map((x) => ({ k: 'c', t: ['b' + x], ch: { shade: { c: [['is-visible'], []] }, [x]: { c: [['is-open'], []] } }, add: [], u: { again: true } }));
  const src = `<!doctype html><html><head><style>body{margin:0}.shade{display:none;position:fixed;inset:0;opacity:0;background:#000;z-index:40}.shade.is-visible{display:block;opacity:.3}.dr{display:none;position:fixed;top:60px;left:0;width:300px;height:400px;background:#fff;z-index:21}.dr.is-open{display:block}body:has(#menu.is-open) .shade{display:none}button{height:40px;width:90px}</style></head><body><div class="shade" data-pv-at="shade"></div><header><button data-pv-at="bmenu">Menu</button><button data-pv-at="bcart">Cart</button></header><main style="height:1500px">Page</main><div class="dr" id="menu" data-pv-at="menu"><a href="/a">Shop</a></div><div class="dr" id="cart" data-pv-at="cart"><a href="/b">Bag</a></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(D)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), src);
  process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off; await ownCss(st); delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  const q = await b2.newPage(); await q.goto('file://' + path.join(st, 'desktop.html')); await q.mouse.move(700, 500); const got = [];
  for (const i of [0, 1]) { await q.evaluate((i) => window.__pvAct(i, 1), i); await q.waitForTimeout(100); got.push(await q.evaluate(() => getComputedStyle(document.querySelector('[data-pv-at="shade"]')).display)); await q.evaluate((i) => window.__pvAct(i, 0), i); }
  assert.deepEqual(got, off ? ['block', 'block'] : ['none', 'block'], `the shade goes with the cart alone ${off}`); await q.close(); fs.rmSync(st, { recursive: true, force: true });
}
// One title line for every row of a menu, hidden while it is empty (Almada, 2026-12-30): each row's level shows its own title.
for (const off of ['', 'actWordsBack']) {
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvowb-')); fs.mkdirSync(path.join(st, 'a'));
  const D = [{ k: 'c', id: 'p0', t: ['b'], ch: { d: { a: { open: [null, ''] } } }, add: [], u: {} }, ...['Belts', 'Bags', 'Hats'].map((w, i) => ({ k: 'n', id: `n${i}`, in: 'p0', t: [`r${i}`], ch: { h: { a: { 'aria-hidden': ['true', 'false'] } }, tl: { w: [null, w] }, [`r${i}`]: { a: { 'aria-expanded': ['false', 'true'] } } }, add: [], u: {} }))];
  const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:1500px}.d{visibility:hidden;position:fixed;top:60px;left:0;width:300px;background:#fff}.d[open]{visibility:visible}.h[aria-hidden=true]{display:none}.t:empty{display:none}button{display:block;height:40px}</style></head><body><button data-pv-at="b">=</button><div class="d" data-pv-at="d"><div class="h" data-pv-at="h" aria-hidden="true"><button>Back</button><span class="t" data-pv-at="tl"></span></div>${[0, 1, 2].map((i) => `<button data-pv-at="r${i}" aria-expanded="false">Row ${i}</button>`).join('')}</div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(D)}</script>${ACT_SCRIPT}</body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), src);
  process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off; await ownCss(st); delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  const got = []; for (const i of [1, 2, 3]) { const q = await b2.newPage(); await q.goto('file://' + path.join(st, 'desktop.html')); await q.evaluate((i) => { window.__pvAct(0, 1); window.__pvAct(i, 1); }, i); await q.waitForTimeout(100);
    got.push(await q.evaluate(() => { const e = document.querySelector('[data-pv-at="tl"]'); return e.getClientRects().length ? e.textContent : ''; })); await q.close(); }
  assert.deepEqual(got, off ? ['Belts', '', ''] : ['Belts', 'Bags', 'Hats'], `every level shows its title ${off}`); fs.rmSync(st, { recursive: true, force: true });
}
await b2.close();
console.log('own-css act var: ok');
process.exit(0);
