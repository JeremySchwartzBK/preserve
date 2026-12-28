// An opening section the site's own code drives as the page scrolls (spot check 4, 2026-12-18, a competition winner's
// home page): the stage is held in the window by hand (moved down as far as the page has scrolled), the headline's
// words drift apart by a written "translate" and fade, a picture's window opens to the full frame by named values
// written on its box ("--ct: 120px", the stylesheet doing the rest: the box's cut and the picture's size inside it),
// and a caption bar is hidden outright until it fades up. The copy stood at its first look: the words never moved,
// the window never opened, the bar never showed. All four are now read and replayed. Made-up page.
// Usage: node test-scroll-linked-named-values.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><head><style>body{margin:0}#root{position:relative;height:2400px}#stage{position:relative;height:800px;overflow:hidden}
.w{display:inline-block;font:40px sans-serif;margin:100px 40px}
#reel{position:absolute;left:0;top:200px;width:1280px;height:500px;background:#000;clip-path:inset(var(--ct) var(--cr) var(--cb) var(--cl))}
#pic{position:absolute;inset:0;width:100%;height:100%;background:#c63;transform:scale(var(--bs))}
#cap{position:absolute;left:0;bottom:0;width:100%;height:60px;background:#246;opacity:var(--co)}
section{height:1500px}</style></head><body>
<div id="root"><div id="stage"><span class="w" id="w0">One</span><span class="w" id="w1">Two</span>
<div id="reel" style="--ct:200px;--cr:560px;--cb:200px;--cl:560px;--bs:0.2"><div id="pic"></div></div>
<div id="cap" style="--co:0;visibility:hidden">Caption</div></div></div><section></section>
<script>(function(){var root=document.getElementById('root'),stage=document.getElementById('stage'),reel=document.getElementById('reel'),cap=document.getElementById('cap'),ws=[].slice.call(document.querySelectorAll('.w'));
function c(x){return Math.max(0,Math.min(1,x))}
function tick(){var s=-root.getBoundingClientRect().top,total=root.offsetHeight-stage.offsetHeight,g=c(s/total);
stage.style.transform='translate3d(0,'+(c(s/total)*total).toFixed(1)+'px,0)';
var w=c(g/0.6);reel.style.setProperty('--ct',(200*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cb',(200*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cl',(560*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cr',(560*(1-w)).toFixed(1)+'px');reel.style.setProperty('--bs',(0.2+0.8*w).toFixed(4));
var p=c(g/0.4);ws.forEach(function(e,i){e.style.translate=((i?1:-1)*p*200).toFixed(1)+'px 0';e.style.opacity=(1-p).toFixed(3)});
var co=c((g-0.7)/0.2);cap.style.setProperty('--co',co.toFixed(3));cap.style.visibility=co<0.02?'hidden':'visible'}
addEventListener('scroll',tick,{passive:true});tick()})();</script></body></html>`;

const browser = await launch();
try {
  const look = (pg) => pg.evaluate(() => { const q = (id) => document.getElementById(id), r = (e) => e.getBoundingClientRect(); const cp = getComputedStyle(q('reel')).clipPath.match(/-?[\d.]+(px|%)/g) || [];
    return { stage: Math.round(r(q('stage')).top), w0: Math.round(r(q('w0')).left), w1: Math.round(r(q('w1')).left), wo: +(+getComputedStyle(q('w0')).opacity).toFixed(2),
      clipTop: cp[0] ? Math.round(parseFloat(cp[0]) * (cp[0].endsWith('%') ? 5 : 1)) : null, pic: Math.round(r(q('pic')).width), cap: getComputedStyle(q('cap')).visibility === 'hidden' ? 0 : +(+getComputedStyle(q('cap')).opacity).toFixed(2) }; });
  const at = async (pg, y) => { await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(250); return look(pg); };
  const YS = [0, 200, 480, 800, 1300, 1600];
  const live = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await live.setContent(html); await live.waitForTimeout(300);
  const L = []; for (const y of YS) L.push(await at(live, y));
  assert.ok(L[2].w0 < L[0].w0 - 50 && L[3].clipTop < 60 && L[5].cap > 0.9, 'the made-up page moves as meant: ' + JSON.stringify(L));

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const n = await scrollLinked(page);
  const marks = await page.evaluate(() => ({ clip: document.getElementById('reel').getAttribute('data-pv-scroll-clip'), pic: !!document.getElementById('pic').getAttribute('data-pv-scroll'), vis: document.getElementById('cap').hasAttribute('data-pv-scroll-vis'), w: document.getElementById('w0').getAttribute('data-pv-scroll'), wa: document.getElementById('w0').getAttribute('data-pv-scroll-a') }));
  assert.ok(marks.clip, 'what the box is cut down to is recorded at each place: ' + JSON.stringify([n, marks]));
  assert.ok(marks.pic, 'the picture inside the box, changed only by the named values on the box, is recorded');
  assert.ok(marks.vis, 'the bar is marked as hidden where it is see-through');
  assert.ok(marks.w && /matrix\(1, 0, 0, 1, -\d/.test(marks.w), 'a move written as "translate" is recorded as a move: ' + marks.w);
  assert.ok(marks.wa != null, 'a piece inside the stage held by hand is measured from the box around the stage');
  const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await copy.waitForTimeout(300);
  for (const [k, y] of YS.entries()) {
    const c = await at(copy, y), l = L[k];
    for (const key of ['stage', 'w0', 'w1', 'clipTop', 'pic']) assert.ok(Math.abs(c[key] - l[key]) <= 12, `at ${y} the copy's ${key} is where the live one is: ${c[key]} against ${l[key]} ` + JSON.stringify(c));
    for (const key of ['wo', 'cap']) assert.ok(Math.abs(c[key] - l[key]) <= 0.12, `at ${y} the copy's ${key} is as live: ${c[key]} against ${l[key]}`);
  }
  // The same window in a stage that sticks, its box placed by a written "left" that never changes: a written left
  // inside a sticking box is how a sideways row is moved, and a piece that had one but was no such row was dropped.
  const html2 = `<!doctype html><html><head><style>body{margin:0}#root{height:2400px}#stage{position:sticky;top:0;height:800px;overflow:hidden}
#reel{position:absolute;width:1280px;height:500px;background:#000;clip-path:inset(var(--ct) var(--cr) var(--cb) var(--cl))}section{height:1500px}</style></head><body>
<div id="root"><div id="stage"><div id="reel" style="left: 0px; top: 200px; --ct:200px;--cr:560px;--cb:200px;--cl:560px"></div></div></div><section></section>
<script>(function(){var root=document.getElementById('root'),reel=document.getElementById('reel');function tick(){var w=Math.max(0,Math.min(1,-root.getBoundingClientRect().top/960));
reel.style.setProperty('--ct',(200*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cb',(200*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cl',(560*(1-w)).toFixed(1)+'px');reel.style.setProperty('--cr',(560*(1-w)).toFixed(1)+'px')}
addEventListener('scroll',tick,{passive:true});tick()})();</script></body></html>`;
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p2.setContent(html2); await p2.waitForTimeout(300);
  await scrollLinked(p2);
  const m2 = await p2.evaluate(() => { const e = document.getElementById('reel'); return { clip: e.getAttribute('data-pv-scroll-clip'), sl: e.getAttribute('data-pv-scroll'), left: e.style.left }; });
  assert.ok(m2.clip && m2.sl && !/matrix/.test(m2.sl) && m2.left === '0px', 'a window with a written left that never changes, in a stage that sticks, is still recorded: ' + JSON.stringify(m2));
  // A value written on <body> that one part many levels down, inside a pinned header, takes its opacity from, and that
  // has run its course within the first quarter of a screen (Hazlewood's store name on the phone, 2026-12-27).
  const html3 = `<!doctype html><html><head><style>body{margin:0;height:4000px}#pin{position:sticky;top:-60px}header{height:120px;background:#fff}#name{margin:0;height:50px;opacity:var(--away,1)}#still{color:var(--ink)}</style></head><body>
<div id="pin"><header><div><div><div><h1 id="name">Name</h1><p id="still">Words</p></div></div></div></header></div>
<script>addEventListener('scroll',function(){document.body.style.setProperty('--away',Math.max(0,1-scrollY/170))},{passive:true})</script></body></html>`;
  const fade = async () => { const q = await browser.newPage({ viewport: { width: 390, height: 844 } }); await q.setContent(html3); await q.waitForTimeout(200); await scrollLinked(q);
    const kept = await q.evaluate(() => [...document.querySelectorAll('[data-pv-scroll]')].map((e) => e.id)), h = await q.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); document.body.removeAttribute('style'); return document.documentElement.outerHTML; }); await q.close();
    const c = await browser.newPage({ viewport: { width: 390, height: 844 } }); await c.setContent('<!doctype html>' + h.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await c.waitForTimeout(200);
    const o = []; for (const y of [0, 400, 0]) { await c.evaluate((y) => scrollTo(0, y), y); await c.waitForTimeout(250); o.push(+(await c.evaluate(() => getComputedStyle(document.getElementById('name')).opacity))); } await c.close(); return [kept.join(), o.join()]; };
  process.env.PRESERVE_PLATFORM = 'shopify';
  assert.deepEqual(await fade(), ['name', '1,0,1'], 'the name fades out as the page scrolls, and back at the top');
  process.env.PRESERVE_OFF = 'scrollVarUsers';
  assert.deepEqual(await fade(), ['', '1,1,1'], 'rule off: it stays, as before');
  console.log('scroll-linked named values: ok');
} finally { await browser.close(); }
process.exit(0);
