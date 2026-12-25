// A header section that takes "stuck" once the page has left the top, whichever way it is going, takes "tucked" as
// well while the page moves up, and lets go of both only when it is scrolled up into the page's first few dozen
// pixels (at 0 itself, reached in one jump, it does nothing): how Dawn-family themes keep their menu bar. Read by
// jumps, the top said "stuck" like every other place and the way up read differently everywhere, so nothing was
// recorded and the copy's bar went away with the page where the live one stays (Escale Designs, Shopify working
// set, 2026-12-23). The recorder now comes to the top the way a visitor does and leaves the direction's own names
// out of the comparison. Usage: node test-scroll-spy-direction-names.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#head{position:relative;height:70px;background:#fff;z-index:5}#head.stuck{position:sticky;top:0}
main div{height:900px;border-top:1px solid #999}footer{height:400px}</style></head><body>
<div id="head"><b>Shop</b> <a href="/all">All</a></div>
<main><div>One</div><div>Two</div><div>Three</div><div>Four</div></main><footer>Foot</footer>
<script>var h=document.getElementById('head'),cur=0;addEventListener('scroll',function(){var y=scrollY;if(!y)return;
if(y>cur&&y>70){h.classList.add('stuck','ease');h.classList.remove('tucked')}
else if(y<cur&&y>70){h.classList.add('stuck','ease','tucked')}
else if(y<=45){h.classList.remove('stuck','ease','tucked')}cur=y},{passive:true});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(SITE); await sleep(300);
    // As capture leaves the page before this step: scrolled through, then back at the top in one jump.
    await page.evaluate(() => scrollTo(0, 3000)); await sleep(200); await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
    await scrollSpy(page);
    const rec = await page.evaluate(() => document.getElementById('head').getAttribute('data-pv-spy'));
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); const h = document.getElementById('head'); h.classList.remove('stuck', 'ease', 'tucked'); return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close();
    const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(300);
    const seen = [];
    for (const y of [0, 600, 2000, 900, 0]) { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(250); seen.push(await copy.evaluate(() => [document.getElementById('head').classList.contains('stuck'), Math.round(document.getElementById('head').getBoundingClientRect().top)])); }
    await copy.close(); return { rec, seen };
  };
  const a = await run();
  assert.ok(a.rec, 'the header section has a record');
  const r = JSON.parse(a.rec);
  assert.ok(r.v.includes('stuck') && !r.v.includes('tucked'), 'the record switches "stuck" and leaves the direction\'s own name alone: ' + a.rec);
  assert.deepEqual(a.seen, [[false, 0], [true, 0], [true, 0], [true, 0], [false, 0]], 'the copy\'s bar stays at the top of the window down the page and lets go at the top: ' + JSON.stringify(a.seen));
  const b = await run('spyTopFromBelow');
  assert.equal(b.rec, null, 'read by jumps alone the top says "stuck" too and nothing is recorded (the old behaviour)');
  const c = await run('spyDirNames');
  assert.equal(c.rec, null, 'with the direction\'s name left in, the way up reads differently and the part is set aside (the old behaviour)');
  delete process.env.PRESERVE_OFF;
  console.log('scroll spy direction names: ok');
} finally { await browser.close(); }
