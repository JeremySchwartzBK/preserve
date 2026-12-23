// While the presses are recorded the pointer must not rest on something the window carries along. A part in the
// middle of the window had its "far from it" place 45 px from the top, in the middle of a header that stays put:
// SoccerMaxx's hover menu opened under our resting pointer whenever the page was scrolled, the recorder took the open
// menu for how the page stood, and the copy was saved with the menu open over every screen (Shopify, 2026-12-23).
// Usage: node test-acts-away-clear.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#head{position:sticky;top:0;height:90px;z-index:3;background:#fff;display:flex;justify-content:center;align-items:stretch}
#menu{width:500px;background:#eef;position:relative}#menu .panel{display:none;position:absolute;top:90px;left:0;width:500px;height:300px;background:#fd8}#menu.open .panel{display:block}
.fill{height:1400px;background:#eee}.card{width:300px;height:200px;margin:0 auto;background:#9ab}.card.on{background:#345}.card .more{display:none}.card.on .more{display:block}</style></head><body>
<div id="head"><div id="menu">Apparel<div class="panel">Shirts, shorts, socks</div></div></div>
<div class="fill"></div><div class="card" id="c1"><span class="more">Quick view</span></div><div class="fill"></div><div class="card" id="c2"><span class="more">Quick view</span></div><div class="fill"></div>
<script>var m=document.getElementById('menu');window.opensDown=0;
m.addEventListener('mouseenter',function(){m.classList.add('open');if(scrollY>200)window.opensDown++});
m.addEventListener('mouseleave',function(){setTimeout(function(){m.classList.remove('open')},400)});
[].forEach.call(document.querySelectorAll('.card'),function(c){c.addEventListener('mouseenter',function(){c.classList.add('on')});c.addEventListener('mouseleave',function(){c.classList.remove('on')})});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(page, 'desktop');
    const got = await page.evaluate(() => ({ down: window.opensDown, open: document.getElementById('menu').classList.contains('open') }));
    await ctx.close(); return { rec, ...got };
  };
  const on = await run('');
  assert.ok((on.rec.states || []).length >= 2, 'the cards (and the menu) are still recorded: ' + JSON.stringify((on.rec.states || []).map((s) => s.what)));
  assert.equal(on.down, 0, 'the header menu is never opened by our resting pointer while the page is scrolled');
  assert.equal(on.open, false, 'and it is shut when the presses are done');
  const off = await run('awayClear');
  assert.ok(off.down > 0, 'rule off: the far place lands on the header and opens its menu, as before: ' + off.down);
  console.log('acts away clear: ok');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
