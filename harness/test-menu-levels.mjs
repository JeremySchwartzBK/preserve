// The second level of a menu: a phone menu whose rows open more, by sliding a panel in with its own "Back", by folding a
// list out under the row, and a third level inside the second. The recorder (menu-levels.mjs) presses each row on the
// page while its menu is open; the copy, without the page's own code, opens the same levels with the same looks, goes
// back, and shuts them with the menu. On live Shopify stores 11 of 11 opened and no copy did (2026-12-28).
// Usage: node test-menu-levels.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
import { recordMenuLevels, pressMenuRow, deadRows, stuckRows } from './menu-levels.mjs';
import { ownCss } from './own-css.mjs';
import { ACT_SCRIPT } from './build.mjs';
import { launch, PROFILES } from './lib.mjs';

const acts = [{ k: 'c', t: ['1'], ch: { 1: { a: { 'aria-expanded': ['false', 'true'] } }, 2: { c: [['open'], []], a: { 'data-lock': [null, '1'] } } }, add: [], u: { again: true } }];
const code = `<script>
const $=(q)=>document.querySelector(q);
$('#burger').onclick=()=>{const o=$('#drawer').classList.toggle('open');o?$('#drawer').setAttribute('data-lock','1'):$('#drawer').removeAttribute('data-lock');$('#burger').setAttribute('aria-expanded',o);if(!o)document.querySelectorAll('.panel').forEach(p=>p.classList.remove('in'))};
// (The menu loses a mark of its own as a level opens, and gets it back: Augustink, 2026-12-28.)
const lock=(v)=>v?$('#drawer').setAttribute('data-lock','1'):$('#drawer').removeAttribute('data-lock');
document.querySelectorAll('[data-to]').forEach(b=>b.onclick=()=>{lock(0);$(b.dataset.to).classList.add('in');b.setAttribute('aria-expanded','true')});
document.querySelectorAll('.return').forEach(b=>b.onclick=()=>{const p=b.closest('.panel');p.classList.remove('in');lock(1);$('[data-to="#'+p.id+'"]').setAttribute('aria-expanded','false')});
// (Only the arrow opens it, not the line round it: My Cure Store.)
$('#line .arrow').onclick=()=>$('#line').classList.toggle('show');
$('#fold').onclick=()=>{const o=$('#list').classList.toggle('out');$('#fold').setAttribute('aria-expanded',o)};
// A level the site draws as its row is pressed, and takes away on the way back (Aruwant, 2026-12-28).
$('#drawn').onclick=()=>{setTimeout(()=>{$('#own').style.display='none';const n=document.createElement('div');n.className='new';n.innerHTML='<a href="#" class="up">戻る</a><a href="/b1">Acme</a><a href="/b2">Bolt</a>';
n.querySelector('.up').onclick=(e)=>{e.preventDefault();n.remove();$('#own').style.display=''};$('#own').after(n)},100)};
// One heading over all the levels, written anew at each press (Yellowbox, 2026-12-28).
addEventListener('click',(e)=>{const t=e.target.closest('[data-to],#drawn');if(t)$('#title').textContent=t.textContent},true);
</script>`;
const page = (own) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:16px sans-serif}header{height:60px}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}
#drawer{position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff;overflow:hidden;display:none}#drawer.open{display:block}
.panel{position:absolute;inset:0;background:#fde;transform:translateX(100%);visibility:hidden}.open .panel.in{transform:none;visibility:visible}
body .new{background:#dfd;padding-top:20px}label{display:block;height:44px;cursor:pointer}#tick,.none{position:absolute;opacity:0;pointer-events:none}.ticked{position:absolute;inset:0;background:#ddf;visibility:hidden}#tick:checked~.ticked{visibility:visible}#line{list-style:none;position:relative}#line .arrow{position:absolute;right:20px;top:10px}#line ul{display:none;margin:0;padding:0;list-style:none}#line.show ul{display:block}#list{height:0;overflow:hidden;background:#def}#list.out{height:88px;background:#fed}</style></head><body>
<header><button id="burger" data-pv-at="1" aria-expanded="false" aria-label="Menu">=</button></header>
<div id="drawer" data-pv-at="2"><div id="own"><button id="w" data-to="#women" aria-expanded="false">Women</button><button id="fold" aria-expanded="false">Help</button>
<div id="list"><a href="/faq">Questions</a><a href="/ship">Delivery</a></div><a href="/about">About</a><button id="go" onclick="location.href='/elsewhere'">Stores</button><button id="drawn">Brands</button><label id="tag" for="tick">Info</label><li id="line" class="icon-fallback" aria-controls="deep"><a href="/care">Care</a><i class="arrow"><svg width="20" height="20"></svg></i><ul id="deep"><li><a href="/c1">Face</a></li><li><a href="/c2">Eyes</a></li></ul></li></div>
<input type="radio" name="lv" id="tick"><div class="ticked"><label><svg width="20" height="20"></svg><input type="radio" name="lv" class="none"></label><a href="/i1">Terms</a><a href="/i2">Payment</a></div>
<div class="panel" id="women"><button class="return">Back</button><a href="/w1">Coats</a><button id="s" data-to="#shoes" aria-expanded="false">Shoes</button><div class="panel" id="shoes"><button class="return">Back</button><a href="/w2">Boots</a></div></div><span id="title" style="position:absolute;right:0;bottom:0"></span></div>
<main style="height:2000px"><a href="/x">Shop</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${own}</body></html>`;

const b = await launch();
try {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')), f = path.join(dir, 'live.html');
  fs.mkdirSync(path.join(dir, 'a')); fs.writeFileSync(f, page(code));
  const c = await b.newContext({ ...PROFILES.mobile.context }), p = await c.newPage(); await c.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().endsWith('/') ? page(code) : 'elsewhere' })); await p.goto('http://shop.test/');
  const look = () => p.evaluate(() => [...document.querySelectorAll('#drawer,#drawer *,#burger')].filter((e) => !e.closest('[data-pv-hide]')).map((e) => [e.className, e.getAttribute('aria-expanded')].join()).join('|'));
  const rest = await look(), out = await recordMenuLevels(p);
  assert.ok(!out.error, out.error); assert.equal(out.kept, 6, JSON.stringify(out)); assert.equal(await look(), rest, 'the page is left as it was at rest');
  const D = await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent).slice(1).map((d) => [d.k, document.querySelector(`[data-pv-at="${d.t[0]}"]`).id, d.in, !!d.u.again, !!d.u.by]));
  const line = D.findIndex((d) => !d[1]); assert.ok(line >= 0 && D[line][3], 'the arrow of a line opens it and shuts it'); D.splice(line, 1);
  assert.deepEqual(D.map(String).sort(), [['n', 'w', 'p0', false, true], ['n', 'fold', 'p0', true, false], ['n', 'drawn', 'p0', false, true], ['n', 'tag', 'p0', false, true], ['n', 's', D.find((d) => d[1] === 's')[2], false, true]].map(String).sort());

  // The copy: the page without its code, with our player and our stylesheet.
  await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove()));
  const html = (await p.content()).replace('</body>', `${ACT_SCRIPT}</body>`);
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), html);
  fs.unlinkSync(f);
  const r = await ownCss(dir); for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'mobile.html'));
  const seen = () => q.evaluate(() => [...document.querySelectorAll('#drawer a,#drawer button,#drawer label')].filter((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + 9, r.top + 9); return r.width > 4 && h === e; }).map((e) => e.innerText).join(' '));
  const tap = async (t, n = 0) => { await q.getByText(t, { exact: true }).nth(n).tap(); await q.waitForTimeout(150); return seen(); };
  assert.equal(await seen(), '');
  const main = await tap('='); assert.equal(main, 'Women Help About Stores Brands Info Care');
  assert.equal(await tap('Help'), 'Women Help Questions Delivery About Stores Brands Info Care', 'the list folds out under its row');
  assert.equal(await tap('Help'), main, 'and in again');
  const title = () => q.evaluate(() => document.getElementById('title').textContent);
  assert.equal(await tap('Women'), 'Back Coats Shoes', 'the panel covers the menu'); assert.equal(await title(), 'Women', 'the shared heading says this row');
  assert.equal(await tap('Shoes'), 'Back Boots', 'a level inside the level'); assert.equal(await title(), 'Shoes');
  assert.equal(await tap('Back', 1), 'Back Coats Shoes');
  assert.equal(await tap('Back'), main);
  assert.equal(await tap('Brands'), '戻る Acme Bolt', 'the level that was drawn on the press');
  assert.equal(await q.evaluate(() => getComputedStyle(document.querySelector('.new')).backgroundColor + getComputedStyle(document.querySelector('.new')).paddingTop), 'rgb(221, 255, 221)20px', 'with its look');
  assert.equal(await tap('戻る'), main);
  assert.equal(await tap('Info'), 'Terms Payment', 'a level that hangs from a tick box'); await q.locator('.ticked label').tap(); await q.waitForTimeout(150); assert.equal(await seen(), main);
  await tap('Women'); assert.equal(await tap('='), '', 'the menu shuts');
  assert.equal(await tap('='), main, 'and opens again on its first level');
  // A menu drawn from nothing each time it opens, whose levels take the place of its list (Primitive Skate, 2026-12-28):
  // the page keeps the copy interact.mjs took of the list, hidden, and the levels hang from that.
  {
    const list = '<div class="slide"><button class="more" data-l="0">Shop</button><menu-row class="more" tabindex="0" data-l="1">Lines</menu-row><a href="/g">Gifts</a></div>';
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif}header{height:60px}button,a,menu-row{display:block;height:44px;font:16px sans-serif}#burger{width:60px}
#box{position:fixed;top:60px;left:0;width:100%;height:0;overflow:hidden;background:#fff}#box.open{height:600px}.sub{background:#def}.fold{height:0;overflow:hidden}.fold.out{height:88px}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><div id="slides">${list.replace('class="slide"', 'class="slide" data-pv-at="3" data-pv-hide="" style="display:none !important"')}</div></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: ['3'], u: { again: true } }])}</script>
<script>const box=document.querySelector('#box'),S=document.querySelector('#slides');
const el=(h)=>{const d=document.createElement('div');d.innerHTML=h;return d.firstChild},swap=(n)=>{const o=[...S.children].find(x=>!x.hasAttribute('data-pv-hide'));S.append(n);setTimeout(()=>o&&o.remove(),150)};
const main=()=>{const m=el('${list}');m.querySelectorAll('.more').forEach(b=>b.onclick=()=>swap(sub(+b.dataset.l)));return m};
const sub=(i)=>{const m=el('<div class="slide sub">'+(i?'<menu-row class="up" tabindex="-1"><svg width="20" height="20"></svg></menu-row><a href="/a">Alpha</a><a href="/b">Beta</a>':'<button class="up">Main</button><button class="plus">Boards</button><div class="fold"><a href="/c">Decks</a><a href="/d">Wheels</a></div><a href="/e">Shoes</a>')+'</div>');m.querySelector('.up').onclick=()=>swap(main());const f=m.querySelector('.plus');if(f)f.onclick=()=>m.querySelector('.fold').classList.toggle('out');return m};
document.querySelector('#burger').onclick=()=>{if(box.classList.toggle('open'))S.replaceChildren(main());else [...S.children].forEach(x=>x.hasAttribute('data-pv-hide')||x.remove())}</script></body></html>`;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://drawn.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://drawn.test/');
    // A sign-up window over the whole page by then, and a second that comes up while the menu is open: both are put aside.
    await p.evaluate(() => { const pop = () => { const d = document.createElement('div'); d.className = 'needsclick kl-private-reset-css-Xx pop'; d.style.cssText = 'position:fixed;inset:0;z-index:99;background:#fff'; d.innerHTML = '<h2>10% off</h2><form><input type="email"><button>Sign up</button></form>'; document.body.append(d); }; pop(); document.querySelector('#burger').addEventListener('click', () => setTimeout(pop, 400), { once: true }); });
    const out = await recordMenuLevels(p); assert.ok(!out.error, out.error); assert.equal(out.kept, 3, JSON.stringify(out)); assert.equal(out.popups, 2, JSON.stringify(out)); assert.ok(!(await p.$('#pv-levels-pass')));
    await p.evaluate(() => document.querySelectorAll('.pop').forEach((e) => e.remove()));
    await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove()));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')); fs.mkdirSync(path.join(dir, 'a')); const html = (await p.content()).replace('</body>', `${ACT_SCRIPT}</body>`); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), html);
    const r = await ownCss(dir); for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
    const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'mobile.html'));
    const tap = async (t) => { await q.locator('button,menu-row', { hasText: t }).filter({ visible: true }).first().tap(); await q.waitForTimeout(150); return q.evaluate(() => [...document.querySelectorAll('#box a,#box button,#box menu-row')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && document.elementFromPoint(r.left + 9, r.top + 9) === e; }).map((e) => e.innerText).join(' ')); };
    assert.equal(await tap('='), 'Shop Lines Gifts'); assert.equal(await tap('Shop'), 'Main Boards Shoes', 'the level takes the place of the list');
    assert.equal(await tap('Boards'), 'Main Boards Decks Wheels Shoes', 'a list folds out inside the drawn level'); assert.equal(await tap('Main'), 'Shop Lines Gifts');
    assert.equal(await tap('Lines'), 'Alpha Beta'); await q.locator('menu-row.up').filter({ visible: true }).tap(); await q.waitForTimeout(150); assert.ok(await q.getByText('Gifts').filter({ visible: true }).count(), 'a bare arrow of the site\'s own making leads back'); assert.equal(await tap('Lines'), 'Alpha Beta'); assert.equal(await tap('='), ''); assert.equal(await tap('='), 'Shop Lines Gifts', 'and opens on its first level again');
  }
  // A level whose row glides in well after the first, on a site that counts how deep its menu stands: shut whole from the
  // third level, the count stays and the next level opens out of the window (Dorina, both).
  for (const [off, kept] of [['', 4], ['levelsCascade', 3], ['levelsBackOut,levelsStepOut', 3]]) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}button,a{display:block;width:100%;height:44px;font:16px sans-serif}#burger{width:60px}#box{visibility:hidden;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff;overflow:hidden}#box.open{visibility:visible}
