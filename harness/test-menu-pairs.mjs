// A phone menu whose rows are a link with an arrow drawn in it, both opening the same level (Premiata, 2026-12-29):
// the level inside that one opens from the words as well as from the arrow, also where the two set their marks in
// another order (Sharge). And the menu's X says "chiudere", with no
// English word on it: a press shuts the menu in the copy, which was recorded as shutting on Escape.
// Usage: node test-menu-pairs.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
import { recordMenuLevels, actsVars, pressMenuShut, menuStays, pressMenuDown, menuDownFault } from './menu-levels.mjs';
import { ACT_SCRIPT, FAINT_TAP_SCRIPT } from './build.mjs';
import { launch, PROFILES } from './lib.mjs';

const acts = [{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { esc: true } }];
const arrow = `<img class="icon--chevron-right" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'/%3E" width="16" height="16">`;
const inner = (id, words) => `<ul class="lv" id="${id}"><li><a href="#" class="back-arrow">Indietro</a></li>${words.map((w, i) => `<li><a href="${i ? '#' : `/${id}-tutto`}" data-sub="${id}-${i}">${w}${arrow}</a><ul class="lv" id="${id}-${i}"><li><a href="#" class="back-arrow">Indietro</a></li><li><a href="/${id}${i}">Tutto</a></li><li><a href="/${id}${i}b">Novit\u00e0</a></li></ul></li>`).join('')}</ul>`;
const code = `<script>
const $=(q)=>document.querySelector(q);$('#burger').onclick=()=>$('#drawer').classList.add('open');const shut=()=>$('#drawer').classList.remove('open');$('#x').onclick=shut;addEventListener('keydown',(e)=>{if(e.key==='Escape')shut()});
document.querySelectorAll('[data-sub]').forEach((a)=>{const go=(m)=>(e)=>{e.preventDefault();e.stopPropagation();const l=document.getElementById(a.dataset.sub);l.classList.add('in');m.forEach((x)=>l.setAttribute(x,''))};a.onclick=go(['open','data-on']);a.querySelector('img').onclick=go(['data-on','open'])});
document.querySelectorAll('.back-arrow').forEach((a)=>a.onclick=(e)=>{e.preventDefault();e.stopPropagation();const l=a.closest('.lv');l.classList.remove('in');l.removeAttribute('open');l.removeAttribute('data-on')});
//# sourceURL=https://theme.example/x.js
</script>`;
const page = (own) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:16px sans-serif}ul{list-style:none;margin:0;padding:0}a{display:block;height:44px}img{float:right;cursor:pointer}#burger{width:60px;height:60px}#drawer{position:fixed;inset:0;background:#fff;overflow:hidden;display:none}#drawer.open{display:block}#x{width:44px;height:44px;margin-left:300px}
.lv{position:absolute;inset:50px 0 0;background:#fde;visibility:hidden}.lv.in{visibility:visible}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="drawer" data-pv-at="2"><div role="button" tabindex="0" aria-label="chiudere" id="x"><svg width="20" height="20"></svg></div><ul><li><a href="/uomo" aria-haspopup="true" aria-expanded="false" data-sub="uomo">Uomo${arrow}</a>${inner('uomo', ['Sneakers', 'Scarpe'])}</li><li><a href="/donna" aria-haspopup="true" aria-expanded="false" data-sub="donna">Donna${arrow}</a>${inner('donna', ['Borse', 'Stivali'])}</li><li><a href="/altro">Altro</a></li></ul></div>
<main style="height:2000px"><a href="/x">Shop</a></main><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${own}</body></html>`;

const browser = await launch();
const copyOf = async (off) => {
  process.env.PRESERVE_OFF = off;
  const c = await browser.newContext({ ...PROFILES.mobile.context }), p = await c.newPage();
  await c.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().endsWith('/') ? page(code) : 'elsewhere' })); await p.goto('http://shop.test/');
  const out = await recordMenuLevels(p); assert.ok(!out.error, out.error);
  await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove()));
  const html = (await p.content()).replace('</body>', `${ACT_SCRIPT}</body>`); await c.close(); process.env.PRESERVE_OFF = '';
  return { html, out };
};
// Taps on the copy; which levels show afterwards.
const tap = async (html, spots, before) => {
  const c = await browser.newContext({ ...PROFILES.mobile.context }), p = await c.newPage(); if (before) await p.addInitScript(before);
  await p.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('http://copy.test/');
  for (const s of spots) { const [x, y] = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s.endsWith('img') ? r.left + 8 : r.left + 20, r.top + 10]; }, s); await p.touchscreen.tap(x, y); await p.waitForTimeout(250); }
  const r = await p.evaluate(() => [...document.querySelectorAll('#drawer,.lv')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.id).join()); await c.close(); return r;
};
try {
  const on = await copyOf(''), off = await copyOf('levelsPairs');
  assert.deepEqual([on.out.kept, on.out.pairs], [6, 6], 'six levels, each with its words and its arrow: ' + JSON.stringify(on.out)); assert.ok(off.out.kept > 6);
  const words = '#burger|[data-sub="uomo"]|[data-sub="uomo-0"]'.split('|'), arrows = words.map((s, i) => (i ? `${s} img` : s));
  assert.equal(await tap(on.html, words), 'drawer,uomo,uomo-0', 'words, then words');
  assert.equal(await tap(on.html, arrows), 'drawer,uomo,uomo-0', 'arrow, then arrow');
  assert.equal(await tap(on.html, ['#burger', '[data-sub="donna"]', '[data-sub="donna-1"] img']), 'drawer,donna,donna-1', 'words, then arrow');
  assert.equal(await tap(on.html, [...words, '#uomo-0 .back-arrow']), 'drawer,uomo', 'back');
  assert.notEqual(await tap(off.html, words), 'drawer,uomo,uomo-0', 'without the rule the inner level is dead from the words');
  assert.equal(await tap(on.html, ['#burger', '#x']), '', 'the X shuts the menu');
  assert.equal(await tap(on.html, ['#burger', '#x'], () => { window.__pvNoShutWords = 1; }), 'drawer', 'without the rule it stays');
  // A site's own small box around a close button that takes no press itself (Contour & Kin).
  const boxed = on.html.replace(/<div role="button"[^>]*id="x"[\s\S]*?<\/div>/, '<x-shut id="x" style="display:block"><button aria-label="Close menu" style="width:8px;height:8px;pointer-events:none"><svg width="4" height="4"></svg></button></x-shut>'); assert.notEqual(boxed, on.html);
  assert.equal(await tap(boxed, ['#burger', '#x']), '', 'the small box shuts it too');
  // The dark layer lies over the menu button and is out of sight at once: the tap that shuts the menu is not also one on the button (SoccerMaxx).
  const shade = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}#burger{width:60px;height:60px}#drawer{position:fixed;inset:0;visibility:hidden}#drawer.open{visibility:visible}#shade{position:fixed;inset:0;background:rgba(20,20,20,.7)}</style></head><body><button id="burger" data-pv-at="1">=</button><div id="drawer" data-pv-at="2"><div id="shade" data-pv-at="3"></div><p style="position:absolute;bottom:0">Menu</p></div><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ ...acts[0], ch: { ...acts[0].ch, 3: { c: [['on'], []] } } }])}</script>${ACT_SCRIPT}${FAINT_TAP_SCRIPT}</body></html>`;
  assert.equal(await tap(shade, ['#burger']), 'drawer', 'the button opens it');
  assert.equal(await tap(shade, ['#burger', '#shade']), '', 'a tap on the dark layer over the button shuts it');
  assert.equal(await tap(shade, ['#burger', '#shade'], () => { window.__pvNoFaintDown = 1; }), 'drawer', 'without the rule the same tap opens it again');
  // The check presses the X on both pages.
  const shuts = async (html, before) => { const c = await browser.newContext({ ...PROFILES.mobile.context }), p = await c.newPage(); if (before) await p.addInitScript(before);
    await p.route('http://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('http://copy.test/'); const r = await pressMenuShut(p, async () => { await p.locator('#burger').tap(); return true; }); await c.close(); return r; };
  const [live, good, bad] = await Promise.all([shuts(page(code)), shuts(on.html), shuts(on.html, () => { window.__pvNoShutWords = 1; })]);
  assert.deepEqual([live.shut, menuStays(live, good), menuStays(live, bad)], [true, false, true], JSON.stringify([live, good, bad]));
  // An X that is only an element of the site's own, called "close", in a menu that lays a link where its button stood (Homebred).
  const plain = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}#burger{width:60px;height:60px}#drawer{position:fixed;inset:0;background:#fff;display:none}#drawer.open{display:block}li{height:60px}x-shut{position:absolute;right:20px;top:20px;width:20px;height:20px;cursor:pointer}</style></head><body><button id="burger" onclick="drawer.className='open'">=</button>
<div id="drawer"><ul style="margin:0;padding:0">${['Search', 'Women', 'Men', 'Shoes', 'Sale'].map((w) => `<li><a href="/go/${w}">${w}</a></li>`).join('')}</ul><x-shut aria-label="close" onclick="drawer.className=''"><svg width="20" height="20"></svg></x-shut></div></body></html>`;
  assert.equal((await shuts(plain)).shut, true, 'the plain X is found and pressed');
  process.env.PRESERVE_OFF = 'menuSignPlain'; assert.notEqual((await shuts(plain)).shut, true, 'without the rule it is not'); delete process.env.PRESERVE_OFF;
  // The menu's own button slides up as the menu opens, and the menu's first row lies where it was (Primitive Skate).
  const slid = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{position:absolute;top:40px;left:0;z-index:2}header.up{top:0}#burger{width:40px;height:40px}#drawer{position:fixed;inset:40px 0 0;background:#fff;display:none}#drawer.open{display:block}li{height:60px}</style></head><body><header><button id="burger" onclick="this.parentNode.classList.toggle('up');drawer.classList.toggle('open')">=</button></header>
<div id="drawer"><ul style="margin:0;padding:0">${['Shop', 'Women', 'Men', 'Sale'].map((w) => `<li><a href="#">${w}</a></li>`).join('')}</ul></div></body></html>`;
  assert.equal((await shuts(slid)).shut, true, 'the button is pressed where it has moved to');
  process.env.PRESERVE_OFF = 'menuButtonMoved'; assert.notEqual((await shuts(slid)).shut, true, 'without the rule the menu reads as one that stays'); delete process.env.PRESERVE_OFF;
  // A tab at the menu's top swaps the whole list, and the X does nothing (Penny Skateboards): that menu does not shut.
  const tabs = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}#burger{width:60px;height:60px;margin-top:40px}#drawer{position:fixed;inset:0;background:#fff;display:none}#drawer.open{display:block}li{height:60px}#tab{width:60px;height:30px}</style></head><body><button id="burger" onclick="drawer.className='open'">=</button>
<div id="drawer"><button id="tab" onclick="a.hidden=true;b.hidden=false"><svg width="20" height="20"></svg></button><button id="x" style="width:30px;height:30px"><svg width="20" height="20"></svg></button>${['a', 'b'].map((id) => `<ul id="${id}" ${id === 'b' ? 'hidden' : ''} style="margin:0;padding:0">${['Boards', 'Parts', 'Extras', 'Care', 'Sale'].map((w) => `<li><a href="#">${w} ${id}</a></li>`).join('')}</ul>`).join('')}</div></body></html>`;
  assert.notEqual((await shuts(tabs)).shut, true, 'another list in its place is no shut menu');
  process.env.PRESERVE_OFF = 'menuSwapped'; assert.equal((await shuts(tabs)).shut, true, 'without the rule it reads as shut'); delete process.env.PRESERVE_OFF;
  // Part way down the page: the menu comes on the screen and the page stays where it was; one hanging at the page's top, and
  // one whose closing brings the visitor there, are told (Ecostrong, Little Big Bikes, 2027-01-01).
  const long = (drawer, shut) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:4000px}header{position:sticky;top:0;height:60px}#burger{width:60px;height:60px}#drawer{${drawer};left:0;width:300px;height:600px;background:#fff;display:none}#drawer.open{display:block}li{height:50px}#x{position:absolute;right:10px;top:10px;width:30px;height:30px}</style></head><body><header><button id="burger" aria-label="Menu" onclick="document.querySelector('#drawer').className='open'"><svg width="20" height="20"></svg></button></header>
<div id="drawer"><ul style="margin:0;padding:0">${['Women', 'Men', 'Shoes', 'Sale'].map((w) => `<li><a href="#${w}">${w}</a></li>`).join('')}</ul><button id="x" aria-label="Close menu" onclick="document.querySelector('#drawer').className='';${shut}"><svg width="20" height="20"></svg></button></div></body></html>`;
  const down = async (html) => { const c = await browser.newContext({ ...PROFILES.mobile.context }), p = await c.newPage(); await p.route('http://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('http://copy.test/');
    const r = await pressMenuDown(p, async () => { await p.locator('#burger').tap(); return true; }); await c.close(); return r; };
  const [fine, above, lost] = await Promise.all([down(long('position:fixed;top:0', '')), down(long('position:absolute;top:-300px', '')), down(long('position:fixed;top:0', 'window.scrollTo(0,0)'))]);
  assert.deepEqual([menuDownFault(fine, fine), menuDownFault(fine, above), menuDownFault(fine, lost), menuDownFault(lost, lost)], [null, 'gone', 'place', null], JSON.stringify([fine, above, lost]));
  assert.equal(menuDownFault(fine, { ...lost, shut: false }), 'place', 'the place is lost, whatever else shows at the top');
  // A drawer with a second panel beside it, on desktop: each row puts its panel in the last one's place, none folds in, the
  // panel's place is written with a variable of the stylesheet, and a menu shut with a panel open needs a second press to come
  // again (Aglaiaco, 2027-01-01).
  const names = ['Trending', 'Gifts', 'Rings', 'Earrings'];
  const beside = `<!doctype html><html><head><meta charset="utf-8"><style>:root{--flip:1}body{margin:0;font:16px sans-serif}#burger{width:60px;height:60px}#drawer{position:fixed;inset:0 auto 0 0;width:400px;display:none}#drawer.open{display:block}#rows{position:absolute;inset:0;background:#fff;z-index:1;padding-top:70px}button.r{display:block;width:380px;height:44px}#side{position:absolute;inset:0;background:#fde}.p a{display:block;height:40px}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="drawer" data-pv-at="2"><div id="rows">${names.map((n, i) => `<button class="r" aria-expanded="false" aria-controls="p${i}">${n}</button>`).join('')}</div><div id="side">${names.map((n, i) => `<div class="p" id="p${i}" hidden>${[1, 2, 3].map((j) => `<a href="/p${i}-${j}">${n} ${j}</a>`).join('')}</div>`).join('')}</div></div><main style="height:2000px"></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script><script>const $=(q)=>document.querySelector(q),R=[...document.querySelectorAll('.r')];let stuck=false;const off=()=>{R.forEach((r)=>r.setAttribute('aria-expanded','false'));document.querySelectorAll('.p').forEach((p)=>p.hidden=true);$('#side').style.transform=''};
$('#burger').onclick=()=>{if(stuck){stuck=false;return}$('#drawer').classList.add('open')};addEventListener('keydown',(e)=>{if(e.key==='Escape'){stuck=!!$('.r[aria-expanded=true]');off();$('#drawer').classList.remove('open')}});
R.forEach((r,i)=>r.onclick=()=>{off();r.setAttribute('aria-expanded','true');$('#p'+i).hidden=false;$('#side').style.transform='translateX(calc(var(--flip) * 100%)'})</script></body></html>`;
  const drawer = async (off) => { process.env.PRESERVE_OFF = off; const c = await browser.newContext({ ...PROFILES.desktop.context }), p = await c.newPage(); await c.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: beside })); await p.goto('http://shop.test/');
    const out = await recordMenuLevels(p); if (!off) await p.evaluate(actsVars); await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove())); const html = (await p.content()).replace(':root{--flip:1}', '').replace('</body>', `${ACT_SCRIPT}</body>`); await c.close(); process.env.PRESERVE_OFF = ''; return { out, html }; };
  const press = async (html, before) => { const c = await browser.newContext({ ...PROFILES.desktop.context }), p = await c.newPage(); if (before) await p.addInitScript(before); await p.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('http://copy.test/'); const seen = []; await p.click('#burger');
    for (const i of [0, 1, 3]) { await p.locator('.r').nth(i).click(); await p.waitForTimeout(150); seen.push(await p.evaluate(() => [...document.querySelectorAll('.p')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().x === 400).map((e) => e.id).join())); } await c.close(); return seen; };
  const yes = await drawer(''), no = await drawer('levelsReopen,levelsInTurn');
  assert.deepEqual([yes.out.kept, yes.out.inTurn], [4, 4], 'all four rows, each in the last one\'s place: ' + JSON.stringify(yes.out)); assert.ok(no.out.kept < 4, 'the rules off: fewer rows: ' + JSON.stringify(no.out));
  assert.deepEqual(await press(yes.html), ['p0', 'p1', 'p3'], 'each row shows its own panel beside the drawer, alone');
  assert.notDeepEqual(await press(yes.html, () => { window.__pvNoLvTurn = 1; }), ['p0', 'p1', 'p3'], 'without the turn they pile up');
} finally { await browser.close(); }
// What an open menu does to the page behind it: a dark layer, a blurring one, one drawn by a pseudo-element, the page
// itself blurred; told when the copy leaves the page bare (Little Cup Coffee, Shopify, 2027-01-02).
{
  const { layersNow, bareBehind } = await import('./header-menus.mjs'), p = await browser.newPage({ viewport: { width: 390, height: 800 } }), read = async (css, body = '<i class="s"></i>') => { await p.setContent(`<style>body{margin:0}main{height:2000px}.s{position:fixed;inset:0}${css}</style><main>Page</main>${body}`); return p.evaluate(layersNow); };
  const rest = await read('.s{display:none}'), dim = await read('.s{background:rgba(0,0,0,.5);opacity:.8}'), blur = await read('.s{backdrop-filter:blur(8px)}');
  assert.deepEqual([rest, dim, blur], [{ dim: 0, blur: false }, { dim: 0.4, blur: false }, { dim: 0, blur: true }]);
  assert.deepEqual([(await read('.s{opacity:0;background:#000}')).dim, (await read('.s{background:#fff}')).dim, (await read('.s{inset:auto}.s::before{content:"";position:fixed;inset:0;background:rgb(0 0 0 / .3)}')).dim, (await read('main{filter:blur(4px)}', '')).blur, (await read('.s{backdrop-filter:blur(0px)}')).blur], [0, 0, 0.3, true, false], 'unseen, solid, drawn by ::before, the page blurred, a blur of nothing');
  const o = (open) => ({ rest, open });
  assert.deepEqual([bareBehind(o(dim), o(rest)), bareBehind(o(blur), o(dim)), bareBehind(o(dim), o(dim)), bareBehind(o(rest), o(dim)), bareBehind({ rest: dim, open: dim }, o(rest)), bareBehind(undefined, o(rest))], ['dim', 'blur', null, null, null, null]);
  await p.close();
}
console.log('menu pairs: ok');
