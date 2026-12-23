// A header that lies in the page's flow at the top and is pinned to the window by a class the scroll puts on BODY
// ("has-scrolled"). A menu panel inside the header is a part like any other at the top, the switch was tied to it,
// and the pinned header carries the panel along: the switch came undone the moment it happened and the copy's header
// left with the page (Girlfriend, top-bar-not-held; Shopify working set 2026-12-23). What the window holds once the
// page has left the top is no part to tie a switch to. Usage: node test-scroll-spy-held-later.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#wrap{height:60px}#head{position:relative;height:60px;background:#fff;z-index:5}.has-scrolled #head{position:fixed;top:0;left:0;width:100%}
#panel{position:absolute;left:0;top:60px;width:100%;height:120px;opacity:0;pointer-events:none}
main div{height:900px;border-top:1px solid #999}footer{height:400px}</style></head><body>
<div id="wrap" class="sec"><div id="head" class="site-header"><b>Shop</b><div id="panel" class="dropdown"><a href="/a">A</a></div></div></div>
<main id="content"><div class="row">One</div><div class="row">Two</div><div class="row">Three</div></main><footer id="foot">Foot</footer>
<script>addEventListener('scroll',function(){document.body.classList.toggle('has-scrolled',scrollY>61)},{passive:true});</script></body></html>`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(SITE); await sleep(300);
    await scrollSpy(page);
    const left = await page.evaluate(() => document.querySelectorAll('[data-preserve-hl]').length);
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close();
    const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(300);
    const seen = [];
    for (const y of [0, 300, 400, 900, 1000, 0]) { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(250); seen.push(await copy.evaluate(() => getComputedStyle(document.getElementById('head')).position === 'fixed')); }
    const tied = await copy.evaluate(() => [...document.querySelectorAll('[data-pv-spyt]')].map((e) => e.id || e.tagName));
    await copy.close(); return { seen, tied, left };
  };
  const a = await run();
  assert.ok(a.tied.length && !a.tied.includes('panel') && !a.tied.includes('head'), 'the switch is tied to a part of the page, not to what the header carries: ' + JSON.stringify(a.tied));
  assert.deepEqual(a.seen, [false, true, true, true, true, false], 'the copy pins its header once scrolled and keeps it pinned: ' + JSON.stringify(a.seen));
  assert.equal(a.left, 0, 'no working mark is left on the page');
  const b = await run('spyHeldLater');
  assert.ok(b.seen.slice(1, 5).some((x) => !x), 'rule off: the header comes loose as before: ' + JSON.stringify(b));
  console.log('scroll spy, held later: ok');
} finally { await browser.close(); }
process.exit(0);
