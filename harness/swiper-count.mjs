// What a slideshow of Swiper's keeps in step beside its slides by the site's own code: the number of the slide on show
// ("02") and a line that fills while a slide stands. The copy's player (build.mjs SLIDER_SCRIPT) turns the slides; the
// number stayed at 01 and the line empty in every one of Bumbede's (Shopify round 5, 2026-12-28).
// Platforms other than Squarespace. PRESERVE_OFF=swiperCounts
//
//   capture  recordSwiperCounts(page): a number standing beside the slides that reads as the slide on show is watched
//            through one step and back, and marked data-pv-swn (how many digits it is written with) when it followed.
//            A part beside the slides under an animation about as long as a slide stands is marked data-pv-swf, with
//            the animation's own steps.
//            Dots of the site's own making (one part for each slide, one of them marked) are watched through the same
//            step and marked data-pv-swd, with what the marked one carries and the others do not; a line that fills
//            inside the marked one is data-pv-swg. Sharge's phone page kept one dot marked and none of them filled
//            (Shopify working set, 2026-12-29). PRESERVE_OFF=swiperOwnDots
//   copy     the player writes the number, moves the mark and runs the line again as each slide has come in.
import { sleep, otherPlatform } from './lib.mjs';
import { ruleOff } from './rules.mjs';

export async function recordSwiperCounts(page) {
  const out = { numbers: 0, lines: 0, dots: 0 };
  if (!otherPlatform() || ruleOff('swiperCounts')) return out;
  try {
    const n = await page.evaluate((own) => {
      const L = window.__pvSwc = [];
      const MARKS = ['class', 'aria-current', 'aria-selected', 'aria-pressed', 'data-active', 'data-state'];
      const say = (e) => MARKS.map((a) => a === 'class' ? [...e.classList].sort().join(' ') : e.getAttribute(a));
      // The one of a list that is marked otherwise than all the rest, which are alike.
      window.__pvSwOdd = (l) => { const k = l.map((e) => say(e).join('|')), i = k.findIndex((x) => k.filter((y) => y === x).length === 1); return i >= 0 && new Set(k).size === 2 && k.filter((y) => y === k[i]).length === 1 && (l.length > 2 || /true|active|current|selected/.test(k[i]) && !/true|active|current|selected/.test(k[1 - i])) ? i : -1; };
      const keysOf = (an) => an.effect.getKeyframes().map((f) => { const o = {}; for (const x in f) if (x !== 'computedOffset' && x !== 'composite' && f[x] !== null) o[x] = f[x]; return o; });
      window.__pvSwLine = (dot, turn) => {
        if (turn >= 1500) for (const [i, e] of [...dot.querySelectorAll('*')].entries()) {
          const an = e.getAnimations().find((x) => { const t = x.effect && x.effect.getTiming(); return t && !x.transitionProperty && t.iterations === 1 && t.duration >= turn * 0.6 && t.duration <= turn * 1.2; });
          if (an) { const k = keysOf(an); return k.length > 1 && k.length < 12 ? [i, JSON.stringify({ d: Math.round(an.effect.getTiming().duration), k })] : null; }
        }
        return null;
      };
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
        let dots = null;
        if (own && !el.querySelector('.swiper-pagination-bullet') && !(w.pagination && [...(w.pagination.bullets || [])].length)) for (const h of beside) {
          const l = [...h.children]; if (l.length !== count || h.querySelector('svg,img') || l.some((e) => e.localName !== l[0].localName || e.getClientRects().length === 0 || e.offsetHeight > 40 || /[a-z]{3}/i.test(e.textContent))) continue;
          const at = window.__pvSwOdd(l); if (at < 0 || at !== w.realIndex) continue;
          const on = say(l[at]), off = say(l[at ? 0 : 1]), m = {}; MARKS.forEach((a, i) => { if (a !== 'class' && on[i] !== off[i]) m[a] = [on[i], off[i]]; });
          const c = (x, y) => x[0].split(' ').filter((z) => z && !y[0].split(' ').includes(z)); m.c = [c(on, off), c(off, on)];
          const line = window.__pvSwLine(l[at], turn);
          dots = { l, m: JSON.stringify(m), line, turn }; break;
        }
        if (nums.length || lines.length || dots) L.push({ w, nums, dots, count, lines: lines.length, from: w.realIndex });
      }
      for (const x of L) if (x.nums.length || x.dots) { const k = (x.from + 1) % x.count; try { x.w.params.loop && x.w.slideToLoop ? x.w.slideToLoop(k, 0) : x.w.slideTo(k, 0); } catch {} }
      return L.length;
    }, !ruleOff('swiperOwnDots'));
    if (!n) return out;
    await sleep(600);
    return await page.evaluate(() => {
      const o = { numbers: 0, lines: 0, dots: 0 };
      for (const x of window.__pvSwc) {
        o.lines += x.lines; if (!x.nums.length && !x.dots) continue;
        if (x.w.realIndex !== x.from) for (const e of x.nums) if (e.isConnected && +e.textContent === x.w.realIndex + 1) { e.setAttribute('data-pv-swn', String(e.textContent.trim().length)); o.numbers++; }
        if (x.dots && x.w.realIndex !== x.from && x.dots.l.every((e) => e.isConnected) && window.__pvSwOdd(x.dots.l) === x.w.realIndex) {
          const line = x.dots.line || window.__pvSwLine(x.dots.l[x.w.realIndex], x.dots.turn); // (A line that starts once the slide has landed is missing for a moment.)
          for (const e of x.dots.l) { e.setAttribute('data-pv-swd', x.dots.m); const i = line && [...e.querySelectorAll('*')][line[0]]; if (i) i.setAttribute('data-pv-swg', line[1]); }
          o.dots += x.dots.l.length;
        }
        try { x.w.params.loop && x.w.slideToLoop ? x.w.slideToLoop(x.from, 0) : x.w.slideTo(x.from, 0); } catch {}
      }
      delete window.__pvSwc; delete window.__pvSwOdd; delete window.__pvSwLine; return o;
    });
  } catch (e) { return { ...out, error: String(e.message).split('\n')[0] }; }
}
