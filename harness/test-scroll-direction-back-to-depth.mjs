// A top bar of the stock Shopify kind (it slides away going down and comes back on any step up) beside another pinned
// part that never changes. The other part makes the recorder try the longer way up, which ends a step short of where
// it began; the passes after it then stepped "up" from there without moving, read the bar as unchanged both ways and
// dropped what the first pass had read rightly. Tote Label's phone bar stayed showing all the way down its copy
// (Shopify round 5, 2026-12-25). As there, the bar also loses a colour the first time it comes back, which is what
// sends the recorder into its second reading. The page is now taken back to its depth after the longer way.
// Usage: node test-scroll-direction-back-to-depth.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const html = `<!doctype html><style>body{margin:0}.tall{height:6000px;background:linear-gradient(#fff,#ccd)}
#sec{z-index:3}#sec.c3{background-color:#f9f9f9}#sec.sticky{position:sticky;top:0}#sec.hidden{transform:translateY(-100%)}#sec.animate{transition:transform .15s ease-out}
#sec header{height:66px;transform:translateZ(0)}#sec span{display:inline-block;width:100px;height:30px}
#veil{position:fixed;inset:0;pointer-events:none;z-index:9}#veil2{position:fixed;inset:0;pointer-events:none;z-index:8}</style>
<div id="veil"></div><div id="veil2"></div><div id="sec" class="c3"><header><span>Site name</span></header></div><div class="tall"></div>
<script>var y0=0,sec=document.getElementById('sec');addEventListener('scroll',function(){var y=scrollY;
if(y>y0&&y>66){sec.classList.add('sticky');requestAnimationFrame(function(){sec.classList.add('hidden')})}
else if(y<y0&&y>66){sec.classList.add('sticky');requestAnimationFrame(function(){sec.classList.add('animate');sec.classList.remove('hidden');sec.classList.remove('c3')})}
else if(y<=0){sec.className='c3'}
y0=y});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirBackToDepth'; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => e.id || e.tagName));
    await page.close();
    if (off) { assert.equal(r.kept, 0, 'rule off: the later passes drop the bar, as before: ' + JSON.stringify([r, got])); continue; }
    assert.deepEqual(got, ['sec'], 'the bar is recorded: ' + JSON.stringify([r, got]));
  }
  delete process.env.PRESERVE_OFF;
  console.log('scroll direction, back to depth after the longer way: ok');
} finally { await browser.close(); }
process.exit(0);
