// A menu an app framework draws while our pointer travels over its button, before the press of ours begins, and that
// is still open once all presses are undone, is hidden where it is: no press counted it as its own, so nothing closed
// it, and Harvey's Login menu was saved open over the desktop copy's header (custom-built sites, round 4, 2026-12-23).
// So is a layer faded all the way out that still takes taps, at any stacking (Pluto Aerospace's open-menu header,
// left at opacity 0 over the menu button; round 8, 2026-12-24; PRESERVE_OFF=leftFaintNew).
// So is a menu at stacking 9 hanging from a pinned bar stacked 10, inside a part a kept press changes (Amby's Resources
// menu, a Framer site, saved open over the desktop copy's header; round 8, 2026-12-24; PRESERVE_OFF=leftPinnedDrop).
// So is one whose holder is new as well, when it is of a kind the page did not hold before (Amby's menu inside a header
// drawn anew; PRESERVE_OFF=leftNewKind).
// So is a part of a new kind drawn into the shut menu's own strip, which no press brought (Outpace's "View all products"
// button, which its search draws where the menu keeps its foot; PRESERVE_OFF=leftNewPart).
// A layer that was there from the start, and one the page's own code drew without a framework, stay as they are.
// Usage: node test-acts-left-open-new.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORM || 'any';
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}
header{position:relative;height:60px;background:#eee}.login{position:absolute;right:20px;top:10px}.wrap{position:relative}
.menu{position:absolute;right:20px;top:60px;width:120px;height:100px;background:#111;color:#fff;z-index:10000}
.badge{position:absolute;left:20px;top:80px;width:100px;height:40px;background:#c00;z-index:20}
.bar{position:fixed;left:0;right:0;bottom:0;height:40px;background:#ddd;z-index:10}.bar.on{background:#bbb}.drop2{position:absolute;left:260px;bottom:40px;width:200px;height:120px;background:#fff;z-index:9}.drop{position:absolute;left:20px;bottom:40px;width:200px;height:120px;background:#fff;z-index:9}.gap{height:300px}.panel{display:none;height:200px;background:#cde}.panel.on{display:block}button{padding:10px}</style></head>
<body><header><div class="wrap"><button class="login">Login</button></div></header><div class="badge" id="b0">Old</div>
<div class="bar"><div class="hold"></div></div><div class="gap"></div><button class="tog">Details</button><div class="panel">Details here</div><div class="gap"></div><div class="gap"></div>
<script>
// (Drawn at the pointer's first move after a press: the press's own watch is over by then, as with Harvey's.)
function own(e){e['__reactFiber$t']={};return e}
var drawn=false,pressed=false;document.addEventListener('pointermove',function(ev){if(drawn||!pressed)return;drawn=true;
var m=own(document.createElement('ul'));m.className='menu';m.textContent='US EU AU';document.querySelector('.wrap').appendChild(m);
var x=document.createElement('div');x.className='badge';x.id='plain';x.style.top='130px';x.textContent='Plain';document.body.appendChild(x);
var f=own(document.createElement('div'));f.className='faint';f.style.cssText='position:absolute;left:0;top:0;width:300px;height:60px;opacity:0';f.innerHTML='<button>Close</button>';document.querySelector('header').appendChild(f);
var d=own(document.createElement('div'));d.className='drop';d.innerHTML='<a href="/blog">Blog</a>';document.querySelector('.hold').appendChild(d);
var w2=own(document.createElement('div'));w2.className='hold2';var d2=own(document.createElement('div'));d2.className='drop2';d2.innerHTML='<a href="/guides">Guides</a>';w2.appendChild(d2);document.querySelector('.bar').appendChild(w2);});
document.querySelector('.tog').addEventListener('click',function(){pressed=true;document.querySelector('.panel').classList.toggle('on');document.querySelector('.bar').classList.toggle('on')});
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const look = () => page.evaluate(() => ({ menu: !!document.querySelector('.menu') && document.querySelector('.menu').checkVisibility(), old: document.getElementById('b0').checkVisibility(), plain: !!document.getElementById('plain') && document.getElementById('plain').checkVisibility() }));
  const l = await look();
  assert.equal(await page.evaluate(() => !!document.querySelector('.menu')), true, 'the pointer drew the menu during the presses');
  assert.equal(l.menu, false, 'the menu left open is hidden: ' + JSON.stringify(rec));
  assert.equal(rec.leftOpenNew, 4, 'and counted, with the see-through layer and the pinned bar\'s two menus: ' + rec.leftOpenNew);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.drop2')).display), 'none', 'a menu inside a new holder of its own is hidden too');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.drop')).display), 'none', 'the menu hanging from the pinned bar is hidden');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.faint')).display), 'none', 'the see-through layer that takes taps is hidden');
  assert.equal(l.old, true, 'a layer there from the start stays');
  if (l.plain !== undefined && await page.evaluate(() => !!document.getElementById('plain'))) assert.equal(l.plain, true, 'one drawn without a framework stays');
  assert.ok((rec.states || []).some((s) => /tog/.test(s.what)), 'other presses are kept as before');
  // The strip at a menu's foot: empty at first, the menu's own links come with the press, and later the page draws a
  // button for something else there, unseen while the menu is shut.
  const FOOT = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.foot{display:none;position:fixed;left:0;bottom:0;width:400px;height:200px;background:#cde}.foot.on{display:block}button{padding:10px}</style></head>
<body><button class="burger" aria-expanded="false">Menu</button><div style="height:1500px">Shop</div><div class="foot"></div><script>
var B=document.querySelector('.burger'),F=document.querySelector('.foot'),n=0;
B.addEventListener('click',function(){var on=F.classList.toggle('on');B.setAttribute('aria-expanded',on);if(on&&!F.querySelector('.links')){var l=document.createElement('div');l.className='links';l.innerHTML='<a href="/a">Shirts</a> <a href="/b">Shoes</a>';F.appendChild(l)}
n++});
document.addEventListener('pointermove',function(){if(!n||F.classList.contains('on')||F.querySelector('.all'))return;var a=document.createElement('div');a.className='all';a.innerHTML='<button>View all products</button>';F.appendChild(a)});</script></body></html>`;
  const strip = async (off) => {
    process.env.PRESERVE_OFF = off; const p = await ctx.newPage();
    await p.route('https://foot.test/**', (r) => r.fulfill({ contentType: 'text/html', body: FOOT }));
    await p.goto('https://foot.test/'); await sleep(300); const r2 = await recordInteractions(p, 'desktop'); delete process.env.PRESERVE_OFF;
    const o = await p.evaluate(() => { const f = document.querySelector('.foot'); f.style.display = 'block'; return { all: !!f.querySelector('.all') && f.querySelector('.all').checkVisibility(), drawn: !!f.querySelector('.all'), states: (JSON.parse(document.getElementById('preserve-acts-data')?.textContent || '[]')).length }; }); await p.close(); return { ...o, kept: r2.kept };
  };
  const now = await strip(''), was = await strip('leftNewPart');
  assert.ok(now.drawn && now.states >= 1, 'the menu is kept, and the button was drawn: ' + JSON.stringify(now));
  assert.equal(now.all, false, 'the button no press brought stays out of the menu: ' + JSON.stringify(now));
  assert.equal(was.all, true, 'the rule off: it stands in the menu, as before (the test sees the difference): ' + JSON.stringify(was));
} finally { await browser.close(); }
console.log('acts-left-open-new: ok');
