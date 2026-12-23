// The header that turns with the scroll's direction is not always the part the window holds: some themes hold an outer
// box at the window's top and slide the header inside it away and back (SoccerMaxx, Shopify working set 2026-12-22:
// a sticky section, the <header> in it moved up by its own height; the copy's header never left). The recorder
// watches the part a held box carries too.
// Usage: node test-scroll-direction-inner.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const html = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#hold{position:sticky;top:0;height:80px;z-index:3}#wrap{height:80px}#bar{height:80px;background:#225;color:#fff;transition:transform .3s ease}#bar.away{transform:translateY(-100%)}
#bar span{display:inline-block;width:100px;height:30px}</style>
<div id="hold"><div id="wrap"><div id="bar"><span>Site name</span></div></div></div><div class="tall"></div>
<script>var y0=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;bar.classList.toggle('away',down&&y>50)});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirInner';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => e.id));
    if (off) { assert.equal(r.kept, 0, 'rule off: only the held box is watched'); continue; }
    assert.equal(r.held, 1, 'one part is held: ' + JSON.stringify(r));
    assert.deepEqual(got, ['bar'], 'the header inside the held box is the part that turns: ' + JSON.stringify(got));
  }
  console.log('scroll direction, inner part: ok');
} finally { await browser.close(); }
process.exit(0);
