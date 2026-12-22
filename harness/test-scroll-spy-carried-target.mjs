// A store whose "skip to" links name its search box and its menu drawer, both inside the header, beside the page's
// content and footer. The header takes the class "fixed" once the page has scrolled a little; the record of that
// switch was tied to the drawer, a part the window holds, which is "reached" at every scroll position, and the copy
// opened with the header already in its scrolled look and the message strip above it gone (Babywinkel, Shopify
// held-back stores, 2026-12-22). A part the window carries along is no section. Usage: node test-scroll-spy-carried-target.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#skip{position:absolute;left:-9999px}
#head{position:relative;height:110px;background:#fff;z-index:5}#head.fixed{position:fixed;top:0;left:0;right:0;height:74px}
#head.fixed #strip{display:none}#head.fixed+main{margin-top:110px}
#strip{height:36px}#search{position:absolute;left:0;right:0;top:100%;height:64px;background:#eee}
#nav{position:fixed;top:0;left:0;width:360px;height:100%;visibility:hidden}
main{padding-top:64px}main div{height:900px;border-top:1px solid #999}footer{height:400px}</style></head><body>
<div id="skip"><a href="#search">Search</a><a href="#nav">Menu</a><a href="#content">Content</a><a href="#foot">Footer</a></div>
<div id="head"><div id="strip">Ordered today, delivered tomorrow</div><b>Shop</b><form id="search"><input></form><nav id="nav"><a href="/a">A</a></nav></div>
<main id="content"><div>One</div><div>Two</div><div>Three</div></main><footer id="foot">Foot</footer>
<script>var h=document.getElementById('head');addEventListener('scroll',function(){h.classList.toggle('fixed',scrollY>56)},{passive:true});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 390, height: 664 } });
    await page.setContent(SITE); await sleep(300);
    await scrollSpy(page);
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close();
    const copy = await browser.newPage({ viewport: { width: 390, height: 664 } });
    await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(300);
    const seen = [];
    for (const y of [0, 300, 900, 0]) { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(250); seen.push(await copy.evaluate(() => document.getElementById('head').classList.contains('fixed'))); }
    const tied = await copy.evaluate(() => [...document.querySelectorAll('[data-pv-spyt]')].map((e) => e.id));
    await copy.close(); return { seen, tied };
  };
  const a = await run();
  assert.deepEqual(a.seen, [false, true, true, false], 'the header is as saved at the top, fixed once scrolled, as saved again at the top');
  assert.ok(!a.tied.includes('nav') && !a.tied.includes('search'), 'no switch is tied to a part the header carries: ' + a.tied);
  const b = await run('spyTargetsInFlow');
  assert.ok(b.tied.includes('nav') || b.seen[0] === true, 'without the rule the drawer is taken for a section');
  console.log('scroll spy carried target: ok');
} finally { await browser.close(); }
