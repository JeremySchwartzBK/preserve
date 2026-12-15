// An add-on's start-up call that ran before its section had arrived gets a second run at capture (capture.mjs
// lateStarts). Obsidian Direct Care, gap rows 164 and 178: its section sliders started on half the loads of the live
// page; on the others the sections lay open and one of two copies saved the same day had 1,500 px of page too many.
// The stand-in page: a made-up add-on function under the name the hint knows, called 30 ms after the script is read
// for a section that is added 300 ms later, and a second call whose section is there in time.
// Usage: node test-capture-late-start.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { lateStarts } from './capture.mjs';
import { hideOverlays } from './lib.mjs';

const html = `<!doctype html><body><script>
window.calls = 0;
window.SKSectionSlider = function (sel) { window.calls++; document.querySelectorAll(sel).forEach(function (s) { var w = document.createElement('div'); w.className = 'sk-section-slider'; s.before(w); w.appendChild(s); setTimeout(function () { w.classList.add('swiper-initialized'); }, 200); }); };
</script>
<section data-section-id="early">early</section>
<script>setTimeout(function () { window.SKSectionSlider('section[data-section-id="early"]', 1, 'SectionSlider', {}); }, 30);</script>
<script>setTimeout(function () { window.SKSectionSlider('section[data-section-id="late"]', 1, 'SectionSlider', {}); }, 30);</script>
<script>setTimeout(function () { var s = document.createElement('section'); s.setAttribute('data-section-id', 'late'); s.textContent = 'late'; document.body.appendChild(s); }, 300);</script>
<script>window.other = (window.other || 0) + 1;</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage(); await page.setContent(html); await page.waitForTimeout(800);
const st = () => page.evaluate(() => ({ calls: window.calls, other: window.other, early: !!document.querySelector('.sk-section-slider.swiper-initialized > [data-section-id=early]'), late: !!document.querySelector('.sk-section-slider.swiper-initialized > [data-section-id=late]'), wraps: document.querySelectorAll('.sk-section-slider').length }));
assert.deepEqual(await st(), { calls: 2, other: 1, early: true, late: false, wraps: 1 }, 'as loaded: the call that came too soon did nothing');
const out = await lateStarts(page);
assert.deepEqual(out, [{ name: 'section slider', again: 1, started: true }], 'the missed call is run again and waited for: ' + JSON.stringify(out));
assert.deepEqual(await st(), { calls: 3, other: 1, early: true, late: true, wraps: 2 }, 'only that call: the one that had worked and the page\'s other code are not run twice');
assert.deepEqual(await lateStarts(page), [], 'a second look changes nothing');
const plain = await browser.newPage(); await plain.setContent('<!doctype html><body><section>x</section><script>var a = 1;</script></body>');
assert.deepEqual(await lateStarts(plain), [], 'a page with no such call is left alone');
// The check brings a live page to the same state before it looks at it (lib.mjs hideOverlays).
const live = await browser.newPage(); await live.setContent(html); await live.waitForTimeout(800);
await hideOverlays(live);
assert.equal(await live.evaluate(() => !!document.querySelector('.sk-section-slider.swiper-initialized > [data-section-id=late]')), true, 'the check\'s live page gets the missed call too');
await browser.close();
console.log('capture-late-start: ok');