.p{position:absolute;inset:0;background:#fff;visibility:hidden}.p.on{visibility:visible}.late{opacity:0}.on>.late{opacity:1;transition:opacity .2s 2.4s}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><div id="track"><button data-to="a">Shop</button><button data-to="b">Care</button><a href="/g">Gifts</a><a href="/n">News</a></div>
<div class="p" id="a"><button class="back">Back</button><button data-to="a1">Round</button><a href="/a2">All</a></div><div class="p" id="a1"><button class="back">Back</button><a href="/r1">Ring</a><a href="/r2">Disc</a></div>
<div class="p" id="b"><button class="back">Back</button><a href="/b1">Wash</a><button class="late" data-to="b2">Repair</button></div><div class="p" id="b2"><button class="back">Back</button><a href="/s1">Sole</a><a href="/s2">Lace</a></div></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>const $=(i)=>document.getElementById(i),st=[];let n=0;const box=$('box');
$('burger').onclick=()=>{if(!box.classList.toggle('open')){n+=st.length;st.splice(0).forEach((e)=>e.classList.remove('on'))}};
box.querySelectorAll('[data-to]').forEach((b)=>b.onclick=()=>{const e=$(b.dataset.to);st.push(e);e.style.left=e.style.right='';if(n){e.style.left=-n*100+'%';e.style.right=n*100+'%'}e.classList.add('on')});
box.querySelectorAll('.back').forEach((b)=>b.onclick=()=>st.pop()?.classList.remove('on'))</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://late.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://late.test/');
    const out = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; if (process.env.PV_SAY) console.log(off, JSON.stringify(out)); assert.equal(out.kept, kept, off + JSON.stringify(out)); await p.context().close();
  }
  // A line whose words and arrow both draw the same level afresh: kept as one row, whose way back is the first copy's (Aruwant).
  for (const off of ['', 'levelsSharedBack']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}ul{list-style:none;margin:0;padding:0}a,button{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}li{position:relative}li ul{display:none}.arr{position:absolute;left:120px;top:0;width:30px;height:44px}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><ul id="own"><li><a href="/h">Home</a></li><li id="cat"><a href="/all" aria-haspopup="true"><span>Category</span> <span class="arr"><svg width="20" height="20"></svg></span></a><ul><li><a href="/t">Tops</a></li><li><a href="/s">Skirts</a></li><li><a href="/o">Shorts</a></li></ul></li><li><a href="/c">Contact</a></li></ul></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>const $=(s)=>document.querySelector(s);$('#burger').onclick=()=>$('#box').classList.toggle('open');
