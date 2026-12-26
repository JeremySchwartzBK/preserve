// A bar that slides away going down and comes back going up, on a site where a page that lands on the top in one
// jump keeps it away: only scrolling up brings it back. Contourkin's phone bar is so. The recorder jumps to the top
// to read the look there, found the bar still away, held that against the look after a step up, recorded nothing,
// and the copy opened with no bar at all (Shopify round 5, 2026-12-25). The top is now come to again as a visitor
// comes to it, and the capture is told to arrive that way before it saves (walkTop).
// Usage: node test-scroll-direction-walk-top.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const html = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#bar{position:sticky;top:0;height:80px;z-index:3;background:#225;color:#fff;transition:transform .3s ease}#bar.away{transform:translateY(-100%)}
#bar span{display:inline-block;width:100px;height:30px}</style>
<div id="bar"><span>Site name</span></div><div class="tall"></div>
<script>var y0=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var d=y-y0;y0=y;if(d>0&&y>80)bar.classList.add('away');else if(d<0&&d>=-200)bar.classList.remove('away')});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirWalkTop'; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [[...document.querySelectorAll('[data-pv-dir]')].map((e) => e.id), bar.classList.contains('away'), scrollY]);
    await page.close();
    if (off) { assert.equal(r.kept, 0, 'rule off: the bar is away at the top after the jump and nothing is recorded, as before: ' + JSON.stringify([r, got])); continue; }
    assert.deepEqual(got[0], ['bar'], 'the bar is recorded: ' + JSON.stringify([r, got]));
    assert.equal(r.walkTop, true, 'and the capture is told to come to the top as a visitor does');
    assert.deepEqual(got.slice(1), [false, 0], 'the page is left at the top with its bar in place');
  }
  delete process.env.PRESERVE_OFF;
  console.log('scroll direction, walk to the top: ok');
} finally { await browser.close(); }
process.exit(0);
