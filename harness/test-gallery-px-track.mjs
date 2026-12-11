// A slider that lays its slides out in pixels (Slick: a width on every slide and on the track, the track shifted by
// whole slides, copies of the end slides at both ends) keeps its slides the width of its box when the copy is opened
// in a narrower window: Detour Coffee's hero kept 1,400 px slides at 1,024 wide, the words cut off (Shopify round 3).
// Usage: node test-gallery-px-track.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const SITE = `<script id="site">
var list = document.querySelector('.s-list'), tr = document.querySelector('.s-track'), sl = [].slice.call(tr.children), i = 0;
function lay() { var w = list.clientWidth; sl.forEach(function (e) { e.style.width = w + 'px'; }); tr.style.width = w * sl.length + 'px'; tr.style.transform = 'translate3d(' + (-(i + 1) * w) + 'px, 0px, 0px)';
  sl.forEach(function (e, j) { e.setAttribute('aria-hidden', j === i + 1 ? 'false' : 'true'); }); }
lay(); addEventListener('resize', lay); setInterval(function () { i = (i + 1) % 3; lay(); }, 1500);
</script>`;
const slide = (j, c) => `<div class="s-slide${c ? ' s-cloned' : ''}" style="flex:none;height:300px;background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`;
const html = `<!doctype html><body style="margin:0"><div class="shopify-section" id="shopify-section-hero"><div style="padding:0 20px"><div class="s-slider">
<div class="s-list" style="overflow:hidden"><div class="s-track" style="display:flex">${slide(2, 1)}${slide(0)}${slide(1)}${slide(2)}${slide(0, 1)}</div></div></div></div></div>${SITE}</body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1440, height: 800 } });

await page.setContent(html); await page.evaluate(() => { window.__pvSwiperNote = () => {}; }); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 4000, maxSteps: 8, maxMs: 30000 });
const cfg0 = await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g && JSON.parse(g.getAttribute('data-pv-gal')); });
assert.ok(cfg0 && cfg0.steps.length === 3, 'three slides recorded from its timer: ' + JSON.stringify(out));
assert.equal(cfg0.sw, 1400, 'the width of the box the track slides in is noted');
const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
const at = async (w) => { const c = await b.newPage({ viewport: { width: w, height: 800 } }); await c.addInitScript(() => { window.__pvStill = true; }); await c.setContent(copy); await c.waitForTimeout(300);
  const r = await c.evaluate(() => { const l = document.querySelector('.s-list').getBoundingClientRect(); return [...document.querySelectorAll('.s-slide')].map((e) => { const q = e.getBoundingClientRect(); return [Math.round(q.left - l.left), Math.round(q.width)]; }); });
  await c.close(); return r; };
const wide = await at(1440), narrow = await at(1024);
assert.ok(wide.every((q) => q[1] === 1400) && wide.some((q) => q[0] === 0), 'at the capture width nothing changes: ' + JSON.stringify(wide));
assert.ok(narrow.every((q) => q[1] === 984), 'in a narrower window every slide, the copies too, is as wide as the box: ' + JSON.stringify(narrow));
assert.ok(narrow.some((q) => q[0] === 0), 'and one slide fills it: ' + JSON.stringify(narrow));
await b.close();
console.log('ok test-gallery-px-track');
