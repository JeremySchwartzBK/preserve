// A header that is see-through over the hero until the pointer is on it (the theme takes a class off on mouseenter
// and puts it back on mouseleave). The capture parked its pointer in the window's corner, which is over the header,
// so the page was saved with the header in its pointed-at colours: cream across the top of the copy where the live
// page shows the hero through it (Lobie, Shopify held-back stores, 2026-12-22). The pointer is now parked past the
// window's edge, on nothing. Not on Squarespace until a site check there.
// Usage: node test-pointer-off-page.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');
const SITE = `<!doctype html><body style="margin:0"><style>#head{position:absolute;top:0;left:0;right:0;height:80px;background:#fefcf7}#head.clear{background:transparent}#hero{height:600px;background:#222}</style>
<div id="head" class="clear"><a href="/">Shop</a></div><div id="hero"></div><p>Words under the hero</p>
<script>var h=document.getElementById('head');h.addEventListener('mouseenter',function(){h.classList.remove('clear')});h.addEventListener('mouseleave',function(){h.classList.add('clear')});</script></body>`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await live.goto('https://site.test/'); await sleep(200);
    await live.mouse.move(720, 400); await sleep(100);
    await widthSizes(live, 'desktop'); await sleep(200);
    const r = await live.evaluate(() => [document.getElementById('head').className, document.querySelectorAll(':hover').length, document.getElementById('head').getAttribute('data-pv-ws')]);
    await live.close(); return r;
  };
  const [cls, hovered, tabled] = await run();
  assert.equal(cls, 'clear', 'the header is left as a visitor first sees it');
  assert.equal(hovered, 0, 'nothing counts as pointed at');
  assert.ok(!/clear/.test(tabled || ''), `its class is not written down as following the window (${tabled})`);
  const [was] = await run('pointerOffPage');
  assert.equal(was, '', 'without the rule the pointer rests on the header');
  console.log('pointer off page: ok');
} finally { await browser.close(); }
