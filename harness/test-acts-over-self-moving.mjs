// A menu that opens over a part that plays by itself is still a press. TAILG's hero is a slideshow on a timer that
// fills the first screen; its menus open over it. The recorder leaves self-playing parts out of "what changed on
// screen", so both the hover menu and the phone menu read as "nothing visible changed" and neither opened in the copy
// (Webflow baseline, 2026-12-21). What the press itself shows over such a part counts; the slideshow's own changes
// still do not make a press out of a control that does nothing. Usage: node test-acts-over-self-moving.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#bar{position:relative;z-index:2;height:60px;background:#fff}#tog,#dud{width:120px;height:44px}
#hero{height:700px;background:#124}#hero .s{height:700px;color:#fff}#hero.b .s{color:#fd0}
#panel{display:none;position:absolute;left:0;top:60px;width:100%;height:420px;background:#fff;z-index:3}#panel.open{display:block}
</style></head><body>
<div id="bar"><button id="tog">Menu</button><button id="dud">Nothing</button></div><div id="panel">Models<br>Dealers</div>
<div id="hero" data-pv-gal='{"id":0,"auto":900}'><div class="s" aria-hidden="false">One</div></div>
<script>
document.getElementById('tog').addEventListener('click', function () { document.getElementById('panel').classList.toggle('open'); });
document.getElementById('dud').addEventListener('click', function () { document.getElementById('dud').setAttribute('data-n', String(Date.now())); });
setInterval(function () { var h = document.getElementById('hero'); h.classList.toggle('b'); h.firstElementChild.setAttribute('aria-hidden', h.classList.contains('b') ? 'true' : 'false'); }, 900);
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ tog: document.getElementById('tog').hasAttribute('data-pv-at'), dud: document.getElementById('dud').hasAttribute('data-pv-at') }));
  assert.ok(got.tog, 'the menu that opens over the slideshow is recorded: ' + JSON.stringify(rec));
  assert.equal(got.dud, false, 'a control that shows nothing is not a press, whatever the slideshow does meanwhile: ' + JSON.stringify(rec));
  // A fold-out row under a part that moves on slowly by itself and never looks the same twice (Endless August's reviews
  // over its footer rows): the row is known to have shut by its own marks. One that stays open is still left out.
  const FOLD = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#rev{height:420px}h2{margin:0;height:44px}.in{display:none;height:110px;background:#cde}.b.active .in{display:block}</style></head><body><div id="rev"></div><footer><div class="b" id="b"><h2 id="row">Shop</h2><div class="in"></div></div></footer>
<script>document.getElementById('row').addEventListener('click',function(){var c=document.getElementById('b').classList;STAY?c.add('active'):c.toggle('active')});var n=0;setInterval(function(){n++;document.getElementById('rev').style.background='hsl('+(n*47%360)+',80%,'+(40+n%30)+'%)'},1300)
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  const fold = async (off, stay, site = FOLD) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true }); await c.route('https://fold.test/**', (r) => r.fulfill({ contentType: 'text/html', body: site.replace('STAY', String(!!stay)) })); await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://fold.test/'); await sleep(400); const r = await recordInteractions(p, 'mobile'); await c.close(); delete process.env.PRESERVE_OFF; return [r.kept, JSON.stringify(r).slice(0, 300), (r.states[0]?.u || {}).again];
  };
  const [f1, f2, f3] = await Promise.all([fold(), fold('', true)]).then(async ([x, z]) => [x, await fold('pressMarksBack'), z]);
  assert.equal(f1[0], 1, 'the row is kept: ' + f1[1]); assert.equal(f2[0], 0, 'with the rule off it is not: ' + f2[1]); assert.ok(f3[0] === 0 || f3[2] !== true, 'nor is one that stays open taken as shut: ' + f3[1]);
  // The browser's own fold-out row, folded shut slowly by the theme's code while a mark it set on the way stays on the
  // block: its own state says it is shut (Glacier's "More Info", which stayed open for good in the copy).
  const SLOW = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#rev{height:420px}summary{height:44px;list-style:none}.in{height:110px;background:#cde}</style></head><body><div id="rev"></div><footer><div class="b" id="b"><details id="d"><summary id="row">More Info</summary><div class="in"></div></details></div></footer>
<script>var d=document.getElementById('d');document.getElementById('row').addEventListener('click',function(e){e.preventDefault();document.getElementById('b').classList.add('seen');if(!d.open)d.open=true;else if(!STAY)setTimeout(function(){d.open=false},2600)});var n=0;setInterval(function(){n++;document.getElementById('rev').style.background='hsl('+(n*47%360)+',80%,'+(40+n%30)+'%)'},1300)
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  const [g1, g3] = await Promise.all([fold('', false, SLOW), fold('', true, SLOW)]), g2 = await fold('foldShut', false, SLOW);
  assert.equal(g1[2], true, 'a second press shuts the row: ' + g1[1]); assert.notEqual(g2[2], true, 'with the rule off it does not: ' + g2[1]); assert.notEqual(g3[2], true, 'nor for one the page keeps open: ' + g3[1]);
  // A header menu the theme shows by its rules alone (the press marks the fold, nothing is written on the list), under a
  // hidden loading bar as large as the window with a spinner in it, or over a slideshow that plays by itself
  // (Puntaloca's "Collections", 2027-01-01).
  const MENU = (rest) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif}header{height:60px;position:relative;z-index:3;background:#fff}summary{height:44px;width:120px;list-style:none}.list{position:absolute;left:0;top:60px;width:300px;height:210px;margin:0;background:#cde;opacity:0;visibility:hidden}.is-open>.list{opacity:1;visibility:visible}#load{position:fixed;inset:0;opacity:0;visibility:hidden}#hero{height:600px;background:#124}#hero.b{background:#fd0}</style></head><body><header><details id="d"><summary id="row">Shop</summary><div class="list">One Two</div></details></header>${rest}
<script>var d=document.getElementById('d');document.getElementById('row').addEventListener('click',function(e){e.preventDefault();d.open=!d.classList.contains('is-open');d.classList.toggle('is-open')});var h=document.getElementById('hero');if(h)setInterval(function(){h.classList.toggle('b')},900)
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  const LOAD = MENU('<div id="load"><svg data-pv-tick="{}" width="40" height="40"></svg></div>'), HERO = MENU('<div id="hero" data-pv-gal=\'{"id":0,"auto":900}\'></div>');
  const [l1, h1] = await Promise.all([fold('', false, LOAD), fold('', false, HERO)]), l2 = await fold('tickShown,openedByStyle', false, LOAD), h2 = await fold('openedByStyle', false, HERO);
  assert.deepEqual([l1[0], h1[0]], [1, 1], 'the menu is kept under a hidden loading bar and over a slideshow: ' + l1[1] + h1[1]);
  assert.deepEqual([l2[0], h2[0]], [0, 0], 'with the rules off it is not: ' + l2[1] + h2[1]);
  console.log('acts over self-moving: ok');
} finally { await browser.close(); }
process.exit(0);
