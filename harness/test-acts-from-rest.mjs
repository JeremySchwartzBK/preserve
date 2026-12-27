// A header that is see-through over the hero until the pointer is on it, as a store theme does it: the name that
// makes it clear comes off when the pointer arrives and goes back on when it leaves. The step before the presses can
// leave the pointer resting on the header; the header's solid look was then taken for how the page was, and put back
// just before the save, so the copy's header was a solid band over the hero (Lobie, Shopify working set, 2026-12-23).
// The presses now begin with the pointer on nothing. Usage: node test-acts-from-rest.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, PUT_BACK_TAPS, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#head{position:absolute;top:0;left:0;right:0;height:70px;z-index:3;background:#fff;display:flex;gap:30px;align-items:center;padding:0 30px}
#head.clear{background:transparent;color:#fff}
#panel{display:none;position:absolute;top:70px;left:0;width:300px;height:200px;background:#fd8}#head.open #panel{display:block}
.hero{height:600px;background:#135}main{height:1200px;background:#eee}</style></head><body>
<div id="head" class="bar clear"><b>Shop</b><button id="menu">Menu</button><div id="panel">Rings, chains, studs</div></div>
<div class="hero"></div><main>Page</main>
<script>var h=document.getElementById('head');
h.addEventListener('mouseenter',function(){h.classList.remove('clear')});
h.addEventListener('mouseleave',function(){h.classList.add('clear')});
document.getElementById('menu').addEventListener('click',function(){h.classList.toggle('open')});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(400);
    // As the step before leaves it: the pointer resting on the header.
    await page.mouse.move(600, 30, { steps: 3 }); await sleep(200);
    assert.equal(await page.evaluate(() => document.getElementById('head').className), 'bar', 'the header is solid while pointed at');
    const rec = await recordInteractions(page, 'desktop');
    await page.mouse.move(-1, -1); await sleep(300);
    await page.evaluate(PUT_BACK_TAPS);
    const cls = await page.evaluate(() => document.getElementById('head').className);
    await ctx.close(); return { rec, cls };
  };
  const a = await run();
  assert.ok(a.rec.kept >= 1, 'the menu button is recorded: ' + JSON.stringify(a.rec).slice(0, 300));
  assert.equal(a.cls, 'bar clear', 'the header is saved clear, as a visitor finds it');
  const b = await run('pressesFromRest,basePointerOff');
  assert.equal(b.cls, 'bar', 'begun with the pointer on the header, its solid look is put back (the old behaviour)');
  // A choice that stays once the pointer has gone (a hero whose columns each bring up their own picture): undone
  // before the presses begin, as capture.mjs does, or the presses take it for how the page was (Tenn Travel).
  const HERO = `<!doctype html><html><head><style>body{margin:0}.cols{display:flex;height:300px}.col{flex:1;border:1px solid #999}
  .pic{display:none;height:200px;background:#246}.pic.on{display:block}.pic:nth-of-type(2){background:#642}.pic:nth-of-type(3){background:#264}main{height:900px}</style></head><body>
  <div class="cols"><div class="col">One</div><div class="col">Two</div><div class="col">Three</div></div>
  <i class="pic on"></i><i class="pic"></i><i class="pic"></i><main>Page</main>
  <script>var pics=[].slice.call(document.querySelectorAll('.pic'));[].forEach.call(document.querySelectorAll('.col'),function(c,i){c.addEventListener('mouseenter',function(){pics.forEach(function(p,k){p.classList.toggle('on',k===i)})})});</script></body></html>`;
  const { watchPointerMarks, unstickPointerMarks, parkPointer } = await import('./lib.mjs');
  const hero = async (undoFirst) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HERO }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(400);
    await watchPointerMarks(page);
    await page.mouse.move(600, 150, { steps: 3 }); await sleep(200);          // an earlier step crosses the middle column
    if (undoFirst) { await parkPointer(page); await sleep(300); await unstickPointerMarks(page); }
    await recordInteractions(page, 'desktop');
    await parkPointer(page); await sleep(300); await unstickPointerMarks(page);
    await page.evaluate(PUT_BACK_TAPS);
    const on = await page.evaluate(() => [...document.querySelectorAll('.pic')].map((p) => +p.classList.contains('on')).join(''));
    await ctx.close(); return on;
  };
  assert.equal(await hero(true), '100', 'the hero is saved on its first picture');
  assert.equal(await hero(false), '010', 'without the undo before the presses, the column an earlier step crossed is put back (the old behaviour)');
  delete process.env.PRESERVE_OFF;
  console.log('acts from rest: ok');
} finally { await browser.close(); }
process.exit(0);
