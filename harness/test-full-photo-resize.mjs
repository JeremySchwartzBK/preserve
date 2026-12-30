// A photo taller than the window makes the browser tell the page its window changed. A theme that sets its rows up
// again on that message restarts their entrance, and the photo caught them unseen: Opro Mouthguards' live
// "Explore collections" section came out empty in both photos of the live page (Shopify held-back stores,
// 2026-12-22). An animation with an end that starts on that message is shown at its end in the photo.
// Usage: node test-full-photo-resize.mjs
import assert from 'node:assert/strict';
import sharp from 'sharp';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, fullPageShot } = await import('./lib.mjs');

const PAGE = `<!doctype html><style>body{margin:0;background:#fff}@keyframes in{from{opacity:0}to{opacity:1}}
#card{width:400px;height:300px;margin:40px;background:#c00}#card.in{animation:in .8s both}#spin{width:50px;height:50px;background:#00c;animation:in 1s infinite alternate}
</style><div id="card" class="in"></div><div id="spin"></div><div style="height:2400px"></div>
<script>addEventListener('resize',function(){var c=document.getElementById('card');c.classList.remove('in');void c.offsetWidth;c.classList.add('in')})</script>`;
const browser = await launch();
try {
  const red = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'photoResize'; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(PAGE); await page.waitForTimeout(1200);
    const { data } = await sharp(await fullPageShot(page)).extract({ left: 200, top: 150, width: 20, height: 20 }).raw().toBuffer({ resolveWithObject: true });
    const left = await page.evaluate(() => typeof window.__pvPhotoOff); await page.close();
    return { r: data[0], g: data[1], left };
  };
  const a = await red(false);
  assert.ok(a.r > 180 && a.g < 40, 'the card is photographed as it stands once in: ' + JSON.stringify(a));
  assert.equal(a.left, 'undefined', 'nothing of ours is left on the page');
  const b = await red(true);
  assert.ok(b.g > 150, 'without it the photo catches the card as it starts again: ' + JSON.stringify(b));
  // A theme that takes the browser's one-pixel moment for a phone and hides what had come in (Dorina, 2026-12-29).
  const NARROW = `<!doctype html><style>body{margin:0;background:#fff}#card{width:400px;height:300px;margin:40px;background:#c00}#card.wait{opacity:0}</style><div id="card"></div><div style="height:2400px"></div>
<script>matchMedia('(max-width:700px)').addEventListener('change',function(){document.getElementById('card').className='wait'})</script>`;
  const kept = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } }); await page.setContent(NARROW); await page.waitForTimeout(400);
    await fullPageShot(page, { still: true }); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.runs=1'; document.head.append(s); return [document.getElementById('card').className, window.runs]; }); await page.close(); return r;
  };
  assert.deepEqual(await kept(), ['', 1], 'the page is left as it stood, and its scripts run again');
  assert.deepEqual(await kept('photoScriptsOff'), ['wait', 1], 'the rule off: the theme hides its part');
  // What a page keeps for visitors without scripts is not drawn while its scripts are paused (Premiata, 2026-12-29).
  { delete process.env.PRESERVE_OFF; const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent('<!doctype html><style>body{margin:0}@media(max-width:700px){#w{display:none}}</style><div id="w"><noscript><img src="a.png" width="900" height="1200"></noscript></div><div id="card" style="width:400px;height:300px;background:#c00"></div><div style="height:2400px"></div>'); await page.waitForTimeout(300);
    const { data } = await sharp(await fullPageShot(page, { still: true })).extract({ left: 200, top: 2, width: 4, height: 4 }).raw().toBuffer({ resolveWithObject: true });
    assert.ok(data[0] > 180 && data[1] < 40, 'the page is photographed without its no-script text: ' + data[0] + ',' + data[1]);
    assert.equal(await page.evaluate(() => document.querySelectorAll('style').length), 1, 'nothing of ours is left on the page'); await page.close(); }
  console.log('full photo resize: ok');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
