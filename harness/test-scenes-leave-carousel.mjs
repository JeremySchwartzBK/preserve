// A slideshow that plays by itself and is run by a carousel library our slider script already plays in the copy (a
// Swiper, known by what it leaves on its element) is not also recorded as a self-playing scene: with both, two scripts
// replayed it and a slideshow that opens the page stood stuck between two slides (2026-12-14). The same moving row
// outside any carousel is still recorded. Made-up page. Usage: node test-scenes-leave-carousel.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
const { scenes } = await import('./capture.mjs');

const row = (id) => `<div class="${id === 'a' ? 'swiper-initialized' : 'plain'}" id="${id}" style="width:600px;height:200px;overflow:hidden;margin:20px"><div class="track" style="display:flex;width:1800px;height:200px">
${[0, 1, 2].map((j) => `<div style="flex:0 0 600px;height:200px;background:hsl(${j * 90},60%,60%)">${id}${j}</div>`).join('')}</div></div>`;
const html = `<!doctype html><body style="margin:0">${row('a')}${row('b')}<script>
document.getElementById('a').swiper = { params: { effect: 'slide', speed: 300, autoplay: { delay: 900 } } };
var k = 0; setInterval(function () { k = (k + 1) % 3; [].forEach.call(document.querySelectorAll('.track'), function (t) { t.style.transition = 'transform .2s'; t.style.transform = 'translate3d(' + (-600 * k) + 'px,0,0)'; }); }, 600);
</script></body>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
await p.setContent(html);
await scenes(p, { surveyMs: 3400, watchMs: 12000 });
const got = await p.evaluate(() => ({ a: !!document.querySelector('#a[data-pv-scene], #a [data-pv-scene]'), b: !!document.querySelector('#b[data-pv-scene], #b [data-pv-scene]') }));
assert.equal(got.a, false, 'the carousel the slider script plays is not recorded as a scene');
assert.equal(got.b, true, 'the same moving row outside a carousel still is');
await b.close();
console.log('scenes leave carousel: ok');
process.exit(0);