document.querySelectorAll('#cat>a').forEach((a)=>a.onclick=(e)=>{e.preventDefault();const n=document.createElement('div');n.innerHTML='<a href="#" class="up">Back</a>'+[...$('#cat ul').children].map((x)=>x.innerHTML).join('');n.firstChild.onclick=(e)=>{e.preventDefault();n.remove();$('#own').style.display=''};$('#own').style.display='none';$('#own').after(n)})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://two.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://two.test/');
    const out = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; assert.equal(out.kept, 1, off + JSON.stringify(out)); assert.equal(out.pairs, 1, off + JSON.stringify(out));
    const by = await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent)[1].u.by.map((k) => document.querySelector(`[data-pv-at="${k}"]`)?.innerText ?? document.querySelector(`[data-pv-at="${k}"]`)?.textContent));
    assert.deepEqual(by, off ? [] : ['Back'], off + ' the way back'); await p.context().close();
  }
  // A row that only holds the title of a fold-out list (Guests on Earth): one row, which folds in again.
  for (const off of ['', 'levelsHolder']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}a,button,summary{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><a href="/h">Home</a><a href="/k">Kits</a><div role="button"><details><summary>Learn</summary><a href="/m">Mission</a><a href="/w">Works</a><a href="/b">Blog</a><a href="/g">Good</a></details></div><a href="/c">Contact</a></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open')</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://holds.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://holds.test/');
    const out = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; assert.equal(out.kept, off ? 2 : 1, off + JSON.stringify(out));
    if (!off) assert.deepEqual(await p.evaluate(() => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[1]; return [document.querySelector(`[data-pv-at="${d.t[0]}"]`).localName, d.u.again]; }), ['summary', true]);
    await p.context().close();
  }
  // A list that says one of its rows is open, a row that says it is the one, and a way back that is a link to this very
  // page (Kidznbaby): the copy hid the open row with the others, and no row had a way back.
  for (const off of ['', 'levelsOwnMark', 'levelsBackLink,levelsBackWord']) {
    const row = (n, a, b) => `<li><a href="/${n}">${n}</a><a class="t toggle" href="./">+</a><ul><li><a class="t toggle toggle-back back" href="./">Return</a></li><li><a href="/${a}">${a}</a></li><li><a href="/${b}">${b}</a></li></ul></li>`;
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}ul{list-style:none;margin:0;padding:0}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}#top>li{position:relative}#top>li>.toggle{position:absolute;right:0;top:0;width:50px}li>ul{display:none}#top.one>li:not(.me){display:none}#top.one>li.me>a{display:none}#top.one>li.me>ul{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><ul id="top">${row('Prams', 'Round', 'Square')}${row('Seats', 'Front', 'Rear')}${row('Cots', 'Oak', 'Pine')}<li><a href="/n">News</a></li></ul></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');const top_=document.querySelector('#top');top_.querySelectorAll('.t').forEach((a)=>a.onclick=(e)=>{e.preventDefault();const li=a.closest('#top>li');top_.classList.toggle('one',!a.matches('.back'));li.classList.toggle('me',!a.matches('.back'))})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://own.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://own.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, 3, off + JSON.stringify(out));
    const back = await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent).slice(1).filter((d) => d.u.by).length); assert.equal(back, /BackLink/.test(off) ? 0 : 3, off + ' ways back');
    if (!/BackLink/.test(off)) {
      await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove()));
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')); fs.mkdirSync(path.join(dir, 'a')); const html = (await p.content()).replace('</body>', `${ACT_SCRIPT}</body>`); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), html);
      const r = await ownCss(dir); for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
      const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'mobile.html'));
      const seen = () => q.evaluate(() => [...document.querySelectorAll('#box a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && document.elementFromPoint(r.left + 9, r.top + 9) === e; }).map((e) => e.innerText).join(' '));
      const tap = async (t) => { await q.locator('button,a', { hasText: t }).filter({ visible: true }).first().tap(); await q.waitForTimeout(150); return seen(); };
      assert.equal(await tap('='), 'Prams + Seats + Cots + News'); await q.touchscreen.tap(370, 60 + 44 + 20); await q.waitForTimeout(150);
      if (off) assert.notEqual(await seen(), 'Return Front Rear', 'with the rule off the open row is hidden'); else { assert.equal(await seen(), 'Return Front Rear', 'the pressed row shows what it holds'); assert.equal(await tap('Return'), 'Prams + Seats + Cots + News', 'and leads back'); await q.touchscreen.tap(370, 60 + 88 + 20); await q.waitForTimeout(150); assert.equal(await seen(), 'Return Oak Pine'); }
    }
    delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // A "Back" that carries the address of the row that opened the level, which the site's script never follows (Homebred).
  for (const off of ['', 'levelsBackWord']) {
    const row = (n, a, b) => `<li><a class="t" href="/${n}" aria-haspopup="true">${n}</a><ul><li><a class="t up" href="/${n}">Back</a></li><li><a href="/${a}">${a}</a></li><li><a href="/${b}">${b}</a></li><li><a href="/${b}2">${b}2</a></li></ul></li>`;
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}ul{list-style:none;margin:0;padding:0}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}li>ul{display:none}#top.one>li:not(.me){display:none}#top.one>li.me>a{display:none}#top.one>li.me>ul{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><ul id="top">${row('Prams', 'Round', 'Square')}${row('Seats', 'Front', 'Rear')}<li><a href="/n">News</a></li><li><a href="/c">Contact</a></li></ul></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');const top_=document.querySelector('#top');top_.querySelectorAll('.t').forEach((a)=>a.onclick=(e)=>{e.preventDefault();const li=a.closest('#top>li'),up=a.matches('.up');top_.classList.toggle('one',!up);li.classList.toggle('me',!up)})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://word.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://word.test/');
    const out = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; assert.equal(out.kept, 2, off + JSON.stringify(out));
    assert.equal(await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent).slice(1).filter((d) => document.querySelector(`[data-pv-at="${d.u.by}"]`)?.innerText === 'Back').length), off ? 0 : 2, off + ' ways back at an address of their own');
    await p.context().close();
  }
  // The menu's language and currency rows: their openers are rows, the choices, which send the form, are never pressed (Dos Foxes).
  for (const off of ['', 'levelsPicker']) {
    const pick = (n, l) => `<form action="/localization" method="post"><button type="button" class="t disclosure__button localization-form__select" aria-expanded="false" aria-controls="l${n}">${n}</button><ul id="l${n}" class="list">${l.map((x) => `<li><a href="#" data-value="${x}" onclick="window.sent=1;location.href='/sent'">${x}</a></li>`).join('')}</ul></form>`;
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}ul{list-style:none;margin:0;padding:0}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}.list{display:none}.list.on{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><a href="/a">Home</a><a href="/b">Coffee</a><a href="/n">News</a><a href="/c">Contact</a>${pick('en', ['English', 'Español'])}${pick('USD', ['Mexico', 'United States'])}</div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.querySelectorAll('.t').forEach((b)=>b.onclick=()=>b.setAttribute('aria-expanded',String(b.nextElementSibling.classList.toggle('on'))))</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF; let sent = 0;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://pick.test/**', (r) => { if (/sent/.test(r.request().url())) sent++; return r.fulfill({ contentType: 'text/html', body: src }); }); await p.goto('http://pick.test/');
    const out = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; assert.equal(out.kept, off ? 0 : 2, off + JSON.stringify(out)); assert.equal(sent, 0, off + ' no choice is pressed');
    await p.context().close();
  }
  // The opener beside its form, naming a window that leaves the menu for the end of the page as it opens, drawn round by a
  // sealed part (Aglaiaco's "USD $", 2026-12-30): it opens over the menu in the copy, and its own X shuts it alone.
  for (const off of ['', 'levelsPicker']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}x-pop{display:none;position:fixed;inset:0;z-index:9}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><a href="/a">Home</a><a href="/b">Coffee</a><a href="/n">News</a><a href="/c">Contact</a><div id="home"><button type="button" class="t localization-toggle" aria-expanded="false" aria-controls="w" aria-haspopup="dialog">USD $</button><x-pop id="w"><form action="/localization" method="post">${['Mexico', 'Canada', 'Chile', 'Peru', 'Spain'].map((x) => `<button type="submit" name="country_code" value="${x}">${x}</button>`).join('')}</form></x-pop></div></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>class X extends HTMLElement{constructor(){super();const s=this.attachShadow({mode:'open'});s.innerHTML='<div part="overlay" style="position:fixed;inset:0;background:rgba(0,0,0,.4)"></div><div part="content" style="position:absolute;left:0;right:0;bottom:0;height:400px;background:#fff"><button part="close-button" aria-label="Close" style="position:absolute;right:0;top:0;width:44px;height:44px;z-index:1">x</button><slot></slot></div>';for(const q of s.querySelectorAll('[part=overlay],button'))q.onclick=()=>this.shut()}show(){document.body.append(this);this.style.display='block';this.setAttribute('open','')}shut(){this.style.display='';this.removeAttribute('open');home.append(this)}}customElements.define('x-pop',X);
