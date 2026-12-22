// A header that is see-through over the hero at the top of the page, solid once the page has scrolled, and also solid
// while the pointer is on it. The capture's pointer rested in the window's corner, which is over the header, so the
// record of what the header does on scroll said "solid at the top of the page" and the copy opened with a white
// header over the hero (Yellowbox Shoes, Shopify held-back stores, 2026-12-22). The record is now made with the
// pointer past the window's edge, on nothing. Usage: node test-scroll-spy-pointer-off.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#head{position:sticky;top:0;height:70px;background:#fff;z-index:5}#head.clear{background:transparent}
section{height:900px;border-top:1px solid #999}</style></head><body>
<div id="head" class="clear"><a href="/">Shop</a></div><section>One</section><section>Two</section><section>Three</section>
<script>var h=document.getElementById('head'),over=false;function fit(){h.classList.toggle('clear',!over&&scrollY<=10)}
addEventListener('scroll',fit,{passive:true});h.addEventListener('mouseenter',function(){over=true;fit()});h.addEventListener('mouseleave',function(){over=false;fit()});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.setContent(SITE); await sleep(300);
    await page.mouse.move(1, 1); await sleep(200); // where an earlier step of the capture left it
    await scrollSpy(page);
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close();
    const copy = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(300);
    const seen = [];
    for (const y of [0, 200, 600, 0]) { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(200); seen.push(await copy.evaluate(() => document.getElementById('head').classList.contains('clear'))); }
    await copy.close(); return seen;
  };
  assert.deepEqual(await run(), [true, false, false, true], 'see-through at the top, solid once scrolled, see-through again at the top');
  assert.notDeepEqual(await run('pointerOffPage'), [true, false, false, true], 'without the rule the header is recorded as pointed at');
  console.log('scroll spy pointer off: ok');
} finally { await browser.close(); }
