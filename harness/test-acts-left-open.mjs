// A layer a press opened that our ways of closing could not close again, and that the site's code owns, is hidden
// where it is: Gensler's phone menu left its page-wide dimming layer in the page (jQuery's, so not ours to take out),
// and the copy opened dimmed under it (custom-built sites, round 3, 2026-12-23).
// Usage: node test-acts-left-open.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px}
.dim{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:9}.gap{height:2000px}</style></head>
<body><header><button class="opener" aria-label="Open">Open</button></header><div class="gap"></div>
<script>document.querySelector('.opener').addEventListener('click', function () {
  if (document.querySelector('.dim')) return;
  // Like a library: the layer it adds carries the library's own note, and nothing closes it again.
  var d = document.createElement('div'); d.className = 'dim'; d.__lib = { owner: 'site' };
  for (var i = 0; i < 30; i++) { var p = document.createElement('p'); p.textContent = 'Line ' + i + ' of the menu'; d.appendChild(p); }
  document.body.appendChild(d);
});</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  assert.equal(rec.leftOpen, 1, 'the layer could not be closed: ' + JSON.stringify(rec).slice(0, 300));
  const left = await page.evaluate(() => { const d = document.querySelector('.dim'); return d && [d.checkVisibility(), d.hasAttribute('data-pv-leftopen')]; });
  assert.deepEqual(left, [false, true], 'it stays in the page, hidden and marked');
  // A menu the site's framework takes out late once the pointer goes is waited for and kept, not hidden for good
  // (Lucid Motors, 2026-12-28). Platforms other than Squarespace.
  const LATE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;background:#eee}.nav{display:inline-block;padding:20px}.drawer{position:absolute;top:60px;left:0;width:600px;height:200px;background:#cde}.gap{height:2000px}</style></head>
<body><header><a class="nav" href="/gravity" role="button">Gravity</a></header><div class="gap"></div>
<script>var n=document.querySelector('.nav'),d=null,t=0;n.addEventListener('mouseenter',function(){clearTimeout(t);if(d)return;d=document.createElement('div');d.className='drawer';d['__reactFiber$x']={};d.innerHTML='<a href="/a">Explore</a> <a href="/b">Design</a> <a href="/c">Range</a>';document.querySelector('header').appendChild(d)});
n.addEventListener('mouseleave',function(){t=setTimeout(function(){if(d){d.remove();d=null}},5200)});</script></body></html>`;
  // (Off together with hoverHeader, which has saved this menu as well since 2027-01-01.)
  const late = async (off) => {
    process.env.PRESERVE_PLATFORM = 'any'; if (off) process.env.PRESERVE_OFF = 'leaveLate,hoverHeader';
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await c2.route('https://late.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LATE })); await c2.addInitScript(LISTEN_INIT);
    // (The pointer is off the menu's word before the page loads, as in a capture: an older Chromium, 141, has it at the
    // top left corner by itself, and the menu was open before the recorder looked.)
    const p2 = await c2.newPage(); await p2.mouse.move(640, 700); await p2.goto('https://late.test/'); await sleep(400);
    const r2 = await recordInteractions(p2, 'desktop'); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF; await c2.close();
    return [(r2.states || []).length, r2.leftOpen || 0];
  };
  const [on, was] = await Promise.all([late(false)]).then(async ([x]) => [x, await late(true)]);
  assert.deepEqual(on, [1, 0], 'the menu is kept as a hover: ' + JSON.stringify([on, was]));
  assert.equal(was[0], 0, 'without the rule it is lost: ' + JSON.stringify(was));
} finally { await browser.close(); }
console.log('acts-left-open: ok');
