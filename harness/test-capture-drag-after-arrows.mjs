// A list carousel stepped through with its arrows must still read as draggable (DGA Health's doctors and reviews,
// 2026-12-04). The recording clicks "next" to the last slide, and the gallery used to be put back on its first slide by
// hand only, so the carousel's own code still thought it was on the last slide: a drag toward the next slide went
// nowhere, the swipe test read "can't be dragged", and the copy's row didn't follow a drag that the live one did. The
// fixture behaves like Squarespace's list carousel: it follows a drag unless there is no slide that way.
// Usage: node test-capture-drag-after-arrows.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { recordGalleries } from './capture.mjs';

const W = 300, N = 6, SHOW = 3;
const html = `<!doctype html><body style="margin:0"><section class="page-section user-items-list-section" data-section-id="s1" style="padding:40px 0">
<div class="user-items-list-carousel" style="position:relative;width:${W * SHOW}px;height:260px;overflow:hidden">
<ul class="user-items-list-carousel__slides" style="position:relative;margin:0;padding:0;height:220px;list-style:none">
${Array.from({ length: N }, (_, j) => `<li class="user-items-list-carousel__slide list-item" style="position:absolute;top:0;left:0;width:${W - 10}px;height:220px;background:hsl(${j * 50},50%,60%);transform:translate3d(${j * W}px,0,0)">Slide ${j + 1}</li>`).join('')}
</ul>
<button class="user-items-list-carousel__arrow-button user-items-list-carousel__arrow-button--left" style="position:absolute;left:0;bottom:0">Prev</button>
<button class="user-items-list-carousel__arrow-button user-items-list-carousel__arrow-button--right" style="position:absolute;right:0;bottom:0">Next</button>
</div></section><script>
var i = 0, max = ${N - SHOW}, sl = [].slice.call(document.querySelectorAll('.list-item'));
function place(off) { sl.forEach(function (e, j) { e.style.transform = 'translate3d(' + ((j - i) * ${W} + (off || 0)) + 'px,0,0)'; }); }
document.querySelector('.user-items-list-carousel__arrow-button--right').onclick = function () { if (i < max) { i++; place(); } };
document.querySelector('.user-items-list-carousel__arrow-button--left').onclick = function () { if (i > 0) { i--; place(); } };
var ul = document.querySelector('ul'), x0 = null;
ul.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
addEventListener('pointermove', function (e) { if (x0 === null) return; var dx = e.clientX - x0; if ((dx < 0 && i >= max) || (dx > 0 && i <= 0)) dx = 0; place(dx); });
addEventListener('pointerup', function (e) { if (x0 === null) return; var dx = e.clientX - x0; x0 = null; if (dx < -100 && i < max) i++; else if (dx > 100 && i > 0) i--; place(); });
</script></body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
const g = out.find((r) => r.strip);
assert.ok(g, 'recorded as a strip: ' + JSON.stringify(out));
assert.equal(g.how, 'arrow');
assert.ok(g.steps > 2, 'stepped through more than one slide');
assert.equal(g.strip.drag, true, 'reads as following a drag after its arrows were pressed: ' + JSON.stringify(g.strip));
// And it is saved on its first slide.
const first = await page.evaluate(() => Math.round(document.querySelector('.list-item').getBoundingClientRect().left));
assert.equal(first, 0, 'back on the first slide');
await b.close();
console.log('drag after arrows: ok');
process.exit(0);
