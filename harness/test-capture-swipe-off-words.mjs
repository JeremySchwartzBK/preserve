// A slideshow that moves on under a quick sideways move of the mouse, by a rule like Webflow's own slider's: the move
// must be more than 40px at once, nothing may be selected, and the press is forgotten once the pointer leaves the part
// it began on. Tax Star's testimonials (2026-12-22) moved on under the mouse on the live page, but the recorder's two
// test swipes began on the quote's words, crossed from part to part before their first move was seen, and read "no
// swipe": the copy's slideshow did nothing under the mouse and was held (gallery-drag-broken). The test swipe now
// starts with nothing selected, off any words, and where its first quick move stays on one part.
// Usage: node test-capture-swipe-off-words.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');

const W = 900, N = 3;
const html = `<!doctype html><body style="margin:0"><section style="padding:40px 0">
<div class="w-slider" id="g" style="position:relative;width:${W}px;height:420px;margin:0 auto">
<div class="w-slider-mask" style="position:relative;height:100%;overflow:hidden;white-space:nowrap">
${Array.from({ length: N }, (_, j) => `<div class="w-slide" style="transform:translateX(0px);display:inline-block;vertical-align:top;white-space:normal;width:${W}px;height:100%;background:hsl(${j * 80},50%,80%)"><div class="grid" style="display:flex;gap:20px;padding:20px;height:380px">
<div class="box" style="flex:0 0 240px;background:hsl(${j * 80},60%,45%)"></div>
<p class="quote" style="flex:1;margin:0;font:20px/1.5 serif">${`Words of the review number ${j + 1} go on and on across the slide. `.repeat(12).split(' ').map((w) => `<span>${w}</span>`).join(' ')}</p></div></div>`).join('')}
</div>
<div class="w-slider-arrow-left" role="button" aria-label="previous slide" style="position:absolute;left:0;top:190px;width:40px;height:40px;background:#000"></div>
<div class="w-slider-arrow-right" role="button" aria-label="next slide" style="position:absolute;right:0;top:190px;width:40px;height:40px;background:#000"></div>
</div></section><script>
var i = 0, sl = [].slice.call(document.querySelectorAll('.w-slide'));
function place() { sl.forEach(function (e) { e.style.transition = 'transform .3s'; e.style.transform = 'translateX(' + (-i * ${W}) + 'px)'; }); }
document.querySelector('.w-slider-arrow-right').onclick = function () { i = (i + 1) % ${N}; place(); };
document.querySelector('.w-slider-arrow-left').onclick = function () { i = (i + ${N - 1}) % ${N}; place(); };
var on = false, last = 0;
document.addEventListener('mousedown', function (e) { on = true; last = e.clientX; });
document.addEventListener('mousemove', function (e) { if (!on) return; var d = e.clientX - last; last = e.clientX;
  if (Math.abs(d) > 40 && String(getSelection()) === '' && e.target.closest('#g')) { i = (i + (d < 0 ? 1 : ${N - 1})) % ${N}; place(); on = false; } });
document.addEventListener('mouseup', function () { on = false; });
document.addEventListener('mouseout', function () { on = false; });
</script></body>`;

const b = await launch();
const run = async () => { const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
  const first = await page.evaluate(() => Math.round(document.querySelector('.w-slide').getBoundingClientRect().left - document.getElementById('g').getBoundingClientRect().left));
  await page.close(); return { g: out.find((r) => r.strip), first, out }; };
const a = await run();
assert.ok(a.g, 'recorded as a strip: ' + JSON.stringify(a.out).slice(0, 400));
assert.equal(a.g.strip.drag, false, 'it does not follow the pointer');
assert.equal(a.g.strip.swipe, true, 'reads as moving on under a swipe: ' + JSON.stringify(a.g.strip));
assert.equal(a.first, 0, 'and is saved on its first slide');
process.env.PRESERVE_OFF = 'swipeOffWords';
const o = await run();
assert.equal(o.g && o.g.strip.swipe, false, 'with the rule off the swipe from the middle is not seen, as before: ' + JSON.stringify(o.g && o.g.strip));
await b.close();
console.log('swipe off words: ok');
process.exit(0);
