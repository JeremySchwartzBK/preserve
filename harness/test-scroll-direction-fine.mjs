// A header that turns with the scroll's direction only once it has heard of the scroll twice the same way: Glacier's
// top bar slides away going down and comes back going up, but one step of 100 px up never brings it back, two of
// 50 px do. The recorder's single step up saw nothing, so nothing was recorded and the copy's bar stayed over every
// screen (Shopify working set, 2026-12-25). When nothing answers the step up, it is made again in four parts.
// Usage: node test-scroll-direction-fine.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const html = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#hold{position:sticky;top:0;height:80px;z-index:3}#bar{height:80px;background:#225;color:#fff;transition:transform .3s ease}#bar.away{transform:translateY(-100%)}
#bar span{display:inline-block;width:100px;height:30px}</style>
<div id="hold"><div id="bar"><span>Site name</span></div></div><div class="tall"></div>
<script>var y0=0,ups=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;if(y<=50){bar.classList.remove('away');return}if(down){ups=0;if(y>50)bar.classList.add('away')}else if(++ups>=2)bar.classList.remove('away')});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirFineSteps,dirLongerUp';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => e.id));
    if (off) { assert.equal(r.kept, 0, 'rule off: one step up is not heard, nothing is recorded, as before'); continue; }
    assert.deepEqual(got, ['bar'], 'the bar that wants two scroll events is recorded: ' + JSON.stringify([r, got]));
  }
  console.log('scroll direction, finer step up: ok');
} finally { await browser.close(); }
process.exit(0);