addEventListener('keydown',(e)=>{if(e.key==='Escape'){if(w.hasAttribute('open'))w.shut();else box.classList.remove('open')}});burger.onclick=()=>box.classList.toggle('open');document.querySelector('.t').onclick=()=>w.show()</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF; let sent = 0;
    const ctx = await b.newContext({ ...PROFILES.mobile.context }), p = await ctx.newPage(); await p.route('http://win.test/**', (r) => { if (/locali/.test(r.request().url())) sent++; return r.fulfill({ contentType: 'text/html', body: src }); }); await p.goto('http://win.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, off ? 0 : 1, off + JSON.stringify(out)); assert.equal(sent, 0, off + ' no choice is pressed');
    if (!off) {
      const { shadowStills } = await import('./capture.mjs'), { SHADOW_SCRIPT, ACT_SCRIPT } = await import('./build.mjs'), os = await import('node:os');
      await shadowStills(p, os.tmpdir(), 'mobile', {});
      const saved = await p.evaluate(() => { document.querySelectorAll('script:not([type])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
      const c = await ctx.newPage(); await c.setContent(saved.replace('</body>', SHADOW_SCRIPT + ACT_SCRIPT + '</body>')); await c.waitForTimeout(300);
      const see = () => c.evaluate(() => { const v = (e) => !!e && e.checkVisibility() && e.getBoundingClientRect().height > 0, w = document.getElementById('w'); return [v(document.getElementById('box')), v(w), Math.round(innerHeight - w.querySelector('button').getBoundingClientRect().top)].join(); });
      const tap = async (x, y) => { await c.touchscreen.tap(x, y); await c.waitForTimeout(900); return see(); }, W = await c.evaluate(() => [innerWidth, innerHeight]);
      assert.match(await tap(30, 20), /^true,false/, 'the menu opens');
      const at = await c.evaluate(() => { const r = document.querySelector('.t').getBoundingClientRect(); return [r.x + 20, r.y + 20]; });
      assert.equal(await tap(...at), 'true,true,400', 'the window opens over it, in its box');
      assert.match(await tap(W[0] - 20, W[1] - 380), /^true,false/, 'its X shuts it alone');
      await tap(...at); assert.match(await tap(200, 100), /^true,false/, 'and so does the shade');
    }
    delete process.env.PRESERVE_OFF; await ctx.close();
  }
  // Tabs over a menu's lists, with a heading that says which one is out (Penny Skateboards): one takes the other's place,
  // the first can be gone back to, and the heading starts on the first one's words.
  // Or a tab only says so, aria-expanded and no class at all (Almada).
  for (const [off, said] of [['', 0], ['levelsTabs', 0], ['levelsTabs,levelsWordsBack', 0], ['', 1], ['levelsTabsSaid', 1]]) {
    const names = ['Boards', 'Scooters', 'Parts'], src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}button,a,h2{display:block;height:44px;font:16px sans-serif;margin:0}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}#tabs{display:flex}#tabs button{width:33%}#tabs .lit,#tabs [aria-expanded=true]{background:#cde}.list{display:none}.list.lit{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><div id="tabs">${names.map((n, i) => `<button class="tab${i || said ? '' : ' lit'}"${said ? ` aria-expanded="${!i}"` : ''}>${n}</button>`).join('')}</div><h2>Boards</h2>${names.map((n, i) => `<div class="list${i ? '' : ' lit'}"><button class="fold">${n} more</button><div class="in" hidden><a href="/${i}8">${n} eight</a><a href="/${i}9">${n} nine</a></div><a href="/${i}1">${n} one</a><a href="/${i}2">${n} two</a><a href="/${i}3">${n} three</a></div>`).join('')}</div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');const T=[...document.querySelectorAll('.tab')],V=[...document.querySelectorAll('.list')];T.forEach((t,i)=>t.onclick=()=>{T.forEach((x,j)=>${said ? `x.setAttribute('aria-expanded',i===j)` : `x.classList.toggle('lit',i===j)`});V.forEach((x,j)=>x.classList.toggle('lit',i===j));document.querySelector('h2').textContent=t.textContent});document.querySelectorAll('.fold').forEach(f=>f.onclick=()=>{const v=f.nextElementSibling;v.hidden=!v.hidden})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://tabs.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://tabs.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, 5, off + JSON.stringify(out)); assert.equal(out.tabs || 0, off ? 0 : 2, off + JSON.stringify(out));
    await p.evaluate(() => document.querySelectorAll('script:not([type])').forEach((s) => s.remove()));
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')), 'mobile.html'); fs.writeFileSync(f, (await p.content()).replace('</body>', `${ACT_SCRIPT}</body>`));
    const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + f);
    const seen = () => q.evaluate(() => [document.querySelector('h2'), ...document.querySelectorAll('.list a')].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(', '));
    const tap = async (t) => { await q.locator('button', { hasText: t }).first().tap(); await q.waitForTimeout(150); return seen(); };
    const list = (n) => `${n}, ${n} one, ${n} two, ${n} three`, first = await tap('=');
    if (/Back/.test(off)) assert.ok(!first.startsWith('Boards,'), first); else assert.equal(first, list('Boards'));
    await tap('Scooters'); const then = await tap('Parts');
    if (/^levelsTabs(Said)?$/.test(off)) { if (!said) assert.ok(then.includes('Scooters one'), then); else assert.notEqual(await tap('Boards'), list('Boards')); } else if (!off) { assert.equal(then, list('Parts')); assert.equal(await tap('Boards'), list('Boards')); assert.equal(await tap('Scooters'), list('Scooters')); }
    delete process.env.PRESERVE_OFF;
    if (said) { // The check presses the tab beside the one it opened (menuTabsBack).
      const live = path.join(path.dirname(f), 'live.html'); fs.writeFileSync(live, src);
      const [l, c] = await Promise.all([live, f].map(async (x) => { const g = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await g.goto('file://' + x); const o = await pressMenuRow(g, async () => { await g.locator('#burger').tap(); return true; }, 'scooters'); await g.context().close(); return o; }));
      assert.deepEqual(l.back, { name: 'boards', ok: true }, JSON.stringify(l)); assert.deepEqual(deadRows([l], [c]), off ? ['scooters \u203a boards'] : [], JSON.stringify(c));
    }
    await p.context().close(); await q.context().close();
  }
  // A title with an arrow before a hidden block of links, heard by the page from the top, is a row (Sharge's third level).
  for (const off of ['', 'levelsTitles']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a,.t{display:block;height:44px;font:16px sans-serif}#burger{width:60px;height:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}.in{display:none}.open>.in{display:block}</style></head><body><button id="burger" data-pv-at="1">=</button><div id="box" data-pv-at="2"><a href="/all">All</a><a href="/new">New</a>${['Banks', 'Cables', 'Drives'].map((n) => `<div class="w"><div class="t">${n}<svg width="10" height="10"></svg></div><div class="in"><a href="/${n}1">${n} one</a><a href="/${n}2">${n} two</a></div></div>`).join('')}<div class="w"><div class="t">Plain words, no arrow</div><div class="in"><a href="/p">P</a></div></div></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.addEventListener('click',(e)=>{const t=e.target.closest('.t');if(t)t.parentElement.classList.toggle('open')})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://title.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://title.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, off ? 0 : 3, off + JSON.stringify(out)); delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // Words on another row's own control are not this row's doing (Premiata's language box).
  for (const off of ['', 'levelsOthersWords']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px;height:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}</style></head><body><button id="burger" data-pv-at="1">=</button><div id="box" data-pv-at="2"><h2 id="head">Menu</h2>${['Men', 'Women', 'Kids', 'Lang'].map((n) => `<button class="fold" id="${n}"><span>${n}</span></button><div hidden><a href="/${n}1">${n} one</a><a href="/${n}2">${n} two</a><a href="/${n}3">${n} three</a></div>`).join('')}</div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.querySelectorAll('.fold').forEach(f=>f.onclick=()=>{const v=f.nextElementSibling;v.hidden=!v.hidden;if(f.id!=='Lang'&&!v.hidden)document.querySelector('#Lang span').textContent='Last';document.querySelector('#head').textContent=f.id==='Men'&&!v.hidden?'Men':'Menu'})</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://lang.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://lang.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, 4, off + JSON.stringify(out));
    const D = JSON.parse(await p.evaluate(() => document.getElementById('preserve-acts-data').textContent)), head = await p.evaluate(() => document.querySelector('#head').getAttribute('data-pv-at')), wrote = D.filter((d) => d.k === 'n').map((d) => d.ch[head]?.w?.[1]), said = D.filter((d) => d.k === 'n' && Object.entries(d.ch).some(([k, c]) => c.w && k !== head)).length;
    assert.deepEqual(wrote, ['Men', 'Menu', 'Menu', 'Menu'], off + ' a heading outside every control is still written: ' + JSON.stringify(D));
    assert.equal(said, off ? 4 : 0, off + ' rows that write on the language box: ' + JSON.stringify(D)); delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // A row that leads to another page, with something beside it coming in at the same moment (Spence): no level.
  for (const off of ['', 'levelsLeads']) {
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a{display:block;height:44px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:500px;background:#fff}#box.open{display:block}.more{display:none}.in .more{display:block}</style></head><body><button id="burger" data-pv-at="1" style="width:50px;height:50px">=</button><div id="box" data-pv-at="2"><button class="go">Archive sale</button><a href="/g">Gifts</a><a href="/h">Hats</a><a href="/i">Boots</a><div class="more"><a href="/1">Slide one</a><a href="/2">Slide two</a><a href="/3">Slide three</a></div></div><main style="height:2000px"></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.querySelector('.go').onclick=()=>{document.querySelector('#box').classList.add('in');location.href='/sale'}</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://leads.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://leads.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; await p.context().close(); assert.deepEqual([o.menus, o.kept], [1, off ? 1 : 0], off + JSON.stringify(o));
  }
  // A menu whose list the site made once and brings out again at each press (Primitive Skate): the page keeps that very
  // list, hidden by our recording of the first press, and it is looked at without our hiding.
  for (const off of ['', 'levelsUnhide']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}header{height:60px}button,a{display:block;height:44px;font:16px sans-serif}#burger{width:60px}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}#sub{display:none}#sub.out{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><div data-pv-at="3" data-pv-hide="" style="display:none !important"><button id="shop">Shop</button><div id="sub"><a href="/a">Alpha</a><a href="/b">Beta</a></div><a href="/g">Gifts</a><a href="/n">News</a></div></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: ['3'], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.querySelector('#shop').onclick=()=>document.querySelector('#sub').classList.toggle('out')</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://again.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://again.test/');
    const out = await recordMenuLevels(p); assert.deepEqual([out.menus, out.kept], off ? [0, 0] : [1, 1], off + JSON.stringify(out));
    assert.equal(await p.evaluate(() => document.querySelector('[data-pv-at="3"]').style.cssText), 'display: none !important;', 'and is hidden again afterwards');
    delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // Levels the site filled when its menu first opened, and keeps: the list is in the page under our own hiding, and the
  // rows inside it are levels too (Sharge).
  for (const off of ['', 'levelsFilled']) {
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a,summary{display:block;height:44px;font:16px sans-serif}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><details><summary>Shop</summary><div><ul class="sub" data-pv-at="3" data-pv-hide="" style="display:none !important"><li><details><summary>By need</summary><a href="/a">Alpha</a><a href="/b">Beta</a></details></li><li><a href="/c">Gamma</a></li></ul><a href="/all">All</a></div></details><a href="/g">Gifts</a><a href="/n">News</a><a href="/o">Other</a></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: ['3'], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open')</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://filled.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://filled.test/');
    const out = await recordMenuLevels(p); assert.equal(out.kept, off ? 1 : 2, off + JSON.stringify(out));
    assert.equal(await p.evaluate(() => document.querySelector('[data-pv-at="3"]').style.cssText), 'display: none !important;', 'and is hidden again afterwards');
    delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // A theme that puts a fresh list in place of the old each time its menu opens: the one left beside the list the state
  // holds is hidden again when this step is done (SoccerMaxx's submenus showed their rows twice; levelsTwins).
  for (const off of ['', 'levelsTwins']) {
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a,summary{display:block;height:44px;font:16px sans-serif}#box{display:none;position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff}#box.open{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2"><details><summary>Shop</summary><div id="hold"><ul class="sub" id="s1" data-pv-at="3" data-pv-hide="" style="display:none !important"><li><a href="/a">Alpha</a></li><li><a href="/b">Beta</a></li></ul><ul class="sub" id="s1" data-pv-hide="" data-pv-left="" style="display:none !important"><li><a href="/a">Alpha</a></li><li><a href="/b">Beta</a></li></ul></div></details><a href="/g">Gifts</a></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: ['3'], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>{document.querySelector('#box').classList.toggle('open');const o=document.querySelector('#hold').lastElementChild,n=document.createElement('ul');n.className='sub';n.id='s1';n.innerHTML=o.innerHTML;o.replaceWith(n)}</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://twin.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://twin.test/');
    const out = await recordMenuLevels(p);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sub')].map((e) => [e.getAttribute('data-pv-at'), e.hasAttribute('data-pv-hide'), e.hasAttribute('data-pv-left')])), [['3', true, false], [null, !off, !off]], off + JSON.stringify(out));
    delete process.env.PRESERVE_OFF; await p.context().close();
  }
  // A theme whose first press on a row, right after its menu opened again, is taken back at once (the last level's shutting
  // ends only then): pressed twice, each row and the list inside it are kept. The menu's own box says it is open too.
  {
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}#box{position:fixed;top:60px;left:0;width:100%;height:500px;background:#fff;display:none}#box.open{display:block}li{list-style:none;height:40px}.lv{display:none;position:absolute;inset:0;background:#def}details.on[open]>.lv{display:block}</style></head><body><header><button id="burger" data-pv-at="1" aria-label="Menu">=</button></header>
<div id="box" data-pv-at="2" aria-expanded="true"><ul>${['Wall', 'Table'].map((n) => `<li><details class="row"><summary>${n}</summary><div class="lv"><button class="up">Back</button><a href="/${n}">All ${n}</a><details class="in"><summary>By style ${n}</summary><a href="/s">Old</a></details></div></details></li>`).join('')}</ul></div><main style="height:2000px"><a href="/x">Read</a></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>let lag=false;document.querySelector('#burger').onclick=()=>{lag=true;document.querySelector('#box').classList.toggle('open')};for(const d of document.querySelectorAll('.row')){d.querySelector('summary').onclick=(e)=>{e.preventDefault();d.classList.add('on');if(lag){lag=false;return}d.open=true};d.querySelector('.up').onclick=()=>{d.classList.remove('on');d.open=false}}</script></body></html>`;
    const run = async (off) => { if (off) process.env.PRESERVE_OFF = off; const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://lag.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://lag.test/'); const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; await p.close(); return o; };
    const on = await run(), off = await run('levelsAgain');
    assert.ok(!on.error, on.error); assert.equal(on.kept, 4, JSON.stringify(on)); assert.ok(off.kept < 4, JSON.stringify(off));
  }
  // A row that leads down the same page: the site shuts its menu as it goes there, so the copy does; a site that leaves
  // its menu open is left so.
  for (const shuts of [true, false]) {
    const src = (code) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}#box{position:fixed;top:60px;left:0;width:100%;height:400px;background:#fff;display:none}#box.open{display:block}#box a{display:block;height:40px}</style></head><body>
<button id="burger" data-pv-at="1" style="width:50px;height:50px">=</button><div id="box" data-pv-at="2"><a href="/all">All</a><a href="#boards" class="go">Boards</a><a href="/story">Story</a></div><main><div style="height:1500px">Top</div><section id="boards" style="height:1500px">Our boards</section></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">ACTS</script>${code}</body></html>`;
    const acts = JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }]);
    const site = src(`<script>const x=document.querySelector('#box');document.querySelector('#burger').onclick=()=>x.classList.toggle('open');${shuts ? "document.querySelector('.go').addEventListener('click',()=>x.classList.remove('open'));" : ''}</script>`).replace('ACTS', acts);
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://jump.test/**', (r) => r.fulfill({ contentType: 'text/html', body: site })); await p.goto('http://jump.test/');
    const o = await recordMenuLevels(p); assert.ok(!o.error, o.error); const kept = await p.evaluate(() => document.getElementById('preserve-acts-data').textContent); await p.close();
    assert.deepEqual(o.jumps, shuts ? [0] : undefined, JSON.stringify(o)); assert.equal(JSON.parse(kept)[0].u.jump, shuts ? 1 : undefined);
    fs.writeFileSync(path.join(dir, 'jump.html'), src(ACT_SCRIPT).replace('ACTS', kept));
    const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'jump.html')); await q.locator('#burger').tap(); await q.waitForTimeout(150);
    assert.ok(await q.locator('.go').isVisible(), 'the menu opens'); await q.locator('.go').tap(); await q.waitForTimeout(300);
    assert.deepEqual([await q.locator('.go').isVisible(), await q.evaluate(() => scrollY > 1000)], [!shuts, true], 'the page goes there, the menu as on the site'); await q.close();
  }
  // Rows inside an opened row whose buttons have no height of their own, only a sign that sticks out (Girlfriend); the
  // menu, shut whole while a row in it is open, does not open again, so the way back goes by the rows.
  for (const [off, kept] of [['', 3], ['levelsFlatButton', 1], ['levelsStepBack', 2]]) {
    const inner = (n) => `<div class="in"><a href="/${n}">${n}</a><button class="flat" aria-expanded="false"><svg width="16" height="16"><rect width="16" height="16"/></svg></button><div class="sub"><a href="/${n}1">${n} one</a><a href="/${n}2">${n} two</a></div></div>`;
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}#box{position:fixed;top:60px;left:0;width:100%;height:600px;background:#fff;display:none}#box.open{display:block}#box a{display:block;height:44px;width:200px}#shop{height:44px;width:200px}.in{position:relative}.flat{position:absolute;left:300px;top:22px;width:52px;height:0;padding:0;border:0;display:flex;align-items:center;overflow:visible}.flat svg{flex:none}.sub{display:none}.on>.sub{display:block}</style></head><body>
<button id="burger" data-pv-at="1" style="width:50px;height:50px">=</button><div id="box" data-pv-at="2"><a href="/s">Sale</a><a href="/g">Gifts</a><div id="sh"><button id="shop" aria-expanded="false">Shop</button><div class="sub">${inner('Tops')}${inner('Bottoms')}</div></div></div><main style="height:2000px"></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>const box=document.querySelector('#box'),sh=document.querySelector('#sh');let stuck=false;const shutAll=()=>{if(sh.classList.contains('on'))stuck=true;box.classList.remove('open')};document.querySelector('#burger').onclick=()=>{if(box.classList.contains('open'))shutAll();else if(!stuck)box.classList.add('open')};addEventListener('keydown',(e)=>{if(e.key==='Escape')shutAll()});document.querySelectorAll('#box button').forEach((x)=>x.onclick=()=>x.parentElement.classList.toggle('on'))</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://flat.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://flat.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; await p.close(); assert.equal(o.kept, kept, off + JSON.stringify(o));
  }
  // A site that sets the level's place the first time only, by the row's arrow: the words beside it bring the same level,
  // and the place belongs to that press as well (Yellowbox's list stood 4 px too high from the words).
  for (const off of ['', 'levelsStanding']) {
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}#box{position:fixed;top:60px;left:0;width:100%;height:500px;background:#fff;display:none}#box.open{display:block}.row{display:flex;height:44px}.row button{width:120px}.lv{display:none;position:absolute;top:47px;left:0;right:0;bottom:0;background:#def}.lv a,.lv button{display:block;height:40px}.on>.lv{display:block}</style></head><body>
<button id="burger" data-pv-at="1" style="width:50px;height:50px">=</button><div id="box" data-pv-at="2"><div class="row"><button class="arrow">more</button><button class="words">Shoes</button><div class="lv"><button class="up">Back</button><a href="/a">Alpha</a><a href="/b">Beta</a><a href="/c">Gamma</a></div></div><div class="row"><a href="/g">Gifts</a></div></div><main style="height:2000px"></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');const r=document.querySelector('.row'),v=r.querySelector('.lv');r.querySelector('.arrow').onclick=()=>{v.style.top='51px';r.classList.add('on')};r.querySelector('.words').onclick=()=>r.classList.add('on');r.querySelector('.up').onclick=()=>r.classList.remove('on')</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://stand.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://stand.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; const kept = await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent).slice(1)); await p.close();
    assert.equal(o.kept, 2, JSON.stringify(o)); assert.deepEqual(kept.map((d) => JSON.stringify(d.ch).includes('51px')), [true, !off], off + JSON.stringify(kept));
  }
  // The same with a level the arrow shows and moves in, and going back only moves out: the words' press then only moves it,
  // and in the copy it must still show (Premiata).
  for (const off of ['', 'levelsFromRest']) {
    const src = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}#box{position:fixed;top:60px;left:0;width:100%;height:500px;background:#fff;display:none;overflow:hidden}#box.open{display:block}.row{display:flex;height:44px}.row button{width:120px}.lv{display:none;position:absolute;top:0;left:100%;width:100%;bottom:0;background:#def}.lv a,.lv button{display:block;height:40px}</style></head><body><button id="burger" data-pv-at="1" style="width:50px;height:50px">=</button><div id="box" data-pv-at="2"><div class="row"><button class="arrow">more</button><button class="words">Shoes</button><div class="lv"><button class="up">Back</button><a href="/a">Alpha</a><a href="/b">Beta</a><a href="/c">Gamma</a></div></div><div class="row"><a href="/g">Gifts</a></div></div><main style="height:2000px"></main>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 2: { c: [['open'], []] } }, add: [], u: { again: true } }])}</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');const v=document.querySelector('.lv'),go=()=>{v.style.display='block';v.style.transform='translateX(-100%)'};document.querySelector('.arrow').onclick=go;document.querySelector('.words').onclick=go;document.querySelector('.up').onclick=()=>{v.style.transform='translateX(0px)'}</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://rest.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://rest.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; const kept = await p.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent).slice(1)); await p.close();
    assert.equal(o.kept, 2, JSON.stringify(o)); assert.deepEqual(kept.map((d) => /"display":\[null,"block"\]/.test(JSON.stringify(d.ch))), [true, !off], off + JSON.stringify(kept));
  }
  // A line with a small photo, its words (a link to a page) and a second link that leads to this very page and lies over
  // the arrow (Kidznbaby): that second link is the row, the photo is not. Switched off, nothing of it is recorded.
  for (const off of ['', 'levelsRowLink']) {
    const line = (n) => `<li class="sub"><a href="/c/${n}"><img alt="" width="24" height="24" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">${n} <i class="icon-chevron-down"></i></a><a href="./" class="toggle">All collections</a><ul><li><a href="/c/${n}/1">${n} one</a></li><li><a href="/c/${n}/2">${n} two</a></li><li><a href="/c/${n}/3">${n} three</a></li></ul></li>`;
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}#box{display:none;position:fixed;inset:60px 0 0;background:#fff}#box.open{display:block}ul{margin:0;padding:0;list-style:none}.sub{position:relative}.sub>a{display:block;line-height:50px}.sub>a.toggle{position:absolute;right:0;top:0;width:44px;height:50px;overflow:hidden;text-indent:-300px}.icon-chevron-down{position:absolute;right:14px;top:20px;width:12px;height:10px;background:#000}.sub>ul{display:none}.sub.on>ul{display:block}</style></head><body><button id="burger" data-pv-at="1" style="width:44px;height:44px">Menu</button><div id="box" data-pv-at="2"><ul>${line('Prams')}${line('Seats')}</ul></div><script type="application/json" id="preserve-acts-data">[{"k":"c","t":[1],"ch":{"2":{"c":[["open"],[]]}}}]</script>
<script>document.querySelector('#burger').onclick=()=>document.querySelector('#box').classList.toggle('open');document.querySelectorAll('.toggle').forEach(t=>t.onclick=()=>t.parentNode.classList.toggle('on'))</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://line.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://line.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; await p.close(); assert.equal(o.kept, off ? 0 : 2, off + JSON.stringify(o));
    if (off) continue;
    const g = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await g.route('http://line.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await g.goto('http://line.test/');
    const r = await pressMenuRow(g, async () => { await g.locator('#burger').tap(); return true; }, 'seats'); await g.close(); assert.deepEqual([r.name, r.opened], ['seats', 3], JSON.stringify(r));
    // (A copy's page has a name of its own, with or without ".html": the check opens it as ".../mobile".)
    for (const at of ['x/mobile.html', 'x/mobile']) {
      const h = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await h.route('http://line.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await h.goto('http://line.test/' + at);
      const r2 = await pressMenuRow(h, async () => { await h.locator('#burger').tap(); return true; }, 'seats'); await h.close(); assert.deepEqual([r2.name, r2.opened], ['seats', 3], at + JSON.stringify(r2));
    }
  }
  // A menu whose own code still takes it for open (Mackage): the first press only shuts it, the second opens it.
  for (const off of ['', 'levelsMenuAgain']) {
    const line = (n) => `<li><button class="toggle" aria-expanded="false">${n}</button><ul><li><a href="/c/${n}/1">${n} one</a></li><li><a href="/c/${n}/2">${n} two</a></li><li><a href="/c/${n}/3">${n} three</a></li></ul></li>`;
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}#box{display:none;position:fixed;inset:60px 0 0;background:#fff}#box.open{display:block}ul{margin:0;padding:0;list-style:none}li ul{display:none}li.on ul{display:block}a,button{display:block;padding:10px}</style></head><body><button id="burger" data-pv-at="0" style="width:40px;height:40px">=</button><div id="box" data-pv-at="1"><nav><ul>${line('women')}${line('men')}<li><a href="/a">about</a></li><li><a href="/b">stores</a></li><li><a href="/d">help</a></li></ul></nav></div><main style="height:2000px"><p>words</p></main><script type="application/x-preserve-acts" id="preserve-acts-data">[{"k":"c","t":["0"],"ch":{"1":{"c":[["open"],[]]}},"add":[],"u":{"again":true}}]</script>
<script>let open=true;document.querySelector('#burger').onclick=()=>{open=!open;document.querySelector('#box').classList.toggle('open',open)};document.querySelectorAll('.toggle').forEach(t=>t.onclick=()=>t.setAttribute('aria-expanded',t.parentNode.classList.toggle('on')))</script></body></html>`;
    if (off) process.env.PRESERVE_OFF = off;
    const p = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await p.route('http://again.test/**', (r) => r.fulfill({ contentType: 'text/html', body: src })); await p.goto('http://again.test/');
    const o = await recordMenuLevels(p); delete process.env.PRESERVE_OFF; await p.close(); assert.deepEqual([o.menus, o.kept], off ? [0, 0] : [1, 2], off + JSON.stringify(o));
  }
  // The check: rows that open more on the live page and nothing in a copy without the levels.
  const side = async (file, row) => { const g = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await g.goto('file://' + file); return pressMenuRow(g, async () => { await g.locator('#burger').tap(); return true; }, row); };
  fs.writeFileSync(f, page(code)); fs.writeFileSync(path.join(dir, 'without.html'), page(ACT_SCRIPT));
  const live = [await side(f, 0), await side(f, 1), await side(f, 2)]; assert.deepEqual(live.map((r) => [r.name, r.opened >= 2]), [['care', true], ['women', true], ['help', true]]);
  // "Care" and "Help" fold in at a second tap; a copy whose row stays out is told apart, one without an answer is not.
  assert.deepEqual(live.map((r) => r.folds), [true, false, true]); const l1 = [{ name: 'help', opened: 2, folds: true }]; assert.deepEqual([true, false, null].map((folds) => stuckRows(l1, [{ name: 'help', opened: 2, folds }]).length), [0, 1, 0]);
  assert.deepEqual(deadRows(live, [await side(path.join(dir, 'mobile.html'), 'care'), await side(path.join(dir, 'mobile.html'), 'women'), await side(path.join(dir, 'mobile.html'), 'help')]), []);
  assert.deepEqual(stuckRows(live, [await side(path.join(dir, 'mobile.html'), 'care'), await side(path.join(dir, 'mobile.html'), 'help')]), []);
  assert.deepEqual(deadRows(live, [await side(path.join(dir, 'without.html'), 'care'), await side(path.join(dir, 'without.html'), 'women'), await side(path.join(dir, 'without.html'), 'help')]), ['care', 'women', 'help']);
  // One level further in: "Women" holds a row that opens more; dead only where the copy's opens nothing (Girlfriend).
  const deep = [{ state: 'pressed', name: 'shop', opened: 8, inner: { name: 'tops', opened: 5 } }], c1 = (n) => [{ state: 'pressed', name: 'shop', opened: 8, ...(n === null ? {} : { inner: { name: 'tops', opened: n } }) }];
  assert.deepEqual([0, 5, null].map((n) => deadRows(deep, c1(n)).length), [1, 0, 0]);
  // An opened menu told by a mark its first inner press takes away (the header's data-lock) while another part holds a
  // lasting one (the page's body): its look stays as a row opens (Burnside, 2026-12-30).
  for (const off of ['', 'levelMarksElsewhere']) {
    const recs = [{ k: 'c', id: 'p0', t: ['1'], ch: { 9: { c: [['menu-on'], []] }, 3: { a: { 'data-lock': [null, '1'] } } }, add: [], u: { again: true } }, { k: 'n', id: 'n0', in: 'p0', t: ['4'], ch: { 3: { a: { 'data-lock': ['1', null] } }, 5: { c: [['out'], []] } }, add: [], u: { again: true } }];
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button,a{display:block;height:44px}#find,#rows,#in{display:none}.menu-on #find,.menu-on #rows,#in.out{display:block}.menu-on #bar{background:rgb(40,40,40)}</style></head><body data-pv-at="9"><header data-pv-at="3"><div id="bar"><button data-pv-at="1">=</button><p id="find">Search</p></div><div id="rows"><button data-pv-at="4">Men</button><div id="in" data-pv-at="5"><a href="/t">Tops</a></div></div></header><main style="height:2000px">Shop</main><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(recs)}</script>${ACT_SCRIPT}</body></html>`;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')); fs.mkdirSync(path.join(dir, 'a')); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), src);
    if (off) process.env.PRESERVE_OFF = off; const r = await ownCss(dir); delete process.env.PRESERVE_OFF; for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
    const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'mobile.html'));
    const tap = async (n) => { await q.locator(`[data-pv-at="${n}"]`).tap(); await q.waitForTimeout(150); return q.evaluate(() => ['#find', '#rows', '#in'].map((x) => +!!document.querySelector(x).getClientRects().length).join('') + getComputedStyle(document.querySelector('#bar')).backgroundColor); };
    assert.equal(await tap(1), '110rgb(40, 40, 40)', off); const open = await tap(4);
    if (off) assert.notEqual(open, '111rgb(40, 40, 40)', off); else { assert.equal(open, '111rgb(40, 40, 40)'); assert.equal(await tap(4), '110rgb(40, 40, 40)'); }
    await q.context().close();
  }
  // A menu that is the browser's own popover changes no name and no mark as it opens: the player marks it, so that the
  // stylesheet holds its open look (Dos Foxes' phone menu opened and drew nothing, 2026-12-30).
  {
    const recs = [{ k: 'c', t: ['1'], ch: { 2: { a: { 'preserve-pop': [null, ''] } } }, add: [], u: { again: true } }];
    const src = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button{display:block;height:44px}#side{margin:60px 0 0;border:0;opacity:0;display:none;width:300px;height:500px;background:#ddf}#side:popover-open{display:block;opacity:1}</style></head><body><button data-pv-at="1">=</button><aside id="side" popover="auto" data-pv-at="2" data-pv-pop="{}"><a href="/t">Tops</a></aside><main style="height:2000px">Shop</main><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(recs)}</script>${ACT_SCRIPT}</body></html>`;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlv-')); fs.mkdirSync(path.join(dir, 'a')); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), src);
    const r = await ownCss(dir); for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
    const q = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(); await q.goto('file://' + path.join(dir, 'mobile.html'));
    const tap = async () => { await q.locator('[data-pv-at="1"]').tap(); await q.waitForTimeout(150); return q.evaluate(() => { const e = document.querySelector('aside'), c = getComputedStyle(e); return [c.display, c.opacity, e.getBoundingClientRect().width].join(); }); };
    assert.equal(await tap(), 'block,1,308'); assert.ok((await tap()).startsWith('none')); await q.context().close();
  }
  console.log('ok');
} finally { await b.close(); }
