// A part the site draws differently at another window width is saved once per width (data-pv-wband), so a gallery
// in it stands in the copy twice with one number, each twin with its own arrows and dots. Every twin bound every
// control, the first twin (hidden at this width) took the press and stopped it, and the arrows of the twin that shows
// did nothing: an Instagram feed add-on's row on antonisdakonderhoud.nl (Webflow working set, 2026-12-23). Each twin
// now takes the controls inside itself, and leaves a press alone while it is hidden. window.__pvNoBandCtl, set before
// the player, restores the old behaviour.
// Usage: node test-gallery-band-twins.mjs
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

// The twin for narrow windows comes first and is hidden at this width, as capture saves it.
await page.evaluate(() => { const w = document.querySelector('.w-slider'), t = w.cloneNode(true); t.setAttribute('data-pv-wband', '0,600'); t.style.display = 'none'; t.id = 'narrow'; w.setAttribute('data-pv-wband', '600,'); w.id = 'wide'; w.before(t); });
const made = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '');
const open = async (off) => { const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
  await c.setContent(made.replace('</body>', (off ? '<script>window.__pvNoBandCtl=1</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(400); return c; };
const state = (c) => c.evaluate(() => { const m = document.querySelector('#wide .w-slider-mask').getBoundingClientRect().left; return [...document.querySelectorAll('#wide .w-slide')].findIndex((e) => Math.abs(e.getBoundingClientRect().left - m) <= 2); });

const off = await open(true);
await off.click('#wide [data-pv-gal-next]'); await off.waitForTimeout(1200);
assert.equal(await state(off), 0, 'switched off: the hidden twin takes the press and the row that shows stays (the test sees the difference)');
await off.close();

const c = await open(false);
assert.equal(await state(c), 0);
await c.click('#wide [data-pv-gal-next]'); await c.waitForTimeout(1200);
assert.equal(await state(c), 1, 'the arrow of the twin that shows moves its row');
await c.click('#wide .w-slider-dot >> nth=3'); await c.waitForTimeout(1200);
assert.equal(await state(c), 3, 'and so do its dots');
await c.click('#wide [data-pv-gal-prev]'); await c.waitForTimeout(1200);
assert.equal(await state(c), 2);
// The other twin, shown in its turn, works with its own controls from where it stood.
await c.evaluate(() => { document.getElementById('wide').style.display = 'none'; document.getElementById('narrow').style.display = ''; window.dispatchEvent(new Event('resize')); }); await c.waitForTimeout(600);
const at = () => c.evaluate(() => { const m = document.querySelector('#narrow .w-slider-mask').getBoundingClientRect().left; return [...document.querySelectorAll('#narrow .w-slide')].findIndex((e) => Math.abs(e.getBoundingClientRect().left - m) <= 2); });
assert.equal(await at(), 0, 'the hidden twin did not move meanwhile');
await c.click('#narrow [data-pv-gal-next]'); await c.waitForTimeout(1200);
assert.equal(await at(), 1, 'the other twin answers its own arrow once it shows');
await b.close();
console.log('ok: width twins of a gallery each answer their own controls');
process.exit(0);
