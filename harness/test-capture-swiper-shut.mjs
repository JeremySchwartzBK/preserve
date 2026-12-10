// A carousel its add-on shuts down before the page is saved still gets its setup into the copy: Elfsight's reviews
// row on Antonis ends its Swiper during capture (the element's "swiper" is null by the time the page is saved), so
// the copy had the slides but nothing to move them (first Webflow round, 2026-12-10). capture.mjs noteSwipers notes
// the setup while the carousel runs; snapshotDom falls back on the note. Usage: node test-capture-swiper-shut.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteSwipers, snapshotDom } from './capture.mjs';

const html = `<!doctype html><body><div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper" style="transform: translate3d(-680px, 0px, 0px);"><div class="swiper-slide swiper-slide-prev">1</div><div class="swiper-slide swiper-slide-active">2</div><div class="swiper-slide swiper-slide-next">3</div></div></div>
<button id="n">next</button><div class="swiper" id="b"><div class="swiper-wrapper"><div class="swiper-slide">1</div></div></div>
<script>
var a = document.getElementById('a');
a.swiper = { params: { effect: 'slide', speed: 185, loop: false, autoHeight: true, slidesPerView: 4, spaceBetween: 20, autoplay: { enabled: true, delay: 5000 } }, navigation: { nextEl: document.getElementById('n') } };
</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage(); await page.setContent(html);
await page.evaluate(noteSwipers);
// The add-on shuts it down, as Swiper's own destroy leaves it.
await page.evaluate(() => { const a = document.getElementById('a'); a.swiper.params = null; a.swiper = null; });
const out = await page.evaluate(`(${snapshotDom})()`);
const got = await page.evaluate(() => ({ a: document.getElementById('a').getAttribute('data-pv-swiper'), b: document.getElementById('b').getAttribute('data-pv-swiper'), n: document.getElementById('n').getAttribute('data-pv-swiper-next') }));
assert.ok(got.a, 'the shut-down carousel is still marked for the copy');
const c = JSON.parse(got.a);
assert.deepEqual([c.effect, c.speed, c.loop, c.autoplay, c.autoHeight, c.spv, c.gap], ['slide', 185, false, 5000, true, 4, 20], 'with the setup it ran with: ' + got.a);
assert.equal(got.n, String(c.id), 'and its arrow');
assert.equal(got.b, null, 'one that never ran is left alone');
const rest = await page.evaluate(() => { const a = document.getElementById('a'); return [a.querySelector('.swiper-wrapper').style.transform, [...a.querySelectorAll('.swiper-slide')].map((e) => e.className.replace(/^swiper-slide ?/, '')).join('|')]; });
assert.deepEqual(rest, ['translate3d(0px, 0px, 0px)', 'swiper-slide-active|swiper-slide-next|'], 'it is put back on its first slide: ' + JSON.stringify(rest));
assert.ok(/data-pv-swiper=/.test(String(out)), 'the saved page carries the mark');
await browser.close();
console.log('capture-swiper-shut: ok');
