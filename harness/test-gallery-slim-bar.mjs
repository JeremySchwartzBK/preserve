// A slim bar of messages that slides between them is a slideshow too. Primitive Skate's announcement bar is a
// Flickity carousel 32 px tall with an arrow at each side, moving by itself every six seconds. The slideshow recorder
// passed over anything under 60 px tall, so the bar was saved standing mid-glide, never moved in the copy, and its
// arrows were kept as presses that each set one fixed slide: "previous" did nothing.
// (Shopify round 5, 2026-12-26).
// Usage: node test-gallery-slim-bar.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const SITE = `<script id="site">
var i = 0, sl = document.querySelector('.flickity-slider');
function show(k) { i = (k + 3) % 3; sl.style.transform = 'translateX(' + (-100 * i) + '%)'; }
var t = setInterval(function () { show(i + 1); }, 1200);
document.querySelector('.arrow.right').onclick = function () { show(i + 1); };
document.querySelector('.arrow.left').onclick = function () { show(i - 1); };
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="shopify-section-message" class="shopify-section">
<div class="header-message-container" style="position:relative;width:800px;height:32px">
<div class="messages-container flickity-enabled" style="width:800px;height:32px;overflow:hidden"><div class="flickity-viewport" style="height:32px;position:relative">
<div class="flickity-slider" style="position:absolute;width:100%;height:100%;transition:transform .3s">
${[0, 1, 2].map((j) => `<div class="message" style="position:absolute;left:${j * 100}%;width:100%;height:32px;line-height:32px;text-align:center;background:hsl(${j * 110},60%,${40 + j * 15}%)">Message number ${j + 1}</div>`).join('')}
</div></div></div>
<button class="arrow left" aria-label="Previous" style="position:absolute;left:0;top:0;width:40px;height:32px;z-index:2">&lt;</button>
<button class="arrow right" aria-label="Next" style="position:absolute;right:0;top:0;width:40px;height:32px;z-index:2">&gt;</button>
</div></div><div style="height:900px"></div>${SITE}</body>`;

const b = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 4500, maxSteps: 8, maxMs: 40000 });
    const marked = await page.evaluate(() => !!document.querySelector('.messages-container[data-pv-gal], .header-message-container[data-pv-gal], [data-pv-gal]'));
    const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
    const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await c.setContent(copy); await c.waitForTimeout(400);
    const at = () => c.evaluate(() => [...document.querySelectorAll('.message')].findIndex((m) => { const r = m.getBoundingClientRect(); return r.left > -40 && r.left < 40; }));
    const a0 = await at(); await c.click('.arrow.left'); await c.waitForTimeout(900); const a1 = await at();
    const seen = new Set([a1]); for (let k = 0; k < 8; k++) { await c.waitForTimeout(500); seen.add(await at()); }
    await page.close(); await c.close();
    return { out, marked, a0, a1, seen: [...seen] };
  };
  const on = await run('');
  assert.ok(on.marked, 'the slim bar is recorded as a slideshow: ' + JSON.stringify(on.out));
  assert.notEqual(on.a1, on.a0, 'its "previous" arrow moves the copy\'s bar: ' + JSON.stringify(on));
  assert.ok(on.seen.filter((x) => x >= 0).length > 1, 'and the copy\'s bar goes on by itself: ' + JSON.stringify(on.seen));
  const off = await run('slimGalleries');
  assert.ok(!off.marked, 'with the rule off the bar is passed over as before');
  console.log('slim message bar: ok');
} finally { await b.close(); }
