// A Swiper row that does not play by itself is saved on the slide the site opens on (capture.mjs swipersToFirst,
// swiperFirstSlide): our recorders step it and press its dots, and Gensler's hero, a looping row with no timer, was
// left on its third slide, so every copy opened there while the live page stays on its first (custom-built sites,
// round 9, 2026-12-25). One that plays by itself, and every row with the rule off, is saved where it stands.
// Made-up page with a stand-in Swiper. Usage: node test-capture-swiper-first-slide.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { swipersToFirst, swiperMarksAtStart, galleryOneMark } from './capture.mjs';
const html = (auto) => `<!doctype html><body style="margin:0"><div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[0, 1, 2, 3].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div>
<script>var el = document.getElementById('a'); el.swiper = { params: { effect: 'slide', speed: 500, loop: true, slidesPerView: 1, spaceBetween: 0, autoplay: ${auto ? '{ enabled: true, delay: 5000 }' : 'false'} }, realIndex: 2, calls: [],
  slideToLoop: function (i, ms) { this.calls.push(['loop', i, ms]); this.realIndex = i; }, slideTo: function (i, ms) { this.calls.push(['to', i, ms]); this.realIndex = i; }, update: function () {} };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const saved = async (auto, on) => { const page = await browser.newPage(); await page.setContent(html(auto));
    if (on) await page.evaluate(swipersToFirst);
    const r = await page.evaluate(() => ({ at: document.getElementById('a').swiper.realIndex, calls: document.getElementById('a').swiper.calls })); await page.close(); return r; };
  assert.deepEqual(await saved(false, true), { at: 0, calls: [['loop', 0, 0]] }, 'a row with no timer goes back to its first slide, at once');
  assert.deepEqual((await saved(true, true)).at, 2, 'one that plays by itself is saved where it stands');
  assert.deepEqual((await saved(false, false)).at, 2, 'the rule off: saved where it stands');
  // A row that stands on its first slide with the mark still on its third (an undone press put the class names back;
  // Murs du Temps, 2026-12-27): it writes its marks again.
  const marks = async (off) => { const page = await browser.newPage(); await page.setContent(html(false));
    const r = await page.evaluate((off) => { window.__pvNoSwMarks = off; const el = document.getElementById('a'), w = el.swiper, sl = [...el.querySelectorAll('.swiper-slide')];
      Object.assign(w, { realIndex: 0, activeIndex: 0, slides: sl, updateSlidesClasses() { sl.forEach((e, i) => e.classList.toggle('swiper-slide-active', i === this.activeIndex)); } }); sl[2].classList.add('swiper-slide-active'); return 0; }, off);
    await page.evaluate(swipersToFirst); const on = await page.evaluate(() => [...document.querySelectorAll('.swiper-slide')].map((e) => +e.classList.contains('swiper-slide-active')).join('')); await page.close(); return on; };
  assert.equal(await marks(false), '1000', 'the first slide carries the mark again');
  assert.equal(await marks(true), '0010', 'switched off, the third keeps it');
  // In the instant of saving: a row standing at its start shows its first item, whichever slide the undone presses left
  // marked and whatever its own count says; one standing further along, or a looping one, is left alone.
  const atSave = async (o) => { const page = await browser.newPage(); await page.setContent(html(false));
    await page.evaluate((o) => { const el = document.getElementById('a'), w = el.swiper, sl = [...el.querySelectorAll('.swiper-slide')]; Object.assign(w.params, { loop: !!o.loop });
      w.wrapperEl = el.firstElementChild; if (o.drawn != null) w.wrapperEl.style.transform = `translate3d(${o.drawn}px, 0px, 0px)`; Object.assign(w, { activeIndex: 2, translate: o.at, snapGrid: [0, 100, 200], slides: sl, updateSlidesClasses() { sl.forEach((e, i) => e.classList.toggle('swiper-slide-active', i === this.activeIndex)); } }); sl[2].classList.add('swiper-slide-active'); }, o);
    if (o.bare) await page.evaluate(() => { const e = document.getElementById('a'); e.setAttribute('data-pv-swiper', JSON.stringify({ effect: 'slide', loop: false, autoplay: 0 })); e.outerHTML = e.outerHTML; });
    if (o.anew) await page.evaluate(() => { const b = document.querySelector('.swiper-wrapper'); b.innerHTML = b.innerHTML; });
    await page.evaluate(swiperMarksAtStart); const on = await page.evaluate(() => [...document.querySelectorAll('.swiper-slide')].map((e) => +e.classList.contains('swiper-slide-active')).join('')); await page.close(); return on; };
  assert.equal(await atSave({ at: 0 }), '1000', 'at its start: the first is marked');
  assert.equal(await atSave({ at: -200 }), '0010', 'further along: left alone');
  assert.equal(await atSave({ at: -290, drawn: 0 }), '1000', 'drawn at its start while its code holds the far end: the first is marked');
  assert.equal(await atSave({ at: 0, drawn: -290 }), '0010', 'drawn further along: left alone');
  assert.equal(await atSave({ at: 0, drawn: 0, anew: true }), '1000', 'its slides written anew, its code still lists the old ones: the first one in the page is marked');
  assert.equal(await atSave({ at: 0, drawn: 0, bare: true }), '1000', 'the whole row written anew, with only our note of it left: the same');
  assert.equal(await atSave({ at: 0, loop: true }), '0010', 'a looping row: left alone');
  // A recorded slideshow's dots: one the recording never lit, lit by the site's timer afterwards, is saved unlit.
  const lit = async (steps, extra) => { const page = await browser.newPage();
    await page.setContent('<div id="g"><div>' + ['dot on', 'dot', 'dot'].map((c, i) => `<i class="${c}" data-pv-gi="${i}"></i>`).join('') + `<i class="${extra}"></i></div></div>`);
    await page.evaluate((c) => document.getElementById('g').setAttribute('data-pv-gal', JSON.stringify(c)), { steps });
    await page.evaluate(galleryOneMark); const o = await page.evaluate(() => [...document.querySelectorAll('i')].map((e) => e.className).join()); await page.close(); return o; };
  const step = (...on) => [0, 1, 2].map((i) => [on.includes(i) ? 'dot on' : 'dot', '', '', i]);
  assert.equal(await lit([step(0), step(1), step(2)], 'dot on'), 'dot on,dot,dot,dot', 'the fourth dot is not saved lit');
  assert.equal(await lit([step(0), step(0, 1), step(0, 1, 2)], 'dot on'), 'dot on,dot,dot,dot on', 'marks that add up along the row are left alone');
  console.log('capture swiper first slide: ok');
} finally { await browser.close(); }
