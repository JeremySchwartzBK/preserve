// A header the window only takes hold of once the page has left the top: it lies in the page's flow at the top, a
// class the first scroll adds makes it sticky, and from then on it slides away going down and comes back going up.
// The recorder looked for held parts at the top alone, so it was never watched and the copy's header stayed over the
// page all the way down (Lobie, a copy the check passed; Shopify working set 2026-12-23). The first step up also
// gives it a background it keeps from then on, so the look after going down again is not the first one.
// Usage: node test-scroll-direction-held-later.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const html = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#sec{position:relative;height:80px;z-index:3;transition:transform .3s ease}#sec.stuck{position:sticky;top:0}#sec.away{transform:translateY(-100%)}#sec.seen{background:#fec}
#sec span{display:inline-block;width:100px;height:30px}</style>
<div id="sec"><header><span>Site name</span></header></div><div class="tall"></div>
<script>var y0=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;sec.classList.toggle('stuck',y>80);sec.classList.toggle('away',down&&y>80);if(!down&&y>80)sec.classList.add('seen');if(y<=80)sec.classList.remove('seen')});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirHeldLater';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-dir'))]));
    if (off) { assert.equal(r.kept, 0, 'rule off: nothing is held at the top, nothing is watched'); continue; }
    assert.equal(got.length, 1, 'the header section is the part that turns: ' + JSON.stringify(r));
    assert.equal(got[0][0], 'sec');
    const d = got[0][1];
    assert.ok(d.dn.k.every((k) => Object.keys(k).every((p) => p === 'offset' || p === 'transform')), 'only the slide is played, not the background it keeps: ' + JSON.stringify(d.dn.k[0]));
    assert.ok(/-80\)/.test(d.dn.k[d.dn.k.length - 1].transform) && /none|, 0\)$/.test(d.up.k[d.up.k.length - 1].transform), 'away going down, back going up');
    assert.equal(await page.evaluate(() => scrollY), 0, 'the page is left at the top');
  }
  console.log('scroll direction, held later: ok');
} finally { await browser.close(); }
process.exit(0);
