// A sliding row's dots jump to their slide in the copy. The capture marks a row's slide pickers and notes which saved
// place each brings up (cfg.pick), but the player for sliding rows (strips) only listened to the arrows: the dots of
// all three of Salesboat's slideshows did nothing in the copy (Webflow working set, 2026-12-23). Now each picker goes
// to its place, the short way round where the row goes round. window.__pvNoStripPick, set before the player, restores
// the old behaviour.
// Usage: node test-strip-pickers.mjs
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const N = 4, W = 700;
const SITE = `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.w-slide')), dots = [].slice.call(document.querySelectorAll('.w-slider-dot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e) { e.style.transition = 'transform 300ms'; e.style.transform = 'translateX(' + (-i * ${W}) + 'px)'; });
  dots.forEach(function (d, j) { d.classList.toggle('w-active', j === i); d.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); }
document.querySelector('.w-slider-arrow-right').onclick = function () { show(i + 1); };
document.querySelector('.w-slider-arrow-left').onclick = function () { show(i - 1); };
dots.forEach(function (d, k) { d.onclick = function () { show(k); }; });
</script>`;
const html = `<!doctype html><body style="margin:0"><section style="padding:40px 0"><div class="w-slider" style="position:relative;width:${W}px;height:420px;margin:0 auto">
<div class="w-slider-mask" style="position:relative;overflow:hidden;white-space:nowrap;height:100%">
${Array.from({ length: N }, (_, j) => `<div class="w-slide" style="transform:translateX(0px);display:inline-block;vertical-align:top;white-space:normal;width:${W}px;height:100%;background:hsl(${j * 80},50%,80%)"><div style="margin:20px;width:240px;height:300px;background:hsl(${j * 80},60%,45%)"></div>Slide ${j + 1}</div>`).join('')}
</div>
<div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide" style="position:absolute;left:0;top:190px;width:40px;height:40px;background:#000"></div>
<div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide" style="position:absolute;right:0;top:190px;width:40px;height:40px;background:#000"></div>
<div class="w-slider-nav" style="position:absolute;left:300px;bottom:6px">${Array.from({ length: N }, (_, j) => `<div role="button" tabindex="0" class="w-slider-dot${j ? '' : ' w-active'}" aria-pressed="${j ? 'false' : 'true'}" aria-label="Show slide ${j + 1} of ${N}" style="display:inline-block;width:20px;height:20px;margin:0 3px;background:#999"></div>`).join('')}</div>
</div></section><style>.w-slider-dot.w-active{background:gold}</style>${SITE}</body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 30000 });
const g = out.find((r) => r.pick);
assert.ok(g && g.strip, 'a sliding row with pickers recorded: ' + JSON.stringify(out).slice(0, 600));
assert.deepEqual(g.pick, [0, 1, 2, 3], 'each picker brings up its own slide');

const made = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '');
const open = async (off) => { const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
  await c.setContent(made.replace('</body>', (off ? '<script>window.__pvNoStripPick=1</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(400); return c; };
const state = (c) => c.evaluate(() => ({ on: (() => { const m = document.querySelector('.w-slider-mask').getBoundingClientRect().left; return [...document.querySelectorAll('.w-slide')].findIndex((e) => Math.abs(e.getBoundingClientRect().left - m) <= 2); })(), dots: [...document.querySelectorAll('.w-slider-dot')].map((d) => +d.classList.contains('w-active')).join('') }));

const off = await open(true);
const o0 = await state(off);
await off.click('.w-slider-dot >> nth=2'); await off.waitForTimeout(1200);
assert.deepEqual(await state(off), o0, 'switched off: a dot does nothing, as before');
await off.close();

const c = await open(false);
const s0 = await state(c);
assert.deepEqual(s0, { on: 0, dots: '1000' });
await c.click('.w-slider-dot >> nth=2'); await c.waitForTimeout(1200);
let s = await state(c);
assert.equal(s.dots, '0010', 'the third dot is lit: ' + JSON.stringify(s));
assert.equal(s.on, 2, 'and the row stands on the third slide: ' + JSON.stringify(s));
await c.click('.w-slider-dot >> nth=1'); await c.waitForTimeout(1200);
s = await state(c);
assert.equal(s.dots, '0100', 'going back works too');
assert.equal(s.on, 1, 'back on the second slide: ' + JSON.stringify(s));
await c.click('[data-pv-gal-next]'); await c.waitForTimeout(1200);
assert.deepEqual(await state(c), { on: 2, dots: '0010' }, 'the arrows still move the row and the mark');
await c.click('.w-slider-dot >> nth=2'); await c.waitForTimeout(800);
assert.deepEqual(await state(c), { on: 2, dots: '0010' }, 'the dot of the slide on screen changes nothing');
await c.click('.w-slider-dot >> nth=0'); await c.waitForTimeout(1200);
assert.deepEqual(await state(c), { on: 0, dots: '1000' }, 'and the first dot brings the first slide back');
await b.close();
console.log('ok: a sliding row\'s dots jump to their slide');
process.exit(0);
