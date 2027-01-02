// A Squarespace slideshow that plays by itself has moved on by the time the capture records it, and the copy opened on
// whatever slide the recording started from: Marine Federal's hero opened on its second slide, not the first one the
// site opens on (2026-12-04). The fixture's gallery object reports its slide the way Squarespace's does (currentIndex);
// it is left to play to its third slide before recording, and the copy must still open on the first.
// Usage: node test-capture-opening-slide.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { recordGalleries } from './capture.mjs';

const N = 4;
const html = `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1};background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`).join('')}
</div></div><script>
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), timer;
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { e.className = 'slide' + (j === i ? ' sqs-active-slide' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
timer = setInterval(function () { show(i + 1); }, 400);
var g = { get: function (k) { return k === 'currentIndex' ? i : k === 'inMotion' ? false : k === 'container' ? { _node: document.querySelector('.sqs-gallery-container') } : null; },
  nextSlide: function () { show(i + 1); }, _getNumberOfSlides: function () { return ${N}; }, _clearAutoplay: function () { clearInterval(timer); if (window.stoppedAt === undefined) window.stoppedAt = i; }, set: function () {} };
window.Y = { Squarespace: { GalleryManager: { getGalleries: function () { return [g]; } } } };
</script></body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html);
await page.waitForFunction(() => window.Y.Squarespace.GalleryManager.getGalleries()[0].get('currentIndex') === 2);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
const r = out.find((x) => x.how === 'gallery');
assert.ok(r, 'recorded with its gallery object: ' + JSON.stringify(out));
assert.equal(r.steps, N);
// (It plays on until the recording stops it, so how many turns are left to the first slide depends on when that was: on a
// slow machine it had gone one slide further.)
const stopped = await page.evaluate(() => window.stoppedAt);
assert.equal(r.turned || 0, (N - stopped) % N, `turned to start on the first slide, from slide ${stopped + 1}: ` + JSON.stringify(r));
const saved = await page.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide')));
assert.equal(saved, 0, 'saved on the first slide');
const first = await page.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')).steps[0].map((x) => x[0]).join('|'));
assert.equal(first.split('|').findIndex((c) => /active-slide/.test(c)), 0, 'its first step is the first slide: ' + first);
await b.close();
console.log('opening slide: ok');
process.exit(0);
