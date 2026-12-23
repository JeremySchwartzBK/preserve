// Where a slideshow that plays by itself stands is its own doing, not the window's: Little Big Bikes' row of review
// cards moves on every five seconds, each width the width pass visited found it somewhere else, that was written
// down as "at 1024 the strip sits 2790 px along", and the copy opened there on other cards than the live page
// (Shopify working set, 2026-12-23). The moving parts of a self-playing slideshow of ours are left out of the width
// tables. Made-up page: a strip that stands elsewhere at every width but the first.
// Usage: node test-width-auto-gallery.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');

const SITE = (auto) => `<!doctype html><body style="margin:0"><style>#row{overflow:hidden;width:100%}#strip{display:flex;width:4000px}.card{flex:0 0 200px;height:200px;background:#ccd;margin:4px}</style>
<div id="row" data-pv-gal='{"id":1,"auto":${auto},"steps":[]}'><div id="strip" data-pv-gi="0" style="transform: translateX(0px);">${'<div class="card">Card</div>'.repeat(12)}</div></div><p>Words under the row</p>
<script>var w0=innerWidth;addEventListener('resize',function(){document.getElementById('strip').style.transform='translateX('+(innerWidth===w0?0:-800)+'px)'});</script></body>`;
const browser = await launch();
try {
  const run = async (auto, off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE(auto) }));
    await live.goto('https://site.test/'); await sleep(200);
    await widthSizes(live, 'desktop');
    const t = await live.evaluate(() => document.getElementById('strip').getAttribute('data-pv-ws'));
    await live.close(); return t;
  };
  assert.ok(!/transform/.test(await run(5000) || ''), 'a self-playing slideshow\'s strip is not tabled by width');
  assert.ok(/transform/.test(await run(5000, 'autoGalleryOwn') || ''), 'without the rule its place is written down as following the window (the old behaviour)');
  assert.ok(/transform/.test(await run(0) || ''), 'a slideshow that only moves when pressed keeps its width table');
  delete process.env.PRESERVE_OFF;
  console.log('width auto gallery: ok');
} finally { await browser.close(); }
