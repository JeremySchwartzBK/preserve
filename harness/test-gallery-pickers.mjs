// A row of slide pickers beside a slideshow (dots, one button per slide) jumps to its slide in the copy, and the one for
// the slide on screen is marked as it was live. Marine Federal's hero dots, built by the site's own code over
// Squarespace's hidden thumbnails, did nothing in the copy, whose own player only knew the arrows and the timer
// (Jeremy, 2026-12-04). The capture presses each picker once and notes the slide it brings up (cfg.pick); the copy's
// player wires them up from that. The site's own script is not in the copy, as in a real one.
// Usage: node test-gallery-pickers.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const N = 3;
const SITE = `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { e.className = 'slide' + (j === i ? ' sqs-active-slide' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
document.querySelector('[data-next]').onclick = function () { show(i + 1); };
document.querySelector('[data-previous]').onclick = function () { show(i - 1); };
dots.forEach(function (d, k) { d.onclick = function () { show(k); }; });
setInterval(function () { dots.forEach(function (d, k) { d.classList.toggle('active-slide', k === i); }); }, 50);
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1};background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`).join('')}
<button data-previous style="position:absolute;left:0;bottom:0">Prev</button><button data-next style="position:absolute;right:0;bottom:0">Next</button>
</div>
<div class="customSlideButtons">${Array.from({ length: N }, (_, j) => `<button class="slideDot${j ? '' : ' active-slide'}" data-slideindex="${j}" aria-label="Slide ${j + 1}" style="width:20px;height:20px">·</button>`).join('')}</div>
</div><style>.slideDot.active-slide{background:gold}</style>${SITE}</body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
const g = out.find((r) => r.pick);
assert.ok(g, 'pickers recorded: ' + JSON.stringify(out));
assert.deepEqual(g.pick, [0, 1, 2], 'each picker brings up its own slide');
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-gal-pick]').length), N);
// Saved on the first slide, with the site's code there too.
assert.equal(await page.evaluate(() => document.querySelector('.slide').classList.contains('sqs-active-slide')), true);

// The copy: the page as recorded, without the site's script, with our player.
const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
await c.setContent(copy); await c.waitForTimeout(300);
const state = () => c.evaluate(() => ({ on: [...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide')),
  dots: [...document.querySelectorAll('.slideDot')].map((d) => d.classList.contains('active-slide')) }));
assert.deepEqual(await state(), { on: 0, dots: [true, false, false] });
await c.click('.slideDot >> nth=2'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 2, dots: [false, false, true] }, 'third dot goes to the third slide and is marked');
await c.click('.slideDot >> nth=1'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 1, dots: [false, true, false] }, 'going back works too');
await c.click('[data-pv-gal-next]'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 2, dots: [false, false, true] }, 'the arrows move the mark along');
// The slideshow's own frame says "start" and "end" (Blaze Slider; DLG's phone dots, Shopify 2026-12-29): it changes with
// the slides and holds the dots, and they are pickers all the same.
const dotsRow = html.slice(html.indexOf('<div class="customSlideButtons">'), html.indexOf('</div>', html.indexOf('<div class="customSlideButtons">')) + 6);
const framed = html.replace(dotsRow, '').replace('height:400px">', 'height:400px"><div class="frame start" style="position:absolute;inset:0">').replace('>Next</button>', `>Next</button><div style="position:absolute;bottom:40px">${dotsRow}</div></div>`)
  .replace("function show(k) {", "function show(k) { var f = document.querySelector('.frame'), q = (k + 3) % 3; f.classList.toggle('start', q === 0); f.classList.toggle('end', q === 2);");
process.env.PRESERVE_PLATFORM = 'shopify';
for (const off of ['', 'pickersInFrame,plainPickers']) {
  if (off) process.env.PRESERVE_OFF = off;
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(framed); await p.waitForTimeout(300);
  const r = await recordGalleries(p, { watchMs: 1500, maxSteps: 8, maxMs: 20000 }); delete process.env.PRESERVE_OFF; await p.close();
  assert.deepEqual(r.find((x) => x.pick)?.pick, off ? undefined : [0, 1, 2], off + JSON.stringify(r));
}
await b.close();
console.log('gallery pickers: ok');
process.exit(0);
