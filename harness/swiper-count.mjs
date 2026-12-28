// What a slideshow of Swiper's keeps in step beside its slides by the site's own code: the number of the slide on show
// ("02") and a line that fills while a slide stands. The copy's player (build.mjs SLIDER_SCRIPT) turns the slides; the
// number stayed at 01 and the line empty in every one of Bumbede's (Shopify round 5, 2026-12-28).
// Platforms other than Squarespace. PRESERVE_OFF=swiperCounts
//
//   capture  recordSwiperCounts(page): a number standing beside the slides that reads as the slide on show is watched
//            through one step and back, and marked data-pv-swn (how many digits it is written with) when it followed.
//            A part beside the slides under an animation about as long as a slide stands is marked data-pv-swf, with
//            the animation's own steps.
//   copy     the player writes the number and runs the line again as each slide has come in.
import { sleep, otherPlatform } from './lib.mjs';
import { ruleOff } from './rules.mjs';

export async function recordSwiperCounts(page) {
  const out = { numbers: 0, lines: 0 };
  if (!otherPlatform() || ruleOff('swiperCounts')) return out;
  try {
    const n = await page.evaluate(() => {
      const L = window.__pvSwc = [];
      for (const el of document.querySelectorAll('.swiper-initialized,.swiper-container-initialized')) {
        const w = el.swiper; if (!w || !w.params || !w.slides || el.closest('[data-pv-gal],[data-preserve-promo]')) continue;
        const ALL = '.swiper-initialized,.swiper-container-initialized', p = el.parentElement, root = p && p.querySelectorAll(ALL).length < 2 && p !== document.body ? p : el;
        if (root === el && el.querySelector(ALL)) continue;
        const count = new Set([...w.slides].filter((s) => !s.classList.contains('swiper-slide-duplicate'))).size; if (count < 2 || count > 40) continue;
        const beside = [...root.querySelectorAll('*')].filter((e) => !e.closest('.swiper-slide,.swiper-wrapper'));
        const nums = beside.filter((e) => !e.childElementCount && /^\d{1,2}$/.test(e.textContent.trim()) && +e.textContent === w.realIndex + 1 && !e.closest('.swiper-pagination-current,.swiper-pagination-bullet,button,a') && e.checkVisibility());
        // (The site may move the slides by a timer of its own, noted as __pvSwSelf by the capture: the whole of a turn.)
        const a = w.params.autoplay, speed = +w.params.speed || 0, turn = a && a.enabled !== false && +a.delay ? +a.delay + speed : el.__pvSwSelf || 0, lines = [];
        if (turn >= 1500) for (const e of beside) for (const an of e.getAnimations()) {
          const t = an.effect && an.effect.getTiming(); if (!t || an.animationName || an.transitionProperty || t.iterations !== 1 || !(t.duration >= turn * 0.6 && t.duration <= turn * 1.2)) continue;
          const k = an.effect.getKeyframes().map((f) => { const o = {}; for (const x in f) if (x !== 'computedOffset' && x !== 'composite' && f[x] !== null) o[x] = f[x]; return o; });
          if (k.length > 1 && k.length < 12) { lines.push([e, JSON.stringify({ d: Math.round(t.duration), k })]); break; }
        }
        for (const [e, v] of lines) e.setAttribute('data-pv-swf', v);
        if (nums.length || lines.length) L.push({ w, nums, count, lines: lines.length, from: w.realIndex });
      }
      for (const x of L) if (x.nums.length) { const k = (x.from + 1) % x.count; try { x.w.params.loop && x.w.slideToLoop ? x.w.slideToLoop(k, 0) : x.w.slideTo(k, 0); } catch {} }
      return L.length;
    });
    if (!n) return out;
    await sleep(600);
    return await page.evaluate(() => {
      const o = { numbers: 0, lines: 0 };
      for (const x of window.__pvSwc) {
        o.lines += x.lines; if (!x.nums.length) continue;
        if (x.w.realIndex !== x.from) for (const e of x.nums) if (e.isConnected && +e.textContent === x.w.realIndex + 1) { e.setAttribute('data-pv-swn', String(e.textContent.trim().length)); o.numbers++; }
        try { x.w.params.loop && x.w.slideToLoop ? x.w.slideToLoop(x.from, 0) : x.w.slideTo(x.from, 0); } catch {}
      }
      delete window.__pvSwc; return o;
    });
  } catch (e) { return { ...out, error: String(e.message).split('\n')[0] }; }
}
