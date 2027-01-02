// Captures a live page: every network response, the server HTML, and the rendered DOM at desktop and mobile widths.
// Usage: node capture.mjs <url> <outDir>
import { watchPage } from './page-watch.mjs';
import { noteRowPlaces, markRowPlaces } from './row-places.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import sharp from 'sharp';
import { recordScrollers } from './scrollers.mjs';
import { intoView, slottedHelper, PROFILES, launch, sleep, nudgeSize, phoneRootClip, unholdPage, parkPointer, watchPointerMarks, unstickPointerMarks, OVERLAY_SELECTORS, markPromos, keepOwnLayers, passEntryScreens, LATE_STARTS, lateStarts, embedStandIns, SQS_GALLERY_SEL, NEXT_SEL, PREV_SEL, fullPageShot, OVERLAY_HIDE_CSS, addStyle, otherPlatform, pastBotWall, isBotWall, BOT_WALL_MESSAGE, unlockPromoLock, wbandCss } from './lib.mjs';
import { captureVideos, startVideos, wholeFiles, noteUnreadMedia, WHOLE_MAX_BYTES, markStreamVideos, streamsSeen, streamVideos } from './video.mjs';
import { loadPins, focusPins, markPinStills, applyGalleryFixes, recordLonger } from './pins.mjs';
import { saveFrames } from './frames.mjs';
import { lazySlides, fillSlides } from './lazy-slides.mjs';
import { styleStates } from './style-states.mjs';
import { LISTEN_INIT, recordInteractions, shutLeftDialogs, restDialogs, PUT_BACK_TAPS, FROZEN, STALLED, hoverMarksOff, HOVER_MARKS_OFF, noteCurrent, putCurrent } from './interact.mjs';
import { recordHoverScrub } from './hover-scrub.mjs';
import { recordMenuLevels, actsVars } from './menu-levels.mjs';
import { recordCompareDrag } from './compare-drag.mjs';
import { recordRowDots } from './row-dots.mjs';
import { recordCardColours } from './card-colours.mjs';
import { recordSwiperCounts } from './swiper-count.mjs';
import { ruleOff } from './rules.mjs';
import { turningStops, gatherStops } from './scroll-corners.mjs';
import { boxFilms } from './box-films.mjs';
import { plays } from './plays.mjs';
import { drawnAnimations } from './lottie.mjs';
import { timedPartsArm, timedParts, tpSkip } from './timed-parts.mjs';
import { loadMore } from './load-more.mjs';
import { swiperOwnArrows } from './swiper-arrows.mjs';
import { pointerFields } from './pointer-fields.mjs';

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

// Serialize CSSOM-only rules (insertRule) back into <style> text so the DOM snapshot keeps them.
// A silent video the site's own code started plays by itself in the copy too. Themes wrap a plain <video> in their
// own element and start it from script (<video-media autoplay> on Lindsay Letters: the hero video and another stood
// still in the copy, first Shopify round 2026-12-09); with the script gone, only the video's own "autoplay" starts
// it. The browser keeps note of what a video has played, so one that has played with no sound and has no autoplay
// of its own is given it, with the loop setting it has now. One with sound is a video the visitor starts: left as
// it is. Shopify only until a Squarespace site check. Returns how many were marked.
export function markPlayedVideos() {
  let n = 0;
  for (const v of document.querySelectorAll('video')) {
    // An "autoplay" the site's code wrote is not enough by itself: its "muted" is only a setting in the browser, not
    // written in the page, and a browser won't start a film with sound by itself; and the code can take both away
    // again (billow.so, a Framer site: the clouds film behind the last call to action stood still in the copy).
    if (!((v.played && v.played.length) || v.__pvSeenPlay) || !(v.muted || v.volume === 0) || v.hasAttribute('data-pv-played') || v.hasAttribute('data-pv-vhov') || v.hasAttribute('data-pv-film-v')) continue;
    v.setAttribute('autoplay', ''); v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    if (v.loop) v.setAttribute('loop', '');
    v.setAttribute('data-pv-played', ''); n++;
  }
  return n;
}

// A silent film that stands still until the pointer is on it: a row of product films, each playing only under the
// pointer and stopping when it leaves (Mini Mad Things' "shoppable videos", nine films, 2026-12-23). Each carries an
// "autoplay" of its own that the site's code holds back, and our own pointer passes had played them, so in the copy
// all nine played at once from the start. Each kind of film (same class and parent class) that is shown, silent and
// standing still with the pointer off the page is tried once: the pointer goes to its middle, and away again. One
// that plays under the pointer and stops when it leaves is marked data-pv-vhov="1" with all its kind; the copy's
// script (build.mjs VHOV_SCRIPT) does the same, and the film has no "autoplay" in the copy. At most four kinds are tried. The page is left scrolled where it was. Not on Squarespace until a site
// check. Returns how many films were marked.
// A box as wide as the window that cuts off what sticks out sideways can still be moved sideways by code, and bringing
// a part to the middle of the window does just that when the part sits off to one side. The whole page then stands
// some pixels to the left for the rest of the capture: on Kidznbaby's phone page a film in a row was brought to the
// middle (hoverVideos), the page's clip box moved 39 px, the marker the store watches to pin its top bar left the
// window for good, and the bar stayed pinned at every depth, so nothing was recorded for it and the copy's bar scrolled
// away (three copies running, Shopify round 5, 2026-12-26). Such boxes, and the window, are put back.
// Every platform but Squarespace. PRESERVE_OFF=sidewaysHome
export async function sidewaysHome(page) {
  if (!otherPlatform() || ruleOff('sidewaysHome')) return 0;
  return page.evaluate(() => {
    let n = 0;
    if (scrollX) { scrollTo({ left: 0, top: scrollY, behavior: 'instant' }); n++; }
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT); let c = 0;
    for (let e = document.body; e && c < 4000; e = tw.nextNode(), c++) {
      if (!e.scrollLeft || e.clientWidth < innerWidth * 0.9) continue;
      if (!/hidden|clip/.test(getComputedStyle(e).overflowX)) continue;
      const sb = e.style.scrollBehavior; e.style.scrollBehavior = 'auto'; e.scrollLeft = 0; e.style.scrollBehavior = sb; if (!e.getAttribute('style')) e.removeAttribute('style'); n++;
    }
    return n;
  }).catch(() => 0);
}
export async function hoverVideos(page) {
  const kinds = await page.evaluate(() => {
    const kind = (v) => v.className + '|' + (v.parentElement ? v.parentElement.className : '');
    const seen = new Map(); let i = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect(), cs = getComputedStyle(v);
      if (!v.paused || !(v.muted || v.volume === 0) || v.controls || r.width < 60 || r.height < 60 || cs.visibility === 'hidden' || +cs.opacity < 0.05 || v.closest('[data-pv-promo]')) continue;
      const k = kind(v); if (seen.has(k)) continue; if (seen.size >= 4) break;
      v.setAttribute('data-pv-vhov-try', String(i)); seen.set(k, i++);
    }
    return i;
  }).catch(() => 0);
  if (!kinds) return 0;
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  let marked = 0;
  for (let i = 0; i < kinds; i++) {
    const at = await page.evaluate(async (i) => {
      const v = document.querySelector('video[data-pv-vhov-try="' + i + '"]'); if (!v) return null;
      v.scrollIntoView({ block: 'center', inline: 'center' }); await new Promise((r) => setTimeout(r, 500));
      const r = v.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (!v.paused || x < 2 || y < 2 || x > innerWidth - 2 || y > innerHeight - 2) return null;
      return { x, y };
    }, i).catch(() => null);
    if (!at) continue;
    await page.mouse.move(at.x, at.y, { steps: 4 }).catch(() => {});
    const plays = await page.evaluate(async (i) => { const v = document.querySelector('video[data-pv-vhov-try="' + i + '"]'); for (let ms = 0; ms < 1800 && v.paused; ms += 150) await new Promise((r) => setTimeout(r, 150)); return !v.paused; }, i).catch(() => false);
    await parkPointer(page, -1, -1);
    if (!plays) continue;
    marked += await page.evaluate(async (i) => {
      const v = document.querySelector('video[data-pv-vhov-try="' + i + '"]');
      for (let ms = 0; ms < 1200 && !v.paused; ms += 150) await new Promise((r) => setTimeout(r, 150));
      // One that plays on with the pointer gone may be a film that starts once it is in the window, a moment after we
      // brought it there: left to the rules for those.
      if (!v.paused) return 0;
      const mode = '1', kind = (x) => x.className + '|' + (x.parentElement ? x.parentElement.className : ''), k = kind(v); let n = 0;
      for (const x of document.querySelectorAll('video')) if (kind(x) === k && (x.muted || x.volume === 0)) { x.setAttribute('data-pv-vhov', mode); n++; }
      return n;
    }, i).catch(() => 0);
  }
  await page.evaluate((y0) => { for (const v of document.querySelectorAll('video[data-pv-vhov-try]')) v.removeAttribute('data-pv-vhov-try'); scrollTo(0, y0); }, y0).catch(() => {});
  await sidewaysHome(page);
  return marked;
}
// The films on the page, and the play buttons the site keeps hidden, as a visitor finds them on arriving: noted
// before the capture's passes run (see settleHoverVideos and markPlayButtons). Other platforms.
// PRESERVE_OFF=lateFilmsPlay
export function noteFilmsAtRest() {
  const at = window.__pvRestFilms = new Set();
  for (const v of document.querySelectorAll('video')) for (const u of [v.currentSrc, v.src, ...[...v.querySelectorAll('source')].map((x) => x.src)]) if (u) at.add(u);
  for (const b of document.querySelectorAll('button, [role="button"]')) if (b.style.display === 'none') b.__pvRestHid = 1;
  return at.size;
}
// What the copy keeps of a film that plays under the pointer: no start of its own, silent, and loaded far enough to show a picture.
export function settleHoverVideos(opt = true) {
  // (opt: whether playedSrcKept is on, or [that, whether playedSrcRefill is on]: page.evaluate hands over one value.)
  const keepSrc = Array.isArray(opt) ? opt[0] : opt, refill = Array.isArray(opt) ? opt[1] : false, late = Array.isArray(opt) ? opt[2] : false;
  let n = 0;
  // A film the page built again after it was seen playing, and built without its file: a page drawn on the server
  // with an empty <source>, whose own script gives it its address once and not again when the framework builds the
  // part afresh. Altos Labs' hero film was saved with no file on some loads (its page builds the film again while we
  // press its controls), and the copy's first screen stood empty (custom-built sites, rounds 6 and 7, 2026-12-24).
  // Such a film, with the name and class of one taken out of the page after it played, gets that one's address.
  // Other platforms only. PRESERVE_OFF=playedSrcRefill
  if (refill && window.__pvPlayedSrc) for (const v of document.querySelectorAll('video')) {
    if (v.getAttribute('src') || v.currentSrc || v.querySelector('source[src]')) continue;
    let u = null;
    for (const [k, l] of window.__pvPlayedSrc) if (/^https?:/.test(k) && l.some((o) => o !== v && !o.isConnected && o.id === v.id && String(o.getAttribute('class')) === String(v.getAttribute('class')))) { u = k; break; }
    if (!u) continue;
    const src = v.querySelector('source'); if (src) src.setAttribute('src', u); else v.setAttribute('src', u);
    v.setAttribute('data-pv-refilled', ''); n++;
  }
  for (const v of document.querySelectorAll('video[data-pv-vhov]')) {
    v.removeAttribute('autoplay'); v.removeAttribute('data-pv-played'); v.removeAttribute('data-pv-vio'); v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    if (v.loop) v.setAttribute('loop', '');
    if (!v.getAttribute('poster') && (v.getAttribute('preload') || 'none') === 'none') v.setAttribute('preload', 'metadata');
    n++;
  }
  // The same films where there is no pointer (a phone): the site's code holds them still for good. A film with an
  // "autoplay" of its own that is fully loaded, has never played and stands at its start was stopped by the page
  // before the browser could start it; with the site's code gone the browser would start it in the copy. Its
  // "autoplay" is taken off (data-pv-vheld).
  for (const v of document.querySelectorAll('video[autoplay]:not([data-pv-vhov]):not([data-pv-played]):not([data-pv-vio])')) {
    if (!v.paused || v.readyState < 4 || v.__pvSeenPlay || (v.played && v.played.length) || v.currentTime > 0 || v.ended) continue;
    // (Nor one that stands in for a film seen playing earlier in the capture, at the same address, which the page has
    // since taken out: Hadrian's factory film played when the capture brought it into view, the page then built it
    // again, and the new one, not yet played, was taken for one held for good; custom-built sites, round 6,
    // 2026-12-24. The same name and class as the one taken out, too. PRESERVE_OFF=playedSrcKept)
    if (keepSrc && window.__pvPlayedSrc && (window.__pvPlayedSrc.get(v.currentSrc || v.src) || []).some((o) => o !== v && !o.isConnected && o.id === v.id && String(o.getAttribute('class')) === String(v.getAttribute('class')))) continue;
    const r = v.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    // (Nor one the site put on the page after the visitor arrived, at an address no film had then: a site that loads
    // each film as its card comes into view lets it start by its "autoplay" there and then, and the browser starts
    // it only if it is still in view when it has loaded. Our passes brush every card of a row past the window
    // faster than a film loads, so seven of Mini Mad Things' nine product films on a phone arrived out of view,
    // never started, and were saved held, still under a play button, where a visitor moving along the row sees
    // each one start; the check held the copy for "a video that plays on the live page doesn't", Shopify round 5,
    // 2026-12-26. Such a film plays in the copy while it is in view: data-pv-vio="w", build.mjs VIO_SCRIPT.)
    if (late && window.__pvRestFilms && (v.muted || v.hasAttribute('muted')) && ![v.currentSrc, v.src, ...[...v.querySelectorAll('source')].map((x) => x.src)].some((u) => u && window.__pvRestFilms.has(u))) {
      v.removeAttribute('autoplay'); v.setAttribute('data-pv-vio', 'w'); v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); n++; continue;
    }
    v.removeAttribute('autoplay'); v.setAttribute('data-pv-vheld', ''); n++;
  }
  return n;
}

// A video the site starts only once it is in the window, and that needs a moment to load first, gets that moment: the
// capture scrolls past faster than a visitor does. Each silent video that has not played and is shown is brought to
// the middle of the window and waited on for up to three seconds, so the rule above finds it has played (Lindsay
// Letters' second video, 5,300 px down the phone page: it plays for a visitor who reaches it and stood still in the
// copy, "a video that plays on the live page doesn't play"; Shopify round 3, 2026-12-11). At most twelve videos and
// thirty seconds; the page is left scrolled where it was.
// Each is noted as played the moment it is seen playing, for the rule above: a site can take a film's file away again
// once it is out of the window, and with it the browser's note of what it played. Boom Supersonic's story
// (custom-built sites, round 3, 2026-12-23) has eight silent films, one to a screen, each started when it comes in
// and emptied when it goes; none was marked, and all eight stood still in the copy.
export async function visitSilentVideos(page) {
  return page.evaluate(async (other) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // (Each film seen playing is also noted by its address, on the page: a page that builds the film again later, as
    // React does, hands over a new one that has not played yet; see settleHoverVideos.)
    const played = window.__pvPlayedSrc || (window.__pvPlayedSrc = new Map());
    const note = (v) => { const u = v.currentSrc || v.src; if (u) (played.get(u) || played.set(u, []).get(u)).push(v); };
    const mark = (v) => { v.__pvSeenPlay = 1; note(v); };
    const y0 = scrollY, t0 = performance.now(); let n = 0, seen = 0;
    for (const v of document.querySelectorAll('video')) if (v.played && v.played.length) note(v);
    for (const v of document.querySelectorAll('video')) {
      if (seen >= 12 || performance.now() - t0 > 30000) break;
      if (!(v.muted || v.volume === 0) || v.hasAttribute('data-pv-vhov')) continue;
      // (One with an "autoplay" of its own that the page keeps still until it is in view counts too: Hadrian's factory
      // film, 1,000 px down the desktop page, stood at its start when the capture ended, was taken for one the page
      // holds for good, and stood still in the copy; custom-built sites, round 5, 2026-12-23. Other platforms only.)
      if ((v.hasAttribute('autoplay') && !(other && v.paused && !v.currentTime)) || (v.played && v.played.length)) continue;
      const r = v.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      seen++; v.scrollIntoView({ block: 'center' });
      for (let ms = 0; ms < 3000 && !v.played.length; ms += 250) await sleep(250);
      if (v.played.length) { mark(v); n++; }
    }
    if (seen) scrollTo(0, y0);
    return n;
  }, otherPlatform() && !ruleOff('heldFilmVisit')).catch(() => 0);
}

// A silent film that plays by itself and has no "loop" of its own can still go round on the live page: the site's code
// starts it again when it ends (The Landmark Project's two background films: both played once in the copy and stood
// still, "moves by itself on the live page but stays still", 2026-12-12). Each such film that is shown is taken to just
// before its end, and what the page does next is watched: one that is running again from earlier on gets "loop" in
// the copy. One that stays ended is set back where it was. At most six films. Returns how many go round.
export async function markRestartedVideos(page) {
  return page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const y0 = scrollY; let n = 0, seen = 0;
    for (const v of document.querySelectorAll('video')) {
      if (seen >= 6) break;
      if (v.loop || v.controls || !(v.muted || v.volume === 0) || !v.played || !v.played.length) continue;
      const r = v.getBoundingClientRect(), D = v.duration; if (r.width < 2 || r.height < 2 || !(D > 1.5) || !isFinite(D)) continue;
      seen++; v.scrollIntoView({ block: 'center' });
      for (let ms = 0; ms < 1500 && (v.paused || v.ended); ms += 100) await sleep(100);
      if (v.paused || v.ended) continue;
      const t0 = v.currentTime;
      try { v.currentTime = D - 0.4; } catch { continue; }
      let there = false, again = false;
      for (let ms = 0; ms < 3000 && !there; ms += 50) { await sleep(50); there = !v.seeking && (v.ended || v.currentTime >= D - 1); }
      for (let ms = 0; there && ms < 4000; ms += 100) { await sleep(100); if (!v.ended && !v.seeking && !v.paused && v.currentTime < D - 1) { again = true; break; } }
      if (again) { v.setAttribute('loop', ''); v.setAttribute('data-pv-again', ''); n++; } else { try { v.currentTime = Math.min(t0, D - 1); const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch {} }
    }
    if (seen) scrollTo(0, y0);
    return n;
  }).catch(() => 0);
}

// An add-on can shut its carousel down before the page is saved (Elfsight's reviews row on Antonis ends its Swiper
// during capture and starts it again for a visitor; first Webflow round, 2026-12-10): the slides stay in the page,
// but snapshotDom finds no Swiper to read the setup from, and the copy's row stood still. Its setup and arrows are
// noted on the element while it runs, here and again every second, for snapshotDom to fall back on.
// Its own timer too: a theme can leave Swiper's autoplay off and move the slides itself (Bumbédé's hero goes on when
// its progress bar's animation has run out, every six and a half seconds). Saved by its settings alone, "autoplay
// off", the copy stood still on whichever slide was up (2026-12-27). Each change to the next slide that no press,
// key or touch of the last second and a half led to is timed; three or more rests, most of them alike, are its timer
// (el.__pvSwSelf, the time from one change to the next). PRESERVE_OFF=swiperSelfTimed
export function noteSwipers({ timed = true } = {}) {
  if (timed && !window.__pvSwHand) { window.__pvSwHand = -1e9; for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'keydown', 'wheel']) addEventListener(t, () => { window.__pvSwHand = performance.now(); }, { capture: true, passive: true }); }
  const time = (el, w) => {
    const a = w.params.autoplay; if (el.__pvSwOn === w || typeof w.on !== 'function' || (a && (a === true || a.enabled !== false))) return;
    el.__pvSwOn = w; const rests = []; let t0 = null, i0 = w.realIndex;
    w.on('slideChange', () => {
      const t = performance.now(), i = w.realIndex, own = t - window.__pvSwHand > 1500; if (i === i0) return;
      const n = new Set(Array.from(w.slides || []).map((x, k) => (x.getAttribute && x.getAttribute('data-swiper-slide-index')) ?? k)).size, on = n > 1 && i === (i0 + 1) % n; i0 = i;
      if (own && on && t0 != null) { rests.push(t - t0); if (rests.length > 40) rests.shift(); }
      t0 = own && on ? t : null;
      if (rests.length < 3) return;
      const m = [...rests].sort((x, y) => x - y)[rests.length >> 1], like = rests.filter((x) => Math.abs(x - m) <= m * 0.12).length;
      // (Once known it stays known: the capture's own drags and presses later on only muddle the rests.)
      if (m >= 1500 && like >= 3 && like >= rests.length * 0.6) el.__pvSwSelf = Math.round(m / 50) * 50;
    });
  };
  // Which slideshows go together though nothing in their settings says so (a listener of the theme's turns the other one),
  // and how what stands inside a slide comes in as the slide comes up, both read at every turn: Koiyu's hero is a
  // slideshow of photos and one of words. In the copy a swipe on the words left the photo behind (Shopify held-back
  // stores, 2027-01-01). Used by snapshotDom (rules swiperTogether and swiperInsides).
  const near = (a, b) => { let k = 0; for (let x = a.parentElement; x && x !== document.body && k < 6; x = x.parentElement, k++) if (x.contains(b)) return !x.matches('main'); return false; };
  const count = (w) => new Set(Array.from(w.slides || []).map((x, k) => (x.getAttribute && x.getAttribute('data-swiper-slide-index')) ?? k)).size;
  const turns = (el, w) => {
    if (el.__pvSwTurn === w || typeof w.on !== 'function') return; el.__pvSwTurn = w; const L = window.__pvSwTurns || (window.__pvSwTurns = []);
    w.on('realIndexChange', () => { const t = performance.now(), i = w.realIndex; L.push({ el, i, t }); if (L.length > 200) L.splice(0, 100);
      const at = document.timeline ? document.timeline.currentTime : t;
      setTimeout(() => { const M = el.__pvSwWith || (el.__pvSwWith = new Map());
        for (const o of document.querySelectorAll('.swiper-initialized, .swiper-container-initialized')) { if (o === el || !o.swiper || count(o.swiper) !== count(w) || !near(el, o)) continue;
          const m = M.get(o) || [0, 0]; m[L.some((x) => x.el === o && x.i === i && Math.abs(x.t - t) <= 120) ? 0 : 1]++; M.set(o, m); } }, 200);
      const look = () => { const sl = w.slides && w.slides[w.activeIndex]; if (!sl || w.realIndex !== i || !sl.getAnimations) return;
        for (const a of sl.getAnimations({ subtree: true })) { const e = a.effect && a.effect.target; if (!e || e === sl || a.effect.pseudoElement || a.startTime == null) continue; const g = a.effect.getTiming(), d = +g.duration || 0; if (d < 80 || d > 6000) continue;
          const k = a.effect.getKeyframes(), p = k.some((x) => x.transform) ? 't' : k.some((x) => x.opacity != null) ? 'o' : ''; if (!p) continue;
          const ease = g.easing && g.easing !== 'linear' ? g.easing : (k[0] && k[0].easing) || 'ease';
          (e.__pvSwIn || (e.__pvSwIn = {}))[p] = [Math.round(d), Math.max(0, Math.min(3000, Math.round(a.startTime + (+g.delay || 0) - at))), ease]; } };
      setTimeout(look, 90); setTimeout(look, 350); });
  };
  const note = () => { for (const el of document.querySelectorAll('.swiper, .swiper-container, .swiper-initialized, .swiper-container-initialized')) { const w = el.swiper; if (!w || !w.params) continue;
    if (timed) try { time(el, w); } catch {}
    if (timed) try { turns(el, w); } catch {}
    try { const p = w.params, a = p.autoplay, nav = w.navigation || {};
      el.__pvSwiper = { params: { effect: p.effect, speed: p.speed == null || isNaN(+p.speed) ? p.speed : +p.speed, loop: p.loop, autoHeight: p.autoHeight, slidesPerView: p.slidesPerView, slidesPerGroup: p.slidesPerGroup, spaceBetween: p.spaceBetween, allowTouchMove: p.allowTouchMove, breakpoints: p.breakpoints ? JSON.parse(JSON.stringify(p.breakpoints)) : null, breakpointsBase: p.breakpointsBase, autoplay: a && typeof a === 'object' ? { enabled: a.enabled, delay: a.delay, reverseDirection: a.reverseDirection } : a }, originalParams: w.originalParams ? { slidesPerView: w.originalParams.slidesPerView, slidesPerGroup: w.originalParams.slidesPerGroup, spaceBetween: w.originalParams.spaceBetween } : null, navigation: { nextEl: nav.nextEl || nav.$nextEl, prevEl: nav.prevEl || nav.$prevEl }, controller: w.controller ? { control: w.controller.control, inverse: w.controller.inverse } : null }; } catch {} } };
  note(); if (!window.__pvSwiperNote) window.__pvSwiperNote = setInterval(note, 1000);
}
// A box inside a paragraph can't be written down as HTML: read back, the paragraph ends where the box starts. Text a
// script split into one box per word inside its paragraph (SplitType's "div.word") came back as an empty paragraph
// followed by loose boxes, one word to a line, and the section stood 1,800 tall where the live one is 860
// (MerchantXporter's "advantage" text, Webflow round 2, 2026-12-10). Such boxes are saved as spans that keep their
// class, their style and the way they were laid out, so the paragraph still holds its words. Other platforms only for now.
export function keepInParagraphs() {
  let n = 0;
  for (const p of document.querySelectorAll('p')) for (const d of [...p.querySelectorAll('div')]) {
    const s = document.createElement('span'), disp = getComputedStyle(d).display;
    for (const a of [...d.attributes]) s.setAttribute(a.name, a.value);
    if (!d.style.display) s.style.display = disp;
    while (d.firstChild) s.appendChild(d.firstChild);
    d.replaceWith(s); n++;
  }
  return n;
}

// A number the site's own code rewrites when the page opens: a figure that counts up to its value, or one written
// again with separators ("8000" in the page as sent, "8.000" once counted). The copy keeps that code, and run a second
// time on the finished text it read "8.000" as 8 and left "8,0" (Curia Consulting's figures, Webflow round 2,
// 2026-12-10). The number as the page was sent is noted on the element, for the build to start the copy from.
// Paired by tag and first class name, in page order, only where the page still has as many such numbers as it was sent with.
export function noteCountedNumbers(html) {
  const isNum = (t) => t.length <= 16 && /^[+\-\u2212~<>\u2248]?\s*\d[\d.,\s\u00a0'\u2019]*\s*[%+kKmMxX]?\+?$/.test(t);
  const key = (e) => e.tagName + '.' + (typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '');
  // The outermost element whose whole text is the number: the code may rewrite what is inside it (Curia's "<p>8000</p>"
  // inside the counted box became bare text).
  const holders = (root) => { const m = new Map(); for (const e of root.querySelectorAll('body *')) { if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TEXTAREA|SELECT|SVG)$/i.test(e.tagName) || e.closest('svg,script,style,noscript,template,select')) continue; const t = e.textContent.trim(); if (!isNum(t) || (e.parentElement && e.parentElement.textContent.trim() === t)) continue; const k = key(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return m; };
  const was = holders(new DOMParser().parseFromString(html, 'text/html')), now = holders(document);
  let n = 0;
  for (const [k, a] of was) {
    const b = now.get(k); if (!b || b.length !== a.length) continue;
    a.forEach((e, i) => { const t0 = e.textContent.trim(), t1 = b[i].textContent.trim(); if (t0 !== t1) { b[i].setAttribute('data-pv-num0', t0); n++; } });
  }
  return n;
}

// A number the site's code counts up in front of the visitor: a figure that starts at nought when its section comes
// into view and runs up to its value over a few seconds. Where the copy does not keep that code the figure simply stood
// there at its end value (Jubilee Housing's four figures, drawn by an add-on, gap row 221). COUNT_INIT, in the page
// before its scripts, keeps the texts each all-number element went through with their times; noteCountUps, when the
// layout is saved, marks the ones that counted (data-pv-count: the text it started from, how long it took, and a few
// points of its pace), for the copy to count again with our own code (build.mjs COUNT_SCRIPT). No platform knowledge:
// any element whose whole text is a number that passes through four or more rising or falling values.
export const COUNT_INIT = () => {
  if (window.__pvCount) return;
  const isNum = (t) => t.length > 0 && t.length <= 16 && /^[+\-−~<>≈$€£]?\s*\d[\d.,\s '’]*\s*[%+kKmMxX]?\+?$/.test(t);
  const C = window.__pvCount = { seen: new Map(), first: new Map(), isNum };
  const note = (n, old) => {
    let e = n && n.nodeType === 3 ? n.parentElement : n;
    // The outermost element whose whole text is the number.
    for (let k = 0; e && k < 3; k++) { const t = (e.textContent || '').trim(); if (!isNum(t)) { e = null; break; } const p = e.parentElement; if (p && (p.textContent || '').trim() === t && p !== document.body) e = p; else break; }
    if (!e || !e.isConnected) return;
    const t = e.textContent.trim(); let l = C.seen.get(e); if (!l) { if (C.seen.size > 200) return; C.seen.set(e, l = []); }
    // What it read before its first change, kept apart from the run of values (noteCountUps sets a page counter back to it).
    if (old != null && !C.first.has(e) && isNum(String(old).trim())) C.first.set(e, String(old).trim());
    if ((!l.length || l[l.length - 1][1] !== t) && l.length < 400) l.push([performance.now(), t]);
  };
  const start = () => new MutationObserver((ms) => { for (const m of ms) { try { note(m.target, m.type === 'characterData' ? m.oldValue : m.removedNodes.length === 1 && m.removedNodes[0].nodeType === 3 ? m.removedNodes[0].data : null); for (let k = 0; k < m.addedNodes.length && k < 8; k++) note(m.addedNodes[k]); } catch (e) {} } }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, characterDataOldValue: true });
  if (document.documentElement) start(); else document.addEventListener('readystatechange', start, { once: true });
};
export function noteCountUps(pagers) {
  const C = window.__pvCount; if (!C) return 0;
  const val = (t) => { const m = t.replace(/[\s '’]/g, '').match(/\d[\d.,]*/); if (!m) return NaN; let d = m[0]; const last = Math.max(d.lastIndexOf('.'), d.lastIndexOf(',')); if (last >= 0 && d.length - last - 1 !== 3) d = d.slice(0, last).replace(/[.,]/g, '') + '.' + d.slice(last + 1); else d = d.replace(/[.,]/g, ''); return parseFloat(d); };
  let n = 0;
  for (const [e, l] of C.seen) {
    if (!e.isConnected) continue;
    // "17 / 31" under a row of cards is where the row stands, not a figure counted up: the site's code rewrote it as our
    // recorder moved the row, the moves read as a count from 18 to 31 over seven seconds, and Steeltown Garage's phone
    // copy counted its page number up on arrival and then stood at "31 / 31" over a row on its first card; two more
    // counters, moved too few times to read as counting, were saved at 17 and 9 (Shopify round 5, 2026-12-25). A
    // number whose box reads "N / M" or "N of M" with it is never a count-up, and as the rows are back on their
    // first card when the page is saved, it is set back to the first value it showed. Other platforms.
    // PRESERVE_OFF=countNotPager
    if (pagers) {
      let box = null; for (let a = e.parentElement, k = 0; a && a !== document.body && k < 2; a = a.parentElement, k++) { if (/^\d+\s*(\/|of)\s*\d+$/i.test((a.textContent || '').replace(/\s+/g, ' ').trim())) { box = a; break; } }
      if (box) {
        const now = e.textContent.trim(), first = (C.first && C.first.get(e)) || l[0][1];
        if (first !== now && C.isNum(first) && !e.children.length && (box.textContent || '').trim().startsWith(now)) {
          e.textContent = first;
          for (let a = e; a && a !== box.parentElement; a = a.parentElement) { const al = a.getAttribute('aria-label'); if (al && new RegExp('\\b' + now + '\\b').test(al)) a.setAttribute('aria-label', al.replace(new RegExp('\\b' + now + '\\b'), first)); }
        }
        continue;
      }
    }
    if (l.length < 4 || e.closest('[data-pv-count]') || e.querySelector('[data-pv-count]')) continue;
    const end = e.textContent.trim(); if (!C.isNum(end) || end !== l[l.length - 1][1]) continue;
    // The run that ended at the value the page shows now: back from the last text while each step keeps going the same way
    // and no step waits longer than a second and a half.
    const vEnd = val(end); let i = l.length - 1; const dir = Math.sign(vEnd - val(l[i - 1][1])); if (!dir) continue;
    while (i > 0 && Math.sign(val(l[i][1]) - val(l[i - 1][1])) === dir && l[i][0] - l[i - 1][0] < 1500) i--;
    const run = l.slice(i); if (run.length < 4) continue;
    // Set to its start when the page opened and left there until it came into view: that start is where it counts from.
    let from = i > 0 && Math.sign(val(run[0][1]) - val(l[i - 1][1])) === dir ? l[i - 1][1] : run[0][1];
    // A counter's first step can land a hair under nought and be written "-0": nought it is, without the sign.
    if (val(from) === 0 && /^[-−]/.test(from) && !/^[-−]/.test(end)) from = from.replace(/^[-−]\s*/, '');
    const ms = Math.round(run[run.length - 1][0] - run[0][0]), v0 = val(from); if (ms < 200 || ms > 15000 || !isFinite(v0) || !isFinite(vEnd) || v0 === vEnd) continue;
    // Its pace: where it stood at each tenth of the time, as a share of the way.
    const at = (f) => { const t = run[0][0] + ms * f; let k = 0; while (k < run.length - 1 && run[k + 1][0] <= t) k++; return Math.round((val(run[k][1]) - v0) / (vEnd - v0) * 1000) / 1000; };
    e.setAttribute('data-pv-count', JSON.stringify({ f: from, ms, p: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => at(k / 10)) })); n++;
  }
  return n;
}

// Text the site's own code splits into lines, words or letters when the page opens (SplitType, GSAP SplitText, hand
// written): the copy keeps that code, and run a second time on its own output it wrapped every line in a second line
// box, which then took the look meant for the first (Greater Studio's headings and intro, 11% of the desktop page
// different; Webflow round 2, 2026-12-10). The element's inside as the page was sent is noted on it, for the build to
// start the copy from. Only plain text elements: words and simple inline marks as sent, the same words now, and more
// boxes around them. Paired by tag, first class name and the words themselves.
export function noteSplitText(html) {
  const key = (e) => e.tagName + '.' + (typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '');
  const words = (e) => e.textContent.replace(/\s+/g, '');
  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TEXTAREA|SELECT|SVG|HTML|HEAD|BODY)$/i;
  const each = function* (root) { for (const e of root.querySelectorAll('body *')) if (!SKIP.test(e.tagName) && !e.closest('svg,script,style,noscript,template,select')) yield e; };
  const plain = (e) => [...e.querySelectorAll('*')].every((c) => /^(SPAN|STRONG|EM|B|I|U|P|BR|SUP|SUB|SMALL|MARK)$/.test(c.tagName) && ![...c.attributes].some((a) => /^(href|src|on)/i.test(a.name)));
  const tags = (x) => { const c = {}; for (const d of x.querySelectorAll('*')) c[d.tagName] = (c[d.tagName] || 0) + 1; return c; };
  // Known by its tag, first class name and words: the same text may stand in the page more often now than as sent
  // (a row of cards the site's code copies to go round).
  const was = new Map();
  for (const e of each(new DOMParser().parseFromString(html, 'text/html'))) { const w = words(e); if (!w || w.length > 2000 || !plain(e)) continue; const k = key(e) + '|' + w; if (!was.has(k)) was.set(k, e); }
  let n = 0;
  for (const l of each(document)) {
    const w = words(l); if (!w || w.length > 2000) continue;
    const e = was.get(key(l) + '|' + w); if (!e || l.closest('[data-pv-split0]')) continue;
    // What was added is boxes only.
    const t0 = tags(e), t1 = tags(l); let extra = 0, ok = true;
    for (const t of Object.keys({ ...t0, ...t1 })) { const d = (t1[t] || 0) - (t0[t] || 0); if (d < 0 || (d > 0 && !/^(DIV|SPAN)$/.test(t))) { ok = false; break; } extra += d; }
    if (!ok || !extra) continue;
    l.setAttribute('data-pv-split0', e.innerHTML); n++;
  }
  return n;
}

export { LATE_STARTS, lateStarts };

// Our marks (data-pv-*) on the page, each with where its element sits (child numbers from the body down), so that
// they can be put back on a part the site has drawn again in the same place (see keepMarks where the presses run).
export function noteMarks() {
  const L = window.__pvMarks = [];
  // (Also used by the press recorder for the parts it numbers while it runs: interact.mjs.)
  const note = window.__pvNote = (e) => {
    const path = []; for (let x = e; x && x !== document.body; x = x.parentElement) path.unshift(Array.prototype.indexOf.call(x.parentElement ? x.parentElement.children : [], x));
    return { e, path, tag: e.tagName, cls: e.getAttribute('class') || '', lab: (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), at: [...e.attributes].filter((a) => a.name.startsWith('data-pv-')).map((a) => [a.name, a.value]) };
  };
  // (And the classes of each marked part and of what holds it, as they stand now: restoreMarks tells by them what the
  // site took off an element before throwing it away.)
  const C = window.__pvMarkCls = new Map();
  for (const e of document.body.querySelectorAll('*')) if ([...e.attributes].some((a) => a.name.startsWith('data-pv-'))) { L.push(note(e)); for (let x = e; x && x !== document.body && !C.has(x); x = x.parentElement) C.set(x, x.getAttribute('class') || ''); }
  return L.length;
}
// A carousel that fills its row with copies of its cards makes them anew when the window changes width, and a copy
// made after the slideshow was recorded carries the card's own number in the record: one site's projects carousel
// came out with a second set of its three cards, numbered like the first, and our player moved the copies instead,
// so one card's picture and words lay over another's (spot check 4 rerun, 2026-12-23; the cure of 2026-12-19 covered
// only copies made during the first tour of widths). The parts numbered when the recording ended are stamped
// (stampGalleryParts); of two parts with one number in one slideshow, the unstamped one is a copy made since: it was
// not on the page as it stood, so it is saved hidden and without the original's marks. Where neither or both are
// stamped nothing is touched. PRESERVE_OFF=galleryMarkCopies
export function stampGalleryParts() { for (const e of document.querySelectorAll('[data-pv-gi]')) e.__pvGi = 1; }
export function dropMarkCopies() {
  let k = 0;
  for (const g of document.querySelectorAll('[data-pv-gal]')) {
    const by = new Map();
    for (const e of g.querySelectorAll('[data-pv-gi]')) { if (e.closest('[data-pv-gal]') !== g || e.hasAttribute('data-pv-ws-born')) continue; const n = e.getAttribute('data-pv-gi'); if (!by.has(n)) by.set(n, []); by.get(n).push(e); }
    for (const L of by.values()) {
      if (L.length < 2 || L.filter((e) => e.__pvGi).length !== 1) continue;
      for (const e of L) { if (e.__pvGi) continue;
        e.style.setProperty('display', 'none', 'important'); e.setAttribute('data-pv-ws-born', ''); k++;
        for (const x of [e, ...e.querySelectorAll('[data-pv-gi],[data-pv-at]')]) { x.removeAttribute('data-pv-gi'); x.removeAttribute('data-pv-at'); } }
    }
  }
  return k;
}
export function restoreMarks(how = true) {
  const [keepNew, over] = Array.isArray(how) ? how : [how, true];
  const L = window.__pvMarks || []; delete window.__pvMarks;
  // What was on the page when the marks were noted and still is.
  const stayed = new Set(L.filter((m) => m.e.isConnected).map((m) => m.e));
  const C0 = window.__pvMarkCls || new Map(); delete window.__pvMarkCls;
  let gone = 0, back = 0;
  const firstCls = (c) => String(c).trim().split(/\s+/)[0] || '';
  // The part the site drew again comes back with the look it had, not only our marks: its new elements start from the
  // site's first state (eNavvi, 2026-12-22: React drew a section again after a press without the class its own scroll
  // watcher had added, so the section was saved see-through and stayed empty in the copy, though our entrance mark
  // was put back). Old and new are walked side by side while their elements match, and each new one takes the old
  // one's classes and written styles.
  const walked = new Set(), at = (path) => { let x = document.body; for (const i of path) { x = x && x.children[i]; if (!x) break; } return x; };
  const same = (a, b) => a.tagName === b.tagName && firstCls(a.getAttribute('class') || '') === firstCls(b.getAttribute('class') || '');
  const walk = (o, n) => {
    if (!same(o, n)) return;
    // (A class the old element had when the marks were noted, lost before the site threw it away, and that the new
    // one carries, is the site's own word about the part and stays: an Instagram row's app takes "…--scrollable" off
    // the old row as it empties it and sets it on the new one once the posts are in; with the old one's classes
    // written over the new, the row's arrows stayed see-through in the copy. Little Cup Coffee, Shopify working set
    // 2026-12-22. PRESERVE_OFF=redrawKeepsNew, passed in as keepNew.)
    for (const a of ['class', 'style']) { let v = o.getAttribute(a);
      if (a === 'class' && keepNew && C0.has(o)) { const have = (v || '').split(/\s+/).filter(Boolean), nw = (n.getAttribute('class') || '').split(/\s+/), add = C0.get(o).split(/\s+/).filter((c) => c && !have.includes(c) && nw.includes(c)); if (add.length) v = [...have, ...add].join(' '); }
      if (v === null) n.removeAttribute(a); else if (n.getAttribute(a) !== v) n.setAttribute(a, v); }
    if (o.children.length === n.children.length) for (let i = 0; i < o.children.length; i++) walk(o.children[i], n.children[i]);
  };
  for (const m of L) {
    if (m.e.isConnected) continue;
    let r = m.e, k = 0; while (r.parentElement) { r = r.parentElement; k++; }
    if (walked.has(r) || k >= m.path.length) continue; walked.add(r);
    const x = at(m.path.slice(0, m.path.length - k)); if (x && x !== r) walk(r, x);
  }
  for (const m of L) {
    if (m.e.isConnected) continue; gone++;
    let x = at(m.path), own = true;
    // The same kind of element in the same place (its first class name the same: the rest can be state the page
    // changes as it is scrolled or pointed at).
    // (Or the wrapper is gone and its only child stands in its place: Framer draws a part first inside a wrapper of
    // the server's and later, once its script has the page, without one. Billow's 1440 picture label lost its "other
    // widths" mark that way and showed beside the 1024 one.)
    const kid = m.e.children.length === 1 ? m.e.children[0] : null;
    if (!x || (!(x.tagName === m.tag && firstCls(x.getAttribute('class') || '') === firstCls(m.cls)) && !(kid && same(kid, x)))) {
      // Else, where the page was drawn again with its parts in other places, the one element anywhere of the same kind,
      // with the same class names and the same label or words, that has no mark of ours yet. Altos Labs' page was drawn
      // again after its menu links had switched pages in place and back: 17 of its 33 marks found nothing in their
      // old places, its phone menu button among them, and the copy's menu did nothing (custom-built sites, round 2,
      // 2026-12-22).
      x = null; own = false;
      if (m.lab || m.at.some(([n]) => n === 'data-pv-at')) {
        const lab = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        let c = []; try { c = [...document.getElementsByTagName(m.tag)].filter((e) => (e.getAttribute('class') || '') === m.cls && lab(e) === m.lab && ![...e.attributes].some((a) => a.name.startsWith('data-pv-'))); } catch {}
        if (c.length === 1) x = c[0];
      }
      if (!x) continue;
    }
    // A carousel that fills its row with copies of its cards throws the copies away at each change of width and
    // makes them anew FROM the cards, so each new copy comes with the number and place of the card it was made from,
    // not those of the copy it replaces. The marks then read "there already", nothing was put back, and the new
    // copies, numbered like the cards, were hidden as duplicates: a gliding row of sixteen was left with six, stood
    // still and showed a gap (monmariagedigital.fr, two Splide rows, Webflow clean test, 2026-12-26). A new element
    // that stands in a thrown-away one's own place takes that one's number and place in its gallery over whatever it
    // came with, and shows again if it was hidden as new. PRESERVE_OFF=marksOverCopies
    const fresh = over && own && !stayed.has(x);
    let any = false; for (const [n, v] of m.at) if (!x.hasAttribute(n) || (fresh && (n === 'data-pv-gi' || n === 'data-pv-at') && x.getAttribute(n) !== v)) { x.setAttribute(n, v); any = true; }
    if (fresh && x.hasAttribute('data-pv-ws-born') && !m.at.some(([n]) => n === 'data-pv-ws-born') && m.at.some(([n]) => n === 'data-pv-gi')) { x.removeAttribute('data-pv-ws-born'); x.style.removeProperty('display'); if (!x.getAttribute('style')) x.removeAttribute('style'); any = true; }
    if (any) back++;
  }
  // A silent film the site played (markPlayedVideos) keeps what starts it in the copy.
  for (const v of document.querySelectorAll('video[data-pv-played]')) for (const a of ['autoplay', 'muted', 'playsinline']) if (!v.hasAttribute(a)) v.setAttribute(a, '');
  return { marks: L.length, gone, back };
}
// A recorded gallery whose inside the site built anew, in another shape, while the window went through other widths.
// An Instagram feed add-on rests on a phone as one view of twelve tiles; its first "next" turns it into a looped
// slider of two-tile views, which is what the gallery recorder marks; at each width of the tour it throws all of
// that away and lays the one view out again. The marks then sat on elements that were gone, restoreMarks wrote the
// thrown-away row's width and place (as they stood at the narrowest width) onto the new row, and the tiles that came
// back were hidden as "born during the tour": the copy showed an empty band (antonisdakonderhoud.nl phone, Webflow
// working set, 2026-12-24). Where fewer than half of a gallery's marked slides are still there, or stand again as
// the same kind of element in the same place, the recording no longer describes what is on the page: the part is
// saved as the site now shows it, without the gallery's marks, its thrown-away parts are left out of what
// restoreMarks puts back, and what the tour hid inside it shows again. noteGalleries runs before the tour (after
// noteMarks), dropRebuiltGalleries after it and before restoreMarks. PRESERVE_OFF=galleryRebuilt
export function noteGalleries() {
  const note = window.__pvNote; if (!note) return 0;
  const G = window.__pvGalNote = [...document.querySelectorAll('[data-pv-gal]')].map((g) => ({ g, p: note(g).path, s: [...g.querySelectorAll('[data-pv-gi]')].map(note) }));
  return G.length;
}
export function dropRebuiltGalleries() {
  const G = window.__pvGalNote || []; delete window.__pvGalNote;
  const firstCls = (c) => String(c).trim().split(/\s+/)[0] || '';
  const at = (path) => { let x = document.body; for (const i of path) { x = x && x.children[i]; if (!x) break; } return x; };
  let n = 0;
  for (const { g, p, s } of G) {
    if (s.length < 2) continue;
    // (The gallery's own box can be among what was thrown away: the part that stands in its place is the one treated.)
    const gx = g.isConnected ? g : at(p); if (!gx || gx === document.body) continue;
    const there = s.filter((m) => { if (m.e.isConnected) return true; const x = at(m.path); return !!x && x.tagName === m.tag && firstCls(x.getAttribute('class') || '') === firstCls(m.cls); }).length;
    if (there * 2 >= s.length) continue;
    n++;
    let id = null; try { id = JSON.parse(g.getAttribute('data-pv-gal')).id; } catch {}
    const own = (v) => id != null && (String(v) === String(id) || String(v).startsWith(id + ':'));
    if (window.__pvMarks) window.__pvMarks = window.__pvMarks.filter((m) => m.e.isConnected || !((m.path.length >= p.length && p.every((v, i) => m.path[i] === v)) || m.at.some(([k, v]) => /^data-pv-gal-/.test(k) && own(v))));
    for (const x of document.body.querySelectorAll('[data-pv-gal-next],[data-pv-gal-prev],[data-pv-gal-pick],[data-pv-gal-track],[data-pv-gal-lab],[data-pv-gal-mark],[data-pv-gal-turn]'))
      for (const a of [...x.attributes]) if (/^data-pv-gal-/.test(a.name) && (gx.contains(x) || own(a.value))) x.removeAttribute(a.name);
    for (const x of [gx, ...gx.querySelectorAll('*')]) {
      for (const a of ['data-pv-gal', 'data-pv-gi', 'data-pv-cur']) x.removeAttribute(a);
      if (x.hasAttribute('data-pv-ws-born')) { x.removeAttribute('data-pv-ws-born'); x.style.removeProperty('display'); if (!x.getAttribute('style')) x.removeAttribute('style'); }
    }
  }
  return n;
}
// A play button that stands beside one film (a card with a silent film and a small round "Play media" button: the
// site's script starts and stops the film on a press). Our presses leave such buttons alone, the script is gone, and
// in the copy the press did nothing: eight of them on Mini Mad Things' phone page (Shopify working set, 2026-12-23).
// The button is marked data-pv-vplay and its film data-pv-vbtn for the copy's stand-in (build.mjs PLAYBTN_SCRIPT),
// which starts and stops the film. Only a button whose own words say play, not one a recorded press already
// answers, with exactly one film in the nearest holder that has any (three levels up at most), a film with an
// address that does not start by itself and shows no controls of its own. Returns the films' addresses, fetched
// where the capture has not seen them. Not on Squarespace until a site check. PRESERVE_OFF=playButtonFilms
export function markPlayButtons() {
  const out = [];
  const says = (b) => /^\s*play\b/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent || '');
  // A film of the same row that was already running when the page was saved (the capture's own passes had started it,
  // and it is saved to start by itself) keeps its button too, where the button is one of a kind with buttons tied
  // above: three of Mini Mad Things' nine cards were saved that way, their small "Play media" buttons stood there
  // with nothing behind them, and the check held the copy for them (round 5, 2026-12-25). A lone button beside a
  // film that starts by itself is still left alone: it may open something else. PRESERVE_OFF=playButtonKin
  // (window.__pvNoPlayKin)
  const kinds = new Set(), later = [];
  const all = [...document.querySelectorAll('button, [role="button"]')];
  all.push(null);
  for (let bi = 0; bi < all.length; bi++) {
    const b = all[bi];
    if (b === null) { if (!window.__pvNoPlayKin) for (const k of later) if (kinds.has(k.b.className)) all.push(Object.assign(k.b, { __pvKin: 1 })); later.length = 0; continue; }
    if (b.hasAttribute('data-pv-vplay')) continue;
    if (b.hasAttribute('data-pv-at') || b.hasAttribute('data-pv-film-b') || b.closest('[data-pv-film],[data-pv-film-on]') || !says(b)) continue;
    let h = b, vs = [];
    for (let i = 0; i < 3 && h.parentElement && !vs.length; i++) { h = h.parentElement; vs = [...h.querySelectorAll('video')]; }
    if (vs.length !== 1) continue;
    const v = vs[0];
    const kin = b.__pvKin; delete b.__pvKin;
    // (A film that plays while it is in view because it arrived late, settleHoverVideos, keeps its button: a press
    // stops and starts it as on the live page. The button the site hid stays hidden there: the film plays by itself.)
    const inView = v.getAttribute('data-pv-vio') === 'w';
    if (v.controls || (v.hasAttribute('data-pv-vio') && !inView) || v.hasAttribute('data-pv-vhov') || v.hasAttribute('data-pv-film-v')) continue;
    if (!kin && (v.hasAttribute('autoplay') || v.hasAttribute('data-pv-played'))) { if (b.className) later.push({ b }); continue; }
    const src = v.getAttribute('src') || v.querySelector('source[src]')?.getAttribute('src'); if (!src) continue;
    let u; try { u = new URL(src, location.href); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    b.setAttribute('data-pv-vplay', ''); v.setAttribute('data-pv-vbtn', ''); v.setAttribute('playsinline', '');
    kinds.add(b.className);
    if (kin) { if (b.style.display === 'none') b.setAttribute('data-pv-vplay', 'h'); if (!out.includes(u.href)) out.push(u.href); continue; }
    // A button the site's script hid once its film had loaded, while the film stands still: a visitor arriving sees the
    // button over the film's first picture, and without it the copy has nothing to press (all nine on Mini Mad Things'
    // phone page were saved with display none in their own style, 2026-12-25). It is shown again, and marked so the
    // stand-in hides it while the film plays. PRESERVE_OFF=playButtonShown (window.__pvNoPlayShown)
    // (Nor is a button shown that the site already kept hidden when the visitor arrived, noteFilmsAtRest: the first
    // two of the same nine films are on the page from the start, held still, with only their small button showing.)
    if (b.style.display === 'none' && (inView || b.__pvRestHid)) { b.removeAttribute('data-pv-vplay'); continue; }
    // (Nor where the film has another play button that shows: the site put the hidden one away for that one. The
    // same nine films again: one whose film was on the page at arrival but whose large button the site hid a moment
    // later was saved with the large button back over it, beside its small one; the live page never shows it there.
    // PRESERVE_OFF=playButtonOther, window.__pvNoPlayOther)
    if (!window.__pvNoPlayOther && b.style.display === 'none' && [...h.querySelectorAll('button, [role="button"]')].some((o) => o !== b && says(o) && o.style.display !== 'none' && o.getClientRects().length > 0)) { b.removeAttribute('data-pv-vplay'); continue; }
    if (!window.__pvNoPlayShown && b.style.display === 'none' && v.paused) { b.style.removeProperty('display'); if (!b.getAttribute('style')) b.removeAttribute('style'); b.setAttribute('data-pv-vplay', 'h'); }
    if (!out.includes(u.href)) out.push(u.href);
  }
  return out;
}
// A film a loader empties while it is out of the window: the loader takes the film's address off the element when it
// leaves the window and puts it back when it returns, keeping it in "data-src" meanwhile (an Instagram feed app's row
// of twenty short films). The page is saved with most of them out of the window, so each was an empty box in the
// copy: no address, no picture, nothing playing, and the row read as "stays empty as you scroll" (Little Cup Coffee,
// Shopify round 4, 2026-12-22). A film with no address of its own and one kept beside it gets that address back for
// the copy. One the site played while it was in the window plays in the copy (markPlayedVideos has marked it); the
// others show their first frame. Returns the addresses put back. Not on Squarespace until a site check.
// (likeToo: whether likePlayedFilms is on, or [that, whether playedAddressFirst is on]: page.evaluate hands over one value.)
// The address the browser played wins over data-src where it noted one, from data-src or another data-src-* beside it:
// a loader that picks a lighter film on a phone (data-src-lite) played that one, and data-src named the full film, too
// large to fetch whole, so the copy's phone story films stood empty and still (Boom Supersonic, custom-built sites,
// round 11, 2026-12-26). Other platforms only. PRESERVE_OFF=playedAddressFirst
export function fillEmptiedVideos(opt) {
  const likeToo = Array.isArray(opt) ? opt[0] : opt, playedFirst = Array.isArray(opt) ? opt[1] : false;
  const out = [], P = window.__pvPlayedSrc;
  for (const v of document.querySelectorAll('video[data-src]')) {
    if (v.getAttribute('src') || v.querySelector('source[src]')) continue;
    let u; try { u = new URL(v.getAttribute('data-src'), location.href); } catch { continue; }
    if (playedFirst && P) {
      let k = null; for (const [h, l] of P) if (/^https?:/.test(h) && l.includes(v)) { k = h; break; }
      if (!k) for (const at of v.attributes) if (/^data-src/.test(at.name)) { try { const h = new URL(at.value, location.href).href; if (P.has(h)) { k = h; break; } } catch {} }
      if (k) u = new URL(k);
    }
    if (!/^https?:$/.test(u.protocol)) continue;
    v.setAttribute('src', u.href); v.setAttribute('data-pv-vsrc', '');
    if (!v.hasAttribute('autoplay') && (v.getAttribute('preload') || 'none') === 'none') v.setAttribute('preload', 'metadata');
    if (!out.includes(u.href)) out.push(u.href);
  }
  // Such a loader plays whichever of its films are in the window and stops the rest, so "the ones the site played"
  // are only those that happened to be in the window when we looked: the row, back at its start when saved, then
  // showed three still films where the live page plays three, and three playing ones off to the side (Little Cup
  // Coffee again, "a video that plays on the live page doesn't"). Where one of a loader's films was played silently,
  // all its like (same tag, class and parent class) play while they are in the window: marked data-pv-vio for the
  // copy's script (build.mjs VIO_SCRIPT), without an "autoplay" that would start ten films at once.
  const kind = (v) => v.className + '|' + (v.parentElement ? v.parentElement.className : '');
  const played = new Map(); for (const v of document.querySelectorAll('video[data-src][data-pv-played]')) if (!played.has(kind(v))) played.set(kind(v), v);
  if (played.size) for (const v of document.querySelectorAll('video[data-src]')) {
    const like = played.get(kind(v)); if (!like) continue;
    v.setAttribute('data-pv-vio', ''); v.removeAttribute('autoplay'); v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    if (like.loop) v.setAttribute('loop', ''); if ((v.getAttribute('preload') || 'none') === 'none') v.setAttribute('preload', 'metadata');
  }
  // The same for a row of silent looping films with no controls of which the site plays the ones in view and leaves
  // the rest for a visitor to start: by the time the page is saved our passes have brought every one of them in,
  // their play buttons are gone, and only those that happened to play are marked. The others stood still in the copy
  // with nothing to press (Mini Mad Things' nine product films, six of them still: "pressing play moves it on the
  // live page, not in the copy", Shopify working set, 2026-12-23). Three or more of a kind with one played: the
  // unplayed ones play while they are in the window. PRESERVE_OFF=likePlayedFilms (the caller passes it)
  if (likeToo) {
    const groups = new Map();
    for (const v of document.querySelectorAll('video')) { if (v.hasAttribute('data-pv-film-v') || v.hasAttribute('data-pv-vhov')) continue; const k = kind(v); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
    for (const g of groups.values()) {
      if (g.length < 3 || !g.some((v) => v.hasAttribute('data-pv-played'))) continue;
      for (const v of g) {
        if (v.hasAttribute('data-pv-played') || v.hasAttribute('data-pv-vio') || v.hasAttribute('autoplay') || v.controls || !v.loop || !(v.muted || v.hasAttribute('muted'))) continue;
        if (!(v.getAttribute('src') || v.querySelector('source[src]'))) continue;
        v.setAttribute('data-pv-vio', ''); v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        if ((v.getAttribute('preload') || 'none') === 'none') v.setAttribute('preload', 'metadata');
        // Its file may never have been asked for: fetched with the others where the capture has not seen it.
        try { const u = new URL(v.getAttribute('src') || v.querySelector('source[src]').getAttribute('src'), location.href); if (/^https?:$/.test(u.protocol) && !out.includes(u.href)) out.push(u.href); } catch { /* as it is */ }
      }
    }
  }
  return out;
}
// A rule a script adds to the page (insertRule; how styled-components and other CSS-in-JS tools write theirs) can
// only be read back as the browser words it, and the browser words nothing for a shorthand that uses a named value
// when a longhand of it follows: "animation: scroll var(--d) linear infinite; animation-play-state: var(--p)" reads
// back as "animation-name: ; animation-duration: ; …", so the saved rule had no animation at all and a logo row that
// scrolls on the live site stood still in the copy (the same for "background: var(--bg); background-size: cover" and
// "margin: var(--m); margin-top: 0"). The rule's own words are noted as it is added, before the page's scripts run,
// for snapshotDom to use where the read-back has such holes.
export const RULE_INIT = () => {
  const src = new WeakMap();
  try { Object.defineProperty(window, '__pvRuleSrc', { value: src }); } catch { return; }
  for (const proto of [window.CSSStyleSheet && CSSStyleSheet.prototype, window.CSSGroupingRule && CSSGroupingRule.prototype]) {
    if (!proto || !proto.insertRule) continue;
    const ins = proto.insertRule;
    proto.insertRule = function (text) {
      const at = ins.apply(this, arguments);
      try { if (typeof text === 'string' && text.includes('var(')) { const r = this.cssRules[at]; if (r) src.set(r, text); } } catch {}
      return at;
    };
  }
};
// A Swiper row that does not play by itself is saved on the slide the site opens on. Our recorders step it and press
// its dots, and Gensler's hero, a looping row with no timer, was left on its third slide: every copy opened there,
// at every width, while the live page stays on its first (custom-built sites, round 9, 2026-12-25). Swiper moves a
// looping row on the next frame, so the move is waited for. Returns how many rows were put back. Other platforms
// only. PRESERVE_OFF=swiperFirstSlide
export async function swipersToFirst() {
  let n = 0;
  for (const el of document.querySelectorAll('.swiper, .swiper-container, .swiper-initialized, .swiper-container-initialized')) {
    const w = el.swiper; if (!w || !w.params || w.destroyed) continue;
    const p = w.params, a = p.autoplay, on = a && (a === true || a.enabled !== false), first = Number.isFinite(+p.initialSlide) ? +p.initialSlide : 0;
    if (on || !Number.isFinite(w.realIndex)) continue;
    // A row that stands on its first slide while another still carries the mark of the one that shows: undoing a press
    // puts the page's class names back without the row's own code knowing. The copy opens on the marked slide, so Murs
    // du Temps' collection row opened two items along, at its end, with nowhere to be dragged (Shopify, 2026-12-27).
    // The row writes its marks again. window.__pvNoSwMarks switches it off (PRESERVE_OFF=swiperMarksAgree)
    if (w.realIndex === first) {
      const now = w.slides && w.slides[w.activeIndex];
      if (!window.__pvNoSwMarks && now && !p.virtual?.enabled && typeof w.updateSlidesClasses === 'function' && !now.classList.contains('swiper-slide-active') && el.querySelector('.swiper-slide-active')) { try { w.updateSlidesClasses(); n++; } catch {} }
      continue;
    }
    try { if (p.loop && typeof w.slideToLoop === 'function') w.slideToLoop(first, 0, false); else w.slideTo(first, 0, false); } catch { continue; }
    for (let k = 0; k < 10 && w.realIndex !== first; k++) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    if (w.realIndex === first) n++;
  }
  return n;
}
// A picture that has loaded and still says it is loading. Themes keep such a mark on a picture until its file is in
// (class "is-loading", on it and on the frame around it, which draws a grey stand-in over it) and take it off when the
// browser says "loaded". Pictures first shown by a press load while the press stands, and undoing the press wrote the
// mark back: the four photos in Girlfriend's phone menu were saved as grey boxes (Shopify working set, 2026-12-28).
// The picture says "loaded" once more, and the site's own code takes its marks off. PRESERVE_OFF=loadMarksAgain
export function loadMarksAgain() {
  let n = 0;
  for (const i of document.images) {
    if (!i.complete || i.naturalWidth < 3 || ![...i.classList].some((c) => /(^|[-_])loading$/i.test(c))) continue;
    try { i.dispatchEvent(new Event('load')); } catch {}
    if (![...i.classList].some((c) => /(^|[-_])loading$/i.test(c))) n++;
  }
  return n;
}
// The same for a picture not asked for yet: one inside a shut menu loads as the menu opens, and the site's code then takes
// the mark off the frame round it. In the copy the browser still loads it, but nobody takes the mark off, and Cober's
// menu opened with blank photos (Shopify held-back stores, 2026-12-30). A frame that says "loading" where another of its
// kind on the page says "loaded" is given that one's word for it, and its picture too. PRESERVE_OFF=frameLoadMarks
export function frameLoadMarks() {
  const kind = (e) => e.tagName + ' ' + [...e.classList].filter((c) => !/(^|[-_])load(ing|ed)$/i.test(c)).sort().join(' ');
  const pic = (e) => [...e.children].find((x) => x.tagName === 'IMG' || x.tagName === 'PICTURE'), img = (e) => { const x = pic(e); return x && (x.tagName === 'IMG' ? x : x.querySelector('img')); };
  const frames = [...document.querySelectorAll('[class*="loading" i],[class*="loaded" i]')].filter((e) => e.tagName !== 'IMG' && img(e)), done = new Map(); let n = 0;
  for (const e of frames) if ([...e.classList].some((c) => /(^|[-_])loaded$/i.test(c)) && ![...e.classList].some((c) => /(^|[-_])loading$/i.test(c)) && img(e).complete && img(e).naturalWidth > 2 && !done.has(kind(e))) done.set(kind(e), e);
  for (const e of frames) {
    const like = done.get(kind(e)), i = img(e); if (!like || !(i.getAttribute('src') || i.getAttribute('srcset')) || (i.complete && !i.naturalWidth)) continue;
    let hit = 0; for (const c of [...e.classList]) if (/(^|[-_])loading$/i.test(c)) { const to = c.replace(/ing$/i, 'ed'); if (!like.classList.contains(to)) continue; e.classList.remove(c); e.classList.add(to); hit = 1; }
    if (hit) { n++; for (const c of img(like).classList) if (/(^|[-_])loaded$/i.test(c)) i.classList.add(c); }
  }
  return n;
}
// One mark in a row of dots is saved lit, the recorded one. A dot that never lit while the slideshow was recorded is no
// part of the recording; where the site's own timer lit it afterwards, it was saved lit for good beside the one our
// player lights (Little Big Bikes' quotes on the phone, Shopify, 2026-12-28). Such a mark is taken off a recorded
// dot's unrecorded neighbours when never more than one of the recorded ones carried it. PRESERVE_OFF=galleryOneMark
export function galleryOneMark() {
  let n = 0;
  for (const g of document.querySelectorAll('[data-pv-gal]')) {
    let c; try { c = JSON.parse(g.getAttribute('data-pv-gal')); } catch { continue; }
    if (!Array.isArray(c.steps) || c.steps.length < 2 || !c.steps.every(Array.isArray)) continue;
    const rows = new Map();
    for (const e of g.querySelectorAll('[data-pv-gi]')) if (e.closest('[data-pv-gal]') === g) rows.set(e.parentElement, [...(rows.get(e.parentElement) || []), e]);
    for (const [box, dots] of rows) {
      if (dots.length < 2) continue;
      const names = (step, e) => String((step[+e.getAttribute('data-pv-gi')] || [''])[0]).split(/\s+/).filter(Boolean);
      for (const m of new Set(c.steps.flatMap((step) => dots.flatMap((e) => names(step, e))))) {
        if (c.steps.some((step) => dots.filter((e) => names(step, e).includes(m)).length > 1)) continue;
        for (const e of box.children) if (!e.hasAttribute('data-pv-gi') && e.tagName === dots[0].tagName && e.classList.contains(m)) { e.classList.remove(m); n++; }
      }
    }
  }
  return n;
}
// The same once more in the instant the page is saved: putting pressed parts back home comes after the step above and
// can bring the old marks back. Murs du Temps' row stood on its first item, drawn at its start, and was saved with the
// third still marked as the one showing, twice (Shopify working set, 2026-12-27). A row at the very start of its track,
// by the position its own code holds, shows its first item. Nothing is moved and no event of the page's is set off.
// PRESERVE_OFF=swiperMarksAgree
export function swiperMarksAtStart() {
  let n = 0;
  // Where the row is saved standing is what its track's own style says. The row's code can think otherwise: putting our
  // presses back wrote the track's first place on it, the code still held the far end, the third mark stayed on, and
  // the copy opened at that end again (the same row, 2026-12-28).
  const drawn = (w) => { const m = /translate(?:3d|X)?\(\s*(-?[\d.]+)px(?:\s*,\s*(-?[\d.]+)px)?/.exec((w.wrapperEl && w.wrapperEl.style.transform) || ''); return m ? +((w.params.direction === 'vertical' ? m[2] : m[1]) || 0) : +w.translate || 0; };
  for (const el of document.querySelectorAll('.swiper, .swiper-container, .swiper-initialized, .swiper-container-initialized')) {
    // (Or the whole row was written anew and has no code of its own any more, only our note of it.)
    let w = el.swiper; if (!w) { try { const d = JSON.parse(el.getAttribute('data-pv-swiper')); w = { params: { direction: d.vert ? 'vertical' : '', effect: d.effect, loop: d.loop, autoplay: d.autoplay > 0 } }; } catch { w = null; } }
    const p = w && w.params; if (!p || w.destroyed || p.loop || p.centeredSlides || p.virtual?.enabled || (p.autoplay && (p.autoplay === true || p.autoplay.enabled !== false))) continue;
    // The slides are read from the page, not from the row's own list: putting our presses back can write the slides
    // anew, the row's code still lists the old ones, and the marks it wrote went to slides no longer in the page (the
    // same row a third time, desktop only). So the marks are also moved here by hand.
    const box = w.wrapperEl && w.wrapperEl.isConnected ? w.wrapperEl : el.querySelector('.swiper-wrapper'); if (!box) continue;
    const sl = [...box.children].filter((e) => e.classList.contains('swiper-slide')), on = sl.findIndex((e) => e.classList.contains('swiper-slide-active'));
    if (on < 1 || +p.initialSlide > 0 || /fade|cube|flip|creative|cards/.test(p.effect || '') || Math.abs(drawn({ wrapperEl: box, params: p, translate: w.translate })) > 1 || Math.abs((w.snapGrid && +w.snapGrid[0]) || 0) > 1) continue;
    try { w.activeIndex = 0; w.updateSlidesClasses(); } catch {}
    if (!sl[0].classList.contains('swiper-slide-active')) sl.forEach((e, i) => { e.classList.toggle('swiper-slide-active', i === 0); e.classList.toggle('swiper-slide-next', i === 1); e.classList.remove('swiper-slide-prev'); });
    n++;
  }
  return n;
}
// What a drop-down shows is the page's state, not its markup: a form whose code picks "Select an option" (an entry
// that is disabled and hidden, so the list itself never offers it) was saved without any entry marked as picked, and
// the browser opening the copy picked the first one it may: the copy's form read "Very Urgent (start design in the
// next 2 weeks)" and "Referral" as if someone had answered (spot check 4 rerun, 2026-12-23). The entry showing as the
// page opens is noted here, before our presses, and snapshotDom writes it on the saved page; a drop-down that appears
// later is saved as it shows then. PRESERVE_OFF=selectShown
// A CSS animation that the part's own styles hold paused, but that a script of the page has set going
// (Animation.play() when the part comes into view): the copy keeps the styles and not the script, so the part stayed
// at the animation's first frame. A site with 14 hand-drawn animated drawings in Code blocks, each with a line of
// script that plays its animations once a quarter of it is in view, had its lettering and headings unseen or still on
// the copy (60-site test, 2026-12-27). Such parts are marked, and the copy plays them when they come into view
// (build.mjs RUN_SCRIPT). Noted as the page opens and again as it is saved. PRESERVE_OFF=scriptRunAnims
export function noteScriptRun() {
  try {
    for (const a of document.getAnimations()) {
      const e = a.effect && a.effect.target;
      if (!e || e.nodeType !== 1 || !a.animationName || a.effect.pseudoElement || e.hasAttribute('data-pv-run')) continue;
      if (a.playState !== 'running' && a.playState !== 'finished') continue;
      if (!getComputedStyle(e).animationPlayState.split(',').every((x) => x.trim() === 'paused')) continue;
      e.setAttribute('data-pv-run', '1');
    }
  } catch {}
}
export function noteSelects() {
  const m = (window.__pvSel ||= new WeakMap());
  for (const s of document.querySelectorAll('select')) if (!m.has(s)) m.set(s, [...s.options].map((o) => o.selected));
}
export function snapshotDom() {
  // The words a rule was added with, where the read-back lost a value and the rule has not been changed since (the
  // noted words read back the same as the rule does now).
  const ruleText = (r) => {
    const t = r.cssText;
    try {
      if (!window.__pvRuleSrc || !/:\s*;/.test(t)) return t;
      const o = window.__pvRuleSrc.get(r); if (!o) return t;
      const s = new CSSStyleSheet(); s.replaceSync(o);
      if (s.cssRules.length === 1 && s.cssRules[0].cssText === t) return o;
    } catch {}
    return t;
  };
  // (A wait a script wrote on a part's own style, which Chrome writes out as a fade: lib.mjs DELAY_KEPT_INIT.)
  if (window.__pvStyleText) for (const e of document.querySelectorAll('[style*="transition"]')) { const t = window.__pvStyleText(e); if (t) e.setAttribute('style', t); }
  for (const st of document.querySelectorAll('style')) {
    try {
      const rules = [...st.sheet.cssRules].map(ruleText).join('\n');
      if (rules.length > (st.textContent || '').length) st.textContent = rules;
    } catch {}
  }
  // Swiper slideshows: how the site set them up (fade or slide, speed, autoplay, loop), for our slider script.
  let swiperNo = 0;
  // Known by the mark Swiper itself leaves on the element it runs, whatever class the site gave that element
  // (Kidz N Baby's product rows run on ".swiper-outer": never set up for our slider script, they lay 2,300 px past
  // the window's edge at other widths and their arrows did nothing; Shopify round 2, 2026-12-10).
  for (const el of document.querySelectorAll('.swiper, .swiper-container, .swiper-initialized, .swiper-container-initialized')) {
    // (One the site itself shut down before the page is saved is known by what was noted while it ran: noteSwipers.)
    const w = el.swiper || el.__pvSwiper; if (!w || !w.params) continue;
    // A Swiper in its "CSS mode" has the browser scroll its row, and the row recorder has taken that row and its arrows
    // as a row the browser scrolls (data-pv-scr). Marked as a Swiper too, the copy slid the same row a second way, by
    // a transform, on top of a row a visitor can also scroll: Primitive Skate's reviews (Shopify working set,
    // 2026-12-24). Such a row is the browser's, and the copy's row player moves it. PRESERVE_OFF=nativeSwiperRow
    if (window.__pvNativeRow && w.params.cssMode) { const wr = [...el.children].find((c) => c.matches('.swiper-wrapper, [data-pv-sw-w]')); if (wr && wr.hasAttribute('data-pv-scr') && document.querySelector('[data-pv-scr-by]')) continue; }
    // A site may tell Swiper its own names for the row and the slides ("wrapperClass", "slideClass"; usual where the
    // slides come from a Webflow collection list, whose boxes carry Webflow's names): our slider script and the steps
    // here knew a row and its slides only by Swiper's names, so such a slideshow stood still with dead arrows (CIM, a
    // never-seen Webflow site, two of them, 2026-12-22). Marked here as Swiper itself holds them; Swiper's own names
    // are not added, which would bring Swiper's stylesheet rules onto boxes the site styled itself.
    try { const wrE = w.wrapperEl || (w.$wrapperEl && w.$wrapperEl[0]);
      if (wrE instanceof Element && wrE.parentElement === el && !wrE.classList.contains('swiper-wrapper')) { wrE.setAttribute('data-pv-sw-w', '');
        for (const sE of Array.from(w.slides || [])) if (sE instanceof Element && sE.parentElement === wrE && !sE.classList.contains('swiper-slide')) sE.setAttribute('data-pv-sw-s', ''); } } catch {}
    // (Shut down part-way along a row that plays by itself, it is put back on its first slide, where a visitor finds it.)
    if (!el.swiper && !w.params.loop) { const wr = [...el.children].find((c) => c.matches('.swiper-wrapper, [data-pv-sw-w]')), sl = wr ? [...wr.children].filter((c) => c.matches('.swiper-slide, [data-pv-sw-s]')) : [];
      if (sl.length > 1 && !sl[0].classList.contains('swiper-slide-active')) { if (/translate3d\(/.test(wr.style.transform)) wr.style.transform = 'translate3d(0px, 0px, 0px)';
        sl.forEach((e, i) => { e.classList.toggle('swiper-slide-active', i === 0); e.classList.toggle('swiper-slide-next', i === 1); e.classList.remove('swiper-slide-prev'); }); } }
    // Its arrows as the site handed them to Swiper, whatever they are called (a theme's own buttons beside the
    // slides: Half Baked Harvest's carousel__navigation-button, first Shopify round 2026-12-09), for our slider script.
    const sid = swiperNo++, nav = w.navigation || {};
    // An arrow the site handed to more than one row keeps them all. Two rows set up with the same pair of arrows
    // ("#left-button" and "#right-button", an id used three times on the page: Uptut's testimonials and trainings,
    // Webflow held-back set 2026-12-25): on the live page every one of those arrows moves both rows; the copy named
    // each arrow for the last row alone, so the first row had no arrows and never moved (control-does-nothing).
    // The earlier rows are listed beside the name (data-pv-swiper-next-too="0"). window.__pvSharedArrows turns it on.
    const NAV = (window.__pvNavArrows ||= new WeakSet());
    const mark = (x, name) => { for (const b of x instanceof Element ? [x] : Array.from(x || [])) if (b instanceof Element) {
      const was = b.getAttribute(name);
      if (window.__pvSharedArrows && was != null && was !== String(sid) && NAV.has(b)) b.setAttribute(name + '-too', ((b.getAttribute(name + '-too') || '') + ' ' + was).trim());
      b.setAttribute(name, sid); NAV.add(b);
    } };
    try { mark(nav.nextEl || nav.$nextEl, 'data-pv-swiper-next'); mark(nav.prevEl || nav.$prevEl, 'data-pv-swiper-prev'); } catch {}
    // Arrows of the site's own that were seen asking this row for its next or previous slide while the page ran
    // (swiper-arrows.mjs), where Swiper itself was handed none that shows.
    { const k = el.getAttribute('data-pv-sw-k'); if (k != null) for (const [w2, name] of [['next', 'data-pv-swiper-next'], ['prev', 'data-pv-swiper-prev']]) {
        const e = document.querySelector(`[data-pv-sw-${w2}-of="${k}"]`), h = document.querySelector(`[${name}="${sid}"]`);
        if (e && !(h && h.getClientRects().length)) { if (h) h.removeAttribute(name); e.setAttribute(name, sid); } } }
    // Arrows the site drives itself instead of handing them to Swiper (an add-on's reviews row: a "Next" and a
    // "Previous" button beside the slides) are found the way our slider script finds them, a few boxes up from the
    // row and never past a second row, and marked too. Unmarked, the script still found them but nothing knew how one
    // looks switched off: "Previous", off on the first slide with its presses passed through, stayed dead after the
    // row had moved on (2026-12-13).
    // Not another slideshow's arrows: on a page whose boxes lie flat under one holder, "a few boxes up" reached the
    // top of the page, and a reviews slideshow with dots and no arrows took the "next slide" and "previous slide"
    // arrows of the hero slideshow four screens above it; in the copy those arrows then moved the reviews and the
    // hero stood still (WePropel, a never-seen Webflow site, 2026-12-22). An arrow that says which part it controls
    // and names another, or that lies further from the row than the row is tall, is not this row's.
    { const mineToo = (e) => { const c = e.getAttribute('aria-controls'), t = c && document.getElementById(c); if (t && !t.contains(el) && !el.contains(t)) return false;
        const r = e.getBoundingClientRect(), s = el.getBoundingClientRect(); if (!(r.width * r.height) || !(s.width * s.height)) return true;
        return Math.max(0, r.top - s.bottom, s.top - r.bottom) <= Math.max(300, s.height); };
      const near = (sel) => { for (let a = el.parentElement, k = 0; a && k < 4 && a !== document.body; a = a.parentElement, k++) { if (a.querySelectorAll('.swiper-initialized,.swiper-container-initialized').length > 1) return null; const e = [...a.querySelectorAll(sel)].find(mineToo); if (e) return e; } return null; };
      const lab = (w2) => `[role="button"][aria-label*="${w2}" i]:not([data-pv-swiper-next]):not([data-pv-swiper-prev]),button[aria-label*="${w2}" i]:not([data-pv-swiper-next]):not([data-pv-swiper-prev])`;
      if (!document.querySelector(`[data-pv-swiper-next="${sid}"]`) && !(el.parentElement || el).querySelector('.swiper-button-next')) { const e = near(lab('next')); if (e) e.setAttribute('data-pv-swiper-next', sid); }
      if (!document.querySelector(`[data-pv-swiper-prev="${sid}"]`) && !(el.parentElement || el).querySelector('.swiper-button-prev')) { const e = near(lab('prev')); if (e) e.setAttribute('data-pv-swiper-prev', sid); }
      // An arrow handed to Swiper that has no box at all cannot be pressed by anyone: the ones visitors press sit
      // elsewhere and pass the press on (a recommendations add-on: a hidden pair inside the row, the shown pair in
      // the heading above it). With the mark on the hidden one, the shown arrow was only a recorded press, which
      // put the row where the capture's one press had left it and took it back on the next: "next does nothing"
      // after a swipe (Alias Mae's "Recommended for you" on a phone, 2026-12-22). The mark moves to the shown arrow
      // of the same name. Not on Squarespace until a site check.
      if (window.__pvSeenArrow) for (const [name, word] of [['data-pv-swiper-next', 'next'], ['data-pv-swiper-prev', 'prev']]) {
        const b = document.querySelector(`[${name}="${sid}"]`); if (!b || b.getClientRects().length) continue;
        const twin = (() => { for (let a = el.parentElement, k = 0; a && k < 4 && a !== document.body; a = a.parentElement, k++) { if (a.querySelectorAll('.swiper-initialized,.swiper-container-initialized').length > 1) return null; const e = [...a.querySelectorAll(lab(word))].find((x) => x.getClientRects().length && mineToo(x) && x.tagName === b.tagName && (x.classList[0] || '') === (b.classList[0] || '')); if (e) return e; } return null; })();
        if (twin) { b.removeAttribute(name); twin.setAttribute(name, sid); } } }
    // How an arrow looks switched off at the row's end (Swiper marks it swiper-button-disabled; the look is the
    // site's): read off the pair as they stand, one off and one on, so the copy can switch them as the row moves.
    let offLook = null;
    { const nb = document.querySelector(`[data-pv-swiper-next="${sid}"]`), pb = document.querySelector(`[data-pv-swiper-prev="${sid}"]`);
      const isOff = (b) => b.classList.contains('swiper-button-disabled') || b.getAttribute('aria-disabled') === 'true' || b.disabled === true;
      if (nb && pb && isOff(nb) !== isOff(pb)) {
        const a = getComputedStyle(isOff(nb) ? nb : pb), b = getComputedStyle(isOff(nb) ? pb : nb), d = {};
        for (const k of ['opacity', 'visibility', 'pointer-events', 'cursor', 'display']) if (a.getPropertyValue(k) !== b.getPropertyValue(k)) d[k] = [a.getPropertyValue(k), b.getPropertyValue(k)];
        if (Object.keys(d).length) offLook = d;
      } }
    // Autoplay as the site set it up, not whether it is running now: a touch during capture stops it on phones
    // (Studiomama's hero, 2026-11-23, then stayed static in the phone Preserve).
    // A carousel set to move on without any pause (autoplay with a delay of nothing) at an even pace glides like a
    // ticker: recorded as "flow" (with its direction), where it used to be saved as "no autoplay" and stood still
    // (Beachapalooza's photo strip and four more of Vative's sites, gap row 165). With an uneven pace it is plain
    // autoplay, one slide after another.
    // Speed and delay are kept as numbers when the site wrote them as text: an add-on's "500" made the copy's timer
    // "4500" + "500" = 4500500 ms, so the hero never moved on (eatminniebird's Will Myers section slider, 2026-12-21).
    const p = w.params, a = p.autoplay, apOn = a && (a === true || a.enabled !== false), wr0 = [...el.children].find((c) => c.matches('.swiper-wrapper, [data-pv-sw-w]'));
    // (A count of slides written as text, "1", is a count all the same: SquareKicker's section sliders. Taken for
    // slides the site sizes itself, each kept the width of the window it was saved in.)
    const spvN = typeof p.slidesPerView === 'number' ? p.slidesPerView : typeof p.slidesPerView === 'string' && /^\d+(\.\d+)?$/.test(p.slidesPerView.trim()) ? +p.slidesPerView : null;
    const flow = apOn && a !== true && !+a.delay && +p.speed > 0 && p.effect !== 'fade' && wr0 && getComputedStyle(wr0).transitionTimingFunction === 'linear' ? { rev: a.reverseDirection ? 1 : 0 } : null;
    const ap = flow ? 0 : apOn && a !== true && !+a.delay ? Math.max(1, +p.speed || 0) : apOn && (+a.delay || a === true) ? +a.delay || 3000 : el.__pvSwSelf > 0 ? Math.max(1, el.__pvSwSelf - (+p.speed || 0)) : 0;
    // How many slides it shows, and the space between them, at each window width the site set it up for (Swiper's
    // "breakpoints"): the copy's row follows them as the window changes, where it used to keep the count of the width
    // it was saved at (Half Baked Harvest's collection cards: five across at 1024 wide where the live page shows
    // four; Shopify round 3, 2026-12-11). Every platform but Squarespace for now (known here by noteSwipers running).
    // (The space may be written as text, "20" or "20px", which Swiper reads as the number: Mini Mad Things' rows were
    // saved with no space between their cards, each card wider for it; Shopify working set, 2026-12-29.
    // PRESERVE_OFF=swiperGapText)
    const spc = (v) => (window.__pvSwGapText && typeof v === 'string' && /^\s*\d+(\.\d+)?(px)?\s*$/.test(v) ? parseFloat(v) : v);
    let bp = null;
    if (window.__pvSwiperNote) try {
      const b = p.breakpoints, o = w.originalParams || p, num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()) ? +v : v === 'auto' ? null : '-');
      const at = b && typeof b === 'object' ? Object.keys(b).filter((k) => /^\d+(\.\d+)?$/.test(k) && b[k]).map((k) => [+k, num(b[k].slidesPerView), typeof spc(b[k].spaceBetween) === 'number' ? spc(b[k].spaceBetween) : '-']).filter((x) => x[1] !== '-' || x[2] !== '-').sort((x, y) => x[0] - y[0]) : [];
      if (at.length) bp = { base: [num(o.slidesPerView) === '-' ? 1 : num(o.slidesPerView), typeof spc(o.spaceBetween) === 'number' ? spc(o.spaceBetween) : 0], at, ...(p.breakpointsBase === 'container' ? { box: 1 } : {}) };
      // And how many slides one press moves it by at each of those widths (Swiper's "slidesPerGroup"), where the site
      // set more than one anywhere: a fourth number beside each width's two (third in the base).
      const grp = (v) => (typeof v === 'number' && v >= 1 ? Math.round(v) : '-');
      if (window.__pvSwGroup && b && typeof b === 'object' && (Object.values(b).some((x) => x && grp(x.slidesPerGroup) > 1) || grp(o.slidesPerGroup) > 1)) {
        const ks = Object.keys(b).filter((k) => /^\d+(\.\d+)?$/.test(k) && b[k]).sort((x, y) => +x - +y);
        bp = bp || { base: [num(o.slidesPerView) === '-' ? 1 : num(o.slidesPerView), typeof spc(o.spaceBetween) === 'number' ? spc(o.spaceBetween) : 0], at: [], ...(p.breakpointsBase === 'container' ? { box: 1 } : {}) };
        bp.base[2] = grp(o.slidesPerGroup) === '-' ? 1 : grp(o.slidesPerGroup);
        for (const k of ks) { const g = grp(b[k].slidesPerGroup); if (g === '-') continue; const x = bp.at.find((y) => y[0] === +k); if (x) x[3] = g; else bp.at.push([+k, '-', '-', g]); }
        bp.at.sort((x, y) => x[0] - y[0]);
      }
    } catch {}
    // (Its count as the page stands, for a row with no widths set up.)
    const spg = window.__pvSwGroup && typeof p.slidesPerGroup === 'number' && p.slidesPerGroup > 1 ? Math.round(p.slidesPerGroup) : 0;
    // A slideshow that moves up and down, one slide at a time (the same site's reviews: three slides, dots at the
    // side, a new one every six seconds; our slider script left every vertical one alone, so it stood on one review
    // with dead dots), and dots the site keeps outside the slideshow's own box, as Swiper holds them.
    const vert = p.direction === 'vertical' && p.effect !== 'fade' && spvN === 1 && !flow;
    try { const pg = w.pagination || {}; for (const b of Array.from(pg.bullets || [])) if (b instanceof Element && !el.contains(b)) b.setAttribute('data-pv-swiper-dot', sid); } catch {}
    el.setAttribute('data-pv-swiper', JSON.stringify({ id: sid, ...(vert ? { vert: 1 } : {}), ...(offLook ? { off: offLook } : {}), effect: p.effect, speed: p.speed == null || isNaN(+p.speed) ? p.speed : +p.speed, loop: !!p.loop, autoplay: ap, autoHeight: !!p.autoHeight, spv: spvN, gap: typeof spc(p.spaceBetween) === 'number' ? spc(p.spaceBetween) : null, ...(p.allowTouchMove === false ? { noTouch: 1 } : {}), ...(p.centeredSlides ? { cen: 1 } : {}), ...(window.__pvSwFits && p.watchOverflow === true ? { wo: 1 } : {}), ...(bp ? { bp } : {}), ...(spg && !flow ? { spg } : {}), ...(flow ? { flow } : {}) }));
    // One dot is on, the one for the slide on show. A page saved while its carousel was changing slides (or after one
    // of our own recorders put a dot's classes back as it had found them) carried two dots marked "on": the copy's
    // styles were then measured for the wrong one, and Eddie Rocket's hero showed four bright dots and a faint one for
    // the slide on show, the reverse of the live page (gap row 168, 2026-12-15).
    try {
      const bl = [...el.querySelectorAll('.swiper-pagination-bullet')].filter((b) => b.closest('.swiper, .swiper-container, .swiper-initialized, .swiper-container-initialized') === el);
      const k = Number.isFinite(w.realIndex) ? w.realIndex : -1;
      if (bl.length > 1 && k >= 0 && k < bl.length && bl.filter((b) => b.classList.contains('swiper-pagination-bullet-active')).length !== 1) bl.forEach((b, i) => { b.classList.toggle('swiper-pagination-bullet-active', i === k); if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    } catch {}
  }
  // Slideshows the site tied together (Swiper's "controller"): where one goes the other goes along, at its pace. Robags'
  // hero is two of them one over the other, the bag in front and the wall behind, and its product cards have the large
  // photo beside them; in the copy only the one pressed moved, and the wall kept a time of its own (Shopify held-back
  // stores, 2026-12-30). Each names the ones it takes along ("ctl"; "inv" where they go the other way round); one
  // that is taken along and has no timer of its own set up plays none. PRESERVE_OFF=swiperPairs
  if (window.__pvSwPairs) try {
    const all = [...document.querySelectorAll('[data-pv-swiper]')], cfgOf = (e) => { try { return JSON.parse(e.getAttribute('data-pv-swiper')); } catch { return null; } }, led = new Map();
    // (Or by a listener of the theme's own: seen to turn together, to the same slide, at least three times and as good as
    // always. PRESERVE_OFF=swiperTogether)
    const along = (el) => (window.__pvSwTogether && el.__pvSwWith ? [...el.__pvSwWith].filter(([o, [y, n]]) => y >= 3 && n <= y * 0.1 && o.isConnected).map(([o]) => ({ el: o })) : []);
    for (const el of all) { const w = el.swiper || el.__pvSwiper, c0 = w && w.controller && w.controller.control, c1 = c0 ? [] : along(el), c = c0 || (c1.length ? c1 : null), cfg = cfgOf(el); if (!c || !cfg) continue;
      const ids = []; for (const x of Array.isArray(c) ? c : [c]) { const t = x && (x.el instanceof Element ? x.el : x.$el && x.$el[0]), o = t && t !== el && all.includes(t) && cfgOf(t); if (!o || o.id == null || o.flow || cfg.flow) continue; ids.push(o.id); if (!led.has(t)) led.set(t, []); led.get(t).push(el); }
      if (ids.length) { cfg.ctl = ids; if (c0 && (w.controller.inverse || (w.params.controller && w.params.controller.inverse))) cfg.inv = 1; el.setAttribute('data-pv-swiper', JSON.stringify(cfg)); } }
    for (const [t, by] of led) { const w = t.swiper || t.__pvSwiper, a = w.params.autoplay, cfg = cfgOf(t); if (!cfg.autoplay || (a && (a === true || a.enabled !== false))) continue;
      if (by.some((e) => { const c = cfgOf(e), v = (e.swiper || e.__pvSwiper).params.autoplay; return c.autoplay && ((v && (v === true || v.enabled !== false)) || c.id < cfg.id); })) { cfg.autoplay = 0; t.setAttribute('data-pv-swiper', JSON.stringify(cfg)); } }
  } catch {}
  // What stands inside a slide and comes in as its slide comes up: a theme's script holds the words of the slides that are
  // not up at opacity 0, moved down, in their own style, and lets them in at each turn (its photos stand a little
  // larger and shrink). Saved as they stood, two of the three slides in Koiyu's hero had no words and no button, and the
  // turn of the first was taken for an entrance of the page (Shopify held-back stores, 2027-01-01). Where a part has one
  // look in the slide that is up and another, the same one, in all the others, both are noted on it for the slider
  // script (data-pv-swin: [when it starts, how long, how, out, in]). Other platforms. PRESERVE_OFF=swiperInsides
  if (window.__pvSwInsides) try {
    for (const el of document.querySelectorAll('[data-pv-swiper]')) {
      const own = (x) => x.closest('[data-pv-swiper]') === el, sl = [...el.querySelectorAll('.swiper-slide')].filter((x) => own(x)), up = sl.find((x) => x.classList.contains('swiper-slide-active')); if (!up || sl.length < 2) continue;
      const num = (x) => x.getAttribute('data-swiper-slide-index') ?? sl.indexOf(x), rest = sl.filter((x) => num(x) !== num(up)); if (!rest.length) continue;
      const key = (e) => e.localName + '|' + [...e.classList].sort().join(' ') + '|' + (e.parentElement ? e.parentElement.localName : ''), st = (e) => [e.style.opacity, e.style.transform];
      const parts = (x) => [...x.querySelectorAll('[style*="opacity"],[style*="transform"]')].filter((e) => own(e) && !e.hasAttribute('data-swiper-parallax')), by = new Map();
      for (const x of [up, ...rest]) for (const e of parts(x)) { const k = key(e), b = by.get(k) || { in: new Set(), out: new Set(), els: [] }; (x === up ? b.in : b.out).add(st(e).join('~')); b.els.push(e); by.set(k, b); }
      let n = 0; const d = (e, b) => e.__pvSwIn || (b.els.find((q) => q.__pvSwIn) || {}).__pvSwIn;
      for (const b of by.values()) {
        // (The slide that was up last may keep its look until its next turn.)
        if (b.in.size !== 1) continue; b.out.delete([...b.in][0]); if (b.out.size !== 1) continue; const IN = [...b.in][0].split('~'), OUT = [...b.out][0].split('~'); if (IN.join() === OUT.join()) continue;
        if (!((OUT[0] !== '' && +OUT[0] < 0.1 && (IN[0] === '' || +IN[0] > 0.9)) || (OUT[0] === IN[0] && OUT[1] && OUT[1] !== 'none'))) continue;
        for (const e of b.els) { const t = d(e, b) || {}, q = t.t || t.o || [600, 0, 'ease'];
          e.setAttribute('data-pv-swin', JSON.stringify([q[1], q[0], q[2], OUT, IN])); e.removeAttribute('data-pv-reveal'); n++; }
      }
      if (n && el.getAttribute('data-pv-swiper')) for (const x of sl) try { const v = JSON.parse(x.getAttribute('data-pv-reveal') || 'null'); if (v) x.removeAttribute('data-pv-reveal'); } catch {}
    }
  } catch {}
  // Pictures cut to a shape (Fluid Engine image blocks with a shape mask: a circle, an arch): Squarespace's script sizes
  // the box to the shape's proportions inside its cell, at every width. Its height is saved in pixels for the capture
  // width only, so at another width our image script filled the cell and a circle became an oval (Developt, Fred's,
  // Orestis, Dec 7 audit). Marked here with the shape's height for its width.
  for (const root of document.querySelectorAll('.fluid-image-component-root[data-is-mask-applied="true"]')) {
    const box = root.querySelector('.fluid-image-container'), r = box?.getBoundingClientRect();
    if (r && r.width > 4 && r.height > 4) root.setAttribute('data-pv-mask-r', (r.height / r.width).toFixed(4));
  }
  // Record live form/input state and the current src chosen from srcset.
  // Pictures Squarespace's loader fitted to their box in pixels (gallery grids and slideshows, video thumbnails, summary
  // thumbnails: style="left: 0px; top: -112px; width: 288px; height: 512px"). Those pixels are for the box as the
  // capture saw it; in a wider or narrower window the box changes and the picture no longer fills it, or is cut
  // differently (Jeremy: the Instagram rows on dreamsake, margaret rajic and not crispy enough). Marked here with how
  // it was fitted (covering the box or held inside it) and where it was cut, so the copy fits it the same way at any
  // size (build.mjs). Only where the box keeps its size without the picture.
  for (const img of document.querySelectorAll('img')) {
    const px = (v) => (/px$/.test(v) ? parseFloat(v) : NaN), st = img.style, p = img.parentElement;
    const w = px(st.width), h = px(st.height), l = st.left ? px(st.left) : 0, t = st.top ? px(st.top) : 0;
    if (!(w > 0 && h > 0) || !(st.left || st.top) || isNaN(l) || isNaN(t) || !p) continue;
    const pw = p.clientWidth, ph = p.clientHeight, ps = getComputedStyle(p);
    if (pw < 8 || ph < 8 || parseFloat(ps.paddingLeft) || parseFloat(ps.paddingTop) || getComputedStyle(img).position !== 'relative') continue;
    const edge = Math.abs(w - pw) < 1.5 || Math.abs(h - ph) < 1.5;
    const fit = edge && w >= pw - 1.5 && h >= ph - 1.5 ? 'cover' : edge && w <= pw + 1.5 && h <= ph + 1.5 ? 'contain' : '';
    if (!fit) continue;
    const d = st.display; st.display = 'none';
    const holds = Math.abs(p.clientWidth - pw) < 1 && Math.abs(p.clientHeight - ph) < 1;
    st.display = d;
    if (!holds) continue;
    // (A side that matches the box here is cut where the other window widths showed it cut, if they agree: widthSizes.)
    const seen = (k) => { const L = (!window.__pvNoFitSeen && img.__pvFitAt?.[k]) || []; return L.length && Math.max(...L) - Math.min(...L) <= 3 ? L[0] : 50; };
    const at = (o, box, size, k) => (Math.abs(box - size) < 1.5 ? seen(k) : Math.max(0, Math.min(100, Math.round(o / (box - size) * 1000) / 10)));
    // Written wider than it may be: the site's styles cap the picture at its box's width ("max-width: 100%") while its
    // height still fills it, so the browser draws the whole picture squeezed into the box, and its visitors see that (a
    // winery's first screen on a phone: the copy showed an enlarged middle strip instead; 2027-01-01). The copy
    // squeezes it too. window.__pvNoFitSqueezed (PRESERVE_OFF=fitSqueezed)
    if (fit === 'cover' && !window.__pvNoFitSqueezed && w > img.offsetWidth + 1.5 && Math.abs(img.offsetWidth - pw) < 1.5 && Math.abs(img.offsetHeight - ph) < 1.5 && getComputedStyle(img).objectFit === 'fill' && Math.abs(img.getBoundingClientRect().left - p.getBoundingClientRect().left) < 1.5) { img.setAttribute('data-pv-fit', 'fill 50% 50%'); if (ps.position === 'static') p.setAttribute('data-pv-fitbox', ''); continue; }
    img.setAttribute('data-pv-fit', `${fit} ${at(l, pw, w, 'x')}% ${at(t, ph, h, 'y')}%`);
    if (ps.position === 'static') p.setAttribute('data-pv-fitbox', '');
  }
  // The same for a box the loader fitted (a video's frame inside its grid cell, dreamsake): placed and sized in pixels
  // inside its box, it keeps the same share of the box at any size.
  for (const el of document.querySelectorAll('.sqs-video-wrapper[style*="px"], [class*="video-fit"][style*="px"], [class*="video-fill"][style*="px"]')) {
    const px = (v) => (/px$/.test(v) ? parseFloat(v) : NaN), st = el.style, p = el.offsetParent;
    const w = px(st.width), h = px(st.height), l = px(st.left), t = px(st.top);
    if (!(w > 0 && h > 0) || isNaN(l) || isNaN(t) || !p || p !== el.parentElement || getComputedStyle(el).position !== 'absolute') continue;
    const pw = p.clientWidth, ph = p.clientHeight;
    if (pw < 8 || ph < 8) continue;
    const edge = Math.abs(w - pw) < 1.5 || Math.abs(h - ph) < 1.5;
    if (!edge) continue;
    const pc = (v, of) => Math.round(v / of * 1e5) / 1e3;
    el.setAttribute('data-pv-fitpc', `${pc(l, pw)} ${pc(t, ph)} ${pc(w, pw)} ${pc(h, ph)}`);
  }
  // A 7.0 slideshow's height is written in pixels by its script, from its shape (a setting) and its width at that
  // moment: at any other width the copy kept that height, so pictures were cropped differently (the lurkshop: 538
  // pixels tall at every width, 382 live at 1024). The shape is what holds, so the copy gets the shape.
  for (const el of document.querySelectorAll('.sqs-gallery-block-slideshow .sqs-gallery[style*="height"]')) {
    const st = el.style, w = el.clientWidth, h = parseFloat(st.height);
    if (!/px$/.test(st.height) || st.width || !(w > 8 && h > 8)) continue;
    el.setAttribute('data-pv-ar', `${Math.round(w * 100) / 100} ${Math.round(h * 100) / 100}`);
  }
  if (!window.__pvNoSelects) for (const sel of document.querySelectorAll('select')) {
    const was = window.__pvSel && window.__pvSel.get(sel), opts = [...sel.options];
    const on = was && was.length === opts.length ? was : opts.map((o) => o.selected);
    opts.forEach((o, i) => { if (on[i]) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
  }
  for (const img of document.querySelectorAll('img')) {
    if (img.currentSrc) img.setAttribute('data-preserve-current', img.currentSrc);
    // An image's size can come from its own pixels (a gallery strip: width auto, height 100%). In the copy it's lazy,
    // so until it loads it is 0 wide, never on screen, and never loads. Width and height attributes give it its shape
    // up front: the size the page used here, else the one Squarespace recorded (emmagrinteriors, 2026-10-27).
    if (img.hasAttribute('width') || img.hasAttribute('height')) continue;
    // The site sized it itself (style="height: 12px"): a width attribute next to that would fix the other side too.
    if (img.style.width || img.style.height) continue;
    const d = /^(\d+)x(\d+)$/.exec(img.getAttribute('data-image-dimensions') || '');
    const [w, h] = img.naturalWidth ? [img.naturalWidth, img.naturalHeight] : d ? [+d[1], +d[2]] : [];
    if (!(w && h)) continue;
    // Never where they would change the picture's box on the page as it stands: a picture shaped by the stylesheet
    // (width 100% and an aspect ratio, no height of its own) takes the height attribute as its height, so three
    // cards on a stock Dawn store grew to 1,920 px in the live page just before it was photographed, and the copy
    // was held as "73% as long as the live page" (handson2025, Shopify measuring). Such a picture has its shape
    // without its pixels anyway.
    const r0 = img.getBoundingClientRect();
    img.setAttribute('width', w); img.setAttribute('height', h);
    const r1 = img.getBoundingClientRect();
    if (Math.abs(r1.width - r0.width) > 0.5 || Math.abs(r1.height - r0.height) > 0.5) { img.removeAttribute('width'); img.removeAttribute('height'); }
    else img.setAttribute('data-pv-dims', '');
  }
  // A link inside a link: a script can build one, but HTML read back from text can't hold it, so the outer link is
  // closed early and what follows spills out of its box (Lantern, 2026-12-08: a case card's rich text began with an
  // empty link, and the first card lost its white card and its two-line cut). The inner one becomes a plain span.
  for (const a of [...document.querySelectorAll('a a')]) {
    const s = document.createElement('span');
    for (const at of a.attributes) if (at.name !== 'href') s.setAttribute(at.name, at.value);
    s.append(...a.childNodes); a.replaceWith(s);
  }
  const dt = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : '<!DOCTYPE html>';
  return dt + '\n' + document.documentElement.outerHTML;
}

// Squarespace loads images itself (ImageLoader, from data-src) when they come near the screen. Ones it hadn't reached by
// the time of the snapshot (slides off to the side, a gallery strip) were saved with no src and hidden, so the copy
// showed empty frames. Load them all before saving, the way its loader does, and wait for them.
// Pictures the browser itself puts off (loading="lazy") until they come near the window: ones further along a sideways
// row, or in a panel that is closed, never do, however far the page is scrolled. Their files were never fetched, so the
// copy had nothing to show there (Alias Mae's product rows and Element Matcha's Instagram row were empty boxes, first
// Shopify round 2026-12-09). Each one still waiting is asked for now; the page keeps saying "lazy", as the site wrote it.
export async function loadLazyImages(page, { max = 200, waitMs = 12000 } = {}) {
  return page.evaluate(async ([max, waitMs]) => {
    const todo = [...document.images].filter((i) => i.getAttribute('loading') === 'lazy' && (i.getAttribute('src') || i.getAttribute('srcset') || i.closest('picture')?.querySelector('source[srcset]')) && !(i.complete && i.naturalWidth)).slice(0, max);
    for (const i of todo) i.loading = 'eager';
    await Promise.race([
      Promise.all(todo.map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })))),
      new Promise((r) => setTimeout(r, waitMs)),
    ]);
    for (const i of todo) i.setAttribute('loading', 'lazy');
    return { asked: todo.length, loaded: todo.filter((i) => i.complete && i.naturalWidth).length };
  }, [max, waitMs]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Pictures still showing a loader's stand-in dot when the page is about to be saved, their real address waiting
// under a "data-...src" name. An Instagram grid (Instafeed) draws itself again whenever the window changes size, the
// capture changes the window's size to learn how parts follow it, and the freshly drawn pictures wait for a scroll
// that never comes: every photo of Misfit Panda's grid was saved as the app's 1 px grey dot (Shopify held-back
// stores, 2026-12-22). Each is given its address, as its loader would on reaching it, and waited for. Not on
// Squarespace until a site check.
export async function loadWaitingPictures(page, { max = 60, waitMs = 8000 } = {}) {
  return page.evaluate(async ([max, waitMs]) => {
    const addr = (i) => ([...i.attributes].find((a) => /^data-[\w-]*src$/.test(a.name) && /^\s*((https?:)?\/\/|\/)\S/.test(a.value)) || {}).value || '';
    const todo = [...document.images].filter((i) => { if (!(i.complete && i.naturalWidth > 0 && i.naturalWidth <= 2 && i.naturalHeight <= 2) || i.getAttribute('srcset')) return false;
      const u = addr(i); if (!u) return false; let same = false; try { same = new URL(u, location.href).href === i.currentSrc; } catch {} if (same) return false;
      const r = i.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; }).slice(0, max);
    for (const i of todo) i.src = addr(i);
    await Promise.race([
      Promise.all(todo.map((i) => new Promise((r) => { if (i.complete && i.naturalWidth > 2) return r(); i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))),
      new Promise((r) => setTimeout(r, waitMs)),
    ]);
    return { asked: todo.length, loaded: todo.filter((i) => i.complete && i.naturalWidth > 2).length };
  }, [max, waitMs]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

export async function loadPlaceholders(page) {
  return page.evaluate(async (wide) => {
    // Every platform but Squarespace: the address may wait under any "data-...src" name, with its sizes under
    // "data-...srcset" (Symmetry's data-manual-src / data-manual-srcset: fifteen pictures on Goondiwindi Cotton had
    // no file in either layout and were blank on phones; Shopify measuring K15, 2026-12-10).
    const other = (i, re) => (wide ? ([...i.attributes].find((a) => re.test(a.name) && /^\s*((https?:)?\/\/|\/)\S/.test(a.value)) || {}).value || '' : '');
    const srcOf = (i) => i.dataset.src || i.dataset.image || other(i, /^data-[\w-]*src$/);
    const todo = [...document.images].filter((i) => !i.getAttribute('src') && !i.getAttribute('srcset') && (srcOf(i) || other(i, /^data-[\w-]*srcset$/)));
    const blanks = new Set();
    for (const i of todo) {
      if (!i.dataset.src && !i.dataset.image) {
        const set = other(i, /^data-[\w-]*srcset$/), u = other(i, /^data-[\w-]*src$/);
        if (set && !/\{width\}|%7Bwidth%7D/i.test(set)) { if (!i.getAttribute('sizes')) { const w = i.getBoundingClientRect().width || (i.parentElement ? i.parentElement.getBoundingClientRect().width : 0); if (w > 0) i.sizes = Math.round(w) + 'px'; } i.srcset = set; }
        if (u) i.src = u;
        continue;
      }
      // Its loader picks a size from the image's box; a box 0 wide (sized by its own pixels) would get the 100 px one.
      if (i.getBoundingClientRect().width > 0) try { window.ImageLoader?.load(i, { load: true }); } catch {}
      if (i.getAttribute('src')) continue;
      const u = i.dataset.src || i.dataset.image, w = +(/^(\d+)x/.exec(i.dataset.imageDimensions || '') || [])[1] || 1500;
      const fmt = [500, 750, 1000, 1500].find((f) => f >= w) || 1500;
      // An address with a blank for the width (lazysizes: "..._{width}x.jpg", the widths on offer in data-widths) is not
      // a file until the blank is filled: the smallest width on offer that covers the picture's box on this screen.
      // Little Howdy's product pictures further along a phone row were asked for by the blank address and came back
      // as nothing (Shopify round 1; five stores in the November prototype).
      const BLANK = /\{width\}|%7Bwidth%7D/i;
      if (BLANK.test(u)) {
        let ws = []; try { ws = JSON.parse(i.dataset.widths || '[]').map(Number).filter((x) => x > 0).sort((p, q) => p - q); } catch {}
        const need = (i.getBoundingClientRect().width || (i.parentElement ? i.parentElement.getBoundingClientRect().width : 0)) * (window.devicePixelRatio || 1) || 1080;
        i.src = u.replace(BLANK, String(ws.find((x) => x >= need) || ws[ws.length - 1] || Math.round(Math.min(need, 2048)))); blanks.add(i); continue;
      }
      i.src = /squarespace-cdn\.com/.test(u) && !/[?&]format=/.test(u) ? u + (u.includes('?') ? '&' : '?') + `format=${fmt}w` : u;
    }
    await Promise.race([
      Promise.all(todo.map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })))),
      new Promise((r) => setTimeout(r, 10000)),
    ]);
    // Loaded by hand, the image keeps the hidden look the loader gives unloaded ones: mark it loaded the same way.
    for (const i of todo) if (i.naturalWidth) { i.setAttribute('data-load', 'true'); if (document.querySelector('img.loaded')) i.classList.add('loaded'); }
    // lazysizes marks a picture it has loaded by swapping one class for another, and themes fade the picture in on it.
    for (const i of blanks) if (i.naturalWidth) for (const c of [...i.classList]) {
      // ... or under the theme's own name for it (Prestige: Image--lazyLoad / Image--lazyLoaded), when the page uses the pair.
      if (!/lazy-?load$/i.test(c)) continue;
      if (c === 'lazyload' || document.getElementsByClassName(c + 'ed').length) { i.classList.remove(c); i.classList.add(c + 'ed'); }
    }
    return { tried: todo.length, loaded: todo.filter((i) => i.naturalWidth).length };
  }, otherPlatform()).catch(() => ({ tried: 0, loaded: 0 }));
}

// Galleries, carousels and slideshows (known limitation 9; Jeremy 2026-10-28: "make that fix"). A copy has none of
// Squarespace's scripts, so its galleries never moved. Rather than rebuild each kind of gallery's script, the capture
// steps each gallery through its slides here, the way the site's own script does it (its "next" arrow, or Squarespace's
// gallery object for blocks that have no arrow), and writes down what each step changes: the classes and inline styles
// of the elements that move. The copy's player (build.mjs GALLERY_SCRIPT) replays those steps on its arrows and, when
// the site played the gallery by itself, on the same timer. The timer is the site's setting where Squarespace records
// one (gallery blocks), otherwise measured here by watching the gallery before touching it. Swiper sliders have their
// own player (SLIDER_SCRIPT), and carousels from a site's own code are not Squarespace's, so both are left out. The gallery is put back on its first slide before the page is saved.
// The page's own repeating timers, noted from the start: a row that its owner's code turns every ten seconds can stand
// still all through a nine-second watch. On one capture of a site it was seen to turn, on the next it was not, and
// that phone copy never moved by itself (2026-12-30). Read by recordGalleries (__pvPace: the longest timer still
// running of 2.5 to 16 seconds). PRESERVE_OFF=timerPace
export const PACE_INIT = `(() => { if (window.__pvPace) return; const M = new Map(), set = window.setInterval, clr = window.clearInterval;
  window.setInterval = function (f, ms, ...a) { const id = set.call(window, f, ms, ...a); if (ms >= 2500 && ms <= 16000) M.set(id, +ms); return id; };
  window.clearInterval = function (id) { M.delete(id); return clr.call(window, id); };
  window.__pvPace = () => Math.max(0, ...M.values()); })()`;
export async function recordGalleries(page, opts = {}) {
  await page.evaluate((v) => { window.__pvEndNote = v; }, otherPlatform() && !ruleOff('endNoteOnly'));
  await page.evaluate((v) => { window.__pvDotsByPress = v; }, otherPlatform() && !ruleOff('dotsByPress'));
  await page.evaluate((v) => { window.__pvPageDots = v; }, otherPlatform() && !ruleOff('pageDots'));
  await page.evaluate((v) => { window.__pvMidGlide = v; }, otherPlatform() && !ruleOff('midGlideStep'));
  await page.evaluate(([a, b, c, d, e]) => { window.__pvPickFrame = e; window.__pvDotsByPlace = d; window.__pvPlainPicks = a; window.__pvMarkOrder = b; window.__pvStatedPace = c; }, [otherPlatform() && !ruleOff('plainPickers'), otherPlatform() && !ruleOff('timerMarked'), otherPlatform() && !ruleOff('statedPace'), otherPlatform() && !ruleOff('dotsByPlace'), otherPlatform() && !ruleOff('pickersInFrame')]).catch(() => {});
  const out = await recordGalleriesInPage(page, opts);
  // A row found by its own code's moves (SELF_ROWS_ARM) glides from step to step by a script tween: what was noted on
  // the way are frames of that tween, not stages of the site's, and played back as stages the copy's row jumped. Each
  // moving part is given instead a glide of the length the site's moves took (the player lets a part's own glide move
  // it), for its place, size and look.
  await page.evaluate(() => document.querySelectorAll('[data-pv-gal]').forEach((g) => {
    if (!g.__pvSelfRow) return; let c; try { c = JSON.parse(g.getAttribute('data-pv-gal')); } catch { return; }
    delete c.tr; const ms = g.__pvSelfRow, glide = (t) => ['left', 'top', 'width', 'height', 'transform', 'opacity'].map((k) => k + ' ' + t + 'ms ease').join(', ');
    // A part that comes round from one end of the row to the other jumps there, as on the live page, where it does so
    // out of view: one that moves against the rest, or by more than half the row, takes a 1 ms glide (the player still
    // leaves it to its own, so it doesn't sweep it across the others either).
    const S = c.steps || [], W = g.getBoundingClientRect().width || 1;
    const left = (st) => { const m = /(?:^|;)\s*left\s*:\s*(-?[\d.]+)(%|px)/.exec(st || ''); return m ? (m[2] === '%' ? +m[1] / 100 : +m[1] / W) : null; };
    S.forEach((st, k) => {
      const pv = S[(k - 1 + S.length) % S.length], ds = st.map((sl, j) => { const a = left(pv[j] && pv[j][1]), b = left(sl && sl[1]); return a === null || b === null ? null : b - a; });
      const mv = ds.filter((d) => d !== null && Math.abs(d) > 0.002), sg = mv.filter((d) => d > 0).length >= mv.length / 2 ? 1 : -1;
      st.forEach((sl, j) => { if (!Array.isArray(sl) || /(^|;)\s*transition\s*:/.test(sl[1] || '')) return; const d = ds[j], jump = d !== null && Math.abs(d) > 0.002 && (Math.sign(d) !== sg || Math.abs(d) > 0.5);
        sl[1] = (sl[1] ? sl[1].replace(/;?\s*$/, '; ') : '') + 'transition: ' + glide(jump ? 1 : ms) + ';'; });
    });
    g.setAttribute('data-pv-gal', JSON.stringify(c));
  })).catch(() => {});
  if (ruleOff('galleryTransit')) await page.evaluate(() => document.querySelectorAll('[data-pv-gal]').forEach((g) => { try { const c = JSON.parse(g.getAttribute('data-pv-gal')); if (c.tr) { delete c.tr; g.setAttribute('data-pv-gal', JSON.stringify(c)); } } catch {} })).catch(() => {});
  // Marketing pop-ups (the copy drops them) out of the way of the swipe tests below while they run: inKind's offer
  // drawer covered borrachito's full-screen phone reel, so the test never reached it ("not under the pointer"), the copy
  // was told the reel can't be swiped, and the check found the live one swiping and the copy not (Nov 29 showcase re-run).
  // (On a phone, a sideways swipe the carousel doesn't claim is the browser's "back": Volatus' Webflow slider let it
  // through, the page went back to nothing mid-capture, and the phone copy was saved empty (second Webflow round,
  // 2026-12-10). The page's edges don't pass a swipe on while these tests run. On every platform since
  // 2026-12-29: a Squarespace phone page with a ticket seller's frames went back to nothing at this step every time,
  // and on the runner its trip cards were missing from the copy. PRESERVE_OFF=swipeKeepsPage)
  // (One that came up after pop-ups were set aside, during the recording above, is set aside first: PRESERVE_OFF=promosLate.)
  if (otherPlatform() && !ruleOff('promosLate')) await page.evaluate(markPromos).catch(() => 0);
  await page.evaluate(([sel, other]) => { const st = document.createElement('style'); st.id = 'pv-swipe-pass'; st.textContent = sel + '{visibility:hidden!important;pointer-events:none!important}' + (other ? 'html,body{overscroll-behavior-x:none!important}' : ''); document.head.appendChild(st); }, [(otherPlatform() && !ruleOff('passHidesInside') ? OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']) : OVERLAY_SELECTORS).join(','), !ruleOff('swipeKeepsPage')]).catch(() => {});   // (and what is inside one: scrollers.mjs recordScrollers)
  try { await swipeTests(page, out); } finally { await page.evaluate(() => document.getElementById('pv-swipe-pass')?.remove()).catch(() => {}); }
  return out;
}
// Does a plain press on the picture turn the slideshow? Squarespace's gallery block goes on to the next one on a press
// anywhere on it, and the copy did nothing (the cause list, 2027-01-01). Pressed only where the page itself listens for a
// press on the slideshow or on what lies under the pointer, never on a link, a button or a picture that opens larger.
// Twice towards the right side and once towards the left: one that goes back from its left side is noted as such. One that
// plays by itself is pressed soon after it has turned, so its own next turn can't be taken for an answer.
// cfg.press: 1 = on, wherever it is pressed; 2 = back from the left half. PRESERVE_OFF=galleryPress
const PRESS_NOT = 'a[href],button,[role="button"],input,select,textarea,label,summary,video,audio,iframe,[contenteditable],[class*="lightbox" i],[data-lightbox],[data-pv-gal-next],[data-pv-gal-prev],[data-pv-gal-pick]';
// A finger's tap is taken by a link near it, not only by what lies right under it: Christchurch Weddings' phone page went
// to its Love Notes page so, in place, and that page was saved as the copy (2027-01-02). While we press, a click that
// lands on a link or a button is swallowed and the press counts for nothing. And where a press led away all the same, the
// page is not pressed again when it is captured anew. PRESERVE_OFF=pressHoldsLinks
const pressedAway = new Set();
async function pressTests(page, out) {
  const touch = (page.viewportSize()?.width || 1440) < 768, url = page.url(), holds = !ruleOff('pressHoldsLinks');
  if (holds && pressedAway.has(url)) return;
  if (holds) await page.evaluate((not) => { window.__pvPressEat = (e) => { if (e.target.closest?.(not)) { window.__pvPressAte = 1; e.preventDefault(); e.stopImmediatePropagation(); } }; addEventListener('click', window.__pvPressEat, true); }, PRESS_NOT).catch(() => {});
  try { await pressEach(page, out, touch, url, () => pressedAway.add(url)); }
  finally { if (holds) await page.evaluate(() => removeEventListener('click', window.__pvPressEat, true)).catch(() => {}); }
}
async function pressEach(page, out, touch, url, wentAway) {
  for (const r of out) {
    if (r.strip || r.id === undefined || !(r.steps > 1)) continue;
    try {
      const at = await page.evaluate(([id, not]) => {
        const L = window.__pvL; if (!L) return null;
        const g = [...document.querySelectorAll('[data-pv-gal]')].find((e) => { try { return JSON.parse(e.getAttribute('data-pv-gal')).id === id; } catch { return false; } });
        if (!g || g.closest('a[href],button')) return null;
        const hears = (e) => { for (let a = e; a; a = a.parentElement) { if (L.own.has(a) || L.reg.get(a)?.c) return true; if (a === g) return false; } return false; };
        if (![g, ...g.querySelectorAll('*')].some((e) => L.own.has(e) || L.reg.get(e)?.c)) return null;
        g.scrollIntoView({ block: 'center', behavior: 'instant' });
        const wide = [...g.querySelectorAll('[data-pv-gi]')];
        window.__pvPr = { g,
          // Which slides are drawn in the slideshow's box now.
          on: () => { const q = g.getBoundingClientRect(); return wide.map((e, i) => { let o = 1; for (let a = e; a && a !== g; a = a.parentElement) o *= +getComputedStyle(a).opacity; const b = e.getBoundingClientRect(), w = Math.min(b.right, q.right) - Math.max(b.left, q.left); return o > 0.5 && b.height > 0 && w > b.width / 2 && getComputedStyle(e).visibility !== 'hidden' ? i : -1; }).filter((i) => i >= 0).join(); },
          at: (f) => { const q = g.getBoundingClientRect(), x = q.left + q.width * f, y = Math.max(10, Math.min(innerHeight - 10, q.top + q.height / 2)), e = document.elementFromPoint(x, y); return e && g.contains(e) && hears(e) && !(e.closest(not) && g.contains(e.closest(not))) ? { x, y } : null; } };
        return { auto: +JSON.parse(g.getAttribute('data-pv-gal')).auto || 0 };
      }, [r.id, PRESS_NOT]);
      if (!at || (at.auto && at.auto < 3000)) continue;
      await sleep(700);
      const on = () => page.evaluate(() => window.__pvPr.on());
      // Settled: for one that plays by itself, 1.2 s after a turn of its own; else when it holds still.
      const quiet = async () => {
        const from = await on(); let last = from, since = Date.now(); const t0 = since;
        while (Date.now() - t0 < (at.auto ? at.auto + 3000 : 4000)) {
          await sleep(150); const n = await on(); if (n !== last) { last = n; since = Date.now(); }
          if (Date.now() - since > 1200 && (!at.auto || since > t0)) return last;
        }
        // (Nothing turned for longer than a whole turn takes: it is held still, and can be pressed.)
        return at.auto && since > t0 ? null : last;
      };
      const press = async (f) => {
        const was = await quiet(), q = was === null ? null : await page.evaluate((v) => window.__pvPr.at(v), f);
        if (!q) { if (process.env.PV_DEBUG_PRESS) console.error('press', r.id, f, 'not pressed', was, await page.evaluate((v) => { const g = window.__pvPr.g, b = g.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width * v, b.top + b.height / 2); return [Math.round(b.top), Math.round(b.height), e && e.outerHTML.slice(0, 160)]; }, f)); return null; }
        await page.evaluate(() => { window.__pvPressAte = 0; });
        if (touch) await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y);
        await sleep(Math.min(1100, at.auto ? at.auto - 1700 : 1100));
        if (page.url() !== url) { wentAway(); return { gone: true }; }
        if (await page.evaluate(() => window.__pvPressAte)) return null;
        const now = await on(); if (process.env.PV_DEBUG_PRESS) console.error('press', r.id, f, was, '->', now); return { was, now, went: now !== was };
      };
      // (The recording put the first slide back by hand, and the site's own count may stand on the last one: its next step
      // then brings up the first, and nothing seems to have happened. Pressed once more before it is believed.)
      let one = await press(0.75); if (one && !one.went && !one.gone) one = await press(0.75);
      const two = one?.went ? await press(0.75) : null, left = two?.went ? await press(0.2) : null;
      if (one?.gone || two?.gone || left?.gone) { r.pressError = 'a press changed the address'; return; }
      // One that answered by opening something over the page instead: shut again.
      if (one && !one.went) await page.keyboard.press('Escape').catch(() => {});
      r.press = two?.went ? (left?.went && left.now === two.was && left.now !== two.now && r.steps > 2 ? 2 : 1) : 0;
      if (r.press) await page.evaluate((v) => { const g = window.__pvPr.g, c = JSON.parse(g.getAttribute('data-pv-gal')); c.press = v; g.setAttribute('data-pv-gal', JSON.stringify(c)); }, r.press);
      await page.evaluate((id) => window.__pvHome && window.__pvHome[id] && window.__pvHome[id](), r.id);
    } catch (e) { r.pressError = String(e.message).split('\n')[0]; }
  }
}
async function swipeTests(page, out) {
  if (Array.isArray(out) && !ruleOff('galleryPress')) await pressTests(page, out);
  // Can a visitor drag the strip? Only a real pointer tells: press on it, move 60 pixels and see whether the slides
  // came along, then move back and let go where the press began, so it rests where it was. (The reel on borrachito
  // does not follow a drag; list carousels do.) The click that would follow is swallowed so no link opens.
  // Galleries that are not strips (summary carousels, 7.0 slideshows): does a sideways swipe change the slide? Colorize's
  // summary carousel ignores one, and the copy used to move on any drag. Swipe left, see whether anything changed, swipe
  // back; if it did not come back, the first slide is put back as recorded. Ones that play on their own timer are not
  // tested (they change anyway) and keep answering a swipe.
  if (Array.isArray(out)) for (const r of out) {
    if (r.strip || r.id === undefined || r.how === 'timer' || !(r.steps > 1)) continue;
    try {
      const box = await page.evaluate((id) => {
        const g = [...document.querySelectorAll('[data-pv-gal]')].find((e) => { try { return JSON.parse(e.getAttribute('data-pv-gal')).id === id; } catch { return false; } });
        if (!g) return null; g.scrollIntoView({ block: 'center', behavior: 'instant' }); window.__pvG = g;
        window.__pvSig = () => [...g.querySelectorAll('[data-pv-gi]')].map((e) => [...e.attributes].filter((a) => !/^data-pv-/.test(a.name)).map((a) => a.name + '=' + a.value).join('|') + '#' + [...e.parentElement.children].indexOf(e)).join('\n');
        window.__pvEat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); }; addEventListener('click', window.__pvEat, true);
        const q = g.getBoundingClientRect(); return { x: Math.max(0, q.left), w: Math.min(innerWidth, q.right) - Math.max(0, q.left), vh: innerHeight };
      }, r.id);
      if (!box) continue;
      let b2 = null;
      for (let t = 0; t < 12; t++) { await sleep(250); const q = await page.evaluate(() => { const q = window.__pvG.getBoundingClientRect(); return { y: q.top, h: q.height }; }); if (b2 && Math.abs(q.y - b2.y) < 1) { b2 = q; break; } b2 = q; }
      const x0 = box.x + box.w / 2, y0 = Math.max(10, Math.min(box.vh - 10, b2.y + b2.h / 2));
      const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && window.__pvG.contains(e); }, [x0, y0]);
      if (under) {
        const touch = (page.viewportSize()?.width || 1440) < 768;
        const cdp = touch ? await page.context().newCDPSession(page) : null;
        // Across the middle three fifths of the gallery, as the check's drag goes: a carousel of wide slides (Ela House's
        // Flickity "recent work", 2026-11-28) only moves on once dragged past half a slide, and a 120 px swipe left it in
        // place, so the copy was told it ignores swipes and the check then found the live one dragged and the copy not.
        const reach = Math.max(120, box.w * 0.6), xs = (dir) => x0 - dir * reach / 2;
        // Whether the row goes along with the pointer while it is dragged, and where it comes to rest: the slides' places
        // a third of the way through the swipe, at its end and once settled (build.mjs GALLERY_SCRIPT cfg.fol: rows of
        // slides placed inside one moving part only jumped once let go; Dos Foxes, Shopify held-back stores, 2026-12-30).
        // Told from two places in the drag, not from the start: a slider the recording put back by hand first jumps to
        // the slide it still thinks it is on. Other platforms. PRESERVE_OFF=rowFollows
        const follows = otherPlatform() && !ruleOff('rowFollows'), rows = [];
        const cells = () => page.evaluate(() => [...window.__pvG.querySelectorAll('[data-pv-gi]')].filter((e) => e.closest('[data-pv-gal]') === window.__pvG && e.children.length > 1 && /(^|;)\s*(transform|left)\s*:/.test(e.getAttribute('style') || '')).map((e) => [+e.getAttribute('data-pv-gi'), [...e.children].map((c) => { const r = c.getBoundingClientRect(); return r.width ? r.left : null; })])).catch(() => []);
        const swipe = async (dir) => {
          if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: xs(dir), y: y0 }] }); else { await page.mouse.move(xs(dir), y0); await page.mouse.down(); }
          for (let k = 1; k <= 6; k++) { const x = xs(dir) + dir * reach * k / 6; if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 }] }); else await page.mouse.move(x, y0); await sleep(30); if (follows && dir < 0 && (k === 2 || k === 6)) { await sleep(60); rows.push(await cells()); } }
          const mid = await sig();
          if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
          await sleep(1100);
          return mid;
        };
        const sig = () => page.evaluate(() => window.__pvSig());
        // It answers a swipe if it changed while being dragged, or once let go. Mid-drag counts because the recording above
        // put the slides back by hand: Ela House's Flickity still thought it was on a later slide, so the first swipe
        // ended exactly where the recording began and looked like nothing had happened.
        const s0 = await sig(), mid = await swipe(-1);
        r.swipe = mid !== s0 || (await sig()) !== s0;
        let fol = null;
        if (r.swipe && follows && rows.length === 2) {
          rows.push(await cells()); const want = -reach * 4 / 6;
          for (const [gi, a] of rows[0]) {
            const b = rows[1].find((q) => q[0] === gi)?.[1], c = rows[2].find((q) => q[0] === gi)?.[1]; if (!b || !c || b.length !== a.length || c.length !== a.length) continue;
            const ok = a.map((x, i) => (x !== null && b[i] !== null && Math.abs(b[i] - x - want) < Math.abs(want) * 0.35 ? i : -1)).filter((i) => i >= 0);
            if (ok.length < 2 || ok.length < a.filter((x) => x !== null).length / 2) continue;
            const rest = ok.map((i) => c[i] - b[i]).sort((x, y) => x - y)[ok.length >> 1];
            fol = r.follows = { e: gi, land: Math.max(0, Math.round(reach - rest)), w: Math.round(box.w) }; break;
          }
        }
        if (r.swipe) { await swipe(1); if ((await sig()) !== s0) await page.evaluate((id) => window.__pvHome && window.__pvHome[id] && window.__pvHome[id](), r.id); }
        if (cdp) await cdp.detach().catch(() => {});
        await page.evaluate(([sw, fol]) => { const g = window.__pvG, c = JSON.parse(g.getAttribute('data-pv-gal')); c.swipe = sw ? 1 : 0; if (fol) c.fol = fol; g.setAttribute('data-pv-gal', JSON.stringify(c)); }, [r.swipe, fol]);
      }
      await page.evaluate(() => removeEventListener('click', window.__pvEat, true));
    } catch (e) { r.swipeError = String(e.message).split('\n')[0]; await page.mouse.up().catch(() => {}); }
  }
  if (Array.isArray(out)) for (const r of out) {
    if (!r.strip || r.id === undefined) continue;
    try {
      const sel = '[data-pv-gal]';
      const box = await page.evaluate(([sel, id]) => {
        const g = [...document.querySelectorAll(sel)].find((e) => { try { return JSON.parse(e.getAttribute('data-pv-gal')).id === id; } catch { return false; } });
        if (!g) return null; g.scrollIntoView({ block: 'center', behavior: 'instant' }); window.__pvG = g;
        window.__pvXs = () => { const c = JSON.parse(g.getAttribute('data-pv-gal')); return c.strip.sl.map((j) => g.querySelector('[data-pv-gi="' + j + '"]')).map((e) => (e ? e.getBoundingClientRect().left : 0)); };
        window.__pvEat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); }; addEventListener('click', window.__pvEat, true);
        const q = g.getBoundingClientRect(); return { x: Math.max(0, q.left), y: q.top, w: Math.min(innerWidth, q.right) - Math.max(0, q.left), h: q.height, vh: innerHeight };
      }, [sel, r.id]);
      if (!box) continue;
      await sleep(500);
      // A page that scrolls smoothly may still be on its way: wait until the gallery holds still, and press only if it is
      // really under the pointer.
      let b2 = null;
      for (let t = 0; t < 12; t++) { const q = await page.evaluate(() => { const q = window.__pvG.getBoundingClientRect(); return { y: q.top, h: q.height }; }); if (b2 && Math.abs(q.y - b2.y) < 1) { b2 = q; break; } b2 = q; await sleep(250); }
      const x0 = box.x + box.w / 2, y0 = Math.max(10, Math.min(box.vh - 10, b2.y + b2.h / 2));
      const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && window.__pvG.contains(e); }, [x0, y0]);
      if (!under) { r.strip.dragError = 'not under the pointer'; await page.evaluate(() => removeEventListener('click', window.__pvEat, true)); continue; }
      const xs0 = await page.evaluate(() => window.__pvXs());
      const touch = (page.viewportSize()?.width || 1440) < 768;
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      const down = () => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] }) : page.mouse.move(x0, y0).then(() => page.mouse.down()));
      const move = (dx) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx, y: y0 }] }) : page.mouse.move(x0 + dx, y0));
      const upp = () => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
      await down();
      for (const dx of [-10, -20, -30, -40, -50, -60]) { await move(dx); await sleep(30); }
      await sleep(150);
      const xs1 = await page.evaluate(() => window.__pvXs());
      for (const dx of [-45, -30, -15, 0]) { await move(dx); await sleep(30); }
      await upp(); await sleep(900);
      const xs2 = await page.evaluate(() => window.__pvXs());
      // The slides on show came along with the pointer. Compared as places on screen, not slide by slide: an endless
      // carousel keeps doubles of its slides and may swap which copy is on show as a drag begins (maria dubin's list
      // carousel, 2026-11-24: its real slides jumped off screen and their doubles took over, so it read "no drag").
      const vis = (xs) => xs.filter((x) => Math.abs(x) < 4000).sort((a, b) => a - b);
      const v0 = vis(xs0), d = vis(xs1).map((x) => { const n = v0.reduce((m, y) => (Math.abs(x - y) < Math.abs(x - m) ? y : m), Infinity); return Math.abs(x - n) < 150 ? x - n : null; }).filter((v) => v !== null && Math.abs(v) > 2);
      // (Doubles left behind where a slide was don't move, so only places that moved count; at least two must have, unless
      // only one slide was on show: a slideshow of slides as wide as the page, like not crispy enough's testimonials
      // (2026-11-28), has one place on screen, and the slide coming in from off screen has no place to be matched to.)
      const shown1 = xs0.filter((x) => x > box.x - 5 && x < box.x + box.w - 5).length === 1;
      d.sort((a, b) => a - b); const md = d.length >= 2 || (d.length === 1 && shown1) ? d[d.length >> 1] : 0;
      r.strip.drag = md < -35 && md > -75;
      r.strip.dragRest = xs2.every((x, j) => Math.abs(x - xs0[j]) < 2);
      // One that doesn't follow the pointer may still move on a slide once a swipe is let go: Squarespace's full-screen
      // reel does on a phone (borrachito, Nov 29 showcase re-run). Swipe across the middle three fifths and let go; if
      // the slides moved, the copy steps one slide per swipe, and the gallery is put back on its first slide.
      if (!r.strip.drag) {
        const reach = Math.max(120, box.w * 0.6), from = x0 + reach / 2;
        // With a mouse, from a place with no words under it and with nothing selected: a press on words starts
        // selecting them, and code that takes a quick sideways move for a swipe may ignore it while words are
        // selected (Webflow's slider does: Tax Star's testimonials moved on under the mouse on the live page, but
        // both swipes here began on the quote and read "no swipe", so the copy's did nothing; 2026-12-22). The row
        // through the middle is tried first, then rows nearer the top and the bottom.
        let ys = y0, xs = from, flick = 0;
        if (!touch && !ruleOff('swipeOffWords')) { const at = await page.evaluate(([x0, w, y, top, h, vh, reach]) => {
          const words = (x, y) => { const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null, n = r && r.startContainer;
            if (!n || n.nodeType !== 3 || !n.nodeValue.trim()) return false;
            const q = document.createRange(); q.selectNodeContents(n); return [...q.getClientRects()].some((c) => x >= c.left - 2 && x <= c.right + 2 && y >= c.top - 2 && y <= c.bottom + 2); };
          // (And where the first quick move stays on one part: the same code drops a press whose pointer has left the
          // part it began on before the move is seen.)
          for (const one of [true, false]) for (const f of [0.5, 0.2, 0.8, 0.08, 0.92, 0.35, 0.65]) for (const fx of [0.3, 0.4, 0.2, 0.1, 0.45]) {
            const yy = Math.max(10, Math.min(vh - 10, top + h * f)), xx = Math.min(x0 + w * fx, x0 + reach / 2), e = document.elementFromPoint(xx, yy);
            if (!e || !window.__pvG.contains(e) || e.closest('a, button, input, textarea, select') || words(xx, yy)) continue;
            if (one && (document.elementFromPoint(xx - 64, yy) !== e || words(xx - 64, yy))) continue;
            return [xx, yy, one ? 60 : 0]; }
          return null;
        }, [x0, box.w, y0, b2.y, b2.h, box.vh, reach]).catch(() => null); if (at) [xs, ys, flick] = at; }
        const swipeOnce = async () => {
          await sleep(300); if (!touch) await page.evaluate(() => { try { getSelection().removeAllRanges(); } catch {} }).catch(() => {});
          const xsA = await page.evaluate(() => window.__pvXs());
          if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y: ys }] }); else { await page.mouse.move(xs, ys); await page.mouse.down(); if (flick) { await page.mouse.move(xs - flick, ys); await sleep(30); } }
          for (let k = 1; k <= 6; k++) { const x = touch ? from - reach * k / 6 : xs - flick - (reach - flick) * k / 6; if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: ys }] }); else await page.mouse.move(x, ys); await sleep(30); }
          await upp(); await sleep(1300); if (!touch) await page.evaluate(() => { try { getSelection().removeAllRanges(); } catch {} }).catch(() => {});
          const xsB = await page.evaluate(() => window.__pvXs());
          // Slide by slide: a reel shows each slide in the same place in turn, so the places on screen alone don't change.
          return xsB.some((x, j) => Math.abs(x - xsA[j]) > 40);
        };
        // Twice if need be: the reel ignored the first swipe after the recording above had pressed its arrows.
        r.strip.swipe = await swipeOnce() || await swipeOnce();
        if (r.strip.swipe) await page.evaluate((id) => window.__pvHome && window.__pvHome[id] && window.__pvHome[id](), r.id);
      }
      await page.evaluate(([drag, swipe]) => {
        const g = window.__pvG, c = JSON.parse(g.getAttribute('data-pv-gal')); c.strip.drag = drag; if (swipe) c.strip.swipe = 1; g.setAttribute('data-pv-gal', JSON.stringify(c));
        removeEventListener('click', window.__pvEat, true);
      }, [r.strip.drag, !!r.strip.swipe]);
      if (cdp) await cdp.detach().catch(() => {});
    } catch (e) { r.strip.dragError = String(e.message).split('\n')[0]; await page.mouse.up().catch(() => {}); }
  }
}

// How long the slideshow recorder may go on (see where it is called).
// The room a page leaves under a header that is always in view, when the bar of announcements the copy leaves out
// stands inside that header: a set number for both together (Premiata: 107 px for a 42 px bar and a 62 px header). With
// the bar gone the header is shorter and the page's opening picture stood under an empty white band (Shopify working
// set, 2026-12-29). Where the room is as large as header and bar together, and the site's own code leaves it so once
// the bar is hidden, the page starts higher by the bar's height. Returns that height. Other platforms only.
// PRESERVE_OFF=barRoom
export async function barRoom(page) {
  return page.evaluate(async (sel) => {
    const main = document.querySelector('main,[role="main"]'); if (!main) return 0;
    let head = null; for (const e of document.querySelectorAll('body *')) {
      if (getComputedStyle(e).position !== 'fixed' || e.closest('[data-preserve-promo]') || main.contains(e)) continue; const r = e.getBoundingClientRect();
      if (Math.abs(r.top) <= 3 && r.width >= innerWidth * 0.9 && r.height > 25 && r.height < innerHeight * 0.4 && e.querySelector('a[href]') && e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) { head = e; break; }
    }
    if (!head) return 0;
    const bars = [...head.querySelectorAll(sel)].filter((e) => /static|relative/.test(getComputedStyle(e).position) && !e.parentElement.closest(sel)); if (!bars.length) return 0;
    const was = bars.map((e) => [e.style.getPropertyValue('display'), e.style.getPropertyPriority('display')]), tall = () => head.getBoundingClientRect().height;
    const room = () => main.getBoundingClientRect().top + scrollY + (parseFloat(getComputedStyle(main).paddingTop) || 0);
    const full = tall(), r0 = room(); for (const e of bars) e.style.setProperty('display', 'none', 'important');
    dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 500));
    const h = Math.round(full - tall()), r1 = room();
    bars.forEach((e, i) => (was[i][0] ? e.style.setProperty('display', was[i][0], was[i][1]) : e.style.removeProperty('display')));
    for (const e of bars) if (e.getAttribute('style') === '') e.removeAttribute('style');
    dispatchEvent(new Event('resize'));
    if (h < 10 || Math.abs(r0 - full) > 24 || Math.abs(r1 - r0) > 4) return 0;
    main.style.setProperty('margin-top', (parseFloat(getComputedStyle(main).marginTop) || 0) - h + 'px', 'important'); return h;
  }, [...OVERLAY_SELECTORS, '[data-preserve-promo]'].join(','));
}

export const galleryRoom = (longer) => (longer ? { watchMs: 24000, maxSteps: 40, maxMs: 120000 } : otherPlatform() ? { allMs: 240000, ...(ruleOff('galleryRoundRoom') ? {} : { maxSteps: 44, maxMs: 60000 }) } : {});
// A row whose own code moves it on by a timer, with no arrows and no name that says what it is: Snøhetta's hero
// (custom-built, held-back set, 2026-12-25) is nine project cards in a plain box, and every 4 s the site's code gives
// each card the place, width and look of the one before it, so the row steps along by one. Nothing named it a
// gallery, so it was never watched, and the copy's row stood still. From early on, each change the page makes to an
// element's inline style while the window is left alone (no scroll, pointer or key for 1.5 s) is noted against the
// element's holder, in bursts (changes less than a second apart). A holder that had at least three like children
// changed in each of three bursts, at an even beat of 1.5 s or more, is a gallery to watch like any other
// (recordGalleries' timer path records its steps, or leaves it if it never moves again). Other platforms only.
// PRESERVE_OFF=selfSteppingRows
export const SELF_ROWS_ARM = () => {
  if (window.__pvSR) return;
  const S = window.__pvSR = { by: new Map(), quiet: 0 };
  const touch = () => { S.quiet = performance.now(); };
  addEventListener('scroll', touch, { capture: true, passive: true });
  for (const k of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(k, touch, { capture: true, passive: true });
  const key = (e) => e.tagName + '.' + ((e.getAttribute('class') || '').trim().split(/\s+/)[0] || '');
  S.mo = new MutationObserver((ms) => {
    const t = performance.now();
    if (t - S.quiet < 1500) return;
    for (const m of ms) {
      const e = m.target, p = e.parentElement;
      if (!p || p === document.body || p === document.documentElement || p.children.length < 3) continue;
      let r = S.by.get(p);
      if (!r) { if (S.by.size > 300) continue; r = { b: [] }; S.by.set(p, r); }
      let c = r.b[r.b.length - 1];
      if (!c || t - c.last > 1000) { c = { t0: t, last: t, k: new Map() }; r.b.push(c); if (r.b.length > 8) r.b.shift(); }
      c.last = t; const kk = key(e); if (!c.k.has(kk)) c.k.set(kk, new Set()); c.k.get(kk).add(e);
    }
  });
  S.mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['style'] });
};

async function recordGalleriesInPage(page, { watchMs = 9000, maxSteps = 30, maxMs = 45000, allMs = 0, anyKeys = otherPlatform() } = {}) {
  if (ruleOff('timerGoesOn')) await page.evaluate(() => { window.__pvNoGoesOn = 1; }).catch(() => {});
  return page.evaluate(async ([gSel, nSel, pSel, watchMs, maxSteps, maxMs, allMs, anyKeys, arrowRows, pickRound, stagedFade, dragHidden, autoBack, stagedWatch, foundCtl, stepVars, curParts, twoSided, firstSlide, skipPause, pickOrder, homeDiff, selfRows, slimOk, nativeRows, arrowLook, timerOrder, wordsBeside, dragAgain, ownRow, tapToo, ringToo, homeRedrawn, autoFound, firstRest, markFirst, boxArrows, markTurns, turnEntrances, picksMarked, noMoreAsked]) => {
    const T0 = performance.now();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const BLOCK = '[id^="block-"],.sqs-block,[data-block-id],section[data-section-id],.shopify-section[id]';
    const shown = (e) => { for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') return false; } const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
    // What it slides between: pictures, or the slides of a carousel library, which can be words alone (Ela House's
    // "kind words" quotes in a Flickity carousel were left out, so the copy's quotes couldn't be swiped, 2026-11-28).
    const pics = (e) => e.querySelectorAll('img, .swiper-slide, [data-slide-index], .slide, .list-item, [class*="__slide"], .flickity-slider > *, .slick-slide, .splide__slide, .glide__slide, .w-slide').length;
    const blockOf = (e) => e.closest(BLOCK) || e.parentElement;
    const cand = new Set([...document.querySelectorAll(gSel)]);
    for (const b of document.querySelectorAll(nSel)) { const c = b.closest(gSel); if (c) cand.add(c); }
    // A carousel nothing names but its arrows (an app's reviews or Instagram row: a "previous" and a "next" button
    // beside a single row of like parts, in boxes with names of the app's own; Judge.me on Contourkin, Instafeed on
    // Alias Mae, Shopify round 4, 2026-12-22): the smallest box that holds both arrows and such a row is the gallery.
    // A grid in several rows with "next page" under it is not a row.
    const rowIn = (p) => {
      let n = 0;
      for (const t of p.querySelectorAll('*')) {
        if (++n > 600) break;
        if (t.children.length < 3) continue;
        const k0 = t.children[0], key = (e) => e.tagName + '.' + ((e.getAttribute('class') || '').trim().split(/\s+/)[0] || '');
        const kids = [...t.children].filter((c) => key(c) === key(k0)).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 40 && r.height > 40);
        if (kids.length < 3) continue;
        const hs = kids.map((r) => r.height).sort((x, y) => x - y), h = hs[hs.length >> 1];
        if (Math.max(...kids.map((r) => r.top)) - Math.min(...kids.map((r) => r.top)) <= h * 0.6) return kids.length;
      }
      return 0;
    };
    const byArrows = new Set();
    if (arrowRows) for (const b of document.querySelectorAll(nSel)) {
      if (b.closest('a[href]') || !shown(b)) continue;
      // (A box that is named a carousel but holds no pictures, only cards of words: its row counts for it.)
      { const c = b.closest(gSel); if (c) { if (c.querySelector(pSel) && rowIn(c)) byArrows.add(c); continue; } }
      for (let p = b.parentElement, d = 0; p && p !== document.body && d < 6; p = p.parentElement, d++) {
        if (!p.querySelector(pSel)) continue;
        const r = p.getBoundingClientRect(); if (r.height > innerHeight * 1.5) break;
        if (rowIn(p)) { cand.add(p); byArrows.add(p); break; }
      }
    }
    // Rows the site's code steps along by a timer, found by what they did (SELF_ROWS_ARM above).
    if (selfRows && window.__pvSR) {
      window.__pvSR.mo.disconnect(); const rows = [];
      for (const [p, r] of window.__pvSR.by) {
        if (!p.isConnected || cand.has(p) || p.closest('[data-pv-gal],[data-pv-scr],[data-pv-swiper],[data-pv-tick],[data-pv-cycle]') || [...cand].some((c) => c.contains(p))) continue;
        // Each burst: at least three like children changed, and done within 2.5 s (not a part that never rests).
        const B = r.b.filter((c) => c.last - c.t0 < 2500 && [...c.k.values()].some((v) => v.size >= 3));
        if (B.length < 3) continue;
        const iv = B.slice(1).map((c, i) => c.t0 - B[i].t0).sort((x, y) => x - y), m = iv[iv.length >> 1];
        if (m < 1500 || iv.some((x) => Math.abs(x - m) > m * 0.25)) continue;
        const q = p.getBoundingClientRect(); if (q.width < 200 || q.height < 60 || !shown(p)) continue;
        const ls = B.map((c) => c.last - c.t0).sort((x, y) => x - y); p.__pvSRms = Math.max(150, Math.min(2000, Math.round(ls[ls.length >> 1] / 10) * 10));
        rows.push(p);
      }
      // Rows side by side that keep step with each other (Snøhetta's cards and the row of their captions above them)
      // are one gallery, their shared holder: recorded one after the other, each would have taken its own round, and
      // in the copy the two would no longer have moved together.
      for (const p of rows) {
        const twin = rows.some((o) => o !== p && o.parentElement === p.parentElement);
        const g = twin && p.parentElement !== document.body ? p.parentElement : p;
        if (!cand.has(g) && ![...cand].some((c) => c !== g && c.contains(g))) { cand.add(g); byArrows.add(g); g.__pvSelfRow = Math.max(g.__pvSelfRow || 0, p.__pvSRms); }
      }
    }
    const byBlock = new Map();
    for (const c of cand) {
      const r = c.getBoundingClientRect();
      // A slim bar of messages that slides between them (Primitive Skate's 32 px announcement slideshow, a Flickity
      // carousel with arrows: left out for its height, its arrows were then recorded as presses that set one fixed
      // slide and the bar stood still mid-glide, Shopify round 5, 2026-12-26): a carousel library's own slides, two
      // or more, in a box at least 200 wide and 20 tall, count whatever the height (rule slimGalleries).
      const slim = slimOk && r.width >= 200 && r.height >= 20 && r.height < 60 && c.querySelectorAll('.flickity-slider > *, .swiper-slide, .slick-slide, .splide__slide, .glide__slide, .keen-slider__slide, .embla__slide').length >= 2;
      if (r.width < 100 || (r.height < 60 && !slim) || !shown(c) || (pics(c) < 2 && !byArrows.has(c)) || c.closest('.swiper,.swiper-initialized') || c.querySelector('.swiper-initialized,.swiper-container-initialized')) continue;
      // A row the browser scrolls, already recorded with its arrows (scrollers.mjs), is not a gallery of ours.
      if (c.closest('[data-pv-scr]') || c.querySelector('[data-pv-scr]')) continue;
      // A row the browser itself scrolls sideways, with nothing recorded for it by the row recorder (on a phone its
      // arrows are hidden and a finger moves it): taken as a slideshow, the copy's player took the finger's drag for
      // itself and the row could no longer be swiped (Hikeep's product rows, "slider-element" boxes with overflow
      // auto and snap points, Shopify round 5, 2026-12-26). Left to the browser, it scrolls in the copy as on the
      // live page (rule nativeRowStays).
      if (nativeRows) { const nat = (e) => { const s = getComputedStyle(e); if (!(/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 40 && e.clientWidth >= r.width * 0.6)) return false;
          // (Only where something in it lies off to a side for the scrolling to reach. A slideshow set to fade keeps
          // its slides one over the other in such a box and never scrolls it: Yellowbox's hero, three slides that
          // fade every six seconds with arrows, was passed over by this rule, nothing recorded it, and the copy's
          // hero stood still with dead arrows (Shopify round 5, 2026-12-26). PRESERVE_OFF=nativeRowStacked)
          if (nativeRows !== 2) return true;
          const b = e.getBoundingClientRect(); return [...e.children].some((k) => { const q = k.getBoundingClientRect(); return q.width > 0 && (q.right > b.right + 40 || q.left < b.left - 40); }); };
        let n = 0, hit = nat(c); if (!hit) for (const e of c.querySelectorAll('*')) { if (++n > 300) break; if (nat(e)) { hit = true; break; } }
        if (hit) continue; }
      const b = blockOf(c), prev = byBlock.get(b);
      if (!prev || c.contains(prev)) byBlock.set(b, c);
    }
    // Where a page has no blocks to tell galleries apart (other platforms), a slider and the frame inside it both
    // qualify: the two would be recorded as two galleries over the same slides, and in the copy each stand-in moved
    // them without the other knowing (Volatus' Webflow slider: after a drag, "next" did nothing once; second Webflow
    // round, 2026-12-10). The outer one is the gallery.
    // But a box that holds several sliders side by side is a section of the page, not a gallery (a part named
    // "section_slider" around a row of tabs, each tab with its own slider; tailg.at, 2026-12-21): recorded as one
    // gallery, only the first slider was stepped, the others' arrows were wired to it, and the tabs, being inside a
    // gallery, were never tried as presses, so they did nothing in the copy. The sliders inside are the galleries.
    // (Counted whether or not they show now, since all but one tab's are hidden; each must have slides and a "next" of its own.)
    if (anyKeys) for (const [b, c] of [...byBlock]) { const ins = [...c.querySelectorAll(gSel)].filter((o) => pics(o) >= 2 && o.querySelector(nSel)); if (ins.filter((o) => !ins.some((m) => m !== o && o.contains(m))).length > 1) byBlock.delete(b); }
    if (anyKeys) for (const [b, c] of [...byBlock]) if ([...byBlock.values()].some((o) => o !== c && o.contains(c))) byBlock.delete(b);
    // Words that change with the pictures but sit beside them: a deck of blocks, one per slide, one shown and the rest
    // hidden, laid over the slideshow from outside its box. Of parts outside we keep only an inline style or two, so
    // the switch from one block to the next was never recorded, and SoccerMaxx's phone page opened on the first
    // picture with the second slide's block and no heading at all (Shopify working set, 2026-12-26). Where a holder
    // of the slideshow's own size has such a deck in it, the holder is the slideshow (rule wordsBeside).
    if (wordsBeside) for (const [b, c] of [...byBlock]) {
      if (c.classList.contains('slick-slider')) continue;
      const r = c.getBoundingClientRect(), rows = new Set([...c.querySelectorAll('*')].map((e) => e.children.length));
      const deck = (e) => { const K = [...e.children]; return K.length > 1 && rows.has(K.length) && K.every((k) => k.tagName === K[0].tagName && k.textContent.trim()) && K.filter((k) => getComputedStyle(k).display !== 'none').length === 1; };
      for (let a = c.parentElement, d = 0; a && a !== document.body && d < 3; a = a.parentElement, d++) {
        const q = a.getBoundingClientRect(); if (q.height > r.height * 1.3 || q.width > r.width * 1.3) break;
        if ([...byBlock.values()].some((o) => o !== c && a.contains(o))) break;
        if ([...a.querySelectorAll('*')].some((e) => !c.contains(e) && !e.contains(c) && deck(e))) { byBlock.set(b, a); break; }
      }
    }
    const insts = (() => { try { return window.Y?.Squarespace?.GalleryManager?.getGalleries?.() || []; } catch { return []; } })();
    const out = [];
    let id = 0;
    // (A gallery can come round a second time: see "builds its pages" below.)
    const queue = [...byBlock], built = new Set();
    // While a carousel is stepped with the keyboard it keeps the keyboard: a pop-up we have hidden can still be
    // guarding it, and takes it straight back the moment anything else on the page is given it (Besame Cosmetics'
    // phone page: a sign-up pop-up's guard left its reviews carousel, which answers the arrow keys only while it has
    // the keyboard, unrecorded, so swiping it did nothing in the copy; Shopify round 3, 2026-12-11). The guard never
    // hears that the carousel was given it.
    let keyHolder = null;
    const keepKeys = (e) => { if (keyHolder && e.target instanceof Node && keyHolder.contains(e.target)) e.stopImmediatePropagation(); };
    if (anyKeys) { addEventListener('focusin', keepKeys, true); addEventListener('focus', keepKeys, true); }
    let cLast = null;
    // (noMoreAsked, told where the walk begins.) One left to play until it stood still and taken again is known to play
    // by itself: its requests are held from the start.
    let askedAgain = null; const playsSelf = new Set();
    const holdAsks = (res) => {
      if (!noMoreAsked || askedAgain) return;
      const F = window.fetch, X = XMLHttpRequest.prototype, O = X.open, S = X.send, never = new WeakSet(), note = () => { res.unasked = (res.unasked || 0) + 1; };
      window.fetch = function (u, o) { const m = String((o && o.method) || (u && u.method) || 'GET').toUpperCase(); if (m !== 'GET') return F.apply(this, arguments); note(); return new Promise(() => {}); };
      X.open = function (m) { if (String(m).toUpperCase() === 'GET') never.add(this); else never.delete(this); return O.apply(this, arguments); };
      X.send = function () { if (never.has(this)) { note(); return undefined; } return S.apply(this, arguments); };
      askedAgain = () => { window.fetch = F; X.open = O; X.send = S; askedAgain = null; };
    };
    for (const [block, g] of queue) {
      if (askedAgain) askedAgain();
      keyHolder = null; if (cLast) cLast.disconnect();
      // A page of many boxes with carousel-like names (Shopify): what is left when the time is up stays as it is.
      if (allMs && performance.now() - T0 > allMs) { out.push({ skip: 'out of time' }); break; }
      const res = { kind: (g.className.baseVal ?? g.className).toString().trim().split(/\s+/)[0] };
      out.push(res);
      const els = [g, ...g.querySelectorAll('*')];
      // Where each one sat: a slideshow that takes its outgoing slide out of the page for a moment and puts it back later
      // (Squarespace's full-screen slideshow, Ela House on phones, 2026-11-28) must still get it back when put home.
      const par0 = els.map((e) => e.parentElement);
      // What a step can change on an element: its classes, its inline style, short state attributes (7.1 gallery
      // sections mark the shown slide with data-active / data-in, list carousels with aria-hidden, arrows at the end with
      // aria-disabled), and its place
      // among its siblings (7.1 fullscreen slideshows move the shown slide to the end of the list).
      const STATE = /^(data-(?!src$|image$|image-|load$|slide-url$|pv-|preserve)[\w-]+|aria-(?!label|labelledby|describedby|controls|roledescription)[\w-]+|tabindex|inert|disabled)$/;
      const attrs = (e) => [...e.attributes].filter((a) => STATE.test(a.name) && a.value.length < 40).map((a) => a.name + '=' + a.value).sort().join('\u001f');
      const ord = (e) => (e.parentElement ? [...e.parentElement.children].indexOf(e) : 0);
      const snap = () => els.map((e) => [e.getAttribute('class') || '', e.getAttribute('style') || '', attrs(e), ord(e)]);
      const noUrl = (st) => st.replace(/(^|;)\s*[\w-]+\s*:[^;]*url\([^)]*\)[^;]*/g, '$1').replace(/^;+|;;+/g, ';').replace(/^;/, '');
      const ren = (t) => t.replace(/data-sqsp?-/g, 'data-ps-').replace(/(^|[^\w-])sqsrte-/g, '$1rte-').replace(/(^|[^\w-])sqsp?-/g, '$1ps-').replace(/(^|[^\w-])tweak-/g, '$1tw-');
      // Which parts the site itself marks as current (rule wordsBeside).
      const curOf = (x) => x.map((v, i) => (/aria-(current|selected)=(true|page|step)/.test(v[2]) ? i : -1)).filter((i) => i >= 0).join();
      const same = (a, b) => a.length === b.length && a.every((x, i) => x[0] === b[i][0] && x[1] === b[i][1] && x[2] === b[i][2] && x[3] === b[i][3]);
      const settle = async () => { let a = snap(); for (let t = 0; t < 20; t++) { await sleep(150); const b = snap(); if (same(a, b)) return b; a = b; } return a; };
      // Still for a good while, not just for a moment: a change made in stages (the new slide marked, shown, faded
      // in, the old one put away a second later) rests between its stages longer than settle() waits.
      const calm = async (ms) => { let a = snap(), t = performance.now(); const t0 = t; while (performance.now() - t < ms && performance.now() - t0 < 4000) { await sleep(100); const b = snap(); if (!same(a, b)) { a = b; t = performance.now(); } } return a; };
      // A slick carousel's own arrows may be drawn afresh on every step (React, SuperCLEAN's reviews row): only its slides count.
      const growIn = (g.classList.contains('slick-slider') && g.querySelector('.slick-track')) || g, grown0 = growIn.querySelectorAll('*').length; if (playsSelf.has(g)) holdAsks(res);
      // Parts the gallery's code puts only in the slide or dot that is current, taking them out of the one before (React:
      // the shown slide's words and buttons, the running dot's progress bar; Lucid Motors' hero, custom-built sites,
      // round 4, 2026-12-23). The gallery seemed to add and remove elements as it moved and was left out, so the copy's
      // hero stood still on one slide and its arrows and dots did nothing. Such a part is one that leaves one of the
      // gallery's own elements as a like one (same tag and first name) comes into another, never two at once in the same
      // place. Each slide's own is noted at every step and, once the recording is done, every slide and dot keeps its
      // own in the copy, shown only at the steps where it was there live. Other platforms only.
      // PRESERVE_OFF=galleryCurrentParts
      const cIdx = new Map(els.map((e, i) => [e, i])), cKeys = new Set(), kidG = curParts && anyKeys ? els.map((e) => [...e.children]) : []; let kid0 = [];
      const ckey = (n) => n.tagName + '.' + ((n.getAttribute('class') || '').trim().split(/\s+/)[0] || '');
      // (A part new to the page, put into one of the gallery's own elements: our own putting back of slides is not one.)
      // (And one that also leaves: a picture put in once and kept is the gallery building its slides, not this.)
      const cNew = new Set(), cGone = new Set();
      const cTake = (ms) => { for (const m of ms) if (cIdx.has(m.target)) { for (const n of m.addedNodes) if (n.nodeType === 1 && !cIdx.has(n)) cNew.add(ckey(n)); for (const n of m.removedNodes) if (n.nodeType === 1) cGone.add(ckey(n)); }
        for (const k of cNew) if (cGone.has(k)) cKeys.add(k); };
      const cObs = curParts && anyKeys ? new MutationObserver(cTake) : null;
      if (cObs) { cObs.observe(g, { childList: true, subtree: true }); cLast = cObs; }
      // What the gallery's elements hold of those parts: [place, key, the part, its place among its siblings].
      const cHeld = (kids) => { const o = []; els.forEach((e, pi) => { if (!kids && !g.contains(e)) return; (kids ? kids[pi] : [...e.children]).forEach((c, j) => { if (cKeys.has(ckey(c))) o.push([pi, ckey(c), c, j]); }); }); return o; };
      const cSize = (H) => H.reduce((a, x) => a + 1 + x[2].querySelectorAll('*').length, 0);
      const swapsOnly = () => {
        if (!cObs) return false;
        cTake(cObs.takeRecords());
        if (!cKeys.size) return false;
        const H = cHeld(), by = new Set();
        for (const [pi, k] of H) { const q = pi + '|' + k; if (by.has(q)) return false; by.add(q); }
        return growIn.querySelectorAll('*').length - cSize(H) === grown0 - cSize(cHeld(kidG));
      };
      const inCur = (e) => { for (let a = e; a && a !== g; a = a.parentElement) if (cKeys.has(ckey(a))) return true; return false; };
      const grew = () => growIn.querySelectorAll('*').length !== grown0 && !swapsOnly();
      g.scrollIntoView({ block: 'center' }); await sleep(600);
      // A ticker: a strip that never rests, its slides drifting sideways at one steady speed and coming round again (an
      // owner's "scrolling images" code on a list carousel; naughty nancy, 2026-11-14). There are no steps to record:
      // replaying moments of it made the slides jump and slide over one another. The copy gets the strip's rules (its
      // slides, their gap, the speed) and the player drifts it the same way at any width.
      const ticker = await (async () => {
        const far = (x) => Math.abs(x) > 4000, at = new Map(els.map((e, i) => [e, i]));
        const all = [], shot = async () => { all.push([performance.now(), els.map((e) => e.getBoundingClientRect().left)]); await sleep(200); };
        // Over the last six looks (one second), once it has reached its speed (one that starts as it scrolls into view
        // takes a moment); nothing moving at all in the first second ends the watch.
        const find = (rows) => {
          // An element's speed in pixels a second: null when it was out of play, 0 when it rested or its speed changed.
          const speed = (i) => {
            const vs = [];
            for (let k = 1; k < rows.length; k++) { const a = rows[k - 1][1][i], b = rows[k][1][i]; if (far(a) || far(b) || Math.abs(b - a) > 150) continue; vs.push((b - a) / ((rows[k][0] - rows[k - 1][0]) / 1000)); }
            if (vs.length < 3) return null;
            const m = vs.reduce((x, y) => x + y, 0) / vs.length;
            return Math.abs(m) >= 4 && vs.every((v) => Math.abs(v - m) <= Math.max(5, Math.abs(m) * 0.2)) ? m : 0;
          };
          let best = null;
          for (const p of els) {
            const kids = [...p.children].filter((c) => { const r = c.getBoundingClientRect(); return at.has(c) && r.width > 40 && r.height > 20; });
            if (kids.length < 2) continue;
            // A strip is one row. Tiles in several rows that drift together are a wall being carried sideways (an owner's
            // stylesheet animation on a grid gallery; Jubilee Housing, gap row 219): the strip's rules cannot say a wall,
            // and the copy showed a few huge photos in a row. It is left as the wall it is; a stylesheet animation that
            // carries it is kept with the page's other styles.
            { const tops = kids.map((c) => c.getBoundingClientRect()).filter((r) => !far(r.left)), hs = tops.map((r) => r.height).sort((a, b) => a - b), h = hs[hs.length >> 1] || 0;
              if (tops.length > 2 && Math.max(...tops.map((r) => r.top)) - Math.min(...tops.map((r) => r.top)) > h * 0.6) continue; }
            const vs = kids.map((c) => speed(at.get(c))).filter((v) => v !== null);
            if (vs.length < 2 || vs.some((v) => !v)) continue;
            const sorted = [...vs].sort((a, b) => a - b), m = sorted[sorted.length >> 1];
            if (vs.some((v) => Math.abs(v - m) > Math.max(5, Math.abs(m) * 0.2))) continue;
            let depth = 0; for (let x = p; x && x !== g; x = x.parentElement) depth++;
            if (!best || depth < best.depth) best = { p, kids, v: m, depth };
          }
          return best;
        };
        // Its speed is taken once two seconds in a row agree (it can still be gathering speed when first seen).
        let best = null, before = null;
        for (let k = 0; k < 40; k++) {
          await shot();
          if (k === 5 && all[0][1].every((x, i) => Math.abs(x - all[5][1][i]) < 0.5)) return null;
          if (k < 5 || (k + 1) % 5) continue;
          best = find(all.slice(-6));
          if (best && before && Math.abs(best.v - before.v) <= Math.abs(best.v) * 0.04) break;
          before = best;
        }
        return best;
      })();
      // vh: its slides' height. The carousel code sized the box around them to that (Flickity's viewport: an inline
      // height) for the capture width; ours sizes it again at every width (naughty nancy at 1280, 2026-11-30).
      if (ticker) {
        const sl = ticker.kids, par = ticker.p, pr = par.getBoundingClientRect(), far = (x) => Math.abs(x) > 4000;
        const X = sl.map((e) => e.getBoundingClientRect().left - pr.left), Wd = sl.map((e) => e.getBoundingClientRect().width);
        const gaps = [];
        for (let j = 0; j + 1 < sl.length; j++) if (!far(X[j]) && !far(X[j + 1]) && X[j + 1] > X[j]) gaps.push(X[j + 1] - X[j] - Wd[j]);
        gaps.sort((a, b) => a - b);
        const gap = gaps.length ? Math.round(gaps[gaps.length >> 1] * 10) / 10 : 0;
        // The slide the strip starts from: the first one still (partly) inside the strip's start edge.
        let c0 = -1; X.forEach((x, j) => { if (!far(x) && x + Wd[j] > 0 && (c0 < 0 || x < X[c0])) c0 = j; });
        if (c0 >= 0) {
          const moving = sl.map((e) => els.indexOf(e)), st = snap();
          moving.forEach((i, j) => els[i].setAttribute('data-pv-gi', j));
          const strip = { sl: sl.map((_, j) => j), gap, al: 's', x0: Math.round(X[c0] * 10) / 10, pw: Math.round(pr.width), by: 1, inf: true, cur: [c0], max: 0, drift: Math.round(-ticker.v * 10) / 10, vh: Math.round(Math.max(...sl.map((e) => e.getBoundingClientRect().height)) * 10) / 10 };
          g.setAttribute('data-pv-gal', JSON.stringify({ id, auto: 0, strip, w: Math.round(g.getBoundingClientRect().width), steps: [moving.map((i) => [ren(st[i][0]), ren(noUrl(st[i][1])), ren(st[i][2]), st[i][3]])] }));
          res.auto = 0; res.how = 'ticker'; res.steps = 1; res.moving = moving.length; res.id = id++;
          res.strip = { slides: sl.length, gap, align: 's', endless: true, drift: strip.drift };
          continue;
        }
      }
      // Its own timer: the block's setting, else what it does untouched for a few seconds.
      let cfg = {}; try { cfg = JSON.parse(g.closest('[data-block-json]')?.getAttribute('data-block-json') || '{}'); } catch {}
      let auto = cfg.autoplay ? Math.round((+cfg['autoplay-duration'] || 3) * 1000) : 0;
      // 7.1 gallery sections keep theirs in data-props on the gallery (autoplayEnabled, slideDurationMs). Without it,
      // watching guessed 1.5 s for a 6 s fullscreen slideshow (a fade changes the page more than once) and the
      // recording stopped after one step, leaving the Preserve's hero still (Arts & Parts, 2026-11-23).
      if (!auto) { let pr = {}; try { pr = JSON.parse(g.closest('[data-props]')?.getAttribute('data-props') || '{}'); } catch {}
        if (pr.autoplayEnabled && +pr.slideDurationMs > 0) auto = Math.round(+pr.slideDurationMs); }
      const inst = insts.find((x) => { try { const n = x.get('container'); const d = n && (n._node || n.getDOMNode?.()); return d && (d === g || g.contains(d) || d.contains(g)); } catch { return false; } });
      // The longest the slideshow rests between changes: its setting, or the longest wait seen while watching.
      let dwell = auto;
      if (!auto) {
        let last = await settle(); const t0 = performance.now(), seen = [];
        // A change that follows another within a second and a half is a stage of the same change (the row slides,
        // then its dots and slide attributes are set), not the next slide: taken as two, a slideshow that rests
        // fifteen seconds on each slide was timed at a second and a half, its half-way state kept as a slide of its
        // own, and the copy rested three seconds on one slide and eleven on the other (Premiata's hero, 2026-12-23).
        // And with one change seen, the watch goes on until the next, up to half a minute, so the rest between two
        // changes is measured and not the part of one that was left when the watch began. Not on Squarespace until
        // a site check. PRESERVE_OFF=galleryStagedWatch
        const note = async (s) => { const t = performance.now(), stage = stagedWatch && seen.length && t - seen[seen.length - 1] < 1500; if (!same(s, last)) { if (!stage) seen.push(t); last = await settle(); } };
        // A pace the slideshow gives in its own settings (data-auto-rotate, data-rotate-frequency="15"; data-autoplay
        // "8000") longer than the watch: the first change is waited for that long. Premiata's two opening pictures, 15
        // seconds each, were taken for ones that stand still (Shopify working set, 2026-12-29). PRESERVE_OFF=statedPace
        let stated = 0;
        if (window.__pvStatedPace) for (const e of [g, g.parentElement, ...[...g.querySelectorAll('*')].slice(0, 400)]) {
          if (!e || e.matches('video,video *')) continue; const at = [...e.attributes].filter((a) => /^data-/.test(a.name) && a.value.length < 12);
          if (at.some((a) => /auto-?(play|rotate|slide|advance)(-enabled)?$/.test(a.name) && /^(false|0|no)$/i.test(a.value))) continue;
          const on = at.some((a) => /auto-?(play|rotate|slide|advance)(-enabled)?$/.test(a.name) && a.value !== '');
          for (const a of at) { const v = +a.value; if (!(v > 1) || !(/auto-?(play|rotate|slide|advance)$/.test(a.name) || (on && /(speed|interval|delay|frequency|duration|time)$/.test(a.name)))) continue; const ms = v <= 60 ? v * 1000 : v; if (ms >= 2000 && ms <= 30000) stated = Math.max(stated, ms); }
        }
        const pace = window.__pvPace ? window.__pvPace() : 0; if (pace > stated) stated = pace;
        while (performance.now() - t0 < (seen.length ? watchMs : Math.max(watchMs, stated ? stated + 3000 : 0))) { await sleep(200); await note(snap()); }
        if (stagedWatch && seen.length === 1) while (seen.length === 1 && performance.now() - seen[0] < 31000) { await sleep(200); await note(snap()); }
        // The watch may end on a change: its later stages are let through before the first slide is noted.
        if (stagedWatch && seen.length && performance.now() - seen[seen.length - 1] < 1600) await sleep(1600 - (performance.now() - seen[seen.length - 1]));
        for (let i = 1; i < seen.length; i++) dwell = Math.max(dwell, seen[i] - seen[i - 1]);
        if (seen.length >= 2) auto = Math.max(1500, Math.round((seen[1] - seen[0]) / 250) * 250);
        else if (seen.length === 1 && pace > watchMs - 1500) auto = pace;
        else if (seen.length === 1) auto = Math.max(2000, Math.round((seen[0] - t0) / 500) * 500);
      }
      if (inst) { try { inst._clearAutoplay?.(); inst.set?.('autoplay', false); } catch {} }
      // Its arrows: all of them get the copy's player (a block can hold one pair per layout); the one on screen is used here.
      const nexts = [...new Set([...g.querySelectorAll(nSel), ...block.querySelectorAll(nSel)])], prevs = [...new Set([...g.querySelectorAll(pSel), ...block.querySelectorAll(pSel)])];
      const ATTRS = ['disabled', 'aria-disabled', 'class'], arrow0 = new Map([...nexts, ...prevs].map((b) => [b, ATTRS.map((a) => b.getAttribute(a))]));
      // How each arrow stands before anything is pressed: whether it shows, and the display written on it (putArrowsRest).
      for (const b of [...nexts, ...prevs]) if (!b.__pvArrow0) b.__pvArrow0 = [getComputedStyle(b).display !== 'none', b.style.getPropertyValue('display')];
      // An arrow that both lists take (Flickity's "flickity-prev-next-button previous" and "... next": its shared class
      // holds both words) goes to the side its label, or else its own class word, says: Bridgewater's previous arrow
      // was saved as both, so in the copy it stepped forward and back at once and did nothing (2026-12-23).
      // PRESERVE_OFF=arrowBothSides
      if (twoSided) for (const e of nexts.filter((x) => prevs.includes(x))) {
        const lab = `${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''}`, cls = ` ${(e.getAttribute('class') || '').toLowerCase()} `;
        const side = /\bnext\b|forward|right/i.test(lab) && !/\bprev|back|left/i.test(lab) ? 1 : /\bprev|back|left/i.test(lab) && !/\bnext\b|forward|right/i.test(lab) ? -1
          : / (next|right|forward|[\w-]*--next|[\w-]*-next) /.test(cls) && !/ (prev|previous|left|back|[\w-]*--prev|[\w-]*-prev) /.test(cls) ? 1
          : / (prev|previous|left|back|[\w-]*--prev|[\w-]*-prev) /.test(cls) && !/ (next|right|forward|[\w-]*--next|[\w-]*-next) /.test(cls) ? -1 : 0;
        if (side === 1) prevs.splice(prevs.indexOf(e), 1); else if (side === -1) nexts.splice(nexts.indexOf(e), 1);
      }
      const next = nexts.find(shown) || nexts[0];
      // Squarespace's gallery object ignores "next" while a slide is still moving, so wait for it to stop first.
      const idle = async () => { for (let t = 0; t < 50 && inst.get('inMotion'); t++) await sleep(100); };
      const total = inst ? +(inst._getNumberOfSlides?.() || 0) : 0;
      // Older slideshow code answers a finger or mouse going down and up on the arrow and takes no notice of a click
      // made by script (Flickity 1's own "tap"): Hazlewood's phone slideshow was saved as one that never moves, its
      // arrows and swipe dead in the copy (Shopify held-back run 2, 2026-12-27). The first press that changes nothing
      // is made once more that way, and when it then moves, every press on this slideshow is. Other platforms only.
      // PRESERVE_OFF=arrowsTapped
      let taps = tapToo && !inst ? null : false;
      const tap = (b) => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) { const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: /up$/.test(t) ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window }; b.dispatchEvent(/^pointer/.test(t) ? new PointerEvent(t, o) : new MouseEvent(t, o)); } };
      const pressOnce = async (b) => {
        if (taps !== null) { b.click(); return; }
        const a = snap(); b.click(); await sleep(400); if (!same(snap(), a)) { taps = false; return; }
        if (!shown(b)) return;
        tap(b); await sleep(400); if (same(snap(), a)) return;
        taps = true; for (const e of new Set([...nexts, ...prevs, ...block.querySelectorAll('button,[role="button"],li')])) e.click = () => tap(e);
      };
      let step = inst && typeof inst.nextSlide === 'function' ? async () => { await idle(); const i0 = inst.get('currentIndex'); inst.nextSlide(); for (let t = 0; t < 40 && inst.get('currentIndex') === i0; t++) await sleep(100); await idle(); } : next ? async () => { await pressOnce(next); await sleep(700); } : null;
      // One that plays by itself is recorded by letting it play: clicking as well would mix its steps with ours.
      // Wait at least as long as the first watch did: a guessed interval can be too short, and stopping early ends the recording.
      if (auto && !inst) step = async () => { const a = snap(), t = performance.now(); while (performance.now() - t < Math.max(auto, watchMs) + 2500) { await sleep(200); if (!same(snap(), a)) return; } };
      // A slick carousel with no arrows that is only ever dragged (SuperCLEAN's Google reviews row, gap 131): stepped
      // with slick's own arrow keys (slick, jQuery or React, moves a slide on the left and right keys), so its path is
      // recorded like any other and the copy's drag follows it.
      // Any other carousel with no arrows and no timer (Flickity testimonials with dots only, Besame Cosmetics, Shopify
      // round 2): most answer the left and right keys too, on themselves or on a part of theirs that takes the
      // keyboard, some only while that part has it. Each is tried once; the one that changes the slides is used, and
      // the slides are put back. Every platform but Squarespace for now.
      let keyEl = g.querySelector('.slick-list') || g;
      const slickKey = (code) => { const e = new KeyboardEvent('keydown', { key: code === 39 ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { get: () => code }); Object.defineProperty(e, 'which', { get: () => code }); keyEl.dispatchEvent(e); };
      let keys = !step && !auto && g.classList.contains('slick-slider');
      if (!keys && !step && !auto && anyKeys) {
        const y0 = scrollY; keyHolder = g;
        for (const el of [...new Set([g, ...g.querySelectorAll('.slick-list'), ...g.querySelectorAll('[tabindex]')])].slice(0, 5)) {
          const a = await settle(); keyEl = el; try { el.focus({ preventScroll: true }); } catch {}
          slickKey(39); await sleep(700);
          if (!same(await settle(), a)) { keys = true; slickKey(37); await sleep(700); await settle(); break; }
        }
        if (!keys) { keyEl = g; try { document.activeElement?.blur?.(); } catch {} }
        if (scrollY !== y0) scrollTo(0, y0);
      }
      if (keys) step = async () => { slickKey(39); await sleep(700); };
      // One with no arrows, no timer and no keys, that is only ever dragged (SoccerMaxx's product cards each hold a
      // Flickity carousel of pictures whose theme turns keys and arrows off, Shopify round 2): stepped the way a
      // visitor does it, by a drag across it with the pointer (pointer and mouse events of ours on the part under
      // the pointer), one slide per drag, so its path is recorded like any other. Tried once to the left; used
      // when the slides change and stay changed, and the slides are put back. Every platform but Squarespace.
      const dragBy = async (dir) => {
        let r = g.getBoundingClientRect(); if (r.width < 40 || r.height < 20) return false;
        if (r.top < 0 || r.bottom > innerHeight) { scrollTo(0, Math.max(0, r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2))); await sleep(120); r = g.getBoundingClientRect(); }
        const y = Math.min(innerHeight - 2, Math.max(2, r.top + r.height / 2)), x0 = Math.min(innerWidth - 2, Math.max(2, r.left + r.width * (dir > 0 ? 0.75 : 0.25))), dx = -dir * Math.min(r.width, innerWidth) * 0.5;
        const tgt = document.elementFromPoint(x0, y); if (!tgt || !g.contains(tgt)) return false;
        // A plain grid whose cards each hold a small carousel is no slideshow: the drag's moves over the cards turned
        // two of them, and they were saved on another photo (SoccerMaxx's Latest Drops, whose cards follow the pointer,
        // Shopify working set, 2026-12-27). PRESERVE_OFF=dragOwnRow
        if (ownRow) {
          const run = [g, ...g.querySelectorAll('*')].filter((e) => e.clientWidth > 80 && e.scrollWidth > e.clientWidth + 20);
          if (run.some((e) => e.clientWidth < r.width * 0.6 && getComputedStyle(e).overflowX !== 'visible') && !run.some((e) => e.clientWidth >= r.width * 0.6)) return false;
        }
        const fire = (el, type, x) => { const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x + scrollX, pageY: y + scrollY, button: 0, buttons: /up$/.test(type) ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window }; el.dispatchEvent(/^pointer/.test(type) ? new PointerEvent(type, o) : new MouseEvent(type, o)); };
        fire(tgt, 'pointerdown', x0); fire(tgt, 'mousedown', x0);
        for (let i = 1; i <= 8; i++) { const x = x0 + dx * i / 8, el = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, x)), y) || tgt; fire(el, 'pointermove', x); fire(el, 'mousemove', x); await sleep(25); }
        const end = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, x0 + dx)), y) || tgt; fire(end, 'pointerup', x0 + dx); fire(end, 'mouseup', x0 + dx);
        return true;
      };
      // Also one whose arrows are there but not shown: Splide rows on The Essential's phone layout keep their arrow
      // buttons in the page, hidden and switched off, and are moved by a swipe alone; pressing the hidden "next"
      // changed nothing, the row was saved as not moving and the copy's could not be dragged (gallery-drag-broken,
      // drag-lost on three rows; Shopify held-back stores, 2026-12-23). PRESERVE_OFF=dragHiddenArrows
      let drags = false; const deadArrow = dragHidden && !!next && !inst && !shown(next);
      if (!keys && (!step || deadArrow) && !auto && anyKeys) {
        const y0 = scrollY, a = await settle();
        if (await dragBy(1)) { await sleep(700); const f = await settle(); if (!same(f, a)) { drags = true; await dragBy(-1); await sleep(700);
          // (A slider still finishing its glide takes no new drag: on a busy machine the one back was lost, the row
          // still stood as the first drag had left it, and that was noted as its first slide: The Essential's
          // Bestsellers opened two products along with no way back to them, Shopify working set, 2026-12-26. Dragged
          // back again while it stands exactly there. PRESERVE_OFF=dragBackAgain)
          // Nor does one drag back always undo one drag on: its New Arrivals row went on by five and came back by two, and
          // opened three products along (2026-12-27). Also dragged again while the strip stands between the two.
          const at = (st) => { for (const x of st) { const m = /translate(?:X|3d)?\(\s*(-?[\d.]+)(px|%)/.exec(x[1] || ''); if (m) return +m[1]; } return null; }, a0 = at(a), f0 = at(f);
          const between = (st) => { const n = at(st); return n != null && a0 != null && f0 != null && Math.abs(f0 - a0) > 1 && (n - a0) / (f0 - a0) > 0.02 && (n - a0) / (f0 - a0) < 1; };
          for (let k = 0, now = await settle(); dragAgain && k < 5 && ((k < 3 && same(now, f)) || between(now)); k++) { await sleep(500); await dragBy(-1); await sleep(900); now = await settle(); } } }
        if (!drags && scrollY !== y0) scrollTo(0, y0);
      }
      if (drags) step = async () => { await dragBy(1); await sleep(700); };
      res.auto = auto; res.how = inst ? 'gallery' : auto ? 'timer' : drags && deadArrow ? 'drag' : next ? 'arrow' : keys ? 'keys' : drags ? 'drag' : 'none';
      if (!step) continue;
      if (inst) await idle();
      const states = [await settle()], dt = [0], holds = [null];
      const looks = () => { const b = block.getBoundingClientRect(); return els.map((e) => { const q = e.getBoundingClientRect(), c = getComputedStyle(e); return [q.left - b.left, q.top - b.top, q.width, q.height].map(Math.round).join() + c.opacity + c.visibility + c.display + c.backgroundColor; }).join('|'); };
      const onlyNote = (a, b) => a.length === b.length && a.every((x, i) => { const y = b[i]; if (x[0] !== y[0] || x[1] !== y[1]) return false; if (x[2] === y[2]) return true;
        const A = x[2].split('\u001f'), B = y[2].split('\u001f'); return [...A.filter((t) => !B.includes(t)), ...B.filter((t) => !A.includes(t))].every((t) => /^data-[\w-]*(transition|direction)[\w-]*(=|$)/i.test(t)); });
      let seenLast = null;
      if (cObs) kid0 = els.map((e) => [...e.children]);
      // What a part passes through on its way from one step to the next: Squarespace's gallery-section slideshows mark
      // the slide coming in for one frame (so it starts see-through and small), then mark it shown, and keep the one
      // going out marked "still here" for a second while it fades. The recording used to hold the settled steps only, so
      // the copy blanked and cut where the live page crossfades (spot check 4, 2026-12-18). Every change of a part's
      // classes and state attributes during a step is noted with its time, by the pair of settled states it leads from
      // and to (the same for every slide), for "next" and once for "previous"; the player replays them (cfg.tr).
      const tIdx = new Map(els.map((e, i) => [e, i])), tLast = new Map(), tlog = []; let tOn = false;
      const tObs = new MutationObserver((ms) => { if (!tOn || tlog.length > 4000) return; const t = performance.now(), done = new Set();
        for (const m of ms) { const i = tIdx.get(m.target); if (i === undefined || done.has(i)) continue; done.add(i); const v = (m.target.getAttribute('class') || '') + '\u0001' + attrs(m.target); if (tLast.get(i) === v) continue; tLast.set(i, v); tlog.push([t, i, v]); } });
      tObs.observe(g, { subtree: true, attributes: true });
      let sEnd = null;
      const tArm = (st) => { tlog.length = 0; tLast.clear(); st.forEach((x, i) => tLast.set(i, x[0] + '\u0001' + x[2])); tOn = true; };
      const trF = new Map(), trB = new Map();
      const tNote = (a, b, tab, loose) => {
        tOn = false; if (!tlog.length || tlog.length > 4000) return;
        const t0 = tlog[0][0], per = new Map();
        for (const [t, i, v] of tlog) (per.get(i) || per.set(i, []).get(i)).push([Math.round(t - t0), v]);
        const toks = (c) => ren(c).split(/\s+/).filter(Boolean), kvs = (x) => Object.fromEntries(ren(x).split('\u001f').filter(Boolean).map((q) => { const k = q.indexOf('='); return [q.slice(0, k), q.slice(k + 1)]; }));
        const by = new Map(), bad = new Set();
        for (const [i, L] of per) {
          const A = a[i][0] + '\u0001' + a[i][2], B = b[i][0] + '\u0001' + b[i][2];
          // Told apart from a plain change (one write, at once), which needs no replay.
          if (!(loose || L[L.length - 1][1] === B) || !(L.length > 1 || L[0][0] > 120)) continue;
          // Only what changes on the part is kept (its marks that come and go), so one slide's stages serve every slide.
          const sts = [A, ...L.map((x) => x[1]), B].map((v) => { const q = v.split('\u0001'); return [toks(q[0]), kvs(q[1])]; });
          const uc = [...new Set(sts.flatMap((x) => x[0]))].filter((c) => !sts.every((x) => x[0].includes(c))).sort();
          const ua = [...new Set(sts.flatMap((x) => Object.keys(x[1])))].filter((k) => !sts.every((x) => x[1][k] === sts[0][1][k])).sort();
          const proj = (x) => ({ c: uc.filter((c) => x[0].includes(c)), x: uc.filter((c) => !x[0].includes(c)), a: Object.fromEntries(ua.map((k) => [k, k in x[1] ? x[1][k] : null])) });
          const P = sts.map(proj), key = JSON.stringify([P[0], P[P.length - 1]]), seq = L.map((x, k) => [x[0], P[k + 1]]), sig = JSON.stringify(seq.map((x) => x[1])), have = by.get(key);
          if (!have) by.set(key, { i, f: P[0], t: P[P.length - 1], s: seq, sig }); else if (have.sig !== sig) bad.add(key);
        }
        for (const [key, v] of by) if (!bad.has(key) && !tab.has(key)) tab.set(key, v);
      };
      // Which of Squarespace's slides each state is (its own count, from 0), where its gallery object says.
      const at0 = () => { try { const v = inst?.get('currentIndex'); return typeof v === 'number' ? v : null; } catch { return null; } };
      const idx = [at0()];
      // Words beside the gallery that its own code rewrites as it moves: a counter ("1/4"), the shown slide's title (Ela
      // House's recent work, 2026-11-30). Short text-only elements in its block, outside the gallery, read at every step.
      const labEls = [...block.querySelectorAll('*')].filter((e) => !g.contains(e) && !e.children.length && (e.textContent || '').trim() && e.textContent.length <= 40).slice(0, 400);
      const labAt = () => labEls.map((e) => e.textContent), labs = [labAt()];
      // Marks beside it that its own code moves or sizes as it moves: a progress bar under a carousel (Lantern's case
      // slider, gap row 152). Their inline style at every step, so the copy moves them with the slides, and the capture
      // puts them back with the first slide instead of leaving them where our own tests stopped.
      const markEls = [...block.querySelectorAll('*')].filter((e) => !g.contains(e) && !e.contains(g)).slice(0, 600);
      const markAt = () => { const a = markEls.map((e) => e.getAttribute('style') || ''); if (markTurns) a.c = markEls.map((e) => e.getAttribute('class') || ''); return a; }, marks = [markAt()];
      // Where each element sits (left edge and width, from the gallery's left edge) in every state: what the strip
      // model below is worked out from.
      const geo = () => { const gl = g.getBoundingClientRect().left; return els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round((r.left - gl) * 10) / 10, Math.round(r.width * 10) / 10]; }); };
      const geos = [geo()];
      // How the first step moves, frame by frame (elements placed by a transform), so the copy can move the same way.
      const tracked = els.map((e, i) => i).filter((i) => /transform|translate/.test(els[i].getAttribute('style') || '')).slice(0, 80);
      const track = { on: true, t0: performance.now(), rows: [] };
      (function frame() { if (!track.on) return; const gl = g.getBoundingClientRect().left; track.rows.push([performance.now() - track.t0, tracked.map((i) => els[i].getBoundingClientRect().left - gl)]); if (track.rows.length < 1500) requestAnimationFrame(frame); })();
      let tPrev = performance.now();
      const classes = (st) => st.map((x) => x[0] + '|' + x[2]).join('\n');
      const whole = !!auto && !inst && dwell >= 3000 && autoBack;
      const t1 = performance.now();
      // A row that plays by itself and asks its maker for more items as it comes to its last (a review app's strip:
      // twenty cards, then 42, 61, 80) never comes round while it is watched, so it was given up and stood still in the
      // copy (Rosie Ray, 2026-12-30). While such a row is watched, what the page asks for gets no answer: the row goes
      // round the cards it has, as the live one does until the answer is there. PRESERVE_OFF=noMoreAsked
      if (auto && !inst) holdAsks(res);
      for (let k = 1; k < (total > 1 ? Math.min(total, maxSteps) : maxSteps) && performance.now() - t1 < (auto && !inst ? maxMs * 2 : maxMs); k++) {
        tArm(states[states.length - 1]); await step();
        await sleep(250);
        // One that plays by itself and rests three seconds or more between changes: the stages of a change are part
        // of the change, not slides of their own. Taken as slides (the state half way through, then the slide at
        // rest), every press of an arrow in the copy moved half a change: "previous" went back to the half-way state
        // and the timer brought the same slide forward again a second later (2026-12-22).
        let s = whole ? await calm(1300) : await settle();
        // A click while the slide is still moving can be ignored: give it one more try before calling it the end.
        if (!auto && same(s, states[states.length - 1])) { await sleep(1000); tArm(states[states.length - 1]); await step(); await sleep(250); s = await settle(); }
        tNote(states[states.length - 1], s, trF);
        sEnd = s;
        if (grew()) {
          // One that builds its pages as it goes (Elfsight's Instagram feed fetches six more posts at each press of
          // "next" and keeps them; Antonis, first Webflow round): our stand-in can't fetch, but it can page through
          // what is there. A few more pages are built, the gallery is walked back to its start, and it is recorded
          // again from there with those pages in place, stopping where another would be built. Left as it was
          // before, the copy also rested on the page our own presses had reached, not the first.
          // Every platform but Squarespace for now.
          const prev = prevs.find(shown) || prevs[0];
          // The same for a carousel stepped with the keys (a slick row that puts each slide's picture in as it comes
          // up: Little Howdy's phone rows went unrecorded, and swiping them did nothing in the copy; Shopify round 3).
          // And for one on a timer (a slick hero that puts each slide's picture in as the slide comes up: Dear Grain's
          // went unrecorded and stood still in the copy; Shopify held-back stores, 2026-12-22): it is left to play
          // until a few turns pass with nothing new, then recorded again.
          if (anyKeys && auto && !inst && !built.has(g)) {
            built.add(g); playsSelf.add(g);
            const t9 = performance.now();
            for (let c = growIn.querySelectorAll('*').length, still = 0; still < 3 && performance.now() - t9 < 45000;) { await sleep(auto + 300); const n = growIn.querySelectorAll('*').length; still = n === c ? still + 1 : 0; c = n; }
            queue.push([block, g]); res.skip = 'the gallery builds its slides as it plays: recorded again with them built'; break;
          }
          if (anyKeys && ((next && prev) || keys) && !auto && !inst) {
            const count = () => growIn.querySelectorAll('*').length;
            const fwd = () => (next && prev ? next.click() : slickKey(39)), back = () => (next && prev ? prev.click() : slickKey(37));
            if (!built.has(g)) {
              built.add(g);
              for (let j = 0, still = 0; j < (next && prev ? 4 : 16) && still < (next && prev ? 1 : 2); j++) { const c = count(); fwd(); await sleep(1200); still = count() === c ? still + 1 : 0; }
              for (let j = 0; j < 20; j++) { const a = snap(); back(); await sleep(1000); if (same(snap(), a)) break; }
              queue.push([block, g]); res.skip = 'the gallery builds its pages as it moves: recorded again with them built'; break;
            }
            if (states.length >= 2) { back(); await sleep(1000); res.stop = 'more pages would be built'; break; }
          }
          res.skip = 'the gallery adds or removes elements as it moves'; break;
        }
        // Back at the start: the same state, or (when something else keeps counting up, like a stacking order) the
        // same classes and state attributes as the first slide after they had changed.
        const now = performance.now(), gap = Math.round(now - tPrev); tPrev = now;
        if (same(s, states[0]) || (classes(s) === classes(states[0]) && states.some((x) => classes(x) !== classes(states[0])))) { res.stop = 'back to the first slide'; dt[0] = gap; break; }
        // A press at the end that moves nothing and only turns the site's note of the way the row last went: Homebred's
        // product rows said "at_start" where they had said "at_end", so every row was kept with one step too many, no
        // longer matched its dots, which did nothing in the copy, and "previous" took two presses there (Shopify, 2027-01-01).
        // Other platforms. PRESERVE_OFF=endNoteOnly
        const seen = !auto && window.__pvEndNote ? looks() : null;
        if (seen && seenLast === seen && onlyNote(s, states[states.length - 1])) { res.stop = 'no change'; break; }
        seenLast = seen;
        if (same(s, states[states.length - 1])) { res.stop = 'no change'; break; }
        if (states.some((x) => same(s, x))) {
          res.stop = 'repeats';
          // Round again, but not to the first state: a slideshow whose slides wear nothing until first shown never
          // looks as it did at the start, so the round joins at a later state (Squarespace's gallery-section slideshow,
          // three slides in five states; the copy went from the last state to the first and skipped a slide on every
          // other lap). One more press says whether it goes on from there; the copy then goes round from that state.
          const m = states.findIndex((x) => same(s, x));
          if (m >= 1 && m + 1 < states.length && !auto) { tArm(s); await step(); await sleep(250); const s2 = await settle(); tOn = false; if (same(s2, states[m + 1]) || (wordsBeside && curOf(s2) && curOf(s2) !== curOf(s) && curOf(s2) === curOf(states[m + 1]))) res.join = m; sEnd = s2; }
          break;
        }
        states.push(s); dt.push(gap); geos.push(geo()); labs.push(labAt()); marks.push(markAt()); idx.push(at0()); holds.push(cObs ? cHeld() : null); track.on = false;
      }
      track.on = false; if (askedAgain) askedAgain();
      // The first change came some way into a rest, whenever the recording began: its time is no measure of that rest.
      // Where the others are evenly paced it takes theirs. Yellowbox's photo strip rests three seconds on each of its
      // three stops, and the copy hurried through one of them in 1.4 (2026-12-28). PRESERVE_OFF=firstRest
      if (firstRest && auto && !inst && dt.length >= 3) { const o = dt.filter((x, i) => i !== 1 && x > 0); if (o.length >= 2 && Math.min(...o) >= auto * 0.8 && Math.max(...o) <= auto * 1.3 && dt[1] < auto * 0.8) dt[1] = auto; }
      // Stopped by the clock or the count before any state came again exactly (a picture that loads late, words held in
      // another stage: each lap looks a little different), while the site itself marks which slide is current: where that
      // mark has gone round, differently for every slide of a lap and the same way once more, the last lap is the round.
      // SoccerMaxx's fourteen slides, thirty states without a repeat on a busy machine: no round, so no dots (rule pickByMark).
      if (markFirst && !res.stop && !res.skip && !auto) {
        const C = states.map(curOf), L = C.length, n = L - 1 - C.lastIndexOf(C[L - 1], L - 2);
        // (A long round needs no second lap in full: five slides or more in the same order again are proof. The same store on
        // a slower machine still, stopped by the clock after 24 of the 28 steps; 2026-12-29.)
        const seen = Math.min(n, L - n);
        if (C[L - 1] && n >= 3 && n < L && seen >= Math.min(n, 5) && new Set(C.slice(L - n)).size === n && C.slice(L - n).every(Boolean) && C.slice(L - seen).every((c, i) => c === C[L - seen - n + i])) { res.stop = 'round by its own mark'; res.join = L - n; }
      }
      res.steps = states.length;
      if (res.skip || states.length < 2) { tObs.disconnect(); if (cObs) cObs.disconnect(); continue; }
      // "Previous" once, from the first slide to the last and forward again, where the walk came round to the first.
      // "Previous" once and "next" again, where the walk came round. Going back, Squarespace leaves other marks on the
      // slides than going forward (data-next=false), so the state it lands on is none of the recorded ones: it is taken
      // for the step before when "next" then brings the gallery back to where it was.
      { const prev = prevs.find(shown) || prevs[0], at = res.stop === 'back to the first slide' ? 0 : sEnd ? states.findIndex((x) => same(x, sEnd)) : -1;
        const me = at > (res.join || 0) ? at - 1 : states.length - 1;
        // A slideshow that plays by itself was left out. Its back arrow then had no record, and the copy played the
        // forward change for it: the earlier slide faded in over a fading current one, where live shows the earlier
        // slide at once beneath and fades the current one out on top (a template's full-width slideshow, first-copy
        // fix 2026-12-22). With four seconds or more between changes there is time to press "previous" and see its
        // stages through before the timer's next change, and that change then brings the slideshow back to where it
        // was (pressing "next" for it ran into the timer: the site does not start its wait again after a press). If
        // the timer gets in first, the state after is not the one expected and nothing is recorded.
        const fwd = auto && !inst ? (whole && dwell >= 4000 ? step : null) : step;
        if (trF.size && prev && fwd && at >= 0 && me !== at && (res.stop === 'back to the first slide' || res.join)) {
          if (inst) await idle();
          if (taps === null && shown(prev)) { const s0 = snap(); await pressOnce(prev); await sleep(600); if (!same(snap(), s0) && next) { next.click(); await sleep(950); } }
          tArm(states[at]); prev.click(); await sleep(950); const sb = whole ? await calm(700) : await settle(); tOn = false; const log = tlog.slice();
          if (!same(sb, states[at])) { await fwd(); await sleep(250); const s3 = whole ? await calm(1100) : await settle();
            if (same(s3, states[at]) || classes(s3) === classes(states[at])) { tlog.length = 0; tlog.push(...log); tNote(states[at], states[me], trB, true); res.back = 'noted'; }
            else { res.back = 'forward again did not bring it back'; if (window.__pvDbg) res.backDbg = [classes(states[at]), classes(sb), classes(s3)]; } }
          else res.back = 'previous changed nothing';
        } }
      tObs.disconnect();
      // Opened on the slide the site opens on. A slideshow that plays by itself has often moved on by the time it is
      // recorded, so the recording started on a later slide, and the copy, which opens on the recording's first state,
      // opened there (Marine Federal's hero opened on its second slide, the holiday loan, 2026-12-04). One that comes
      // round again is turned so its first state is Squarespace's first slide; the copy then opens there.
      // (First, a step read in the middle of a glide is no slide: the strip already names the place it is going to and its
      // glide is still written on it, so two readings 150 ms apart are alike, and the next step is the same slide at rest.
      // B2B Lifelikes' row had eight steps for seven cards, no dot was paired with a card and all seven did nothing in the
      // copy (Shopify working set, 2027-01-01). Its time goes to the step that follows. Other platforms.
      // PRESERVE_OFF=midGlideStep)
      if (window.__pvMidGlide && !res.join && states.length > 3 && [dt, geos, labs, marks, idx, holds].every((a) => a.length === states.length)) {
        const at = (v) => (/translate\w*\([^)]*\)/.exec(v[1]) || [''])[0], glides = (v) => /transition\s*:[^;]*?(?:[1-9][\d.]*m?s|0?\.\d*[1-9]\d*s)/.test(v[1]);
        const round = res.stop === 'back to the first slide';
        for (let i = states.length - 1; i > 0 && states.length > 3; i--) {
          const n = states.length, to = i + 1 < n ? i + 1 : round ? 0 : -1; if (to < 0) continue;
          const mid = states[i].some((v, j) => at(v) && glides(v) && !glides(states[to][j]) && at(v) === at(states[to][j]) && at(v) !== at(states[i - 1][j]));
          if (!mid) continue;
          const then = to + 1 < n ? to + 1 : round ? 0 : -1; if (then >= 0 && then !== i) dt[then] += dt[to]; dt[to] = dt[i];
          for (const a of [states, dt, geos, labs, marks, idx, holds]) a.splice(i, 1); res.midGlide = (res.midGlide || 0) + 1; res.steps = states.length;
        }
      }
      const rec = states.slice();
      { const k = idx.indexOf(0), loops = res.stop === 'back to the first slide' || (total > 1 && states.length === total);
        if (k > 0 && loops) { const turn = (a) => a.push(...a.splice(0, k)); if (cObs) holds[0] = cHeld(kid0); [states, dt, geos, labs, marks, idx, holds].forEach(turn); res.turned = k; } }
      // The same told by the site's own mark: one slide for each state, side by side in the page, each wearing in its turn a
      // class none of the others wears just then ("is-selected"), in the page's order. Slides that fade in one place
      // move nothing, so only the mark says which came first: Augustink's product photos opened on the third
      // (Shopify working set, 2026-12-29). Other platforms. PRESERVE_OFF=timerMarked
      if (window.__pvMarkOrder && res.how === 'timer' && res.stop === 'back to the first slide' && !res.turned && !res.join && states.length >= 2 && [dt, geos, labs, marks, idx, holds].every((a) => a.length === states.length)) {
        const n = states.length, byPar = new Map(); const ids = new Map(); // like parts beside one another
        els.forEach((e, i) => { if (!e.parentElement) return; if (!ids.has(e.parentElement)) ids.set(e.parentElement, ids.size); const k = ids.get(e.parentElement) + e.tagName; byPar.set(k, [...(byPar.get(k) || []), i]); });
        for (const l of byPar.values()) {
          if (l.length !== n) continue; const kids = l.slice().sort((x, y) => (els[x].compareDocumentPosition(els[y]) & 4 ? -1 : 1));
          // (Its marks: class names, and settings such as data-active="true". Of two slides, where whatever one lacks the
          // other has, only a name that says so; Premiata's two opening pictures, the same day.)
          const says = (x) => n > 2 || (/active|current|selected/i.test(x) && !/inactive|not-|un-?selected|=(false|0|)$/i.test(x));
          const words = states.map((s) => kids.map((i) => new Set([...s[i][0].split(/\s+/), ...s[i][2].split('\u001f')].filter((x) => x && says(x))))), all = new Set(words[0].flatMap((w) => [...w]));
          const on = [...all].map((c) => words.map((w) => (w.filter((x) => x.has(c)).length === 1 ? w.findIndex((x) => x.has(c)) : -1))).find((o) => o.every((v, j) => v >= 0 && o[(j + 1) % n] === (v + 1) % n));
          if (!on) continue; const k0 = on.indexOf(0);
          if (k0 > 0) { if (cObs) holds[0] = cHeld(kid0); for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(0, k0)); res.turned = k0; res.first = k0; }
          break;
        }
      }
      // A row that plays by itself, as the site plays it for a visitor: forwards, from its first card. The recorder
      // comes to it after other passes have dragged it and pressed its arrows, and a slider that keeps going the way
      // it was last sent then plays backwards while we watch, from wherever it stood: Little Big Bikes' row of cards
      // on a phone was recorded as second card, first, sixth, fifth, and the copy opened one card along and played
      // backwards (Shopify round 5, 2026-12-26). Where the slides are moved together sideways (the same parent, the
      // first of them further left at every step but the one that wraps), the round is put in that order and turned
      // to start where the first slide stands at the row's left. Other platforms. PRESERVE_OFF=timerOrder
      if (timerOrder && res.how === 'timer' && res.stop === 'back to the first slide' && !res.turned && !res.join && states.length >= 3 && [dt, geos, labs, marks, idx, holds].every((a) => a.length === states.length)) {
        const n = states.length, byPar = new Map();
        els.forEach((e, i) => { if (e.parentElement && geos.some((q) => Math.abs(q[i][0] - geos[0][i][0]) > 1)) { const l = byPar.get(e.parentElement) || []; l.push(i); byPar.set(e.parentElement, l); } });
        let kids = []; for (const l of byPar.values()) if (l.length > kids.length) kids = l;
        if (kids.length >= 2) {
          // Every slide by the same amount at every step: a strip moved whole, not slides that trade places.
          const whole = geos.every((q) => kids.every((i) => Math.abs((q[i][0] - geos[0][i][0]) - (q[kids[0]][0] - geos[0][kids[0]][0])) <= 2));
          // Or a ring: at each step every slide goes by the same amount but the ones that are carried round to the far end,
          // a whole round away. Where the first slide stands then says little by itself; what counts is which slide
          // stands where one stands at every step. Hazlewood's opening pictures (Flickity) were recorded from the third,
          // where the walk had left them, and the copy opened there (2026-12-27). PRESERVE_OFF=timerRing
          const xs0 = kids.map((i) => geos[0][i][0]).sort((a, b) => a - b), pit = xs0[1] - xs0[0], T = pit * kids.length, off = (v, m) => { const r = ((v % m) + m) % m; return Math.min(r, m - r); };
          if (ringToo && !whole && kids.length === n && pit > 20 && xs0.every((v, k) => !k || Math.abs(v - xs0[k - 1] - pit) <= 3)
            && geos.every((q) => kids.every((i) => off((q[i][0] - geos[0][i][0]) - (q[kids[0]][0] - geos[0][kids[0]][0]), T) <= 4))) {
            const at = xs0.filter((v) => geos.every((q) => kids.some((i) => Math.abs(q[i][0] - v) <= 4))).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
            const on = at == null ? [] : geos.map((q) => kids.findIndex((i) => Math.abs(q[i][0] - at) <= 4));
            const fwd = on.length === n && on.every((k, j) => on[(j + 1) % n] === (k + 1) % n), back = on.length === n && on.every((k, j) => on[(j + 1) % n] === (k + n - 1) % n);
            if (fwd !== back) {
              if (back) { for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(1).reverse()); on.push(...on.splice(1).reverse()); res.reversed = true; }
              const k0 = on.indexOf(0);
              if (k0 > 0) { if (cObs) holds[0] = cHeld(kid0); for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(0, k0)); res.turned = k0; }
            }
          }
          const x = geos.map((q) => q[kids[0]][0]);
          let up = 0, down = 0; for (let k = 0; k < n; k++) { const d = x[(k + 1) % n] - x[k]; if (d > 1) up++; else if (d < -1) down++; }
          if (whole && up + down === n && (up === 1 || down === 1)) {
            if (down === 1) { for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(1).reverse()); res.reversed = true; }
            const xs = geos.map((q) => q[kids[0]][0]), k0 = xs.indexOf(Math.max(...xs));
            if (k0 > 0) { if (cObs) holds[0] = cHeld(kid0); for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(0, k0)); res.turned = k0; }
          }
        }
      }
      const curOk = !!cObs && swapsOnly();
      const dotsRead = new Set(), moving = els.map((_, i) => i).filter((i) => states.some((s) => s[i].some((v, k) => v !== states[0][i][k])) && !(curOk && inCur(els[i])));
      // A strip's spare slides can stay parked through every step (not crispy enough: twelve slides, six steps); they
      // are slides all the same, so they are numbered with the ones that moved.
      { const at = new Map(els.map((e, i) => [e, i])), byPar = new Map();
        for (const i of moving) { const p = els[i].parentElement; if (p && /transform\s*:/.test(states[0][i][1])) byPar.set(p, (byPar.get(p) || 0) + 1); }
        let par = null, n = 1; for (const [p, c] of byPar) if (c > n) { par = p; n = c; }
        if (par) { for (const e of par.children) { const i = at.get(e); if (i !== undefined && !moving.includes(i) && /transform\s*:/.test(states[0][i][1])) moving.push(i); } moving.sort((a, b) => a - b); } }
      moving.forEach((i, j) => els[i].setAttribute('data-pv-gi', j));
      // A part the gallery player dresses at every step is not also held for an entrance: the theme faded Augustink's
      // product gallery slides in as the page opened, five of them were saved with opening records, and in the copy
      // those slides stayed unseen when their turn came, the gallery standing empty for eight seconds after the page
      // opened (missing-on-scroll, widget-frozen; Shopify held-back stores, 2026-12-23). Not Squarespace until a site
      // check. PRESERVE_OFF=stagedFade
      if (stagedFade) moving.forEach((i) => { if (els[i].hasAttribute('data-pv-reveal')) { els[i].removeAttribute('data-pv-reveal'); res.entrancesLeft = (res.entrancesLeft || 0) + 1; } });
      const labCh = labEls.map((_, k) => k).filter((k) => labs.some((l) => l[k] !== labs[0][k])).slice(0, 8);
      labCh.forEach((k, j) => labEls[k].setAttribute('data-pv-gal-lab', `${id}:${j}`));
      const markCh = markEls.map((_, k) => k).filter((k) => marks.some((m) => m[k] !== marks[0][k]) && !marks.some((m) => /url\(/.test(m[k]))).slice(0, 8);
      markCh.forEach((k, j) => markEls[k].setAttribute('data-pv-gal-mark', `${id}:${j}`));
      // A row beside the slideshow in which one part after the other is the current one (a second slider tied to the
      // first, or plain logos, names, numbers): the class names that go round its parts are read at every step as well.
      // Girlfriend's press quotes light the logo of the paper quoted; the copy kept four of seven lit and never changed
      // them, because each logo's lighting up had been taken for an entrance, which it is not either (Shopify working
      // set, 2026-12-29). Only names that at every step some but not most of a row's parts have, and not always the same
      // ones. Other platforms. PRESERVE_OFF=markTurns
      const turnCh = [];
      if (markTurns && states.length >= 2 && marks.every((m) => m.c)) {
        const rows = new Map(), has = (m, k) => m.c[k].split(/\s+/);
        markEls.forEach((e, k) => { if (marks.some((m) => m.c[k] !== marks[0].c[k]) && e.parentElement) { const p = e.parentElement; if (!rows.has(p)) rows.set(p, []); rows.get(p).push(k); } });
        for (const [p, ks] of rows) {
          if (ks.length < 2) continue;
          const names = new Set(ks.flatMap((k) => marks.flatMap((m) => has(m, k))).filter(Boolean)), go = [...names].filter((t) => { const at = marks.map((m) => ks.filter((k) => has(m, k).includes(t)).join()); return new Set(at).size > 1 && at.every((x) => x && x.split(',').length * 2 <= p.children.length); });
          if (go.length && turnCh.length + ks.length <= 60) for (const k of ks) turnCh.push([k, go, marks.map((m) => go.filter((t) => has(m, k).includes(t)))]);
        }
        turnCh.forEach(([k], j) => { const e = markEls[k]; e.setAttribute('data-pv-gal-turn', `${id}:${j}`); for (const x of [e, ...e.querySelectorAll('[data-pv-reveal]')]) if (x.hasAttribute('data-pv-reveal')) { x.removeAttribute('data-pv-reveal'); res.entrancesLeft = (res.entrancesLeft || 0) + 1; } });
        if (turnCh.length) res.turns = turnCh.length;
      }
      // A box the carousel code sized in pixels to its tallest slide (Flickity's viewport) is marked, with the slides'
      // parent, so the copy sizes it to its tallest slide again at any width: Ela House's quotes wrap onto more lines at
      // 1024 wide, and the saved 288 px box crowded them against the arrows (Jeremy, 2026-11-30).
      { const cnt = new Map(); for (const i of moving) { const p = els[i].parentElement; if (p && (p === g || g.contains(p))) cnt.set(p, (cnt.get(p) || 0) + 1); }
        let sp = null, n = 1; for (const [p, c] of cnt) if (c > n) { sp = p; n = c; }
        const mh = sp ? Math.max(0, ...[...sp.children].map((c) => c.getBoundingClientRect().height)) : 0;
        if (mh > 20) for (let a = sp; a; a = a.parentElement) { if (/px$/.test(a.style.height) && Math.abs(parseFloat(a.style.height) - mh) < 1.5) { a.setAttribute('data-pv-fith', String(id)); sp.setAttribute('data-pv-fitp', String(id)); } if (a === g) break; } }
      // Back to the first slide, as the page was before (kept for the swipe test, which may need it again).
      const home = () => {
        // A part the site has thrown away and drawn again since is the new one, not the old one put back beside it: a
        // carousel library redraws its row of dots whenever the window's width changes, and DLG International
        // Trading's best sellers were saved with 22 dots for 11, two of them marked as the current one (Shopify working
        // set, 2026-12-28). Other platforms. PRESERVE_OFF=homeRedrawn
        if (homeRedrawn) {
          const known = new Set(els), words = (e) => (e.getAttribute('aria-label') || '') + '|' + (e.textContent || '').trim();
          for (const i of moving) {
            const e = els[i], p = par0[i]; if (e.isConnected || !p || !p.isConnected) continue;
            const like = [...p.children].filter((x) => !known.has(x) && x.tagName === e.tagName && words(x) === words(e));
            const now = like.find((x) => x.getAttribute('data-pv-gi') === e.getAttribute('data-pv-gi')) || like.find((x) => !x.hasAttribute('data-pv-gi')); if (!now) continue;
            now.setAttribute('data-pv-gi', e.getAttribute('data-pv-gi')); els[i] = now; known.add(now); known.delete(e);
          }
        }
        // Only what differs is written (homeDiff): a part that is one of the site's own components starts over when
        // it is taken out of the page and put back, or when a setting on it is written, even with the value it had.
        // Going home a second time, with every part already there, put each slide of SoccerMaxx's hero back in its
        // place; each "animate-element" then set itself to its not-yet-shown look (scale 1.3) and waited for a cue
        // that never came, and the page was saved that way: the copy opened on a picture a third too large, 27% of
        // the first screen (Shopify working set, 2026-12-25). Other platforms. PRESERVE_OFF=homeOnlyDiffers
        for (const i of moving) {
          const [c, st, at] = states[0][i], e = els[i];
          if (!homeDiff || (e.getAttribute('class') || '') !== (c || '')) { if (c) e.setAttribute('class', c); else e.removeAttribute('class'); }
          if (!homeDiff || (e.getAttribute('style') || '') !== (st || '')) { if (st) e.setAttribute('style', st); else e.removeAttribute('style'); }
          const want = new Map((at ? at.split('\u001f') : []).map((kv) => { const k = kv.indexOf('='); return [kv.slice(0, k), kv.slice(k + 1)]; }));
          for (const a of [...e.attributes]) if (STATE.test(a.name) && a.value.length < 40 && !(homeDiff && want.get(a.name) === a.value)) e.removeAttribute(a.name);
          for (const [k, v] of want) if (!homeDiff || e.getAttribute(k) !== v) e.setAttribute(k, v);
        }
        const pa = (i) => els[i].parentElement || par0[i];
        const parents = new Set(moving.map(pa).filter(Boolean));
        for (const p of parents) { const kids = moving.filter((i) => pa(i) === p).sort((a, b) => states[0][a][3] - states[0][b][3]); for (const i of kids) { const before = p.children[states[0][i][3]] || null; if (homeDiff && (before === els[i] || (els[i].parentElement === p && els[i].nextElementSibling === before && before !== null))) continue; if (homeDiff && before === null && els[i].parentElement === p && !els[i].nextElementSibling) continue; p.insertBefore(els[i], before); } }
        for (const k of labCh) labEls[k].textContent = labs[0][k];
        for (const [k, go, on] of turnCh) for (const t of go) markEls[k].classList.toggle(t, on[0].includes(t));
        for (const k of markCh) { if (marks[0][k]) markEls[k].setAttribute('style', marks[0][k]); else markEls[k].removeAttribute('style'); }
      };
      // Stepped on with its arrows: step back with its own back arrow first, so the site's code is on the first slide
      // too and not only the page. Put back by hand alone, a carousel still thinks it is on its last slide, and a drag
      // toward the next one goes nowhere; the swipe test below then read "can't be dragged" (DGA Health's doctors and
      // reviews, 2026-12-04, live and copy). One that came round to its first slide by itself (an endless one) is there.
      const prev = prevs.find(shown) || prevs[0];
      if (res.how === 'arrow' && prev && res.stop !== 'back to the first slide') for (let k = 1; k < states.length; k++) { prev.click(); await sleep(500); }
      if (res.how === 'keys' && res.stop !== 'back to the first slide') for (let k = 1; k < states.length; k++) { slickKey(37); await sleep(500); }
      if (res.how === 'drag' && res.stop !== 'back to the first slide') for (let k = 1; k < states.length; k++) { await dragBy(-1); await sleep(600); }
      // Its slide pickers: a row of buttons beside it, one per slide (dots, numbers, the site's own buttons), that jump
      // straight to a slide. Each is pressed once on the live page and the slide it brings up is noted, so the copy's
      // buttons jump there too and the one for the slide on screen is marked. Marine Federal's hero dots, built by the
      // site's own code over Squarespace's hidden thumbnails, did nothing in the copy (Jeremy, 2026-12-04). Last, the
      // one for the first slide is pressed, so the site's code is back on the first slide too.
      let pickAt = null;
      {
        const rows = new Map();
        // (A part that holds every other changing part is the slideshow's own frame, not a slide: Blaze Slider writes
        // "start" and "end" on it, and DLG's eleven phone dots, inside it like everything else, did nothing in the copy;
        // Shopify working set, 2026-12-29. Other platforms. PRESERVE_OFF=pickersInFrame)
        const slides = window.__pvPickFrame ? moving.filter((i) => moving.length < 3 || !moving.every((j) => j === i || els[i].contains(els[j]))) : moving;
        for (const e of block.querySelectorAll('button,[role="button"],[role="tab"]')) {
          // Never one that could leave the page or send something: a link to elsewhere, a form's button.
          // (A button inside a slide is not a picker. One that is itself among the parts that change is: a dot that
          // wears "active" for its slide. Primitive's seven hero dots were passed over as "moving parts" and did
          // nothing in the copy, Shopify working set 2026-12-23. Not Squarespace until a site check.)
          if (nexts.includes(e) || prevs.includes(e) || !shown(e) || slides.some((i) => (!foundCtl || els[i] !== e) && els[i].contains(e)) || e.closest('form') || (e.closest('a[href]') && !/^#/.test(e.closest('a[href]').getAttribute('href')))) continue;
          // (Nor its pause button, which sits in the dots' row on Betterment's hero, so the row was one longer than the
          // slides and no dot was kept; custom-built sites, round 5, 2026-12-23. PRESERVE_OFF=pickerSkipPause)
          if (skipPause && /\b(pause|play|stop|resume)\b/i.test(`${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''}`) && !/\d/.test(e.getAttribute('aria-label') || '')) continue;
          rows.set(e.parentElement, [...(rows.get(e.parentElement) || []), e]);
        }
        // (Or one per slide of the round, where the round joins at a later state: SoccerMaxx's hero, fourteen slides
        // recorded as twenty-eight states because each slide looks different once it has been shown, had fourteen dots
        // that matched neither count and did nothing in the copy. Shopify working set, 2026-12-22. Not Squarespace until
        // a site check there. PRESERVE_OFF=picksPerRound)
        const round = pickRound && res.join ? states.length - res.join : 0;
        let picks = [...rows.values()].find((v) => v.length >= 2 && (v.length === states.length || v.length === total || v.length === round));
        // A row of dots that are no buttons (Flickity draws plain list items, "Page dot 3"), or of small photos, one per
        // slide, each perhaps round a button of its own: Augustink's thirteen dots on the phone and thirteen photos on
        // the desktop did nothing in the copy, and with nothing to name the first slide the copy opened on the third
        // (Shopify working set, 2026-12-29). Pressed the way a finger or mouse does: such sliders listen for the
        // pointer, not for a click. Other platforms. PRESERVE_OFF=plainPickers
        let plain = false;
        if (!picks && window.__pvPlainPicks) {
          const n = (l) => l >= 3 && (l === states.length || l === total || l === round), bw = block.getBoundingClientRect().width, fit = [];
          for (const h of new Set([...block.querySelectorAll('li,[class*="dot" i],[class*="thumb" i],[class*="bullet" i]')].map((e) => e.parentElement))) {
            const l = [...h.children].filter((e) => e.tagName === h.children[0].tagName && !e.hidden); if (!n(l.length) || h.closest('form,nav') || !shown(l[0])) continue;
            if (l.some((e) => { const a = e.matches('a[href]') ? e : e.querySelector('a[href]'); return (a && !/^(#|javascript:)/.test(a.getAttribute('href'))) || e.querySelector('form,input,video,h1,h2,h3,p') || (e.innerText || '').replace(/\d+|\s+/g, '').length > 60; })) continue;
            const r = l[0].getBoundingClientRect(), dot = r.width <= 48 && r.height <= 48 && !l[0].querySelector('img'), pic = !!l[0].querySelector('img') && r.width < bw * 0.35 && l.every((e) => getComputedStyle(e.querySelector('button') || e).cursor === 'pointer' || e.querySelector('button'));
            if (dot || pic) fit.push([dot ? 0 : 1, l]);
          }
          fit.sort((a, b) => a[0] - b[0]); if (fit.length) { picks = fit[0][1]; plain = true; res.plainPicks = fit[0][0] ? 'photos' : 'dots'; }
        }
        const pressPick = (b) => { if (!plain) { b.click(); return; }
          const e = b.querySelector('button') || b, r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, q = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
          e.dispatchEvent(new PointerEvent('pointerdown', { ...q, buttons: 1 })); e.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 })); e.dispatchEvent(new PointerEvent('pointerup', q)); e.dispatchEvent(new MouseEvent('mouseup', o)); e.dispatchEvent(new MouseEvent('click', o)); };
          // The recorded slide it brought up: the same state, else the one it matches on the classes that come and go as
          // slides change (a class some element drops again, like "active", in the order they were recorded), when no
          // other matches as well. Classes that
          // only ever pile up ("loaded") and the other small marks a jump leaves are not compared (Marine Federal's slides
          // swap their class order and hide the others outright when a dot is pressed).
          const toks = (v) => v[0].split(/\s+/).filter(Boolean);
          const goes = new Set(); for (let k = 1; k < rec.length; k++) rec[k].forEach((v, i) => { const now = toks(v); for (const t of toks(rec[k - 1][i])) if (!now.includes(t)) goes.add(t); });
          const cset = (x) => x.map((v) => toks(v).filter((t) => goes.has(t)).sort().join(' '));
          // (Only once the pressed picker wears the mark itself: read before the site has moved it, it names the slide before.)
          const marked = (b) => !!b && b.matches('[aria-current="true"],[aria-current="page"],[aria-current="step"],[aria-selected="true"]');
          const which = (s, b) => { const k = states.findIndex((x) => same(s, x)); if (k >= 0) return k; if (markFirst && marked(b)) { const c = byCur(s); if (c >= 0) return c; } const a = cset(s);
            const d = states.map((x) => cset(x).filter((c, i) => c !== a[i]).length), m = Math.min(...d);
            return d.filter((v) => v === m).length === 1 ? d.indexOf(m) : byCur(s); };
          // Nothing matched, or two steps matched alike: hidden parts keep a different leftover look by the way the
          // slides were gone through (words that left upwards or have not come yet), and a second round holds every
          // slide twice. Where the site itself marks what is current, differently for every slide, that mark names the
          // step, in the round the copy goes on with (rule wordsBeside; SoccerMaxx's phone dots, 2026-12-26).
          // That mark is asked before the likeness of the class names: a slide still sliding in on a busy machine was
          // nearest to its neighbour, two dots landed on one slide, and all fourteen did nothing in the copy (the same
          // store again, 2026-12-28; rule pickByMark).
          const byCur = (s) => { if (!wordsBeside) return -1; const c = curOf(s), C = states.map(curOf), n = new Set(C).size;
            if (!c || n < 2 || n !== (round || states.length)) return -1; const k = C.findIndex((x, i) => x === c && i >= (res.join || 0)); return k >= 0 ? k : C.indexOf(c); };
        // Fewer dots than steps: one dot for a whole page of a row that moves on card by card. B2B Lifelikes' row shows six
        // of its seven cards on the desktop and has two dots, which matched no count and did nothing in the copy. The
        // site's own mark on them says in every recorded step which page that step is on, and a press brings up the page's
        // first card (Shopify working set, 2027-01-02). Other platforms. PRESERVE_OFF=pageDots
        if (!picks && window.__pvPageDots) {
          const from = res.join || 0, on = (v) => !!v && (/aria-(current|selected)=(true|page|step)/.test(v[2]) || v[0].split(/\s+/).some((t) => /(^|[-_])(active|current|selected)$/i.test(t)));
          // (Each dot may sit in a list item of its own.)
          const lines = [...rows.values()], alone = new Map(); for (const l of lines) if (l.length === 1) { const h = l[0].parentElement.parentElement; alone.set(h, [...(alone.get(h) || []), l[0]]); }
          for (const row of [...lines, ...alone.values()]) {
            if (row.length < 2 || row.length >= states.length - from) continue;
            const own = row.map((b) => els.map((e, i) => (e === b || b.contains(e) || (e.contains(b) && row.filter((q) => e.contains(q)).length === 1) ? i : -1)).filter((i) => i >= 0));
            const says = states.slice(from).map((x) => { const w = own.map((is, k) => (is.some((j) => on(x[j])) ? k : -1)).filter((k) => k >= 0); return w.length === 1 ? w[0] : -1; }), N = says.length;
            const first = says.map((k, i) => [k, i + from]).filter(([k], i) => k !== says[(i + N - 1) % N]);
            if (says.includes(-1) || first.length !== row.length || new Set(first.map((f) => f[0])).size !== row.length) continue;
            pickAt = row.map((_, k) => first.find((f) => f[0] === k)[1]); row.forEach((b, k) => b.setAttribute('data-pv-gal-pick', `${id}:${k}`)); res.pick = pickAt; res.pageDots = 1; break;
          }
        }
        if (picks) {
          const x0 = scrollX, y0 = scrollY, at = [];
          // (One that plays by itself and changes in stages is given the same rest after a press as after a step: read
          // too soon, Lucid Motors' hero dots each looked like the slide before, and none was kept; custom-built sites,
          // round 5, 2026-12-23.)
          const pressAll = async (rest) => { const o = []; for (const b of picks) { pressPick(b); await sleep(rest); if (inst) await idle(); o.push(which(whole ? await calm(1300) : await settle(), b)); } return o; };
          const good = (o) => new Set(o.filter((k) => k >= 0)).size - (o.filter((k) => k >= 0).length - new Set(o.filter((k) => k >= 0)).size);
          at.push(...await pressAll(400));
          // (Where some matched nothing or two landed on one slide, all are pressed once more with three times the rest,
          // and the better reading is kept: on a machine that is busy the slide a press brings is not there yet at 400 ms.)
          if (pickOrder && picks.length <= 20 && good(at) < picks.length) { const again = await pressAll(1200); if (good(again) >= good(at)) { at.length = 0; at.push(...again); res.pickSlow = 1; } }
          // A picker read too soon on a slow machine matches no recorded slide. One row of pickers, one per slide, stands
          // in the slides' order, so where three or more of them landed on slides that keep that order (each the next
          // one round the ring from the one before; seven in ten of them at least), the others are given their place in it.
          // SoccerMaxx's fourteen hero dots: thirteen matched when the recorder ran alone and none was kept in a full
          // capture beside two others (Shopify working set, 2026-12-25). Other platforms. PRESERVE_OFF=pickerOrder
          if (pickOrder) { const N = picks.length === round ? round : picks.length === states.length ? states.length : 0, base = N === round && round ? res.join : 0;
            if (N >= 3) { const off = at.map((k, i) => (k >= base ? ((k - base - i) % N + N) % N : -1)), tally = new Map(); for (const v of off) if (v >= 0) tally.set(v, (tally.get(v) || 0) + 1);
              const [o, cnt] = [...tally.entries()].sort((x, y) => y[1] - x[1])[0] || [0, 0];
              if (cnt < N && cnt >= Math.max(3, Math.ceil(N * 0.7))) { for (let i = 0; i < N; i++) at[i] = base + (i + o) % N; res.pickFilled = N - cnt; } } }
          // Dots that answer a finger only: Little Big Bikes' six dots under its press quotes ignore every press made by a
          // script, the row played on, four or fewer seemed to match and all six did nothing in the copy. Where there is
          // one dot per slide, each shown as something to press, and the row is one strip moved along by a different
          // length for every slide, the lengths give the slides their order, and the dots stand in it, whatever the presses seemed to
          // bring: a row that plays on can match every dot one slide off (Shopify working set, 2026-12-29). Other platforms. PRESERVE_OFF=dotsByPlace
          if (plain && window.__pvDotsByPlace && !res.join && picks.length === states.length && picks.every((b) => [b, ...b.querySelectorAll('*')].some((e) => getComputedStyle(e).cursor === 'pointer'))) {
            const far = (i) => states.map((x) => { const m = /translate(?:X|3d)?\(\s*(-?[\d.]+)(px|%)/.exec(x[i]?.[1] || ''); return m ? Math.abs(+m[1]) : NaN; });
            const strip = states[0].map((_, i) => far(i)).find((f) => f.every((v) => v === v) && new Set(f).size === f.length);
            if (strip) { const order = strip.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); at.length = 0; at.push(...order); res.pickPlace = 1; }
          }
          // The site's own mark on its dots says which slide each stands for, in every step already recorded: exactly one
          // dot wears it in each, and each dot once. Then no press is needed to pair them, and none is believed over it:
          // on a busy machine Sharge's hero played on before each press was read, every label was paired with the slide
          // after its own ("Christmas Sale" brought up the second), and the copy opened on the second slide, which the
          // first label was taken to stand for (Shopify working set, 2026-12-30). Other platforms. PRESERVE_OFF=picksMarked
          if (picksMarked && picks.length > 1) {
            const own = picks.map((b) => els.map((e, i) => (e === b || b.contains(e) || (e.contains(b) && picks.filter((q) => e.contains(q)).length === 1) ? i : -1)).filter((i) => i >= 0));
            const on = (v) => !!v && (/aria-(current|selected)=(true|page|step)/.test(v[2]) || (window.__pvEndNote && /(^|\u001f)data-(is-)?(active|current|selected)=true(\u001f|$)/.test(v[2])) || v[0].split(/\s+/).some((t) => /(^|[-_])(active|current|selected)$/i.test(t)));
            const from = res.join || 0, says = states.map((x, i) => { if (i < from) return -1; const w = own.map((is, k) => (is.some((j) => on(x[j])) ? k : -1)).filter((k) => k >= 0); return w.length === 1 ? w[0] : -2; });
            const by = picks.map((_, k) => says.indexOf(k));
            if (states.length - from === picks.length && !says.includes(-2) && by.every((k) => k >= 0)) { if (by.some((k, i) => k !== at[i])) res.pickMarked = at.slice(); at.length = 0; at.push(...by); }
          }
          if (window.__pvDbgPick) res.dbgPick = at.slice();
          const hit = at.filter((k) => k >= 0);
          if (hit.length >= picks.length / 2 && new Set(hit).size === hit.length) { pickAt = at; picks.forEach((b, k) => b.setAttribute('data-pv-gal-pick', `${id}:${k}`)); res.pick = at; }
          // Dots the site itself lights a beat off its slides: Little Big Bikes' first dot stood lit for two reviews, its fifth
          // for none, while a press on each brings up its own. Kept as read, the copy's dots ran one behind and two were lit
          // at once (the player lights the pressed one, the recorded steps another; Shopify working set, 2027-01-01). Where the
          // presses pair dots and slides one to one and one class name lights at most one dot at a time, but not each in
          // its turn, the steps say what the presses say. (A bar that fills up dot by dot lights several: left alone.)
          // Other platforms. PRESERVE_OFF=dotsByPress
          if (window.__pvDotsByPress && pickAt && !res.join && !round && at.length === states.length && at.every((k) => k >= 0)) {
            const own = picks.map((b) => { const i = els.indexOf(b); return i >= 0 ? i : els.findIndex((e) => e.contains(b) && picks.filter((q) => e.contains(q)).length === 1 && e.parentElement === picks[0].parentElement); });
            const tok = (i, j) => String(states[i][j][0]).split(/\s+/).filter(Boolean), vary = new Set();
            for (const j of own) if (j >= 0) { const all = states.map((_, i) => tok(i, j)); for (const t of all.flat()) if (!all.every((l) => l.includes(t))) vary.add(t); }
            if (vary.size === 1 && own.filter((j) => j >= 0).length === picks.length) {
              const t = [...vary][0], lit = states.map((_, i) => own.map((j, k) => (tok(i, j).includes(t) ? k : -1)).filter((k) => k >= 0));
              if (lit.every((l) => l.length <= 1) && lit.some((l, i) => l.length !== 1 || at[l[0]] !== i) && new Set(lit.flat()).size < picks.length) {
                own.forEach((j, k) => { dotsRead.add(j); states.forEach((st, i) => { const c = tok(i, j).filter((x) => x !== t); if (at[k] === i) c.push(t); st[j] = [c.join(' '), ...st[j].slice(1)]; }); if (!moving.includes(j)) { moving.push(j); els[j].setAttribute('data-pv-gi', moving.length - 1); } });
                res.dotsByPress = lit.map((l) => l[0] ?? -1);
              }
            }
          }
          // One that plays by itself and was found on a later slide (the recorder starts when it gets to it, so Betterment's
          // hero was saved on its third slide, while a visitor sees the first: the check at other widths found 70% of the
          // first screen different; custom-built sites, round 5, 2026-12-23): its first picker names the slide a visitor
          // sees first, so the steps are turned to start there (as Squarespace's are by its own slide numbers, above) and
          // the page is saved on it. PRESERVE_OFF=galleryFirstSlide
          let s0 = 0; const n0 = states.length;
          if (firstSlide && pickAt && auto && !res.join && !res.turned && at.length === n0 && at[0] > 0 && at.every((k) => k >= 0)
            && [dt, geos, labs, marks, idx, holds].every((a) => a.length === n0)) {
            s0 = at[0]; if (cObs) holds[0] = cHeld(kid0); for (const a of [states, dt, geos, labs, marks, idx, holds]) a.push(...a.splice(0, s0));
            pickAt = at.map((k) => (k - s0 + n0) % n0); res.pick = pickAt; res.first = s0; res.turned = s0;
          }
          const b0 = s0 ? picks[0] : picks[at.indexOf(0)] || (round && picks.length === round && pickAt ? picks[at.indexOf(Math.min(...at.filter((k) => k >= 0)))] : null); if (b0) { pressPick(b0); await sleep(400); if (inst) await idle(); }
          scrollTo(x0, y0);
        }
        // Its arrows, where nothing names them: a pair of buttons in one holder, neither a picker nor inside a slide
        // (Primitive's hero and product rows: "button.arrow.left" and "button.arrow.right" with no words and no
        // label, on a slideshow the capture had stepped with the keys; both did nothing in the copy, Shopify working
        // set 2026-12-23). Each is pressed on the live page and the slide it brings up says which it is: the one that
        // brings up the second slide is "next", and the other must take it back. Only where the slideshow was
        // stepped by keys or by dragging and has no arrows of its own. Not Squarespace until a site check.
        // (A button that is itself one of the changing parts is still a candidate: the row's "previous" is switched off
        // at the first slide and on after it, which made Primitive's product row arrows changing parts and left them
        // out, 2026-12-24. Only a button inside a larger changing part, a slide, is left out.)
        // PRESERVE_OFF=galleryFoundControls
        if (foundCtl && !nexts.length && !prevs.length && !auto && !inst && states.length >= 2 && (keys || drags)) {
          const pairs = new Map();
          for (const e of block.querySelectorAll('button,[role="button"]')) {
            if (!shown(e) || e.hasAttribute('data-pv-gal-pick') || moving.some((i) => els[i] !== e && els[i].contains(e)) || e.closest('form') || (e.closest('a[href]') && !/^#/.test(e.closest('a[href]').getAttribute('href')))) continue;
            pairs.set(e.parentElement, [...(pairs.get(e.parentElement) || []), e]);
          }
          const x0 = scrollX, y0 = scrollY, n = states.length, press = async (b) => { b.click(); await sleep(700); return which(await settle()); };
          for (const pair of pairs.values()) {
            if (pair.length !== 2 || pair[0].tagName !== pair[1].tagName) continue;
            const [A, B] = pair; let nx = null, pv = null;
            const a1 = await press(A);
            if (a1 === 1) { if (await press(B) === 0) { nx = A; pv = B; } }
            else if (a1 === n - 1 && n > 2) { if (await press(B) === 0) { nx = B; pv = A; } }
            else if (a1 === 0) { if (await press(B) === 1 && await press(A) === 0) { nx = B; pv = A; } }
            if (nx) { nexts.push(nx); prevs.push(pv); res.found = (res.found || 0) + 1; break; }
            // Neither: whatever it did is undone as far as we can, and the pair is left alone.
            if (which(await settle()) !== 0) { home(); break; }
          }
          scrollTo(x0, y0);
        }
        // The same for one that plays by itself, whose slide moves on while we press: read from whichever slide it is on,
        // the next one after A and back again after B. The pair must stand at the two sides of the slideshow, in its
        // height, wordless and opening nothing (a header's search and cart buttons are a pair too). Primitive's
        // message strip above the header, 2026-12-28. PRESERVE_OFF=autoFoundArrows
        else if (foundCtl && autoFound && !nexts.length && !prevs.length && auto && !inst && !res.join && states.length >= 2) {
          const n = states.length, G = g.getBoundingClientRect(), pairs = new Map(), x0 = scrollX, y0 = scrollY;
          for (const e of block.querySelectorAll('button,[role="button"]')) {
            if (!shown(e) || e.hasAttribute('data-pv-gal-pick') || (e.textContent || '').trim() || e.closest('form,a[href]') || ['aria-haspopup', 'aria-expanded', 'aria-controls'].some((k) => e.hasAttribute(k)) || moving.some((i) => els[i] !== e && els[i].contains(e))) continue;
            pairs.set(e.parentElement, [...(pairs.get(e.parentElement) || []), e]);
          }
          // Arrows that are plain boxes or pictures, named by their side alone (Premiata's hero: a picture in
          // "carousel--prev" and one in "carousel--next", each in a holder of its own, the one that leads nowhere faded
          // out): dead in the copy (Shopify working set, 2026-12-29). The press below still decides. PRESERVE_OFF=boxArrows
          if (boxArrows && !pairs.size) {
            const side = (e) => { const c = ' ' + String(e.getAttribute('class') || '').toLowerCase().replace(/[-_]+/g, ' ') + ' '; const n = / (next|right|forward) /.test(c), p = / (prev|previous|left|back) /.test(c); return n === p ? 0 : n ? 1 : -1; };
            const box = [...block.querySelectorAll('div,span,i,img,svg')].filter((e) => { const r = e.getBoundingClientRect(); return side(e) && r.width >= 6 && r.height >= 6 && r.width <= 160 && r.height <= 160 && getComputedStyle(e).visibility !== 'hidden' && !(e.textContent || '').trim() && !e.closest('form,a[href],button,[role="button"]'); });
            const outer = box.filter((e) => !box.some((o) => o !== e && o.contains(e) && side(o) === side(e))), of = (k) => outer.filter((e) => side(e) === k);
            const [L1, R1] = [of(-1), of(1)];
            // (A changing part that holds both is the slideshow's own frame; one that holds a single arrow is a slide.)
            if (L1.length === 1 && R1.length === 1 && !moving.some((i) => els[i].contains(L1[0]) !== els[i].contains(R1[0]) && ![L1[0], R1[0]].some((e) => e.contains(els[i]))))
              pairs.set(block, [of(-1)[0], of(1)[0]]);
          }
          // A press lands on what lies innermost and climbs from there, as a visitor's does.
          const inmost = (e) => { while (e.children.length === 1 && !(e instanceof SVGElement)) e = e.children[0]; return e; };
          // A press can leave a small mark no recorded slide has (Premiata notes which way it last moved): then the slide it
          // is by far the nearest to, counted in parts that differ.
          const near = (s) => { const k = which(s); if (k >= 0 || !boxArrows) return k;
            const d = states.map((x) => x.reduce((q, v, i) => q + v.filter((w, z) => w !== s[i][z]).length, 0)), o = [...d].sort((a, b) => a - b); return o[0] * 2 <= o[1] ? d.indexOf(o[0]) : -1; };
          const read = async () => near(await settle()), press = async (b) => { const t = boxArrows ? inmost(b) : b; if (t.click) t.click(); else t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); await sleep(700); return read(); };
          for (const pair of pairs.values()) {
            if (pair.length !== 2) continue;
            const [L, R] = pair.map((e) => [e, e.getBoundingClientRect()]).sort((a, b) => a[1].left - b[1].left), mid = G.left + G.width / 2;
            if (!(L[1].right < mid && R[1].left > mid && [L, R].every(([, b]) => b.top + b.height / 2 > G.top - 4 && b.top + b.height / 2 < G.bottom + 4))) continue;
            for (let k = 0; k < 3 && !nexts.length; k++) {
              const s0 = await read(); if (s0 < 0) continue;
              const s1 = await press(R[0]); if (s1 === s0) { if (await press(L[0]) === s0 || !boxArrows) break; continue; }
              if (s1 === (s0 + 1) % n && await press(L[0]) === s0) { nexts.push(R[0]); prevs.push(L[0]); res.found = 1; }
            }
            if (nexts.length) { for (let k = 0; k < n && await read() !== 0; k++) await press(R[0]); break; }
          }
          scrollTo(x0, y0);
        }
      }
      home(); (window.__pvHome ||= {})[id] = home;
      // Pictures set in a style (background-image) stay as the page has them: their addresses are rewritten to the
      // copy's own files only where the page uses them, not inside this record.
      // Played by itself: how long after the one before each step came, so the copy keeps the site's rhythm (a slide
      // change can come in two or three quick steps, such as fading the new slide in, then settling it).
      // Squarespace's class names as the copy has them (own-css.mjs renames them; none may be left in a copy).
      const timed = res.how === 'timer' ? { dt: dt.map((x) => x || auto) } : {};
      // A strip of slides (list carousels, banner slideshows, gallery reels): slides that sit side by side and are slid
      // along by a pixel offset written on each one. Those offsets, and any written-in slide sizes, are for the width
      // the capture saw, so replaying them at another width overlaps the slides or opens gaps (Jeremy, sunnie, not
      // crispy enough and borrachito, 2026-11-13). For these the copy gets the strip's rules instead of its pixels:
      // which elements are the slides, the gap between them, where the current one rests (the strip's start, or the
      // middle), whether it goes round for ever, how a written-in size follows the strip's height, and how a step
      // moves over time. The copy's player lays the strip out from the slides' own sizes at whatever width it is shown.
      const strip = (() => {
        const at = new Map(els.map((e, i) => [e, i]));
        const moved = (i) => geos.some((q) => Math.abs(q[i][0] - geos[0][i][0]) > 1);
        const tops = moving.filter((i) => moved(i) && !(at.has(els[i].parentElement) && moved(at.get(els[i].parentElement))));
        const byPar = new Map(); for (const i of tops) { const p = els[i].parentElement; byPar.set(p, [...(byPar.get(p) || []), i]); }
        let sl = []; for (const v of byPar.values()) if (v.length > sl.length) sl = v;
        if (sl.length < 2) return null;
        const par = els[sl[0]].parentElement;
        // Every slide among its siblings, in page order, each placed by a transform that only moves it sideways.
        sl = [...par.children].map((e) => at.get(e)).filter((i) => i !== undefined && /transform\s*:/.test(states[0][i][1]));
        if (sl.length < 2 || sl.some((i) => !moving.includes(i))) return null;
        const yOf = (st) => { const m = /translate3d\(\s*[^,]+,\s*(-?[\d.]+)px/.exec(st) || /matrix\((?:[^,]+,){5}\s*(-?[\d.]+)\)/.exec(st) || /translate\(\s*[^,]+,\s*(-?[\d.]+)px/.exec(st); return m ? +m[1] : 0; };
        if (states.some((s) => sl.some((i) => Math.abs(yOf(s[i][1])) > 0.5))) return null;
        const N = sl.length, pr = par.getBoundingClientRect(), gl = g.getBoundingClientRect().left, pl = pr.left - gl, pw = pr.width;
        const far = (x) => Math.abs(x) > 4000;
        const X = geos.map((q) => sl.map((i) => q[i][0] - pl)), Wd = sl.map((i) => geos[0][i][1]);
        // The current slide of each state: the one resting at the strip's start offset, or else in its middle.
        const first = X[0].findIndex((x) => !far(x)); if (first < 0) return null;
        const c0 = !far(X[0][0]) && X[0].every((x, j) => far(x) || x >= X[0][0] - 1 || j > N / 2) ? 0 : X[0].reduce((b, x, j) => (!far(x) && x >= -1 && (b < 0 || x < X[0][b]) ? j : b), -1);
        if (c0 < 0) return null;
        const find = (k, test) => { const c = X[k].findIndex((x, j) => !far(x) && test(x, j)); return c; };
        const x0 = X[0][c0];
        // In the middle wins when the slide rests away from the strip's start: slides of nearly one width sit at nearly
        // one offset, which would pass for a start offset and then be wrong at every other width (borrachito's reel).
        const mid = (k) => find(k, (x, j) => Math.abs(x + Wd[j] / 2 - pw / 2) < 2);
        let al = 'c', cur = Math.abs(x0) > 2 ? X.map((_, k) => mid(k)) : [-1];
        if (cur.some((c) => c < 0)) { al = 's'; cur = X.map((_, k) => find(k, (x) => Math.abs(x - x0) < 2)); }
        if (cur.some((c) => c < 0)) { al = 'c'; cur = X.map((_, k) => mid(k)); }
        if (cur.some((c) => c < 0)) return null;
        // Slides resting side by side give the gap; they must also agree with one another.
        const gaps = [];
        X.forEach((xs) => { for (let j = 0; j < N; j++) { const n = (j + 1) % N; if (!far(xs[j]) && !far(xs[n]) && xs[n] > xs[j]) gaps.push(xs[n] - xs[j] - Wd[j]); } });
        // Never two slides in view at once (a phone reel: each picture wider than the screen): they follow on with no gap.
        // (Mid-step they are, for a moment: the frames watched during the first step give their gap.)
        // Only when the frames agree: a slide brought in from where it was parked passes through every gap on its way
        // (not crispy enough's phone banner fell back to the old player, 2026-11-14).
        if (!gaps.length) {
          const mid = [];
          for (const [, xs] of track.rows) for (let j = 0; j < N; j++) {
            const n = (j + 1) % N, a = tracked.indexOf(sl[j]), b = tracked.indexOf(sl[n]);
            if (a >= 0 && b >= 0 && !far(xs[a]) && !far(xs[b]) && xs[b] > xs[a] && xs[b] - xs[a] < Wd[j] + 200) mid.push(xs[b] - xs[a] - Wd[j]);
          }
          mid.sort((p, q) => p - q);
          const m = mid.length ? mid[mid.length >> 1] : 0, near = mid.filter((v) => Math.abs(v - m) <= 1.5);
          if (mid.length >= 3 && near.length >= mid.length * 0.8) gaps.push(...near);
        }
        if (!gaps.length) gaps.push(0);
        gaps.sort((a, b) => a - b); const gap = Math.round(gaps[gaps.length >> 1] * 10) / 10;
        if (gaps[gaps.length - 1] - gaps[0] > 3) return null;
        const by = cur.length > 1 ? ((cur[1] - cur[0]) % N + N) % N : 1;
        // A strip that shows each picture twice in its line and starts over from the first copy once the second comes up
        // (a reel of eight pictures as sixteen slides: after eight presses the first slide is current again, not the
        // ninth): the steps come round before the slides do. Without this the count looked wrong at the join, the strip
        // went unrecognised, and the copy fell back to replaying positions, where pictures flew off and left the strip
        // blank mid-slide (2026-12-13). The steps are read up to where they come round, and the strip goes round for ever.
        let per = cur.length;
        for (let k = 2; k < cur.length; k++) if (N % k === 0 && cur.every((c, j) => j < k || c === cur[j - k])) { per = k; break; }
        const round = per < cur.length && per * by < N ? per * by : 0;
        if (per < cur.length) cur = cur.slice(0, per);
        if (!by || cur.some((c, k) => k && ((c - cur[k - 1]) % N + N) % N !== by)) return null;
        // (A row that moves by its own timer and was still going when our watch ran out had slides left to show: it does not
        // end where we stopped looking. Eleven of a row's 35 slides were seen, the copy took the eleventh for the last, and
        // the row stood still there for good, whichever way it was swiped, 2026-12-30.)
        const goesOn = !window.__pvNoGoesOn && res.how === 'timer' && !res.stop && cur.length * by < N;
        const prev = (c0 + N - 1) % N, inf = goesOn || per < states.length || res.stop === 'back to the first slide' || (!far(X[0][prev]) && X[0][prev] < x0) || cur.some((c, k) => k && c < cur[k - 1]);
        // A size written on the slide (reels: each picture's width for the strip's height) follows the strip's height.
        const ph = par.getBoundingClientRect().height || 1;
        const sized = sl.map((i) => { const e = els[i], w = parseFloat(e.style.width), h = parseFloat(e.style.height); return /px/.test(e.style.width) && /px/.test(e.style.height) && w > 0 && h > 0 ? [Math.round(w / h * 1e4) / 1e4, Math.round(h / ph * 1e3) / 1e3] : null; });
        const out = { sl: sl.map((i) => moving.indexOf(i)), gap, al, x0: al === 's' ? Math.round(x0 * 10) / 10 : 0, pw: Math.round(pw), by, inf, cur, max: inf ? 0 : cur[cur.length - 1] };
        if (sized.every(Boolean)) out.ar = sized.map((q) => q[0]), out.hk = sized[0][1];
        // Coming round early, as above: the copy starts over from the first copy of a picture too, since only the slides
        // that were ever in view have their pictures (the second copies stayed parked all through the capture).
        if (round) out.loop = round;
        // What tells the current slide, one in view and one waiting out of view apart (aria-hidden, data-active...).
        const role = (k, j) => (j === cur[k % cur.length] ? 'c' : far(X[k][j]) ? 'o' : 'v');
        const names = new Set(); const seen = { c: {}, v: {}, o: {} };
        states.forEach((s, k) => sl.forEach((i, j) => { const o = {}; for (const kv of s[i][2] ? s[i][2].split('\u001f') : []) { const q = kv.indexOf('='); o[kv.slice(0, q)] = kv.slice(q + 1); names.add(kv.slice(0, q)); } const r = role(k, j); (seen[r].all ||= []).push(o); }));
        const roles = {};
        for (const n of names) {
          const vals = (r) => [...new Set((seen[r].all || []).map((o) => (n in o ? o[n] : null)))];
          const per = { c: vals('c'), v: vals('v'), o: vals('o') };
          // Only attributes that depend on the slide's place and nothing else.
          if (Object.values(per).some((v) => v.length > 1)) continue;
          const flat = Object.values(per).filter((v) => v.length).map((v) => v[0]);
          if (new Set(flat).size < 2) continue;
          for (const r of ['c', 'v', 'o']) if (per[r].length) (roles[r] ||= {})[ren(n)] = per[r][0];
        }
        if (Object.keys(roles).length) out.roles = roles;
        // The first step over time: where the slide that becomes current is, from start (0) to rest (1).
        const lv = cur.length > 1 && !far(X[1][cur[0]]) ? cur[0] : cur[1] ?? 0, tj = tracked.indexOf(sl[lv]);
        if (tj >= 0 && cur.length > 1 && res.how !== 'timer' && track.rows.length > 4 && !far(X[0][lv]) && !far(X[1][lv])) {
          const a = track.rows[0][1][tj], b = X[1][lv] + pl, rows = track.rows.map(([t, xs]) => [t, (xs[tj] - a) / ((b - a) || 1)]).filter(([, p]) => p > -5 && p < 5);
          let i0 = 0; rows.forEach(([, p], i) => { if (p < 0.004) i0 = i; });
          const i1 = rows.findIndex(([, p], i) => i > i0 && p > 0.996);
          if (i1 > i0 + 2 && Math.abs(b - a) > 20) {
            const T = rows[i1][0] - rows[i0][0], pts = [];
            for (let i = i0; i <= i1; i++) { const t = (rows[i][0] - rows[i0][0]) / T, p = Math.min(1, Math.max(0, rows[i][1])); if (!pts.length || t - pts[pts.length - 1][0] >= 0.05 || i === i1) pts.push([Math.round(t * 1000) / 1000, Math.round(p * 1000) / 1000]); }
            if (T >= 120 && T <= 3000) out.ease = { ms: Math.round(T), pts };
          }
        }
        return out;
      })();
      if (strip) { timed.strip = strip; res.strip = { slides: strip.sl.length, gap: strip.gap, align: strip.al, endless: strip.inf, sized: !!strip.ar, ms: strip.ease?.ms || null }; }
      // The arrows ran out (nothing changed on the last press): a row with an end, which stops there instead of going round.
      if (res.how !== 'timer' && res.stop === 'no change') timed.fin = 1;
      // The words for each step, one list per element marked data-pv-gal-lab.
      if (labCh.length) timed.lab = labCh.map((k) => labs.map((l) => l[k]));
      // The inline style for each step, one list per element marked data-pv-gal-mark.
      if (markCh.length) timed.mark = markCh.map((k) => marks.map((m) => ren(m[k])));
      // The class names that go round a row beside it: [the names, those on at each step], per element marked data-pv-gal-turn.
      if (turnCh.length) timed.turn = turnCh.map(([, go, on]) => [go.map(ren), on.map((l) => l.map(ren))]);
      if (pickAt) timed.pick = pickAt;
      // A track its slider laid out in pixels (Slick writes each slide's width and the track's width and shift for the
      // window it was set up in): the width of the box it slides in is noted, and the copy's player scales by it.
      // Other platforms only for now (the flag is set there alone).
      if (window.__pvSwiperNote) { const px = (e) => /(^|;)\s*width:\s*[\d.]+px/.test(e.getAttribute('style') || '');
        const tr = moving.map((i) => els[i]).find((e) => px(e) && /transform:[^;]*px/.test(e.getAttribute('style') || '') && e.parentElement && [...e.children].filter(px).length > 1);
        const vw = tr ? tr.parentElement.getBoundingClientRect().width : 0; if (vw > 50) { timed.sw = Math.round(vw * 10) / 10; tr.setAttribute('data-pv-gal-track', id); } }
      { const out = (tab) => [...tab.values()].filter((v) => moving.includes(v.i) && !dotsRead.has(v.i)).map((v) => ({ f: v.f, t: v.t, s: v.s }));
        if (res.join) timed.join = res.join;
        const f = out(trF), b = out(trB); if (f.length) { timed.tr = { f, b }; res.transit = [f.length, b.length]; if (stagedFade) timed.sf = 1; }
        // (With no path seen, a row and the slides in it that both changed place are still not both moved: Hazlewood's
        // pictures started each turn a whole slide off, over bare background, 2026-12-27.)
        if (stagedFade && !timed.sf && moving.some((i) => moving.some((j) => i !== j && els[i].contains(els[j])))) timed.kc = 1; }   // sf: see build.mjs play(); not Squarespace until a site check. PRESERVE_OFF=stagedFade
      // A written style that takes its sizes from the stylesheet's custom properties ("translate3d(calc(-5 *
      // (var(--slide-width) + var(--glob-gutter))), 0, 0)" on a Blaze slider's track) means nothing in the copy, whose
      // own stylesheet carries no custom properties: the track was given the style and stayed where it was, so
      // neither the arrows nor a swipe moved DLG's product rows (Shopify working set, 2026-12-23). Each variable is
      // written out with the value the part has for it, as text, so a share of the part's width stays a share. One
      // the style itself sets is left as it is. Not Squarespace until a site check. PRESERVE_OFF=galleryStepVars
      const plainVars = (text, e) => { if (!stepVars || !/var\(/.test(text)) return text;
        const cs = getComputedStyle(e), own = new Set([...text.matchAll(/(?:^|;)\s*(--[\w-]+)\s*:/g)].map((m) => m[1]));
        for (let k = 0; k < 6 && /var\(/.test(text); k++) { let ch = false;
          text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, n, alt) => { if (own.has(n)) return m; const v = cs.getPropertyValue(n).trim() || (alt || '').trim(); if (!v || /url\(/.test(v)) return m; ch = true; return v; });
          if (!ch) break; }
        return text; };
      // Each slide and dot keeps its own current-only parts (above), shown at the steps where it held them live.
      const curSteps = [];
      if (cObs) {
        const ok = curOk && swapsOnly(); cObs.disconnect();
        if (!res.turned) holds[0] = cHeld(kid0);
        if (ok && holds.every(Boolean)) {
          // The site's own are not taken out here: its code still runs until the page is saved, and a part it means to
          // take out that is no longer there stops it (Next.js then put its error page in the whole page's place:
          // Lucid Motors' copy came out as "Application error"). They are marked, and so is every one it puts in
          // from now on, and the copy's player takes them out as it starts.
          const mk = (c) => { if (c.nodeType === 1 && !c.hasAttribute('data-pv-cur') && cKeys.has(ckey(c)) && cIdx.has(c.parentElement)) c.setAttribute('data-pv-cur-x', ''); };
          for (const [, , c] of cHeld()) mk(c);
          new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) mk(n); }).observe(g, { childList: true, subtree: true });
          const made = new Map();
          holds.forEach((H) => { for (const [pi, k, n, j] of H) { const q = pi + '|' + k; if (made.has(q)) continue; const c = n.cloneNode(true); c.setAttribute('data-pv-cur', ''); c.removeAttribute('data-pv-gi'); c.querySelectorAll('[data-pv-gi]').forEach((x) => x.removeAttribute('data-pv-gi')); els[pi].insertBefore(c, els[pi].children[j] || null); made.set(q, c); } });
          const list = [...made];
          list.forEach(([q, c], j) => { c.setAttribute('data-pv-gi', moving.length + j); const st0 = c.getAttribute('style') || '';
            curSteps.push(holds.map((H) => { const on = H.some(([pi, k]) => pi + '|' + k === q), st = on ? st0 : (st0 ? st0.replace(/;?\s*$/, ';') : '') + 'display: none;';
              return [ren(c.getAttribute('class') || ''), ren(noUrl(st)), '', [...c.parentElement.children].indexOf(c)]; })); });
          list.forEach(([, c], j) => { const st = curSteps[j][0][1]; if (st) c.setAttribute('style', st); else c.removeAttribute('style'); });
          res.current = list.length;
        }
      }
      // What comes in with a slide each time it is that slide's turn is not an entrance of the page as it is scrolled:
      // the words of Girlfriend's press quotes rise a little at every turn, two of them were recorded as they first
      // came by and saved as entrances that wait 1 and 2.5 seconds after the section comes into view, so the first
      // quote came in late and the second stayed blank for most of its turn (Shopify working set, 2026-12-29). In a
      // slideshow that plays by itself, what a slide unseen at the start holds has no entrance, nor has a part of the
      // first slide that moves the same way. Other platforms. PRESERVE_OFF=turnEntrances
      if (turnEntrances && auto > 0) {
        const faded = (k, i) => { const m = /(?:^|;)\s*opacity\s*:\s*([\d.]+)/.exec(states[k][i][1] || ''); return m ? +m[1] : null; }, keys = (x) => { try { return JSON.stringify(JSON.parse(x.getAttribute('data-pv-reveal')).a.map((q) => q.k)); } catch { return null; } };
        const slides = moving.filter((i) => states.some((_, k) => faded(k, i) === 0) && states.some((_, k) => faded(k, i) > 0.5)), went = new Set(), drop = (x) => { x.removeAttribute('data-pv-reveal'); res.entrancesLeft = (res.entrancesLeft || 0) + 1; };
        for (const i of slides) if (faded(0, i) === 0) for (const x of els[i].querySelectorAll('[data-pv-reveal]')) { const k = keys(x); if (k) went.add(k); drop(x); }
        for (const i of slides) if (faded(0, i) !== 0) for (const x of els[i].querySelectorAll('[data-pv-reveal]')) if (went.has(keys(x))) drop(x);
      }
      g.setAttribute('data-pv-gal', JSON.stringify({ id, auto, ...timed, w: Math.round(g.getBoundingClientRect().width), steps: states.map((s, k) => [...moving.map((i) => [ren(s[i][0]), ren(noUrl(plainVars(s[i][1], els[i]))), ren(s[i][2]), s[i][3]]), ...curSteps.map((cs) => cs[k])]) }));
      // Arrows the site switched off while we stepped (back at the first slide after our presses, Snøhetta's row
      // marks its "previous" disabled and grey, and a disabled button takes no press in the copy) are noted with how
      // they looked when the page opened (data-pv-arrow0; the site's code would switch them off again here, so the copy's
      // build puts that look back), when the gallery is
      // saved where it opened: a visitor there sees both arrows on (held-back custom sites, 2026-12-26). Arrows found
      // later (above) and ones that are themselves stepped parts keep what they have. PRESERVE_OFF=arrowsRestLook
      if (arrowLook && !res.turned) for (const [b, was] of arrow0) { if (moving.some((i) => els[i] === b || els[i].contains(b) || b.contains(els[i]))) continue;
        if (ATTRS.some((a, k) => b.getAttribute(a) !== was[k])) { b.setAttribute('data-pv-arrow0', JSON.stringify(Object.fromEntries(ATTRS.map((a, k) => [a, was[k]])))); res.arrowRest = (res.arrowRest || 0) + 1; } }
      for (const b of nexts) b.setAttribute('data-pv-gal-next', id);
      for (const b of prevs) b.setAttribute('data-pv-gal-prev', id);
      // Whether each arrow shows now, the gallery back where it is saved (putArrowsRest).
      for (const b of [...nexts, ...prevs]) b.__pvArrowShown = getComputedStyle(b).display !== 'none';
      // What is drawn inside a dot or number of its pager is not held for an entrance either (stagedFade above): its
      // look comes with the step. The ring in Yellowbox's phone dots fades each time a slide comes round, was kept as
      // an entrance, and its second dot stood at half strength until the page was scrolled (2026-12-26).
      if (stagedFade) for (const d of new Set([...moving.map((i) => els[i]), ...document.querySelectorAll(`[data-pv-gal-pick^="${id}:"]`)])) {
        const q = d.getBoundingClientRect(); if (!q.width || q.width > 60 || q.height > 60) continue;
        for (const x of [d, ...d.querySelectorAll('[data-pv-reveal]')]) if (x.hasAttribute('data-pv-reveal')) { x.removeAttribute('data-pv-reveal'); res.entrancesLeft = (res.entrancesLeft || 0) + 1; } }
      res.moving = moving.length; res.id = id++;
    }
    if (askedAgain) askedAgain(); keyHolder = null; removeEventListener('focusin', keepKeys, true); removeEventListener('focus', keepKeys, true);
    return out;
  }, [SQS_GALLERY_SEL, NEXT_SEL, PREV_SEL, watchMs, maxSteps, maxMs, allMs, anyKeys, anyKeys && !ruleOff('arrowRows'), otherPlatform() && !ruleOff('picksPerRound'), otherPlatform() && !ruleOff('stagedFade'), otherPlatform() && !ruleOff('dragHiddenArrows'), !ruleOff('galleryAutoBack'), otherPlatform() && !ruleOff('galleryStagedWatch'), otherPlatform() && !ruleOff('galleryFoundControls'), otherPlatform() && !ruleOff('galleryStepVars'), otherPlatform() && !ruleOff('galleryCurrentParts'), !ruleOff('arrowBothSides'), otherPlatform() && !ruleOff('galleryFirstSlide'), otherPlatform() && !ruleOff('pickerSkipPause'), otherPlatform() && !ruleOff('pickerOrder'), otherPlatform() && !ruleOff('homeOnlyDiffers'), otherPlatform() && !ruleOff('selfSteppingRows'), otherPlatform() && !ruleOff('slimGalleries'), otherPlatform() && !ruleOff('nativeRowStays') ? (ruleOff('nativeRowStacked') ? 1 : 2) : 0, otherPlatform() && !ruleOff('arrowsRestLook'), otherPlatform() && !ruleOff('timerOrder'), otherPlatform() && !ruleOff('wordsBeside'), otherPlatform() && !ruleOff('dragBackAgain'), otherPlatform() && !ruleOff('dragOwnRow'), otherPlatform() && !ruleOff('arrowsTapped'), otherPlatform() && !ruleOff('timerRing'), otherPlatform() && !ruleOff('homeRedrawn'), otherPlatform() && !ruleOff('autoFoundArrows'), otherPlatform() && !ruleOff('firstRest'), otherPlatform() && !ruleOff('pickByMark'), otherPlatform() && !ruleOff('boxArrows'), otherPlatform() && !ruleOff('markTurns'), otherPlatform() && !ruleOff('turnEntrances'), otherPlatform() && !ruleOff('picksMarked'), otherPlatform() && !ruleOff('noMoreAsked')]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Content that fades or slides in the first time it comes into view, played by the template's own script (gap 4, Dec 4:
// Caylon Hackwith's project pictures fade in over 1 s once their top is about a tenth of the window up the screen; La
// Playa's gallery tiles play the template's fade-up as they enter, a little apart). The capture saw them all shown and
// the copy drops the script, so they sat in place from the start. Before anything else scrolls the page: note each
// hidden element below the first screen, scroll down in small steps and catch each one's own animation as it starts
// (the browser hands over its keyframes and timing, so nothing is guessed), with where on the screen its top was and how
// long after the first of the same step it started (a template that sets tiles going one after another). The step size
// bounds where the start point lies; all the ones alike narrow it down together. Kept only when it stays shown back at
// the top (a one-time reveal; ones that come and go are scrollShown's). Pieces other stand-ins play (entrance classes,
// block animations, galleries, scrolling text) are left to them. build.mjs REVEAL_SCRIPT plays the same animation at the
// same point.
// A piece that starts in the lower part of the first screen and is still hidden there waits for the first scroll like
// the ones below it (Little Howdy's opening text, 858 px down a 900 px window, faded in on the live page and sat still
// in the copy; Shopify round 1). Every platform but Squarespace for now, where only pieces below the first screen count.
// Text a site's code sizes in pixels so its line fills its box (Horizon's <jumbo-text>, the big wordmark at the foot of
// a hero or a footer: Shopify round 2 and measuring K9). The size it wrote is for the width it saw; at any other
// width the copy's wordmark ran off the side or stopped short. Marked here by what it is, with nothing known of the
// theme: a font size written on the element itself, not a round number, and text on show that fills the element's
// box or its parent's to within a few hundredths. The mark says which box and how much of it:
// data-pv-fittext="s:0.998" (its own) or "p:0.97" (its parent's). The build's FITTEXT_SCRIPT keeps it so.
// Squarespace's own scaled text has its own script (build.mjs fitScript) and is left to it.
export async function markFitText(page) {
  return page.evaluate(() => {
    let n = 0;
    for (const e of document.querySelectorAll('body [style*="font-size"]')) {
      const fs = e.style.fontSize, v = parseFloat(fs);
      if (!/px$/.test(fs) || !(v >= 20) || Math.abs(v - Math.round(v)) < 0.01 || e.closest('[class*="scaled-text"],[data-pv-fittext],svg')) continue;
      if (!(e.textContent || '').trim() || e.querySelector('img,video,iframe,input,button')) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = document.createRange(); r.selectNodeContents(e); const tw = r.getBoundingClientRect().width; if (tw < 100) continue;
      const inner = (x) => { const c = getComputedStyle(x); return x.clientWidth - (parseFloat(c.paddingLeft) || 0) - (parseFloat(c.paddingRight) || 0); };
      const own = /inline/.test(cs.display) ? 0 : inner(e), par = e.parentElement ? inner(e.parentElement) : 0;
      const ok = (b) => b > 0 && tw / b > 0.9 && tw / b < 1.03;
      const which = ok(own) ? 's' : ok(par) ? 'p' : ''; if (!which) continue;
      e.setAttribute('data-pv-fittext', which + ':' + (tw / (which === 's' ? own : par)).toFixed(4)); n++;
    }
    return n;
  }).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Sizes a site's code measures and writes on the page as style variables: the window's height (or a share of it), the
// header's height, the announcement bar's. A theme's hero is then "the window less the bar and the header". The copy
// kept the numbers as written for the capture window, with the bar that the copy drops still counted (Lachenaie's
// hero stopped 48 px short of the window's foot on phone and desktop, Shopify round 2), and for any other window the
// hero kept the capture window's height. Marked here by what they are, with nothing known of the theme: a variable
// written on the page's root or body in pixels, named for a height, whose number is the window's height times a
// round share, or the height of a part of the page named like it (or two of them added up). The list goes on the
// root as data-pv-mvars and each part gets data-pv-mv; the build's MEASURED_VARS_SCRIPT works them out again in the
// copy, where a dropped part counts for nothing. Every platform but Squarespace, whose own sums have their own scripts.
const MEASURE_VARS = () => {
    const out = [], sums = [], near = (a, b) => Math.abs(a - b) < 0.6;
    const vh = innerHeight, shares = [1, 0.01, 0.75, 2 / 3, 0.66, 0.5, 1 / 3, 0.33, 0.25, 0.2];
    const words = (n) => n.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !/^(height|h|size|full|static|initial|desktop|mobile|sticky|theme|js|the|top|bottom)$/.test(w));
    const pool = [...document.querySelectorAll('header,footer,nav,[class*="header" i],[id*="header" i],[class*="announc" i],[id*="announc" i],[class*="ann-" i],[class*="bar" i],[class*="nav" i],[class*="footer" i],[id*="footer" i]')].slice(0, 600)
      .map((e) => ({ e, h: e.getBoundingClientRect().height, name: (e.tagName + ' ' + (typeof e.className === 'string' ? e.className : '') + ' ' + e.id).toLowerCase() })).filter((c) => c.h >= 8);
    let ids = document.querySelectorAll('[data-pv-mv]').length; const idOf = (e) => { if (!e.hasAttribute('data-pv-mv')) e.setAttribute('data-pv-mv', String(++ids)); return +e.getAttribute('data-pv-mv'); };
    for (const [where, el] of [['r', document.documentElement], ['b', document.body]]) {
      if (!el) continue;
      for (let i = 0; i < el.style.length; i++) {
        const n = el.style[i]; if (!n.startsWith('--') || n.startsWith('--pv-')) continue;
        const raw = el.style.getPropertyValue(n).trim(), m = /^(\d+(?:\.\d+)?)px$/.exec(raw); if (!m) continue;
        const v = +m[1]; if (!(v >= 4)) continue;
        const partish = /header|announc|\bann\b|nav|bar|footer|dock/.test(n.toLowerCase().replace(/[_-]+/g, ' '));
        if (!partish && /height|vh|screen|window|viewport|full|half|third|quarter|fifth|inner/i.test(n)) {
          const f = shares.find((x) => Math.abs(vh * x - v) < (x === 0.01 ? 0.011 : 0.6));
          if (f) { out.push({ n, o: where, t: 'w', f: +(v / vh).toFixed(5) }); continue; }
        }
        if (!partish || !/height|size|_h\b|-h\b/i.test(n)) continue;
        const ws = words(n), fits = pool.filter((c) => ws.some((w) => c.name.includes(w)));
        const one = fits.find((c) => near(c.h, v));
        if (one) { out.push({ n, o: where, t: 'e', ids: [idOf(one.e)] }); continue; }
        sums.push({ n, where, v, fits });
      }
    }
    // Two parts added up (a header group = the bar and the header): one named like the variable, the other a part
    // some other variable already measures, neither inside the other.
    const bound = pool.filter((c) => c.e.hasAttribute('data-pv-mv'));
    for (const { n, where, v, fits } of sums) {
      let pair = null;
      for (const a of fits.slice(0, 60)) { const b = bound.find((c) => c.e !== a.e && near(a.h + c.h, v) && !a.e.contains(c.e) && !c.e.contains(a.e)); if (b) { pair = [a, b]; break; } }
      if (pair) out.push({ n, o: where, t: 'e', ids: pair.map((c) => idOf(c.e)) });
    }
    // Every pixel variable as it reads now, for comparing the page with and without its marketing overlays.
    const now = {};
    for (const [where, el] of [['r', document.documentElement], ['b', document.body]]) if (el) for (let i = 0; i < el.style.length; i++) { const n = el.style[i]; if (n.startsWith('--') && !n.startsWith('--pv-') && /^-?\d+(\.\d+)?px$/.test(el.style.getPropertyValue(n).trim())) now[where + n] = el.style.getPropertyValue(n).trim(); }
    return { out, now };
};
// Heights a site's code writes straight on a part, in pixels, from the window's height: a hero "as tall as the window
// less the announcement bar". The copy kept the number for the capture window with the dropped bar still counted
// (Little Howdy's hero stopped 42 px short of the window's foot, and kept that height in any other window; 2026-12-11).
// Lists the candidates (a pixel height or min-height in a part's own style, between 0.4 and 1.05 windows tall, at
// least half the window wide) with their numbers now; markMeasuredVars reads them at two window heights.
const MEASURE_HEIGHTS = () => {
  const out = {}; let n = document.querySelectorAll('[data-pv-mhc]').length;
  for (const e of document.querySelectorAll('body [style*="height"]')) {
    if (Object.keys(out).length >= 40) break;
    for (const p of ['height', 'min-height']) {
      const m = /^(\d+(?:\.\d+)?)px$/.exec(e.style.getPropertyValue(p).trim()); if (!m) continue;
      const v = +m[1]; if (v < innerHeight * 0.4 && !e.hasAttribute('data-pv-mhc')) continue;
      if (!e.hasAttribute('data-pv-mhc')) { if (v > innerHeight * 1.05 || e.getBoundingClientRect().width < innerWidth * 0.5) continue; e.setAttribute('data-pv-mhc', String(++n)); }
      out[e.getAttribute('data-pv-mhc') + '|' + p] = v;
    }
  }
  return out;
};
// The same for the window's width: a theme's code writes it on the root as a style variable (--grid-perfect-width:
// 1440px, from which every wrapper and picture is sized) and writes it again whenever the window changes. The copy
// kept the capture window's number, so at any other width its page stayed 1440 wide: pictures half again as large as
// the live page's at 1024, the footer running off the window's edge (Dash, Shopify held-back stores, 2026-12-22).
// Found with nothing known of the theme: a variable written on the root or body in pixels whose number is the
// window's width (or a hundredth of it) now and again with the window 60 px wider. Listed on the root as
// data-pv-wvars; putWidthVars, just before the page is saved, writes each as the same share in the browser's own
// unit for the window's width, which every later sum made from it then follows. Every platform but Squarespace.
const WIDTH_VARS = () => {
  const out = {};
  for (const [o, t] of [['r', document.documentElement], ['b', document.body]]) { if (!t) continue; for (const n of t.style) { if (!n.startsWith('--')) continue; const m = t.style.getPropertyValue(n).trim().match(/^(-?[\d.]+)px$/); if (m) out[o + n] = +m[1]; } }
  return { out, W: innerWidth, C: document.documentElement.clientWidth };
};
export async function markWidthVars(page) {
  try {
    const vp = page.viewportSize(); if (!vp) return 0;
    const fits = (v, r, f) => [r.W, r.C].some((w) => Math.abs(v - w * f) < (f === 1 ? 0.6 : 0.012));
    const a = await page.evaluate(WIDTH_VARS);
    const cand = Object.entries(a.out).map(([k, v]) => [k, [1, 0.01].find((f) => fits(v, a, f))]).filter((x) => x[1]);
    if (!cand.length) return 0;
    await page.setViewportSize({ width: vp.width + 60, height: vp.height }).catch(() => {}); await sleep(600);
    const b = await page.evaluate(WIDTH_VARS);
    await page.setViewportSize(vp).catch(() => {}); await sleep(600);
    const ok = cand.filter(([k, f]) => b.out[k] !== undefined && fits(b.out[k], b, f)).map(([k, f]) => [k[0], k.slice(1), f]);
    if (ok.length) await page.evaluate((ok) => document.documentElement.setAttribute('data-pv-wvars', JSON.stringify(ok)), ok);
    return ok.length;
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
}
export function putWidthVars() {
  let L; try { L = JSON.parse(document.documentElement.getAttribute('data-pv-wvars')); } catch {}
  let n = 0;
  for (const [o, name, f] of L || []) { const t = o === 'b' ? document.body : document.documentElement; if (!t) continue; t.style.setProperty(name, f === 1 ? '100vw' : '1vw'); n++; }
  return n;
}

export async function markMeasuredVars(page) {
  try {
    const a = await page.evaluate(MEASURE_VARS);
    // What the site's own code makes of them once the announcement bar and other marketing overlays are gone, as they
    // are in the copy: hidden for a moment here, the way the check hides them on the live page. A variable that changes
    // takes the new reading: measured again where it now matches a part or the window, else the number as written
    // (Horizon's --header-group-height adds up the bars above the header, 103 px with two of them and 0 without; the
    // numbers alone also fit "one bar plus the header", which left 60 px in the copy).
    // The window really changes width for a moment (one pixel wider and back), as it does for any visitor who turns a
    // phone or drags a window: Horizon answers a made-up resize event, and the bar going, with 0 for its header group,
    // and a real resize with the header's own height. With a see-through header the hero is pulled up by that number,
    // so 0 left a white band with the white logo and menu on it (IE Galleryz, measuring K18, 2026-12-10).
    const vp = page.viewportSize();
    const nudge = async () => { if (vp) { await page.setViewportSize({ width: vp.width + 1, height: vp.height }).catch(() => {}); await sleep(200); await page.setViewportSize(vp).catch(() => {}); } else await page.evaluate(() => dispatchEvent(new Event('resize'))); };
    const unhide = await addStyle(page, OVERLAY_HIDE_CSS);
    await nudge(); await sleep(500);
    const b = await page.evaluate(MEASURE_VARS);
    // Written heights, with the overlays still hidden: read now and with the window 100 px taller. One that grows with
    // the window by a round share of those 100 px is "that share of the window, less what is left over" (the header,
    // say; a hidden bar leaves nothing). MEASURED_VARS_SCRIPT writes it again in the copy for the visitor's window.
    const marks = [];
    const h1 = vp ? await page.evaluate(MEASURE_HEIGHTS).catch(() => ({})) : {};
    if (Object.keys(h1).length) {
      await page.setViewportSize({ width: vp.width, height: vp.height + 100 }).catch(() => {}); await sleep(500);
      const h2 = await page.evaluate(MEASURE_HEIGHTS).catch(() => ({}));
      for (const [k, v] of Object.entries(h1)) {
        const d = (h2[k] ?? v) - v, f = [1, 0.75, 0.5].find((x) => Math.abs(d - 100 * x) < 1.5); if (!f) continue;
        const off = Math.round((vp.height * f - v) * 100) / 100; if (off < -1.5 || off > vp.height * 0.5) continue;
        marks.push([k.split('|')[0], k.split('|')[1], f, Math.max(0, off)]);
      }
    }
    await unhide();
    await nudge(); await sleep(400);
    const changed = Object.keys(b.now).filter((k) => a.now[k] !== undefined && a.now[k] !== b.now[k]);
    let out = a.out.filter((x) => !changed.includes(x.o + x.n));
    for (const k of changed) { const o = k[0], n = k.slice(1); out.push(b.out.find((x) => x.o === o && x.n === n) || { n, o, t: 's', v: b.now[k] }); }
    // Parts marked for a reading that was dropped keep a mark nothing reads; harmless.
    await page.evaluate((out) => { if (out.length) document.documentElement.setAttribute('data-pv-mvars', JSON.stringify(out)); }, out);
    await page.evaluate((marks) => {
      for (const [id, p, f, off] of marks) { const e = document.querySelector(`[data-pv-mhc="${id}"]`); if (e) e.setAttribute('data-pv-mh', [e.getAttribute('data-pv-mh'), `${p}:${f}:${off}`].filter(Boolean).join(';')); }
      for (const e of document.querySelectorAll('[data-pv-mhc]')) e.removeAttribute('data-pv-mhc');
    }, marks).catch(() => {});
    return out.length + marks.length;
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
}

// Parts a site keeps unpainted until they come into view (content-visibility: hidden, switched off by the site's own
// code as the visitor scrolls near). The copy is saved at the top of the page and that code is gone, so they stayed
// unpainted for good: on Horizon every product card past the first in a row had no picture (Cranks & Coffee, Shopify
// round 2: the theme sets aria-hidden on a card's slides as its row comes into view, and a rule hides the rest).
// Scrolls the page through once and marks each such part that painted when it was in view with how it painted then
// (data-pv-cv "visible" or "auto"); its unpainted neighbours of the same kind (the other slides of that slideshow,
// which the site paints on a drag or a hover) are left to the browser ("auto"). A part that stays unpainted in view
// (a closed accordion kept findable, say) is not touched. build.mjs CV_CSS applies the marks. -> how many it marked.
export async function markShownInView(page) {
  try {
    const n = await page.evaluate(() => {
      let k = 0;
      for (const e of document.body.querySelectorAll('*')) {
        if (k >= 3000) break;
        if (getComputedStyle(e).contentVisibility !== 'hidden') continue;
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        e.setAttribute('data-pv-cv0', '');
        k++;
      }
      return k;
    });
    if (!n) return 0;
    const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    for (let y = 0, i = 0; y < h && i < 80; y += Math.round(vh * 0.7), i++) {
      await page.evaluate((y) => scrollTo(0, y), y); await sleep(300);
      await page.evaluate(() => {
        for (const e of document.querySelectorAll('[data-pv-cv0]')) {
          const r = e.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight || r.height < 2) continue;
          const v = getComputedStyle(e).contentVisibility;
          if (v !== 'hidden') { e.removeAttribute('data-pv-cv0'); e.setAttribute('data-pv-cv', v === 'visible' ? 'visible' : 'auto'); }
        }
      });
    }
    const out = await page.evaluate(() => {
      const shown = [...document.querySelectorAll('[data-pv-cv]')];
      for (const e of shown) for (const s of e.parentElement?.children || []) if (s.tagName === e.tagName && s.hasAttribute('data-pv-cv0')) { s.removeAttribute('data-pv-cv0'); s.setAttribute('data-pv-cv', 'auto'); }
      document.querySelectorAll('[data-pv-cv0]').forEach((e) => e.removeAttribute('data-pv-cv0'));
      scrollTo(0, 0);
      return document.querySelectorAll('[data-pv-cv]').length;
    });
    await sleep(600);
    return out;
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
}

// A mark the site's own code puts on a part while it is in the window and takes off again when it scrolls out (an
// attribute or a class name), with rules that hang on it. Saved from the top of the page, every part further down is
// caught without its mark, for good: the code that would put it back is not in the copy. Horizon, Shopify's own theme
// family, lets a row of products be swiped only while its carousel carries "in-viewport"; Light It Up's product row
// swiped on the live phone page and sat locked in the copy (Shopify round 3, 2026-12-11). A visitor only ever sees
// such a part in the window, so the copy keeps it as it is there: the page is scrolled through once, each part's
// marks that are on every time it is in the window and off when it is far outside are noted (data-pv-iv), and the
// build writes them in. Parts whose arrival we replay (data-pv-reveal) are left alone. Not Squarespace for now.
export async function markInViewStates(page) {
  try {
    // A film's own play marks (autoplay, muted, loop...) are the film code's to keep, not this: Framer drops autoplay
    // from Amby's phone hero film while it is in the window and puts it back far below, so it was noted to be taken
    // off and the hero stood still in every copy (custom-built sites round 9, 2026-12-25). PRESERVE_OFF=inViewFilmsKept
    await page.evaluate((filmsKept) => {
      const FILM = /^(autoplay|muted|loop|playsinline|controls|preload|poster)$/;
      const T = window.__pvIv = new Map();
      const note = (e, key) => { if (T.size >= 600 && !T.has(e)) return; let o = T.get(e); if (!o) T.set(e, o = {}); o[key] ||= { inOn: 0, inOff: 0, farOn: 0, farOff: 0, v: '' }; };
      window.__pvIvMo = new MutationObserver((ms) => {
        for (const m of ms) {
          const e = m.target, a = m.attributeName; if (!a || a === 'style' || /^data-pv-/.test(a) || /^(src|srcset|sizes|loading|href)$/.test(a)) continue;
          if (filmsKept && /^(VIDEO|AUDIO)$/.test(e.tagName) && FILM.test(a)) continue;
          if (a === 'class') { const o = new Set((m.oldValue || '').split(/\s+/).filter(Boolean)), n = new Set(e.classList); for (const x of n) if (!o.has(x)) note(e, 'c:' + x); for (const x of o) if (!n.has(x)) note(e, 'c:' + x); }
          else if ((m.oldValue === null) !== !e.hasAttribute(a)) note(e, 'a:' + a);
        }
      });
      window.__pvIvMo.observe(document.body, { subtree: true, attributes: true, attributeOldValue: true });
    }, !ruleOff('inViewFilmsKept'));
    const sample = () => page.evaluate(() => {
      const vh = innerHeight;
      for (const [e, o] of window.__pvIv) {
        if (!e.isConnected) continue;
        const r = e.getBoundingClientRect(); if (r.height < 2 || r.width < 2) continue;
        const pos = r.bottom > 0 && r.top < vh ? 'in' : r.bottom < -vh || r.top > 2 * vh ? 'far' : '';
        if (!pos) continue;
        for (const k in o) {
          const on = k[0] === 'c' ? e.classList.contains(k.slice(2)) : e.hasAttribute(k.slice(2));
          o[k][pos + (on ? 'On' : 'Off')]++;
          if (on && pos === 'in' && k[0] === 'a') o[k].v = e.getAttribute(k.slice(2)) || '';
        }
      }
    });
    const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    for (let y = 0, i = 0; y < h && i < 60; y += Math.round(vh * 0.7), i++) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(350); await sample(); }
    await page.evaluate(() => scrollTo(0, 0)); await sleep(500); await sample();
    // The other way round too: a mark the part wears only while it is out of the window ("paused" on a strip of
    // gliding words, taken off as it comes into view). Saved from the top of the page the strip kept "paused" for
    // good and stood still in the copy (the scrolling text of Hikeep's and SoccerMaxx's phone pages; Shopify working
    // set, 2026-12-23). Such a mark is noted to be taken off (x: class names, ax: attributes). PRESERVE_OFF=inViewOffMarks
    return await page.evaluate(([offToo, holdsToo]) => {
      window.__pvIvMo.disconnect();
      let n = 0;
      for (const [e, o] of window.__pvIv) {
        // A part that only HOLDS entrances we replay still loses a mark it wears out of the window alone: the entrances
        // are its pictures' and play inside it either way, and no visitor ever sees it with that mark. Glacier's strip
        // of gliding maker logos kept "paused" because five of its pictures fade in as they load, and stood still in
        // the copy (Shopify working set, 2026-12-25). Marks put ON in the window stay as they were: left alone there.
        // Other platforms already. PRESERVE_OFF=inViewOffHolds
        const holds = !!e.isConnected && !e.closest('[data-pv-reveal]') && !!e.querySelector('[data-pv-reveal]');
        if (!e.isConnected || e.closest('[data-pv-reveal]') || (holds && !(offToo && holdsToo))) continue;
        const a = {}, c = [], x = [], ax = [];
        for (const k in o) { const t = o[k];
          if (holds && !(t.inOff >= 1 && !t.inOn && t.farOn >= 1 && !t.farOff)) continue;
          if (offToo && t.inOff >= 1 && !t.inOn && t.farOn >= 1 && !t.farOff) { if (k[0] === 'c') x.push(k.slice(2)); else ax.push(k.slice(2)); continue; }
          if (t.inOn < 1 || t.inOff || t.farOn || t.farOff < 1) continue; if (k[0] === 'c') c.push(k.slice(2)); else a[k.slice(2)] = t.v; }
        if (!c.length && !Object.keys(a).length && !x.length && !ax.length) continue;
        e.setAttribute('data-pv-iv', JSON.stringify(x.length || ax.length ? { a, c, x, ax } : { a, c })); n++;
      }
      // Its like off to the side of the window (the cards further along a row, each with a carousel of its own, which
      // come into the window only when the row is swiped) are kept the same way.
      for (const e of [...document.querySelectorAll('[data-pv-iv]')]) for (const s of document.getElementsByTagName(e.tagName)) {
        if (s.hasAttribute('data-pv-iv') || s.className !== e.className || s.closest('[data-pv-reveal]')) continue;
        const r = s.getBoundingClientRect(); if (r.width < 2 || (r.left < innerWidth && r.right > 0)) continue;
        s.setAttribute('data-pv-iv', e.getAttribute('data-pv-iv')); n++;
      }
      delete window.__pvIv; delete window.__pvIvMo;
      return n;
    }, [!ruleOff('inViewOffMarks'), !ruleOff('inViewOffHolds')]);
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
}

export async function scrollReveals(page) {
  const y0 = await page.evaluate(() => scrollY);
  // (The pointer on nothing, as in the other steps that scroll: at the window's corner it lay on the first card of each of
  // My Cure Store's rows as that card reached the top, and what the card does when pointed at was kept as an entrance;
  // Shopify working set, 2026-12-29. PRESERVE_OFF=revealPointerOff)
  if (otherPlatform() && !ruleOff('revealPointerOff')) { await parkPointer(page).catch(() => {}); await sleep(150); }
  const c = await page.evaluate(([first, siteHeader, hidToo, goneToo, marqNamed, shutToo, marqWide, heldToo, outerFirst, thinToo, stripDrawn, scaleNone]) => {
    // A line drawn by its stroke is as thin as it likes: its box leaves the stroke's own width out. SoccerMaxx's hand-drawn
    // underline was 6 px tall on a phone and passed over, simply there in the copy; on a desktop it was wide enough to
    // be kept (Shopify, 2026-12-28). Not Squarespace until a site check. PRESERVE_OFF=thinDrawn
    const thin = (e, r) => { if (!thinToo || !(e instanceof SVGGeometryElement) || Math.max(r.width, r.height) < 24) return false; const c = getComputedStyle(e); return c.stroke !== 'none' && c.strokeDasharray !== 'none' && parseFloat(c.strokeDashoffset) !== 0; };
    // (A <header> inside the page's content is a heading block, not the site's header: Kidznbaby's theme writes each
    // section's heading as one, and their fade-ins as the page scrolls were all passed over, 2026-12-22. Not on
    // Squarespace until a site check.)
    const vh = innerHeight, own = (siteHeader ? 'header:not(main header):not(article header):not(section header)' : 'header') + ', [data-pv-gal], .preFade, .preSlide, .preScale, .preClip, .preFlex, .sqs-block-marquee, [class*="marquee"], .gallery-slideshow, .user-items-list-carousel';
    // A class name that only has the word in it does not make a part a marquee: a theme's product cards are
    // "product-block--marquee-on-hover" (their name scrolls under the pointer), and every card of Aruwant's product
    // rows was passed over as "ours", so the cards were simply there in the copy where the live ones fade up as the
    // page reaches them (Shopify working set, 2026-12-23). The name counts when a class starts or ends with the word
    // or something in the part runs without end. Not Squarespace until a site check. PRESERVE_OFF=marqueeNamed
    const ownOf = (e, sel) => { const m = e.closest(sel); if (!m || !marqNamed) return m;
      if (m.matches(sel.replace(', [class*="marquee"]', ''))) return m;
      // (And of one so named, only when something in it is wider than the box it stands in, as a running band is: Dawn-
      // based themes put "marquee-scrolling__option" on the box of a plain product grid with its band switched off, and
      // Ecostrong's six cards were simply there in the copy, 2026-12-27. PRESERVE_OFF=marqueeWide)
      const wide = () => [m, ...m.querySelectorAll('*')].some((x) => x.clientWidth > innerWidth * 0.4 && x.scrollWidth > x.clientWidth * 1.2);
      if ((m.getAttribute('class') || '').split(/\s+/).some((c) => /^marquee|marquee$/i.test(c)) && (!marqWide || wide())) return m;
      let run = false; try { run = m.getAnimations({ subtree: true }).some((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity); } catch {}
      return run ? m : (m.parentElement ? ownOf(m.parentElement, sel) : null); };
    const hidden = (cs) => parseFloat(cs.opacity) < 0.99 || cs.transform !== 'none' || cs.translate !== 'none' || cs.scale !== 'none' || cs.rotate !== 'none' || cs.clipPath !== 'none';
    let k = 0, last = 0;
    for (const e of document.querySelectorAll('body *')) {
      if (k >= (outerFirst ? 3000 : 300)) break;
      // (A picture the browser has not fetched yet, far down the page, has no size until it is near the window: it is
      // still looked at. Branchspace's cubes slide in beside a heading and were simply there in the copy, 2026-12-22.)
      const unloaded = e.tagName === 'IMG' && !e.complete && e.loading === 'lazy';
      // A part a script has taken out of the page (display none written on it, with a start pose) until the page is
      // scrolled to it has no box at all: where it will stand is read from the box that holds it. A site's
      // interactions put a picture in that way while a block of colour laid over it slides off (Teehee Dental's
      // doctors and news pictures: in the copy the pictures were simply there, five entrances held as lost; Webflow
      // clean test, 2026-12-23). What stands beside it in that box and is shown is looked at too: the block of colour
      // is not hidden in any way before it leaves. Not Squarespace until a site check. PRESERVE_OFF=revealGoneToo
      const gone = goneToo && e.style.display === 'none' && e.parentElement && e.parentElement !== document.body && ((e.style.transform && e.style.transform !== 'none') || (e.style.opacity !== '' && parseFloat(e.style.opacity) < 0.99));
      if (e.hasAttribute('data-preserve-rv')) continue;
      // (Nor too small to look at: a see-through part its own style holds at no width or height, to grow to its size as
      // it shows. Think-e's small subtitle lines above each heading, Webflow interactions: opacity 0 and width 0 until
      // the page reaches them, then faded in as they widened; simply there in the copy, an entrance held as lost on
      // the phone, 2026-12-26. Not Squarespace until a site check. PRESERVE_OFF=revealShutToo)
      const shut = shutToo && !gone && (e.style.width === '0px' || e.style.height === '0px') && parseFloat(e.style.opacity) < 0.05 && (e.textContent || '').trim() !== '';
      // …nor one its own style shrinks to nothing, to grow as it shows: the dots on Cober Collective's lookbook photo stand
      // at scale(0) until the page reaches them (Shopify held-back stores, 2026-12-30). PRESERVE_OFF=revealScaleNone
      const shrunk = scaleNone && !gone && /scale(3d|X|Y)?\(\s*0(\.0+)?\s*[,)]/.test(e.style.transform) && e.offsetWidth >= 8 && e.offsetHeight >= 8;
      const r = (gone ? e.parentElement : e).getBoundingClientRect(); if (r.top + scrollY < vh * first || ((r.width < 8 || r.height < 8) && !shut && !shrunk && !thin(e, r) && (gone || !unloaded))) continue;
      if (gone) {
        if (ownOf(e, own) || getComputedStyle(e.parentElement).display === 'none') continue;
        e.setAttribute('data-preserve-rv', String(k++)); e.setAttribute('data-preserve-rvg', ''); last = Math.max(last, r.top + scrollY);
        let n = 0;
        for (const b of e.parentElement.children) {
          if (n >= 3 || b === e || b.hasAttribute('data-preserve-rv') || /^(SCRIPT|STYLE|TEMPLATE)$/.test(b.tagName)) continue;
          const q = b.getBoundingClientRect(), bc = getComputedStyle(b); if (q.width < 8 || q.height < 8 || bc.display === 'none' || bc.visibility === 'hidden') continue;
          b.setAttribute('data-preserve-rv', String(k++)); n++;
        }
        continue;
      }
      const cs = getComputedStyle(e);
      // Also a line or shape drawn in by its own pseudo-element (an underline that grows under a heading) or an SVG
      // path drawn by its stroke (a circle and arrow that draw themselves; BetterPet Pro, 2026-12-12).
      const pse = ['::before', '::after'].some((ps) => { const q = getComputedStyle(e, ps); return q.content && q.content !== 'none' && (hidden(q) || parseFloat(q.width) === 0); });
      const drawn = e instanceof SVGGeometryElement && cs.strokeDasharray !== 'none' && parseFloat(cs.strokeDashoffset) !== 0;
      // A part kept out of sight both ways (see-through AND visibility hidden) until a script brings it in as the page
      // reaches it is looked at too, below the first screen and of some size: SoccerMaxx's product cards (a theme's
      // <motion-list>, each card hidden until its row is in view, then faded up one after another) were simply there
      // in the copy, thirteen entrances the check held as lost (Shopify working set, 2026-12-22). Whether it ever
      // changes is for the watch below to say. Not Squarespace until a site check there. PRESERVE_OFF=revealHiddenToo
      // And one inside a part that is watched already and hidden the same way, when a start pose of its own is written on
      // it: Murs du Temps' photo beside its questions eases out of a slight zoom and the heading, text and button over
      // it rise one after another, once the box round them has come in. Only the box was watched, since what it holds
      // is hidden with it, and the rest was simply there (Shopify working set, 2026-12-27). PRESERVE_OFF=revealHeldInside
      const heldIn = () => { if (!heldToo || r.width < 40 || r.height < 16 || r.top + scrollY < vh || cs.position === 'fixed') return false;
        const h = e.parentElement && e.parentElement.closest('[data-preserve-rv]'); if (!h || getComputedStyle(h).visibility !== 'hidden') return false;
        return (e.style.opacity !== '' && parseFloat(e.style.opacity) <= 0.02) || (!!e.style.transform && e.style.transform !== 'none' && cs.transform !== 'none'); };
      const vis0 = cs.visibility === 'hidden' && !heldIn() && !(hidToo && parseFloat(cs.opacity) <= 0.02 && r.width >= 40 && r.height >= 16 && r.top + scrollY >= vh && cs.position !== 'fixed' && (!e.parentElement || getComputedStyle(e.parentElement).visibility !== 'hidden'));
      // And one inside a carousel of ours that stands in the window's width and does not play by itself: such a
      // carousel's slides off to the side come in by sliding, these by the page's scroll. (The same store's rows.)
      const g = e.closest('[data-pv-gal]'); let inRow = false;
      if (g && hidToo && r.left >= -2 && r.right <= innerWidth + 2) { try { inRow = !(JSON.parse(g.getAttribute('data-pv-gal')).auto > 0) && !ownOf(e, own.replace(', [data-pv-gal]', '')); } catch {} }
      // A line drawn round the words of a moving strip as they slide in (Hikeep's hand-drawn ovals, Shopify, 2026-12-29)
      // is no part of the strip's own motion, which only shifts the strip: it is looked at like any other drawn line.
      // Not Squarespace until a site check. PRESERVE_OFF=stripDrawn
      const inStrip = stripDrawn && drawn && !!e.closest('[class*="marquee"]') && !ownOf(e, own.replace(', .sqs-block-marquee, [class*="marquee"]', ''));
      if (!(hidden(cs) || pse || drawn) || vis0 || (ownOf(e, own) && !inRow && !inStrip)) continue;
      const fe = e.closest('.fe-block'); if (fe && fe.querySelector('script[data-block-animations]')) continue;
      e.setAttribute('data-preserve-rv', String(k++)); last = Math.max(last, r.top + scrollY);
    }
    // Three hundred are watched. On a page with more, those that stand in no other come first: the 252 letters of Aruwant's
    // product names, each in a shifted <span> of its own, took up all the places, and the cards of a section further
    // down were simply there in the copy (Shopify round 5, 2026-12-28). PRESERVE_OFF=revealOuterFirst
    if (k > 300) {
      const depth = (e) => { let d = 0; for (let p = e.parentElement; p && (p = p.closest('[data-preserve-rv]')); p = p.parentElement) d++; return d; };
      const l = [...document.querySelectorAll('[data-preserve-rv]')].map((e) => [e, depth(e)]).sort((a, b) => a[1] - b[1]);
      for (const [e] of l.slice(300)) { e.removeAttribute('data-preserve-rv'); e.removeAttribute('data-preserve-rvg'); }
      k = 300;
    }
    return { k, last, vh, H: document.documentElement.scrollHeight - vh, t0: document.timeline.currentTime, own, first };
  }, [otherPlatform() ? 0.6 : 1, otherPlatform() && !ruleOff('headerInContent'), otherPlatform() && !ruleOff('revealHiddenToo'), otherPlatform() && !ruleOff('revealGoneToo'), otherPlatform() && !ruleOff('marqueeNamed'), otherPlatform() && !ruleOff('revealShutToo'), otherPlatform() && !ruleOff('marqueeWide'), otherPlatform() && !ruleOff('revealHeldInside'), otherPlatform() && !ruleOff('revealOuterFirst'), otherPlatform() && !ruleOff('thinDrawn'), otherPlatform() && !ruleOff('stripDrawn'), otherPlatform() && !ruleOff('revealScaleNone')]);
  // Small steps: where on the screen an entrance starts is only known to within a step, and a wheel click is 100 px. At
  // an eighth of the window the copy started many of them a click late (Fondation Rilke, Kaka Home; frame comparison
  // 2026-12-12).
  const step = Math.max(16, Math.round(c.vh / 36));
  const seen = await page.evaluate(async ({ photo, lost, step, last, H, t0, own, first, lateToo, lateInside, other, lag, laid, grow, trTrack, seenTrack, slowWide, unseenNot, loopsLeft, poseLate, delayTop, tinyW, inLate, tallToo }) => {
    const P = ['opacity', 'transform', 'translate', 'scale', 'rotate', 'clipPath', 'filter', 'strokeDashoffset', 'width'];
    // Animations by target, read once a frame (a pseudo-element's are listed under its element, with its name).
    let byT = new Map(); const index = () => { byT = new Map(); for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (t) { const l = byT.get(t) || []; l.push(a); byT.set(t, l); } } };
    const els = [...document.querySelectorAll('[data-preserve-rv]')], frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // The top as laid out, before any shift the start pose adds (La Playa's tiles start 25 px low).
    // (An SVG part has no layout box of its own: where it is drawn.)
    // What holds it may itself be placed by a shift (a photo wall whose script puts every tile at the top of the wall
    // and moves it to its place with a transform: without the shift every tile below the first row read as sitting
    // at the wall's top, its start point came out a whole window late, and the copy brought those tiles in only once
    // the wall's top had left the window; The Babe, 2026-12-15). A holder that turns out to be coming in itself was
    // shifted by its start pose: its share is noted and taken out again at the end.
    const shift = (e, own) => { let y = 0; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); let d = 0; if (c.transform !== 'none') d += new DOMMatrix(c.transform).f; if (c.translate !== 'none') d += parseFloat(c.translate.split(' ')[1]) || 0; if (!d) continue; y += d; if (own && n.hasAttribute('data-preserve-rv')) own.push([n, d]); } return y; };
    const lt = (e) => { if (!('offsetTop' in e)) return e.getBoundingClientRect().top; let y = 0, n = e; while (n) { y += n.offsetTop; n = n.offsetParent; } return y + shift(e, e.__pvSh = []) - scrollY; };
    let vh = innerHeight, tS = 0, fresh = 0;
    // A part that comes in once its photo has loaded waits for the network, not by the site's design: Dorina's product
    // cards were recorded on a slow line, 3.3 seconds after the scroll, and the copy left their row empty that long while
    // the live page showed them at once. The wait is counted from the photo's arrival there. Shopify working set,
    // 2026-12-29. Other platforms. PRESERVE_OFF=revealAfterPhoto
    const came = (ev) => { const i = ev.target; if (i && i.localName === 'img') i.__pvCame = document.timeline.currentTime; };
    if (photo) document.addEventListener('load', came, true);
    // Nor does it wait for a machine that draws slowly: with four copies being made at once SoccerMaxx's product details
    // were recorded 2.1 seconds after the scroll, where a calm run says 34 ms, and the copy stood empty that long. A
    // frame that took over 60 ms counts as one ordinary frame. Shopify working set, 2026-12-29. Other platforms.
    // PRESERVE_OFF=revealLostFrames
    const slow = []; let lastF = null, counting = lost;
    const beat = () => { if (!counting) return; const n = document.timeline.currentTime; if (lastF != null && n - lastF > 60) slow.push([n, n - lastF - 17]); lastF = n; requestAnimationFrame(beat); };
    if (lost) requestAnimationFrame(beat);
    const gone = (t, at) => slow.reduce((q, [n, d]) => q + (n > t && n <= at + 1 ? Math.min(d, n - t) : 0), 0);
    const from = (e, t, at) => { const v = came0(e, t, at); return v + (lost ? Math.min(at - v, gone(v, at)) : 0); };
    const came0 = (e, t, at) => { if (!photo) return t; let v = t; for (const i of e.localName === 'img' ? [e] : e.querySelectorAll('img')) if (i.__pvCame > v && i.__pvCame <= at) v = i.__pvCame; return v; };
    const take = (e) => {
      if (e.__pvRv || e.__pvLoopOut) return;
      const as = (byT.get(e) || []).filter((a) => (a.startTime == null || a.startTime > t0) && isFinite(a.effect.getTiming().iterations) && a.playState !== 'finished');
      // Only transitions: a script may be setting the look a little at a time, each step easing in over the part's
      // own transition, so the first transition seen ends barely on its way (protected.eu's phone cards, a Webflow
      // interaction under "transition: all 200ms": recorded as a fade from 0 to 0.065, and the copy kept them all but
      // unseen; Webflow thread, 2026-12-24). The look is read frame by frame until it holds still instead, which
      // gives a plain transition's course just as well. (Short ones only, a second at most: a long one is kept as the
      // browser lists it, since the reading stops after four seconds.) PRESERVE_OFF=revealTransitionsTracked
      // (Unless the reading shows nothing at all while they run: a transition of a size the part's look doesn't show as
      // its own, such as the width of an underline drawn by a part inside it. Half way through with nothing seen, the
      // browser's own list is taken, as before; betterpetpro.com's "Get Started" underline came in on the live page and
      // was simply there in the copy, Webflow thread, 2026-12-25. PRESERVE_OFF=revealTrackSeen)
      const unseen = !e.__pvTr && seenTrack && lookOf(e).join('|') === e.__pvL0k && as.every((x) => +x.currentTime >= +x.effect.getTiming().duration / 2);
      // A transition that waits before it shows anything (transition-delay: a reveal library's "delay" setting) is listed
      // from the step that set it off, but its look only changes once the wait is over, and the frame-by-frame reading
      // took where the part stood THEN as its start: with a quarter second's wait the page had gone on a fifth to half
      // a window, so Kidznbaby's long closing text, set off with its top at mid-window, was recorded as starting at
      // the window's top and stood unseen in the copy for half a screen of scrolling (missing-on-scroll on the phone,
      // four copies running; Shopify working set, 2026-12-26). Where the part stands is held from the first step a
      // transition is listed until it is recorded or the transition is gone, and the wait is kept as the entrance's
      // own (st). Other platforms. PRESERVE_OFF=revealDelayTop
      if (delayTop && !e.__pvTr) { if (as.length && e.__pvHoldT == null) e.__pvHoldT = tS; else if (!as.length && e.__pvHoldT != null) e.__pvHoldT = null; }
      if (trTrack && !unseen && as.length && as.every((x) => typeof CSSTransition !== 'undefined' && x instanceof CSSTransition && +x.effect.getTiming().duration <= 1000)) { if (e.__pvLate) return undefined; e.__pvTrT = 1; return track(e); }
      const a = [];
      for (const x of as) {
        const tm = x.effect.getTiming();
        const k = x.effect.getKeyframes().map((f) => { const o = { offset: f.computedOffset, easing: f.easing || 'linear' }; for (const p of P) if (f[p] != null && f[p] !== '') o[p] = f[p]; return o; });
        const kk = k.filter((f) => P.some((p) => f[p] != null)); if (!kk.length) continue;
        // One that holds a single look from its first frame to its last moves nothing (a script that switches a holder
        // on with an "animation" to the look it ends at, while the parts inside come in): how the part changes is
        // then read frame by frame instead.
        if (other && !P.some((p) => new Set(kk.map((f) => String(f[p]))).size > 1)) continue;
        a.push({ k: kk, d: Math.round(+tm.duration || 0), dl: Math.round(tm.delay || 0), e: tm.easing || 'linear', n: tm.iterations, dir: tm.direction, ...(x.effect.pseudoElement ? { pe: x.effect.pseudoElement } : {}) });
      }
      if (!a.length) return e.__pvLate ? undefined : track(e);
      const st = Math.min(...as.map((x) => (x.startTime == null ? document.timeline.currentTime : x.startTime)));  // not yet started: starts now
      // Started this long after the step that brought it to its point (a template that sets a row's tiles going one
      // after another: La Playa's start 50 ms apart), less the frame it takes to notice.
      e.__pvRv = { a, l: (vh - e.__pvTop - step) / vh, u: (vh - e.__pvTop) / vh, st: isFinite(st) ? Math.max(0, Math.round(st - from(e, tS, st) - 17)) : 0, sh: e.__pvSh };
      fresh++;
    };
    // Moved by the site's own script frame by frame (GSAP, Webflow's interactions): nothing the browser lists as an
    // animation. Its look is read every frame from when it first changes until it has held still for a quarter second,
    // and that becomes the animation we play (Kaka Home's figures sliding up, Fondation Rilke's text; 2026-12-12).
    const lookOf = (e) => { const c = getComputedStyle(e); return P.map((p) => c[p]); };
    const track = (e) => {
      if (e.__pvRv || e.__pvLoopOut) return;
      // (Not before its starting look is noted: what earlier steps leave behind can start a transition in the first
      // frame, and the reading then failed on the missing look and lost every entrance; linker-agency.com's desktop,
      // Webflow thread, 2026-12-25.)
      if (!e.__pvL0) return;
      // A picture not fetched when we began has no size, and a shift written as a share of its size comes to nothing:
      // its arriving is not its entrance. How it looks once it has arrived is where it starts from.
      // Taken out of the page until now (see the candidates): how it looks in the first frame it is shown is where
      // it starts from.
      if (e.__pvGone) { if (getComputedStyle(e).display === 'none') return; e.__pvGone = false; e.__pvUnl = false; e.__pvL0 = lookOf(e); e.__pvL0k = e.__pvL0.join('|'); e.__pvTop = lt(e); return; }
      if (e.__pvUnl) { if (!e.complete) return; e.__pvUnl = false; e.__pvL0 = lookOf(e); e.__pvL0k = e.__pvL0.join('|'); e.__pvTop = lt(e); return; }
      const L = lookOf(e), now = document.timeline.currentTime, key = L.join('|');
      if (!e.__pvTr) { if (key === e.__pvL0k) return; e.__pvTr = { t0: now - 16, tS: e.__pvHoldT != null ? e.__pvHoldT : tS, f: [[now - 16, e.__pvL0], [now, L]], last: now, k: key }; active++; return; }
      const T = e.__pvTr;
      // (Ended, and watched a little longer: one that moves on again soon after is read on from there, an entrance in
      // parts; one still doing so four seconds on, as apear.nl's wheel does, word by word with a pause between, is a
      // motion that goes on too.)
      // The page is held still meanwhile: a part that moves with the scroll (apear.nl's roadmap tiles) stands still
      // then, and is an entrance as before; once the page has moved on, a change is the scroll's and the watch ends.
      if (T.h && key !== T.k) { if (scrollY !== T.hy) T.hd = 1; else if (now - T.t0 >= 4000) { delete e.__pvTr; e.__pvLoopOut = 1; return; } else delete T.h; }
      if (T.h && !T.hd) { if (scrollY !== T.hy) T.hd = 1; else if (now - T.h < 2500) { active++; return; } }
      else if (key !== T.k) { T.f.push([now, L]); T.k = key; T.last = now; }
      if (!T.h && now - T.last < 250 && now - T.t0 < 4000) { active++; return; }
      if (loopsLeft && !T.h && now - T.last >= 250) { T.h = now; T.hy = scrollY; active++; return; }
      // Still moving after four seconds: a motion that goes on (a wheel of words a script turns at a steady pace,
      // apear.nl, Webflow thread, 2026-12-25), not an entrance. Kept as one, it played once and stood still in the copy,
      // and nothing else would take it. Left for the recorders of ongoing motion. PRESERVE_OFF=revealLoopsLeft
      if (loopsLeft && now - T.last < 250) { delete e.__pvTr; e.__pvLoopOut = 1; return; }
      const d = Math.max(16, T.last - T.t0), pick = T.f.length <= 16 ? T.f : T.f.filter((_, i) => i % Math.ceil(T.f.length / 16) === 0 || i === T.f.length - 1);
      let vary = P.filter((p, j) => new Set(pick.map((f) => f[1][j])).size > 1);
      // A width that settles by a pixel or two (1441 to 1440 as the row's script lays it out) is nobody's entrance, and
      // replaying it pinned Mycurestore's opening picture at 1,440 in a window of 1,024 (Shopify, 2026-12-27). Where it
      // stands now is where it starts from, and the watch goes on. Other platforms. PRESERVE_OFF=revealTinyWidth
      if (tinyW && vary.includes('width')) { const j = P.indexOf('width'), w = pick.map((f) => parseFloat(f[1][j])); if (Math.max(...w) - Math.min(...w) < 3) { vary = vary.filter((p) => p !== 'width'); if (!vary.length) { delete e.__pvTr; e.__pvL0 = L; e.__pvL0k = key; return; } } }
      if (!vary.length) { delete e.__pvTr; return; }
      // A change that leaves the part as unseen as it was is not its entrance: a row of product cards waiting at
      // nothing is given its width by the row's script as the row nears the window, and only then fades in card by
      // card. The width was kept as the "entrance" (234 px to 420 px in a frame) and the fade lost, so Aruwant's
      // lower product row was simply there in the copy (Shopify working set, 2026-12-25). Where it stands now is
      // where it starts from, and the watch goes on. Other platforms. PRESERVE_OFF=revealStillUnseen
      if (unseenNot && !vary.includes('opacity') && parseFloat(L[0]) <= 0.02) { delete e.__pvTr; e.__pvL0 = L; e.__pvL0k = key; return; }
      const k = pick.map((f) => { const o = { offset: +((f[0] - T.t0) / d).toFixed(4) }; for (const p of vary) o[p] = f[1][P.indexOf(p)]; return o; });
      k[0].offset = 0; k[k.length - 1].offset = 1;
      // A part waiting unseen whose start pose the site writes only as its entrance begins: the look noted before
      // (opacity 0, no move) is the first frame, and the next is already well on its way, so the copy's card stood at
      // its rest place and on live 100 px lower, and in its first frame dropped 81 px as it faded in (Adsecura's phone
      // cards, Webflow: first frames none, y 81.5, y 60.9 ... 0, a straight line from y 100). The start move is taken
      // from the line through the next two frames. Other platforms. PRESERVE_OFF=revealPoseLate
      if (poseLate && k.length >= 3 && k[0].transform != null && parseFloat(k[0].opacity ?? '1') <= 0.02) {
        const m = (v) => { try { return v === 'none' ? new DOMMatrix() : new DOMMatrix(v); } catch { return null; } };
        const m0 = m(k[0].transform), m1 = m(k[1].transform), m2 = m(k[2].transform);
        if (m0 && m1 && m2 && m0.isIdentity && !m1.isIdentity && k[2].offset > k[1].offset && k[1].offset > 0) {
          const r = k[1].offset / (k[2].offset - k[1].offset), F = ['a', 'b', 'c', 'd', 'e', 'f'];
          if (m1.is2D && m2.is2D && F.every((n) => Math.abs(m1[n] - m2[n]) < 1e3)) {
            const v = F.map((n) => +(m1[n] + (m1[n] - m2[n]) * r).toFixed(3));
            k[0].transform = 'matrix(' + v.join(', ') + ')'; e.__pvPoseLate = 1;
          }
        }
      }
      e.__pvRv = { a: [{ k, d: Math.round(d), dl: 0, e: 'linear', n: 1 }], l: (vh - e.__pvTop - step) / vh, u: (vh - e.__pvTop) / vh, st: Math.max(0, Math.round(T.t0 - from(e, T.tS, T.t0) - 17)), sh: e.__pvSh, tt: e.__pvTrT ? vary.join(',') + '|' + Math.round(d / 50) : 0 };
      fresh++;
    };
    let active = 0;
    // A part that looked shown all along and still plays an entrance when it is scrolled to (a product picture that
    // fades in from nothing as it comes into the window: its start pose exists only inside the animation, so nothing
    // marked it beforehand; Penny Skateboards, 2026-12-12): an animation of the browser's that starts on a part
    // inside the window while we scroll makes that part a candidate from then on.
    let late = 0;
    // (inside: a part within a candidate that was hidden as a whole, so nothing inside it could be seen to be hidden;
    // its own animation starting as the holder switches on is its entrance. Lindsay Letters, 2026-12-22.)
    // (And how far under the window one that starts with its holder may stand: in a section taller than the window it can
    // be most of a window lower still. Kerimé Ataker's text beside a tall photo starts with its section, 620 px under the
    // section's top; passed over, it was simply there in the copy for whoever scrolls on quickly. Shopify working set,
    // 2027-01-02. PRESERVE_OFF=revealTallHolder)
    const join = (e, inside, withHolder) => {
      if (late >= 200 || e.closest(own) || (!inside && e.closest('[data-preserve-rv]'))) return false;
      // (Where it stands as laid out: the start pose of the entrance now starting may hold it below the window's
      // foot. A footer that slides up from a fifth of its height lower read as still out of sight; Escale Designs,
      // 2026-12-22. Not Squarespace until a site check. PRESERVE_OFF=revealLaidTop)
      const r = e.getBoundingClientRect(), rt = laid ? Math.min(r.top, lt(e)) : r.top; if (r.width < 8 || r.height < 8 || r.bottom <= 0 || rt >= innerHeight * (withHolder ? (tallToo ? 3 : 1.6) : 1) || r.top + scrollY < innerHeight * first) return false;
      if (getComputedStyle(e).visibility === 'hidden' && !withHolder) return false;
      const fe = e.closest('.fe-block'); if (fe && fe.querySelector('script[data-block-animations]')) return false;
      // Only an animation that runs once and changes how the part shows from its first frame to its last.
      if (!e.getAnimations().some((a) => { const tm = a.effect && a.effect.getTiming(); if (!tm || a.effect.pseudoElement || !isFinite(tm.iterations) || a.playState === 'finished') return false; const k = a.effect.getKeyframes(); return k.length >= 2 && P.some((p) => k[0][p] != null && String(k[0][p]) !== String(k[k.length - 1][p])); })) return false;
      e.setAttribute('data-preserve-rv', 'l' + late++); e.__pvTop = lt(e); e.__pvL0 = lookOf(e); e.__pvL0k = e.__pvL0.join('|'); e.__pvLate = 1; els.push(e);
      return true;
    };
    // Parts the page sets to their start only as the page nears them (drawn or laid out late: Betterment's chart, whose
    // bars and labels a script puts at nothing a screen ahead and then brings in, frame by frame, without the
    // browser's own animations; custom-built sites, round 4, 2026-12-23): none was hidden when the list above was
    // made, so none was watched, and the copy had the chart simply there. Every few steps, what lies just below the
    // window and is hidden now joins the watch, as a part found at the start would. Other platforms only.
    // PRESERVE_OFF=revealLateHidden
    const flat = (v) => { if (v === 'none') return true; try { const m = new DOMMatrix(v); return Math.abs(Math.abs(m.a) - 1) < 0.01 && Math.abs(Math.abs(m.d) - 1) < 0.01 && Math.abs(m.b) < 0.01 && Math.abs(m.c) < 0.01 && Math.abs(m.e) < 1 && Math.abs(m.f) < 1; } catch { return false; } };
    const really = (cs) => parseFloat(cs.opacity) < 0.99 || !flat(cs.transform) || cs.translate !== 'none' || cs.scale !== 'none' || cs.rotate !== 'none' || cs.clipPath !== 'none';
    let ahead = 0;
    const ownStart = (e) => (e.style.opacity !== '' && parseFloat(e.style.opacity) <= 0.02) || (!!e.style.transform && !flat(e.style.transform)) || (e instanceof SVGGraphicsElement && !!e.getAttribute('transform') && !flat(getComputedStyle(e).transform));
    const lateHidden = () => {
      if (!lateToo || ahead >= 200) return;
      const vh = innerHeight;
      for (const e of document.body.querySelectorAll('*')) {
        if (ahead >= 200) break;
        if (e.hasAttribute('data-preserve-rv') || e.querySelector('[data-preserve-rv]')) continue;
        // (Inside a part already watched only when that part does not itself hide anything: a holder that merely carries a
        // transform that moves nothing, as Betterment's chart row does, kept every bar and label inside it unwatched.)
        // (Unless it has a start pose of its own written on it, as the holder does: Betterment's plan-card pictures are
        // drawn in late, and a script brings their parts in one after another as the card is scrolled through, each from
        // opacity 0 inside a group that is itself coming in. Only the groups were watched, so the parts inside them were
        // simply there in the copy, five phone entrances the check held as lost every round (custom-built sites, round
        // 13, 2026-12-28). As revealHeldInside does for the list made at the start. Other platforms.
        // PRESERVE_OFF=revealLateInside)
        { const a = e.parentElement && e.parentElement.closest('[data-preserve-rv]'); if (a && really(getComputedStyle(a)) && !(lateInside && ownStart(e))) continue; }
        const r = e.getBoundingClientRect(); if (r.top < vh || r.top > vh * 1.6 || r.width < 8 || r.height < 8 || r.width > innerWidth * 0.9) continue;
        // (A transform that moves nothing, or only mirrors the part, as pictures often are, is how it looks, not a start.)
        const cs = getComputedStyle(e); if (!really(cs) || cs.visibility === 'hidden' || cs.position === 'fixed' || cs.position === 'sticky' || e.closest(own)) continue;
        e.setAttribute('data-preserve-rv', 'h' + ahead++); e.__pvTop = lt(e); e.__pvL0 = lookOf(e); e.__pvL0k = e.__pvL0.join('|'); els.push(e);
      }
    };
    const on = (ev) => { const e = ev.target; if (!e || e.nodeType !== 1) return; if (e.hasAttribute('data-preserve-rv')) { if (!e.__pvLate) take(e); } else if (ev.type === 'animationstart' && !ev.pseudoElement) join(e); };
    document.addEventListener('animationstart', on, true); document.addEventListener('transitionrun', on, true);
    // One frame first: the clock read with the candidates can already be the next frame's, and what the first step
    // starts in that same frame would look as if it had started before we began.
    await frame();
    for (const e of els) { if (e.hasAttribute('data-preserve-rvg')) { e.removeAttribute('data-preserve-rvg'); e.__pvGone = true; }
      e.__pvL0 = lookOf(e); e.__pvL0k = e.__pvL0.join('|'); if (e.tagName === 'IMG' && !e.complete) { const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) e.__pvUnl = true; } }
    // (Inside a holder, also one that itself joined on the way down, a part with an entrance of its own from nothing at
    // all, by the stylesheet: Kerimé Ataker's sections fade in and their words and photos then fade in one after another, 0.2 s
    // apart; only the sections were kept, and the words were simply there (Shopify working set, 2026-12-30).
    // Such a part comes in with its section, so it can still stand below the window's foot, or be marked hidden for the
    // length of its delay, when it starts.
    // Other platforms. PRESERVE_OFF=revealInsideLate)
    const ownFade = (l) => inLate && l.some((a) => (a.animationName || a.transitionProperty === 'opacity') && a.effect && isFinite(a.effect.getTiming().iterations) && (() => { const k = a.effect.getKeyframes(); return k.length >= 2 && k[0].opacity != null && +k[0].opacity <= 0.02 && +k[k.length - 1].opacity > 0.5; })());
    const nested = () => { for (const [t, l] of byT) { if (!(t instanceof Element) || t.hasAttribute('data-preserve-rv')) continue; const h = t.parentElement && t.parentElement.closest('[data-preserve-rv]'), w = h && ownFade(l); if (!h || (h.__pvLate && !w) || !l.some((a) => a.startTime == null || a.startTime > t0)) continue; join(t, true, w); } };
    const all = () => { index(); if (other) nested(); active = 0; for (const e of els) take(e); };
    // To the page's end as it is now: a page that grows while it is scrolled (pictures fetched late, parts a script
    // lays out as they come near) ended below where its height at the start said, and what comes in over that last
    // stretch was never seen starting (The Creator Accountant's footer slides in at the bottom of a page that grew
    // 650px on the way down, and was simply there in the copy; 2026-12-23). Up to three times the first height, for
    // a page that never ends.
    const bottom = () => (grow ? Math.min(Math.max(H, document.documentElement.scrollHeight - innerHeight), H * 3 + 3 * innerHeight) : H);
    // A page slow to draw (Rebel Labs: some 225 steps down a tall page at about a second each, seven minutes a layout,
    // and the copy ran out of time before it was made; held-back custom sites, 2026-12-25): once ten steps have taken
    // over 600 ms each on average (any ten in a row), the steps are made two and a half times as long, once.
    // PRESERVE_OFF=revealSlowSteps
    let wS = performance.now(), nS = 0, wide = false;
    for (let y = step; y <= bottom() + step; y += step) {
      if (slowWide && !wide && ++nS === 10) { if ((performance.now() - wS) / 10 > 600) { wide = true; step = Math.round(step * 2.5); window.__pvRevealWide = step; } nS = 0; wS = performance.now(); }
      scrollTo(0, y); vh = innerHeight; tS = document.timeline.currentTime; fresh = 0;
      if (lateToo && Math.round(y / step) % 6 === 0) lateHidden();
      for (const e of els) if (!e.__pvRv && !e.__pvTr && e.__pvHoldT == null) e.__pvTop = lt(e.__pvGone ? e.parentElement : e);
      await frame(); all();
      // A site's script answers a scroll a few frames on (Webflow's interactions and GSAP's ScrollTrigger look at the
      // scroll on their own tick and draw the first frame on the next): past the three waits below, a step lasted two
      // frames, the start was noticed a step or two late, and the copy began the entrance that much further up the
      // window (myRipple's three columns: in by 10% of the window on the live page, by 14% in the copy, so a visitor
      // who stopped in between saw them on the live page and an empty row in the copy; 2026-12-23). While a part not
      // yet seen starting has its top in the lower half of the window, a step is given three more frames (for at most
      // twenty steps a part: half a window of scrolling).
      if (lag && !fresh && els.filter((e) => !e.__pvRv && !e.__pvTr && e.__pvTop < vh && e.__pvTop > vh * 0.5 && (e.__pvLagN = (e.__pvLagN || 0) + 1) <= 20).length) { await frame(); all(); if (!fresh) { await new Promise((r) => requestAnimationFrame(r)); all(); } }
      // Wait at this step while something on screen may still start, or while things are starting (a template that
      // sets a whole gallery going tile by tile, some still below the window): each start buys a little more time, up
      // to 1.5 s. What starts while the page stands still started from this step.
      const waiting = els.filter((e) => !e.__pvRv && e.__pvTop < vh && (e.__pvWait = (e.__pvWait || 0) + 1) <= 3);
      if (!waiting.length && !fresh && !active) continue;
      let end = performance.now() + 250; const stop = performance.now() + 1500;
      while (performance.now() < Math.min(end, stop) || (active && performance.now() < stop + 3000)) { fresh = 0; await frame(); all(); if (fresh) end = performance.now() + 150; }
    }
    // (Those still watched once the foot is reached are seen out.)
    for (const t1 = performance.now() + 2700; loopsLeft && els.some((e) => e.__pvTr && e.__pvTr.h) && performance.now() < t1;) { await frame(); all(); }
    document.removeEventListener('animationstart', on, true); document.removeEventListener('transitionrun', on, true); document.removeEventListener('load', came, true); counting = false;
    return els.filter((e) => e.__pvRv).length;
  }, { photo: otherPlatform() && !ruleOff('revealAfterPhoto'), lost: otherPlatform() && !ruleOff('revealLostFrames'), step, last: c.last, H: c.H, t0: c.t0, own: c.own, first: c.first, delayTop: otherPlatform() && !ruleOff('revealDelayTop'), tinyW: otherPlatform() && !ruleOff('revealTinyWidth'), inLate: otherPlatform() && !ruleOff('revealInsideLate'), tallToo: otherPlatform() && !ruleOff('revealTallHolder'), lateToo: otherPlatform() && !ruleOff('revealLateHidden'), lateInside: otherPlatform() && !ruleOff('revealLateInside'), other: otherPlatform() && !ruleOff('nestedReveals'), lag: !ruleOff('revealLag'), laid: otherPlatform() && !ruleOff('revealLaidTop'), grow: !ruleOff('revealsToEnd'), trTrack: otherPlatform() && !ruleOff('revealTransitionsTracked'), seenTrack: !ruleOff('revealTrackSeen'), slowWide: otherPlatform() && !ruleOff('revealSlowSteps'), unseenNot: otherPlatform() && !ruleOff('revealStillUnseen'), loopsLeft: otherPlatform() && !ruleOff('revealLoopsLeft') , poseLate: otherPlatform() && !ruleOff('revealPoseLate')});
  if (!seen) { await page.evaluate(() => document.querySelectorAll('[data-preserve-rv]').forEach((e) => { e.removeAttribute('data-preserve-rv'); e.removeAttribute('data-preserve-rvg'); })); await page.evaluate((y) => scrollTo(0, y), y0); return 0; }
  // Let the last ones finish, note how each ended up, then back to the top: the ones still shown there are one-time
  // reveals.
  await sleep(1500);
  // One that takes longer than that wait (a picture that eases out of a slight zoom over 8.5 seconds as its section
  // comes in) was read part way, read again further on once the page was back at the top, and so dropped as "not
  // shown for good": the copy's picture stood still where the live one moves (Tenn Travel, Shopify working set,
  // 2026-12-22). What is still running on a part seen coming in, and ends, is taken to its end before the first
  // look; one that the page undoes at the top still reads differently there. Not Squarespace until a site check.
  // PRESERVE_OFF=longReveals
  if (otherPlatform() && !ruleOff('longReveals')) await page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-preserve-rv]')) { if (!e.__pvRv) continue; for (const a of e.getAnimations()) { try { const t = a.effect.getComputedTiming(); if (a.playState === 'running' && isFinite(t.endTime)) a.finish(); } catch {} } }
  }).catch(() => {});
  const look = () => page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-rv]')) { if (!e.__pvRv) continue; const cs = getComputedStyle(e); e.__pvRvLook = [cs.opacity, cs.transform, cs.translate, cs.scale, cs.rotate, cs.clipPath].join('|'); } });
  await look();
  await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-rv]')) e.__pvRvEnd = e.__pvRvLook; scrollTo(0, 0); });
  await sleep(600);
  await look();
  // (And once more a little later: a part a script moves on by steps, holding still between them, as apear.nl's wheel
  // of words does, can stand at the same look twice and read as an entrance that ended. PRESERVE_OFF=revealLoopsLeft)
  const again = otherPlatform() && !ruleOff('revealLoopsLeft');
  if (again) { await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-rv]')) e.__pvRvMid = e.__pvRvLook; }); await sleep(2500); await look(); await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-rv]')) if (e.__pvRvMid !== e.__pvRvLook) e.__pvRvLook = 'moved'; }); }
  const n = await page.evaluate(({ own, first, footZero, drawnToo, turns, dots }) => {
    // A slide of a Swiper slideshow that plays by itself grows, shrinks or moves as its turn comes and goes, by the
    // class names our slider script puts on in the copy too: that is no entrance. Sharge's quotes stand at 0.9 of
    // their size and the one in the middle at 1.1; six were saved as growing in as the section came into view, up to
    // 3.4 seconds late, and stayed large ever after, five and more at once where the live page shows one (Shopify
    // working set, 2026-12-29). One that fades in soon after the section is reached is an entrance still. Other
    // platforms. PRESERVE_OFF=revealNotTurn
    // Nor is a slideshow's dot that grows as its slide comes up: Koiyu's, 10 px wide and 50 while lit, were saved as
    // growing in with the section and stood at 10 px ever after (2026-12-30). (The line that fills inside the lit dot
    // fades in too: that is the line's, not the dot's.) PRESERVE_OFF=revealNotDot
    const shown = (e, itself) => e.__pvRv.a.some((a) => !(itself && a.pe) && (a.k || []).some((k) => 'opacity' in k || 'clipPath' in k || 'visibility' in k));
    const turn = (e) => {
      if (dots && e.matches('.swiper-pagination-bullet,.flickity-page-dots *,.slick-dots *,.splide__pagination__page,.glide__bullet') && !shown(e, true)) return true;
      if (!turns || !e.parentElement || !e.parentElement.classList.contains('swiper-wrapper')) return false;
      const box = e.closest('.swiper-initialized, .swiper-container-initialized'); if (!box) return false;
      const sw = box.swiper, ap = sw && sw.params && sw.params.autoplay; if (!(box.__pvSwSelf > 0 || (sw && sw.autoplay && sw.autoplay.running) || (ap && ap.enabled !== false))) return false;
      return e.__pvRv.st >= 1000 || !shown(e);
    };
    const els = [...document.querySelectorAll('[data-preserve-rv]')], keep = els.filter((e) => e.__pvRv && e.__pvRvLook === e.__pvRvEnd && !turn(e));
    // Where on the screen the start point is, the same for every one alike (same classes, same animation): each one
    // seen says it lies between its top before this step and its top after it.
    // A short transition read frame by frame (see track) is written as the frames it was seen in, which differ a little
    // from part to part; alike parts are known instead by what it changes and how long it takes. Read alone, a part
    // whose start lies a step's width either side of the window's foot came out a hair below 0, which the copy takes
    // for an opening, and the part was simply there: insitro's phone pictures (custom-built sites, round 7, 2026-12-24).
    const sig = (e) => (e.getAttribute('class') || '').trim() + '|' + (e.__pvRv.tt ? 'tt|' + e.__pvRv.tt : JSON.stringify(e.__pvRv.a.map((x) => [x.k, x.d, x.e])));
    // The same for one a script moves frame by frame (no listed animation), read alone, below the first screen: its
    // frames differ a little from those of its likes, and a start a few pixels past the window's foot came out a hair
    // below 0 there too. An opening plays on the first screen only, so below it such a start is the foot: Archtober's
    // first row of event cards (Webflow interactions, fade and rise) was simply there in the copy while the one below
    // it, recorded at +0.005, came in (Webflow thread, 2026-12-26). Other platforms. PRESERVE_OFF=revealFootZero
    if (footZero) for (const e of keep) { const r = e.getBoundingClientRect(); e.__pvLow = r.top + scrollY > innerHeight; }
    for (const e of keep) { const o = e.__pvRv, d = (o.sh || []).reduce((t, [n, y]) => t + (keep.includes(n) ? y : 0), 0) / innerHeight; o.l += d; o.u += d; }
    const G = new Map();
    for (const e of keep) { const g = sig(e), o = e.__pvRv, b = G.get(g) || { l: -Infinity, u: Infinity }; b.l = Math.max(b.l, o.l); b.u = Math.min(b.u, o.u); G.set(g, b); }
    for (const e of keep) {
      const o = e.__pvRv, b = G.get(sig(e)); let f = b.l <= b.u ? (b.l + b.u) / 2 : (o.l + o.u) / 2; if ((o.tt || (footZero && e.__pvLow)) && f < 0 && f > -0.05) f = 0;
      e.setAttribute('data-pv-reveal', JSON.stringify({ a: o.a, f: +Math.max(-3, Math.min(1, f)).toFixed(3), st: o.st }));
    }
    // An entrance that plays once may be spent before this scan: the capture has scrolled the page before, and a part
    // that came in then is simply there now. One that still names the same run-once animation as a part seen coming
    // in, with the same classes, and lies below the first screen, came in the same way: it gets that part's record
    // (Penny Skateboards: one of four rows of product pictures stayed without its fade-in, 2026-12-12).
    let spent = 0;
    const like = new Map(), cls = (e) => e.tagName + '|' + (e.getAttribute('class') || '').trim().split(/\s+/).sort().join(' ');
    for (const e of keep) { const an = getComputedStyle(e).animationName; if (an && an !== 'none' && !e.__pvRv.a.some((x) => x.pe)) like.set(cls(e) + '|' + an, e); }
    if (like.size) for (const e of document.querySelectorAll([...new Set([...like.values()].map((m) => m.tagName.toLowerCase()))].join(','))) {
      if (spent >= 200 || e.hasAttribute('data-pv-reveal') || e.hasAttribute('data-preserve-rv')) continue;
      const m = like.get(cls(e) + '|' + getComputedStyle(e).animationName); if (!m) continue;
      const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top + scrollY < innerHeight * first || e.closest(own) || e.closest('[data-pv-reveal]') || e.querySelector('[data-pv-reveal]')) continue;
      const o = JSON.parse(m.getAttribute('data-pv-reveal')); o.st = 0; e.setAttribute('data-pv-reveal', JSON.stringify(o)); spent++;
    }
    // The strip's other copies of the same words (stripDrawn above): only those that slid in while we looked were drawn,
    // and the site marks just those ("animated"), so in the copy the rest never got their line. Each like it takes the
    // same entrance, and the class names, on the way up to the words' own holder, that leave the line drawn.
    if (drawnToo) for (const m of keep) {
      const strip = m instanceof SVGGeometryElement && m.closest('[class*="marquee"]'); if (!strip) continue;
      const d = m.getAttribute('d'), words = (x) => { const s = x.ownerSVGElement; return s && s.parentElement ? s.parentElement : null; }, w = words(m); if (!w || !d) continue;
      // (How far up the window the row stood as these words slid in says nothing: the line is drawn as the row comes in.)
      const o = JSON.parse(m.getAttribute('data-pv-reveal')); o.st = 0; o.f = Math.min(o.f, 0.1); m.setAttribute('data-pv-reveal', JSON.stringify(o));
      // (In any strip of the page: Hikeep runs the same words twice, one band behind the other.)
      for (const e of document.querySelectorAll('[class*="marquee"] ' + m.localName)) {
        const v = words(e); if (e === m || !v || e.getAttribute('d') !== d || v.localName !== w.localName || v.textContent !== w.textContent) continue;
        if (parseFloat(getComputedStyle(e).strokeDashoffset) !== 0 && v.className !== w.className) v.className = w.className;
        if (!e.hasAttribute('data-pv-reveal')) { e.setAttribute('data-pv-reveal', JSON.stringify(o)); spent++; }
      }
    }
    for (const e of els) { e.removeAttribute('data-preserve-rv'); e.removeAttribute('data-preserve-rvg'); delete e.__pvRv; delete e.__pvRvLook; delete e.__pvRvEnd; delete e.__pvGone; }
    return keep.length + spent;
  }, { own: c.own, first: c.first, footZero: otherPlatform() && !ruleOff('revealFootZero'), drawnToo: otherPlatform() && !ruleOff('stripDrawn'), turns: otherPlatform() && !ruleOff('revealNotTurn'), dots: otherPlatform() && !ruleOff('revealNotDot') });
  await page.evaluate((y) => scrollTo(0, y), y0);
  return n;
}

// Our own scrolling lands at once. Most Squarespace pages set smooth scrolling on the page (scroll-behavior: smooth,
// 50 of 53 pool sites checked 2026-12-04), and then a plain scrollTo(x, y) only starts a glide: every recording that
// scrolled and then looked read the page part way there, and waited on a page busy gliding (State of Sage's capture
// ran past its 20-minute limit). Calls with a position (x, y), which is how the capture scrolls, jump instead; calls
// with options, and the page's own links within the page, keep the site's smooth scrolling (scrollSpy checks those).
// What the first screen does as the page opens: parts that fade, slide or draw themselves in (BetterPet Pro's hero
// circle and arrow, a Webflow page-load interaction; Jeremy's spot check 2026-12-12: saved finished, so the copy opened
// with nothing moving). Watched from the start of the page until four seconds after it has loaded (at most 15 s): the
// browser's own animations as they start, and what the site's script restyles frame by frame, read every frame until it
// holds still. Each one that ends where it settles becomes an animation our reveal script plays as the copy opens, with
// its delay from when the page's content was ready. Only the first screen: what lies below is scrollReveals' to read.
export const INTRO_INIT = (o) => {
  if (window.top !== window) return; o = o || {};
  const P = ['opacity', 'transform', 'translate', 'scale', 'rotate', 'clipPath', 'filter', 'strokeDashoffset'];
  const R = window.__pvIntro = { done: false, by: new Map() };
  let t0 = null, end = Infinity; const seenA = new WeakSet(), moved = new Set(), tracks = new Map();
  let scrolled = -1e9; addEventListener('scroll', () => { scrolled = document.timeline.currentTime; }, { passive: true, capture: true });
  // (With what stands up to half a window below it, for the animations: a site can start those of a section that begins
  // at the fold with the page, its cards rising from further down, and a visitor who scrolls at once sees them. In the
  // copy they were simply there: Burnside, held-back stores, 2026-12-30. Other platforms. PRESERVE_OFF=introBelowFold)
  const first = (e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width * r.height > 40 && scrollY < 5; };
  const below = (e) => { if (first(e)) return true; if (!o.below) return false; const t = getComputedStyle(e).transform; let y = 0; try { if (t !== 'none') y = new DOMMatrix(t).f; } catch {} const r = e.getBoundingClientRect(); return r.top - Math.max(0, y) < innerHeight * 1.5 && r.bottom > 0 && r.width * r.height > 40 && scrollY < 5; };
  const lookOf = (e) => { const c = getComputedStyle(e); return P.map((p) => c[p]); };
  // Whether a part stands at the end of an animation it was seen with: each property of its last frame as it is now.
  const atEnd = (e, rec) => {
    const c = getComputedStyle(e), f = rec.k[rec.k.length - 1]; let any = false;
    for (const p of P) {
      if (f[p] == null) continue; any = true;
      if (p === 'transform') { try { const A = new DOMMatrix(c.transform === 'none' ? '' : c.transform), B = new DOMMatrix(f[p] === 'none' ? '' : f[p]); if (['a', 'b', 'c', 'd', 'e', 'f'].some((k) => Math.abs(A[k] - B[k]) > (k === 'e' || k === 'f' ? 0.5 : 0.01))) return false; } catch { return false; } continue; }
      const x = parseFloat(c[p]), y = parseFloat(f[p]);
      if (!isNaN(x) && !isNaN(y) && String(f[p]).trim() === String(y) + (String(f[p]).trim().endsWith('px') ? 'px' : '')) { if (Math.abs(x - y) > 0.01) return false; continue; }
      if (String(c[p]).replace(/\s+/g, '') !== String(f[p]).replace(/\s+/g, '')) return false;
    }
    return any;
  };
  document.addEventListener('DOMContentLoaded', () => { t0 = document.timeline.currentTime;
    // (observe() gives nothing back: the watcher is kept first and then set watching, so it can be stopped. Kept as
    // what observe() returned, it never stopped, and every page logged an error once the opening had been followed:
    // "Cannot read properties of undefined (reading 'disconnect')" on all of custom-site round 0, 2026-12-22.)
    R.mo = new MutationObserver((ms) => { for (const m of ms) if (m.target.nodeType === 1 && !tracks.has(m.target)) moved.add(m.target); });
    R.mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    requestAnimationFrame(tick); });
  addEventListener('load', () => { end = Math.min(performance.now() + 4000, (t0 || 0) + 15000); });
  // On a page that is drawn long before its content is ready (scripts still arriving), parts can fade in and be done
  // by then: Workgroup's row of tabs under its hero was seen by nobody here, and stood there at once in its copy. The
  // browser's own animations are therefore noted from the first frame, timed from the first of them; what the script
  // restyles is still followed from when the content is ready (Shopify working set, 2026-12-26).
  let e0 = null;
  // The wait before an opening holds neither our machine's own standstills (a frame that took over 60 ms counts as one
  // ordinary frame) nor the time the part's photo took to arrive: The Essential's hero words came in 2.2 seconds after
  // the page had opened in the copy, on an empty picture, recorded beside three other copies; the same two causes as in
  // scrollReveals (revealLostFrames, revealAfterPhoto). Shopify working set, 2026-12-29. Other platforms.
  // PRESERVE_OFF=introLostFrames
  const slow = []; let lastF = null;
  const beat = () => { const n = document.timeline.currentTime; if (lastF != null && n - lastF > 60) slow.push([n, n - lastF - 17]); lastF = n; if (performance.now() < end || tracks.size) requestAnimationFrame(beat); };
  if (o.lost) { requestAnimationFrame(beat); document.addEventListener('load', (ev) => { const i = ev.target; if (i && i.localName === 'img') i.__pvIn = document.timeline.currentTime; }, true); }
  const waited = (e, from, at) => {
    if (!o.lost || !(at > from)) return Math.max(0, Math.round(at - from));
    let v = from; for (const i of e.localName === 'img' ? [e] : e.querySelectorAll('img')) if (i.__pvIn > v && i.__pvIn <= at) v = i.__pvIn;
    const gone = slow.reduce((q, [n, d]) => q + (n > v && n <= at + 1 ? Math.min(d, n - v) : 0), 0);
    return Math.max(0, Math.round(at - v - gone));
  };
  const noteAnims = (now) => {
    for (const a of document.getAnimations()) {
      if (seenA.has(a)) continue; seenA.add(a);
      const e = a.effect && a.effect.target, tm = a.effect && a.effect.getTiming && a.effect.getTiming(); if (!e || !tm || !isFinite(tm.iterations) || !below(e)) continue;
      const k = a.effect.getKeyframes().map((f) => { const o = { offset: f.computedOffset, easing: f.easing || 'linear' }; for (const p of P) if (f[p] != null && f[p] !== '') o[p] = f[p]; return o; }).filter((f) => P.some((p) => f[p] != null));
      // An animation written with its end only starts from the part as it stands (a motion library sets the start look
      // apart, in no time at all, and then names just the end): it was passed over as half an animation, and the
      // words of SoccerMaxx's phone hero, which rise one by one, were simply there in the copy (Shopify working set,
      // 2026-12-27). Its start is read from the part, if it has only just begun. PRESERVE_OFF=introEndOnly
      if (o.endOnly && k.length === 1 && k[0].offset === 1 && tm.duration >= 50 && a.playState === 'running' && !a.effect.pseudoElement && (a.currentTime || 0) - (tm.delay || 0) < 100) {
        const c = getComputedStyle(e), from = { offset: 0, easing: 'linear' }; for (const p of P) if (k[0][p] != null) from[p] = c[p];
        if (P.some((p) => k[0][p] != null && from[p] !== k[0][p])) k.unshift(from);
      }
      if (k.length < 2) continue;
      const rec = { k, d: Math.round(+tm.duration || 0), dl: Math.round(tm.delay || 0), e: tm.easing || 'linear', n: tm.iterations, dir: tm.direction, ...(a.effect.pseudoElement ? { pe: a.effect.pseudoElement } : {}) };
      // Started while the page was being scrolled, or just after: the part answering the scroll, not opening. Noted,
      // so a part that also follows the scroll keeps only its opening (Hadrian's opening words on a phone: the
      // capture's first scroll sent them out and back, two more animations, and the opening was dropped with them;
      // custom-built sites, round 4, 2026-12-23).
      if (now - scrolled < 1500) rec.sc = 1;
      // Taken away by the site before it had run its course (a "show the page after two seconds anyway" rule the
      // site's script lifts as soon as it starts): it never played as written, so it is not an entrance to replay.
      // Not so where it was taken away only once it had run to its end (a motion library writes the end look on the
      // part and then takes its animation away: Hadrian's opening words, 2026-12-23).
      a.finished.then(() => { rec.fin = 1; }, () => {});
      a.addEventListener('cancel', () => { if (!rec.fin) rec.cut = 1; });
      const l = R.by.get(e) || { a: [], st: Infinity, at: now, lk0: lookOf(e) }; l.a.push(rec);
      l.st = Math.min(l.st, waited(e, t0 ?? (e0 ??= a.startTime == null ? now : a.startTime), a.startTime == null ? now : a.startTime)); R.by.set(e, l);
    }
  };
  if (o.early) { const pre = () => { if (t0 != null) return; noteAnims(document.timeline.currentTime); requestAnimationFrame(pre); }; requestAnimationFrame(pre); }
  const tick = () => {
    const now = document.timeline.currentTime;
    noteAnims(now);
    for (const e of moved) {
      moved.delete(e);
      // Restyled again after it had settled: something that steps on its own (a slideshow), not an entrance.
      // Not while the page is being scrolled or has just been (the capture scrolls through the page within moments of
      // its load): a part that follows the scroll is restyled by that, and its opening is still an opening (The
      // Creator Accountant's cards, 2026-12-22).
      // Noted apart, and forgiven only for a part that turns out to follow the scroll itself.
      // (Nor where it was only given its end look to keep, as above.)
      // Nor a restyle while its own animation still runs, nor one that leaves its look as it was (Hadrian's opening
      // words: their colour stepped through while they rose).
      if (R.by.has(e)) {
        const l = R.by.get(e), lk = lookOf(e).join('|'), runs = l.at + Math.max(...l.a.map((x) => (x.dl || 0) + (x.d || 0) * (x.n || 1)));
        if (now - l.at > 250 && now > runs + 250 && lk !== l.lk && !l.a.some((x) => atEnd(e, x))) l[now - scrolled > 1500 ? 'again' : 'againS'] = 1;
        // Moved by the site's own script while its animation ran (a motion library that fades a part with an animation
        // the browser runs and moves it frame by frame itself: Hadrian's two hero buttons rose 10 px as they faded in,
        // and the copy kept only the fade, so they stood 10 px low). Noted, so the move can be played with the fade.
        if (now <= runs + 250 && now - scrolled > 1500 && l.lk0) { const L = lookOf(e); if (L.slice(1, 5).join('|') !== (l.jl || l.lk0).slice(1, 5).join('|')) { if (l.j0 == null) l.j0 = now; l.j1 = now; l.jl = L; } }
        l.lk = lk; continue;
      }
      if (!e.isConnected || !first(e) || e.getAnimations().length) continue;
      tracks.set(e, { t0: now - 16, f: [[now - 16, e.__pvIn0 || lookOf(e)], [now, lookOf(e)]], last: now, k: '' });
    }
    for (const [e, T] of tracks) {
      const L = lookOf(e), key = L.join('|');
      if (key !== T.k) { T.f.push([now, L]); T.k = key; T.last = now; continue; }
      if (now - T.last < 300 && now - T.t0 < 4000) continue;
      tracks.delete(e);
      if (now - T.t0 >= 4000) continue;  // still moving: looping motion, not an entrance
      // The site setting its part's start pose at once and tweening it in from there a moment later (Webflow's
      // interactions on Ravetree's phone hero: its two pictures put a width to the side in one frame, then turned and
      // slid in over a second and a half). The set is not an opening: taken as one, the tween came after it had
      // "settled" and read as a slideshow's next step, and the copy had the pictures simply there; or the opening
      // started from the part in place and jumped to the side first. The set becomes the start, and a set alone, with
      // nothing after it yet, only where the next move starts from. Other platforms only. PRESERVE_OFF=introPoseFirst
      if (o.poseFirst) {
        // (The first look is pushed twice, as the watch's first frame finds it new: same looks are passed over.)
        const same = (x, y) => x.join('|') === y.join('|'); let j = 2; while (j < T.f.length && same(T.f[j][1], T.f[1][1])) j++;
        if (T.f.length >= 2 && T.f[1][0] - T.f[0][0] <= 50 && !same(T.f[0][1], T.f[1][1])) {
          if (j >= T.f.length) { e.__pvIn0 = L; continue; }
          if (T.f[j][0] - T.f[j - 1][0] >= 100) { T.f.splice(0, j - 1); T.f[0][0] = T.f[1][0] - 16; T.t0 = T.f[0][0]; }
        }
      }
      const d = Math.max(16, T.last - T.t0), f = T.f.length <= 16 ? T.f : T.f.filter((_, i) => i % Math.ceil(T.f.length / 16) === 0 || i === T.f.length - 1);
      const vary = P.filter((p, j) => new Set(f.map((x) => x[1][j])).size > 1); if (!vary.length) continue;
      const k = f.map((x) => { const o = { offset: +((x[0] - T.t0) / d).toFixed(4) }; for (const p of vary) o[p] = x[1][P.indexOf(p)]; return o; });
      k[0].offset = 0; k[k.length - 1].offset = 1;
      R.by.set(e, { a: [{ k, d: Math.round(d), dl: 0, e: 'linear', n: 1 }], st: waited(e, t0, T.t0), at: now });
    }
    if (performance.now() < end || tracks.size) requestAnimationFrame(tick); else { R.done = true; R.mo.disconnect(); }
  };
  // How each part looked before the site's script first touched it (read when the page's content is ready).
  document.addEventListener('DOMContentLoaded', () => { for (const e of document.body.getElementsByTagName('*')) if (first(e)) e.__pvIn0 = lookOf(e); }, { once: true });
};

// See the call: a silent film that starts itself has "muted" written in the page. -> films given it
export function writeMuted() { let n = 0; for (const v of document.querySelectorAll('video[autoplay]')) if ((v.muted || v.defaultMuted) && !v.hasAttribute('muted')) { v.setAttribute('muted', ''); n++; } return n; }

// A part given its opening stands at that opening's end when the page is saved. A part the site's script draws
// again later (a framework redrawing the page as the capture tries other widths) comes back in its own start look and,
// waiting to be scrolled to, may stay there: Hadrian's two buttons under the hero were saved unseen and moved down,
// and since the copy's reveal script passes over a part that is unseen, the hero had no buttons at all (custom-built
// sites, round 4, 2026-12-23). Its end look is written on it. Not on Squarespace until a site check there.
// PRESERVE_OFF=openingsAtEnd -> parts set
export function openingsAtEnd(firstOnly = false, inlineToo = true, notTimed = false) {
  if (Array.isArray(firstOnly)) [firstOnly, inlineToo, notTimed] = firstOnly;  // (as page.evaluate passes one argument)
  let n = 0; const sameDepth = !window.__pvNoOpenSameDepth;
  // (The holders' class names as the openings left them; see markIntros.)
  // (Only a holder of the same kind: its first class name the same.)
  for (let [e, up, rv, own] of window.__pvIntroCls || []) {
    // (A part drawn anew is found by its opening, or else as the one part with its class names.)
    // (Found by its opening only if no other part has the same one: alike sections side by side, each with the same
    // opening, gave the first one's holders the lists noted for another's; Oscar Health, see below.)
    if (!e.isConnected) { const byRv = [...document.querySelectorAll('[data-pv-reveal]')].filter((x) => x.getAttribute('data-pv-reveal') === rv); e = sameDepth && byRv.length > 1 ? null : byRv[0];
      if (!e && own) { const same = [...document.body.getElementsByTagName('*')].filter((x) => x.getAttribute('class') === own); if (same.length === 1) e = same[0]; } }
    if (!e) continue;
    // (At any depth: the start variant may hold the part at another depth than its own.)
    // (A list that still stands on one of the part's holders is that holder's, and no other is given it. Six holders'
    // lists are noted and eight are looked at: Little Cup Coffee's seventh, "flex flex-wrap ...", was given its photo
    // frame's "flex ... overflow-clip aspect-[1/1]", and the words under the photo were cut off on the phone page;
    // Shopify round 5, 2026-12-28. Other platforms. PRESERVE_OFF=openingsOneEach)
    const oneEach = !window.__pvNoOpenOneEach, chain = [];
    for (let h = e.parentElement, i = 0; h && h !== document.body && i < 8; h = h.parentElement, i++) chain.push(h.getAttribute('class') || '');
    for (let h = e.parentElement, i = 0; h && h !== document.body && i < 8; h = h.parentElement, i++) { const now = h.getAttribute('class') || '', k = now.trim().split(/\s+/)[0];
      // (Never a holder of the page's own frame: one that holds its main part or its footer, or is taller than two
      // windows. Oscar Health's page frame ("flex min-h-full flex-col", main above footer) was given a section's list
      // ("flex desktop:flex-row ..."), the footer stood beside the page as a dark column and the page's right side
      // read as empty as it scrolled; held-back custom sites, 2026-12-26.)
      if (sameDepth && (h.querySelector('main, footer, [role="main"]') || h.getBoundingClientRect().height > 2 * innerHeight)) break;
      // (A class list written over several lines begins with white space, and its "first name" read as nothing:
      // the holder was then given an empty class list. DLG International's dark banner was saved as its pale
      // loading shimmer and Augustink's logo link lost its place in the header, Shopify round 5, 2026-12-26.)
      // (Nor one whose class list the opening left as it is now, nor before the holder noted at its own depth: two
      // holders of one kind, one inside the other, each took the inner one's list, the first found. Wealthfront's
      // hero box ("relative overflow-hidden" with its dark gradient) was given the list of the box inside it
      // ("relative mx-auto ...") and the hero was saved pale under white words; held-back custom sites,
      // 2026-12-26. Other platforms. PRESERVE_OFF=openingsSameDepth)
      const firstOf = (c) => c.trim().split(/\s+/)[0];
      const cls = !k ? null : (sameDepth && up.includes(now)) ? now : (sameDepth && up[i] != null && firstOf(up[i]) === k) ? up[i] : up.find((c) => firstOf(c) === k && !(oneEach && chain.includes(c)));
      if (cls != null && cls !== now) { h.setAttribute('class', cls); n++; } } }
  const norm = (p, v) => { v = String(v == null ? '' : v).trim(); if (p === 'transform') { if (v === 'none' || v === '') return 'matrix(1, 0, 0, 1, 0, 0)'; try { return new DOMMatrix(v).toString(); } catch { return v; } } const x = parseFloat(v); return /^-?[\d.]+(px)?$/.test(v) && !isNaN(x) ? String(Math.round(x * 1000) / 1000) : v.replace(/\s+/g, ''); };
  for (const e of document.querySelectorAll('[data-pv-reveal]')) {
    let c; try { c = JSON.parse(e.getAttribute('data-pv-reveal')); } catch { continue; }
    if (!(c && c.f < 0 && c.a && c.a.length) || c.a.some((x) => x.pe)) continue;
    // (Nor a part a timer shows and hides, round and round: its "opening" was its turn ending, and that end, written on
    // it, held it unseen at every later turn. Glacier's "Happy New Year" line came up blank, phone, 2026-12-29. Its
    // round is played by timed-parts.mjs. Other platforms. PRESERVE_OFF=openingsNotTimed)
    if (notTimed && e.hasAttribute('data-pv-tp')) continue;
    const cs = getComputedStyle(e); let any = 0;
    // (Every animation of the opening: a fade and a move are two; see markIntros.)
    for (const x of c.a.slice(0, firstOnly ? 1 : c.a.length)) {
      const last = x.k[x.k.length - 1];
      // (Its own written look too: the page may hold the part at its end only by an animation of its own over a look
      // written as hidden, as Framer's appear effects do, at 0.001. What is saved is the written look, without the
      // animation, so the part was saved hidden and the copy left it out of sight: Petra Labs' headline and hero
      // picture, held-back custom sites, 2026-12-25. PRESERVE_OFF=openingsInlineEnd)
      const own = (p) => inlineToo && e.style[p] !== '' && e.style[p] != null && norm(p, e.style[p]) !== norm(p, last[p]);
      const off = Object.keys(last).filter((p) => !/^(offset|easing|composite)$/.test(p) && (norm(p, cs[p]) !== norm(p, last[p]) || own(p)));
      for (const p of off) { e.style.setProperty(p.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), last[p]); any = 1; }
    }
    n += any;
  }
  return n;
}

// The first screen's opening animations as seen by INTRO_INIT, marked for the reveal script: played at once, after the
// same delay. Each must end on the part's look as saved.
export async function markIntros(page) {
  for (let i = 0; i < 40 && !(await page.evaluate(() => !window.__pvIntro || window.__pvIntro.done).catch(() => true)); i++) await sleep(250);
  // A site that eases its scroll effects is still on its way back to the top's look for a moment after the steps
  // before this one scrolled the page (The Creator Accountant's cards were a third of the way off): wait until the
  // scroll-tied parts that have an opening stand still.
  await page.evaluate(async () => {
    const R = window.__pvIntro; if (!R || scrollY > 0) return;
    const es = [...R.by.keys()].filter((e) => e.isConnected && e.hasAttribute('data-pv-scroll')); if (!es.length) return;
    const look = () => es.map((e) => getComputedStyle(e).transform + getComputedStyle(e).opacity).join('|');
    for (let was = look(), same = 0, i = 0; i < 40 && same < 3; i++) { await new Promise((r) => setTimeout(r, 100)); const now = look(); same = now === was ? same + 1 : 0; was = now; }
  }).catch(() => {});
  return page.evaluate(([tiedToo, strips, afterLoader, splitOk, jsMove, sameOut, layoutKept, wordsToo, instantOut, midMove, flat3d]) => {
    const R = window.__pvIntro; if (!R) return 0; let n = 0; const made = [];
    window.__pvIntroDbg = [...R.by].map(([e, l]) => [e.tagName + '.' + String(e.className).slice(0, 30), l.again ? 'again' : l.againS ? 'againS' : '', e.hasAttribute('data-pv-reveal') ? 'has' : '', e.isConnected ? '' : 'gone', scrollY, l.a.length, l.a.filter((x) => x.cut).length, e.hasAttribute('data-pv-scroll') ? 'tied' : e.closest('[data-pv-scroll]') ? 'in-tied' : '', getComputedStyle(e).transform.slice(0, 80), String((l.a[0].k[l.a[0].k.length - 1] || {}).transform).slice(0, 80)]);
    for (const [e, l] of R.by) {
      // Minaa B (2026-12-12): Squarespace holds the header and each section's content unseen for up to two seconds
      // by an animation its script removes within the first moments; replayed in full, the copy opened on an empty
      // screen for two seconds and then showed everything at once.
      l.a = l.a.filter((x) => !x.cut && !(x.sc && tiedToo && e.hasAttribute('data-pv-scroll') && l.a.some((y) => !y.sc && !y.cut))); if (!l.a.length) continue;
      // A hold of no length ahead of the real opening (Hadrian's headline words, on a first load: opacity 0 to 0 in
      // 0 ms, then the fade): it draws nothing over time, but as the first animation its end (unseen) was compared
      // with the part as it stands (seen), read as "gone on since to another look", and the opening was left out (two
      // of eight kept; the copy had the words simply there; custom-built sites, round 12, 2026-12-27).
      // PRESERVE_OFF=introInstantDropped
      if (instantOut && l.a.length > 1 && l.a.some((x) => !x.pe && x.d > 16)) l.a = l.a.filter((x) => x.pe || x.d > 16);
      if (l.again || (l.againS && !(tiedToo && e.hasAttribute('data-pv-scroll'))) || !e.isConnected || e.hasAttribute('data-pv-reveal') || e.closest('[data-pv-tick], [data-pv-cycle], [data-pv-view]')) continue;
      // A part that also follows the scroll (cards that fly to their places as the page opens and then drift apart
      // as it is scrolled: The Creator Accountant, 2026-12-22; the copy had them simply there). Its own opening plays
      // where it ends on the look the scroll record holds at the top of the page (checked below against the part as
      // it stands); a part inside something that follows the scroll stays that thing's.
      const tied = e.closest('[data-pv-scroll]'); if (tied && (tied !== e || !tiedToo || scrollY > 0)) continue;
      // Inside a slideshow our player runs, its parts are the player's. All but one case: the whole set of slides
      // fading in once as the page opens (a carousel shown when its script is ready: Canberra Children's Physio, gap
      // row 222; the copy had it simply there and the entrance check held it). A plain fade on a part that holds the
      // slides and is not one of them.
      // The other: words on the slide the page opens with (SoccerMaxx's phone hero, whose first heading rises word by
      // word; the copy had it simply there, Shopify working set, 2026-12-27). A small part with words and no picture,
      // inside a slide and not one itself, ending in view within three seconds: the opening is over before the
      // slideshow's next step writes on it. PRESERVE_OFF=introSlideWords
      const slideWords = () => { const g = e.closest('[data-pv-gal]'), up = e.parentElement && e.parentElement.closest('[data-pv-gi]'); if (!up || !g.contains(up) || e.querySelector('[data-pv-gi],img,video,picture,iframe') || !e.textContent.trim()) return false;
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || +getComputedStyle(e).opacity < 0.9) return false;
        return l.a.every((x) => !x.pe && l.st + (x.dl || 0) + x.d * (x.n || 1) <= 3000); };
      if (e.closest('[data-pv-gal]') && !(wordsToo && slideWords()) && !(!e.closest('[data-pv-gi]') && e.querySelectorAll('[data-pv-gi]').length >= 2 && l.a.every((x) => !x.pe && x.k.every((f) => Object.keys(f).every((p) => /^(offset|easing|composite|opacity)$/.test(p)))))) continue;
      // The strip a slideshow library slides its pictures along is moved by the slideshow, never by an opening: a row
      // that plays by itself took its first step while the page opened, the step read as the strip's opening, and the
      // copy, which runs such slideshows with a script of ours (marked later, when the page is saved), was given a
      // second hand on the same strip (five of the six on Tote Label's page; its picture row that plays by itself
      // stood still; Shopify round 4, 2026-12-22). Not on Squarespace until a site check there.
      if (strips && e.matches(strips)) continue;
      // Gone on since to another look (a slideshow's next step, not an entrance): left alone.
      // (As it stands once whatever moves it right now has ended: a theme that plays a section's entrance again when the
      // page is scrolled back up had Burnside's heading 36 px on its way as this was read, so its opening was taken for
      // gone on to another look and the heading was simply there; Shopify held-back stores, 2026-12-30. The animations
      // are set to their end for the reading and put back in the same breath, so the page notices nothing.
      // PRESERVE_OFF=introMidMove)
      const last = l.a[0].k[l.a[0].k.length - 1], c0 = getComputedStyle(e); let c = c0;
      if (midMove) {
        const on = e.getAnimations().filter((a) => a.effect && /running|paused/.test(a.playState) && isFinite(a.effect.getComputedTiming().endTime)).map((a) => [a, a.currentTime]);
        if (on.length) { for (const [a] of on) a.currentTime = a.effect.getComputedTiming().endTime; c = {}; for (const p of ['opacity', 'transform', 'translate', 'scale', 'rotate', 'clipPath', 'filter', 'strokeDashoffset', ...Object.keys(last)]) c[p] = c0[p]; for (const [a, t] of on) a.currentTime = t; }
      }
      // A move written in three dimensions that leaves the part in its own plane ("translate3d(0px, 0px, 0px)") is the same
      // look as the flat matrix the browser reports for it; told apart, the opening was dropped as gone on to another look
      // and Puntaloca's words under its first photo stood still on the phone (2027-01-01). PRESERVE_OFF=introFlat3d
      const flat = (m) => flat3d && !m.is2D && !m.m13 && !m.m14 && !m.m23 && !m.m24 && !m.m31 && !m.m32 && m.m33 === 1 && !m.m34 && !m.m43 && m.m44 === 1 ? new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]).toString() : m.toString();
      const norm = (p, v) => { v = String(v == null ? '' : v).trim(); if (p === 'transform') { if (v === 'none') return 'matrix(1, 0, 0, 1, 0, 0)'; try { return flat(new DOMMatrix(v)); } catch { return v; } } return /^-?[\d.]+(px)?$/.test(v) ? String(+parseFloat(v).toFixed(2)) : v; };
      // The scroll record's look at the top is read after the page has been scrolled through and back, and a site that
      // eases its scroll effects is then a hair off the opening's end (under a pixel on The Creator Accountant; one of
      // its cards also comes back turned the other way, as on live after the first scroll). So a scroll-tied part
      // need only end in the same place and as plainly seen; its last frame is set to the look the scroll player
      // will hold, so the hand-over does not shift it.
      const near = (p) => { if (p === 'opacity') return Math.abs(parseFloat(c[p]) - parseFloat(last[p])) < 0.03; if (p !== 'transform') return false; try { const A = new DOMMatrix(c[p] === 'none' ? '' : c[p]), B = new DOMMatrix(last[p] === 'none' ? '' : last[p]); return Math.hypot(A.e - B.e, A.f - B.f) < 6; } catch { return false; } };
      const off = l.a[0].pe ? [] : Object.keys(last).filter((p) => !/^(offset|easing|composite)$/.test(p) && norm(p, c[p]) !== norm(p, last[p]));
      // (Also where the opening is two animations, one for the fade and one for the rise, as Hadrian's headline words are
      // on some loads: the scroll record had them a hair from fully seen and the copy opened with them simply there;
      // custom-built sites, round 6, 2026-12-24. PRESERVE_OFF=introTiedSplit)
      if (off.length && !(tied && (l.a.length === 1 || splitOk) && off.every(near))) continue;
      for (const p of off) last[p] = c[p];
      // The move noted alongside (see INTRO_INIT) joins as an animation of its own, where it starts and ends somewhere
      // else, none of the part's animations moves it already, and it stands at the move's end now.
      if (jsMove && l.jl && l.lk0 && !l.a[0].pe) {
        for (const [j, p] of [[1, 'transform'], [2, 'translate'], [3, 'scale'], [4, 'rotate']]) {
          const a0 = l.lk0[j], a1 = l.jl[j];
          if (norm(p, a0) === norm(p, a1) || norm(p, a1) !== norm(p, c[p]) || l.a.some((x) => x.k.some((f) => f[p] != null))) continue;
          const dl = Math.max(0, Math.round(l.j0 - 16 - l.at)), d = Math.max(16, Math.round(l.j1 - l.j0 + 16));
          l.a.push({ k: [{ offset: 0, easing: 'linear', [p]: a0 }, { offset: 1, easing: 'linear', [p]: a1 }], d, dl, e: 'cubic-bezier(0.25, 1, 0.5, 1)', n: 1, dir: 'normal', fin: 1, js: 1 });
        }
      }
      // An opening whose frames all draw the same (none to the matrix that moves nothing, in one frame) changes nothing
      // a visitor sees, but its end is written over the part when it finishes, and that outranked the part's own player:
      // fondationrilke.ch's header, which hides as the page is scrolled down, stayed at the top in the copy (Webflow
      // thread, 2026-12-25). PRESERVE_OFF=introSameDropped
      if (sameOut) {
        const norm = (p, v) => { v = String(v); if (p === 'transform') { if (v === 'none') return 'id'; try { const m = new DOMMatrix(v); return m.isIdentity ? 'id' : m.toString(); } catch { return v; } }
          if (v === 'none') return p === 'scale' ? '1' : p === 'translate' ? '0px' : p === 'rotate' ? '0deg' : v; return v; };
        const moves = (x) => { const ps = new Set(); for (const f of x.k) for (const q of Object.keys(f)) if (q !== 'offset' && q !== 'easing' && q !== 'composite' && q !== 'computedOffset') ps.add(q);
          return [...ps].some((q) => new Set(x.k.map((f) => (f[q] == null ? '' : norm(q, f[q])))).size > 1); };
        l.a = l.a.filter(moves); if (!l.a.length) continue;
      }
      const rec = { a: l.a, f: -3, st: Math.min(3000, l.st) }; e.setAttribute('data-pv-reveal', JSON.stringify(rec)); made.push([e, rec]); n++;
      // The class names of what holds it, as the opening has left them: a component that plays its opening by moving
      // from a start variant to its own (Framer: "Desktop - Start" to "Desktop", the opening a layout animation from
      // the one's sizes to the other's) can be set back to its start by later steps, and the copy then plays the
      // opening into the start's sizes (Petra Labs' four cream tiles, slid away on the live page, stayed over the hero
      // picture; held-back custom sites, 2026-12-25). Written back as the page is saved (openingsAtEnd).
      // PRESERVE_OFF=openingsLayoutKept
      // (Kept by the part, as the holders above it at each depth: a component set back to its start may be drawn anew,
      // and the holder then is another one in the same place.)
      if (layoutKept) { const up = []; for (let h = e.parentElement, i = 0; h && h !== document.body && i < 6; h = h.parentElement, i++) up.push(h.getAttribute('class') || ''); (window.__pvIntroCls ||= []).push([e, up, JSON.stringify(rec), e.getAttribute('class') || '']); }
    }
    // A page that opened behind a loading screen (capitalgroupdc.com: a logo and a counter for about three seconds, then
    // the hero heading rises in) starts its first-screen openings when the screen lifts. The copy has no loading screen
    // (it is gone by the time the page is saved), so those openings waited out its time on an empty hero while the
    // header and the rest stood there (Webflow thread, 2026-12-23). Where most openings on the first screen start late
    // (after a second), the late ones are brought forward together to start as the copy opens, keeping their stagger.
    // PRESERVE_OFF=introAfterLoader
    if (afterLoader && made.length) {
      // (The loading screen's own parts, out of the page by now, are not counted; nor need every opening be late: a
      // header detail that came in at once while the screen was up, as on capitalgroupdc.com, may stay as it was.)
      const first = made.filter(([e]) => { const r = e.getBoundingClientRect(); return r.top + scrollY >= 0 && r.top + scrollY < innerHeight && r.width && r.height; });
      const late = first.filter(([, r]) => (r.st || 0) > 1000), m = late.length ? Math.min(...late.map(([, r]) => r.st)) : 0;
      if (late.length && late.length * 3 >= first.length * 2) { const by = m - 150; for (const [e, r] of made) if ((r.st || 0) >= m) { r.st -= by; e.setAttribute('data-pv-reveal', JSON.stringify(r)); } window.__pvIntroShift = by; }
    }
    return n;
  }, [!ruleOff('introScrollTied'), otherPlatform() && !ruleOff('introNotStrips') ? '.swiper-wrapper, .slick-track, .flickity-slider, .splide__list, .glide__slides, .embla__container, .keen-slider, .owl-stage' : '', otherPlatform() && !ruleOff('introAfterLoader'), otherPlatform() && !ruleOff('introTiedSplit'), otherPlatform() && !ruleOff('introJsMove'), !ruleOff('introSameDropped'), otherPlatform() && !ruleOff('openingsLayoutKept'), otherPlatform() && !ruleOff('introSlideWords'), otherPlatform() && !ruleOff('introInstantDropped'), otherPlatform() && !ruleOff('introMidMove'), otherPlatform() && !ruleOff('introFlat3d')]).catch(() => 0);
}
// A film a visitor starts: a picture with a play button over it, and the film itself put in the page only when the
// button is pressed (a theme's "deferred media" part: the film waits in a template, or is fetched by the part). Our
// presses leave play buttons alone, so the copy kept the picture and a button that did nothing: Mini Mad Things' row
// of nine product films read as "pressing play moves it on the live page, not in the copy" on every one (Shopify
// working set, 2026-12-23). Each such button is pressed once here, late, when everything else has been recorded. Where
// a film with an address then stands in the part that held the button, the part as it was before the press (taken as
// a copy just before) goes back in the page in front of the part as it is now, which is kept hidden beside it with
// its film stopped; the copy's script (build.mjs FILM_SCRIPT) swaps the two on a press of the button and starts the
// film. Looked for only where the part says it holds a film in waiting: a custom element named for media or video,
// or a template with a film in it, so a button that opens a window is not pressed here. Returns the films' addresses.
// Not Squarespace until a site check there. PRESERVE_OFF=posterFilms
export async function posterFilms(page, prof, { max = 12 } = {}) {
  const out = { n: 0, urls: [], tried: 0 };
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  const n = await page.evaluate((max) => {
    const says = (e) => ((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.children.length > 3 ? '' : (e.textContent || '').slice(0, 60)) + ' ' + (typeof e.className === 'string' ? e.className : '')).toLowerCase();
    const waiting = (e) => { for (let n = e.parentElement, k = 0; n && n !== document.body && k < 4; n = n.parentElement, k++) { if (n.querySelector('video, iframe')) return null; if ((n.tagName.includes('-') && /media|video|film/i.test(n.tagName)) || [...n.querySelectorAll('template')].some((t) => t.content && t.content.querySelector('video'))) return n; } return null; };
    const seen = new Set(); let k = 0;
    for (const e of document.querySelectorAll('button, [role=button]')) {
      if (k >= max) break;
      const s = says(e); if (!/(^|[^a-z])play([^a-z]|$)/.test(s) || /pause|playlist/.test(s)) continue;
      if (!e.getClientRects().length || e.closest('[data-preserve-promo], [data-pv-film], [data-pv-film-on]')) continue;
      const r = e.getBoundingClientRect(); if (r.width < 12 || r.height < 12) continue;
      const w = waiting(e); if (!w || seen.has(w)) continue; seen.add(w);
      e.setAttribute('data-pv-film-b', String(k++));
    }
    return k;
  }, max).catch(() => 0);
  for (let k = 0; k < n; k++) {
    const at = await page.evaluate((k) => {
      const b = document.querySelector(`[data-pv-film-b="${k}"]`); if (!b) return null;
      b.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      if (!top || !(b.contains(top) || top.contains(b)) || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
      const anc = []; for (let n = b.parentElement; n && n !== document.body && anc.length < 4; n = n.parentElement) anc.push(n);
      window.__pvFilm = { b, anc, clones: anc.map((a) => a.cloneNode(true)), films: new Set(document.querySelectorAll('video')) };
      return { x, y };
    }, k).catch(() => null);
    if (!at) { await page.evaluate((k) => { const b = document.querySelector(`[data-pv-film-b="${k}"]`); if (b) b.removeAttribute('data-pv-film-b'); }, k).catch(() => {}); continue; }
    out.tried++;
    await sleep(150);
    if (prof === 'mobile') await page.touchscreen.tap(at.x, at.y).catch(() => {}); else await page.mouse.click(at.x, at.y).catch(() => {});
    let got = null;
    for (let t = 0; t < 12 && got === null; t++) {
      await sleep(250);
      got = await page.evaluate((k) => {
        const F = window.__pvFilm; if (!F) return null;
        const j = F.anc.findIndex((a) => [...a.querySelectorAll('video')].some((v) => !F.films.has(v) && (v.currentSrc || v.getAttribute('src') || v.querySelector('source[src]'))));
        if (j < 0) return null;
        const H = F.anc[j], C = F.clones[j], urls = [];
        // Only a part that is this one film's own: where the film came up beside other play buttons or other kept
        // films (a card's second button starting the film in the next column), copying the part would copy those too.
        if (j > 2 || H.querySelector('[data-pv-film], [data-pv-film-on]') || [...H.querySelectorAll('[data-pv-film-b]')].some((x) => x !== F.b)) return 0;
        for (const v of H.querySelectorAll('video')) {
          if (F.films.has(v)) continue;
          const u = v.currentSrc || v.src || (v.querySelector('source[src]') || {}).src || '';
          try { v.pause(); v.currentTime = 0; } catch { /* as it is */ }
          if (v.muted) v.setAttribute('muted', ''); if (v.loop) v.setAttribute('loop', ''); if (v.controls) v.setAttribute('controls', '');
          v.removeAttribute('autoplay'); v.setAttribute('playsinline', ''); v.setAttribute('preload', 'metadata'); v.setAttribute('data-pv-film-v', '');
          if (u && !v.getAttribute('src') && !v.querySelector('source[src]')) v.setAttribute('src', u);
          if (/^https?:/.test(u)) urls.push(u);
        }
        F.b.removeAttribute('data-pv-film-b');
        C.setAttribute('data-pv-film', String(k)); H.setAttribute('data-pv-film-on', String(k));
        H.setAttribute('data-pv-film-d', H.style.getPropertyValue('display')); H.style.setProperty('display', 'none', 'important');
        H.parentNode.insertBefore(C, H);
        window.__pvFilm = null;
        return urls;
      }, k).catch(() => null);
    }
    if (got === 0) { await page.evaluate((k) => { const b = document.querySelector(`[data-pv-film-b="${k}"]`); if (b) b.removeAttribute('data-pv-film-b'); window.__pvFilm = null; }, k).catch(() => {}); continue; }
    if (got) { out.n++; for (const u of got) if (!out.urls.includes(u)) out.urls.push(u); }
    else {
      // Nothing of the kind came of it: whatever the press opened instead is closed the visitor's way.
      await page.keyboard.press('Escape').catch(() => {});
      await page.evaluate((k) => { const b = document.querySelector(`[data-pv-film-b="${k}"]`); if (b) b.removeAttribute('data-pv-film-b'); window.__pvFilm = null; }, k).catch(() => {});
      await sleep(300);
    }
  }
  if (out.tried) { if (prof !== 'mobile') await parkPointer(page).catch(() => {}); await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y0).catch(() => {}); await sleep(300); }
  return out;
}

// A row that moves on by itself is saved when it is back on its first slide. The copy's row always starts there, but
// whatever else the site keeps in step with the row (the lit dot, a counter, a caption) is saved as it stood at
// that moment: Opro Mouthguards' two-slide hero was saved with its second dot lit, so the copy opened on slide one
// with dot two lit, and pressing dot one did nothing (Shopify working set, 2026-12-22). Scrolling the row back by
// hand does not tell the site's code (its dots stayed put), so the page is simply given the time to come round:
// up to one full round of the first such row on the page, 45 seconds at most. Not Squarespace until a site check.
// PRESERVE_OFF=autoRowsHome -> ms waited, or 0
export async function rowsHome(page, { maxMs = 45000 } = {}) {
  const t0 = Date.now();
  const at = () => page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-pv-scr]')) {
      let c = {}; try { c = JSON.parse(e.getAttribute('data-pv-scr')); } catch {}
      if (!(+c.auto > 0) || e.clientWidth < 50 || e.scrollWidth - e.clientWidth < 8) continue;
      return { x: Math.abs(e.scrollLeft), round: c.auto * (Math.round(e.scrollWidth / e.clientWidth) + 1) };
    }
    return null;
  }).catch(() => null);
  const first = await at(); if (!first || first.x <= 2) return 0;
  const until = t0 + Math.min(maxMs, first.round + 2000);
  while (Date.now() < until) { await sleep(120); const a = await at(); if (!a) break; if (a.x <= 2) { await sleep(350); const b = await at(); if (b && b.x <= 2) break; } }
  return Date.now() - t0;
}

export const JUMP_INIT = () => {
  for (const k of ['scrollTo', 'scroll']) {
    const f = window[k];
    window[k] = function (a, b) { return typeof a === 'number' && arguments.length >= 2 ? f.call(this, { left: a, top: b, behavior: 'instant' }) : f.apply(this, arguments); };
  }
};

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y < h + vh; y += Math.round(vh * 0.6)) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await sleep(350);
  }
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => scrollTo(0, 0));
  await sleep(1500);
}

// An entrance kept on a part that lies out of sight to the side at rest, in a row that clips it, was seen when the row
// brought that part in, not when the page was scrolled: how far up the window it stood then says nothing. Four of the
// small photos under Augustink's product were held until the page stood 73% further down and stayed blank as the row
// moved on (Shopify working set, 2026-12-29). They are shown plainly. Runs in the page. PRESERVE_OFF=revealAside
export function revealAside() {
  let n = 0;
  for (const e of document.querySelectorAll('[data-pv-reveal]')) {
    let f = 0, d = null; try { d = JSON.parse(e.getAttribute('data-pv-reveal')); f = +d.f || 0; } catch {}
    // (Nor is a part that steps from one shown look to another in a single frame coming in: a slideshow's dot changing
    // over, as Premiata's on phones, stood dimmed until the page was scrolled on.)
    if (d && f > 0.25 && Array.isArray(d.a) && d.a.length && d.a.every((x) => x.d <= 40 && x.k.every((k) => Object.keys(k).every((y) => /^(offset|easing|composite)$/.test(y) || (y === 'opacity' && +k.opacity >= 0.1))))) { e.removeAttribute('data-pv-reveal'); n++; continue; }
    if (f <= 0.25) continue; // (One that came in with its row, or as the page opened, is left.)
    const r = e.getBoundingClientRect(); if (r.width < 2) continue;
    for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (!/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)) continue;
      const q = p.getBoundingClientRect(); if (q.width > 8 && (r.left >= q.right - 1 || r.right <= q.left + 1)) { e.removeAttribute('data-pv-reveal'); n++; break; }
    }
  }
  return n;
}

// A pop-up left out of one layout is left out of the other too. Milu's newsletter window comes up ten seconds in: on the
// desktop it was seen and left out, on the phone one of our own Escape presses had shut it before anyone looked, so it was
// saved as an ordinary hidden part with the store's timer beside it, and the phone copy went dark after ten seconds with
// nothing to close (Shopify, 2027-01-01). Parts of the same name, pinned to the window and not showing now, are marked;
// not one that a recorded press opens. names = the other layout's ids -> how many. Other platforms.
// PRESERVE_OFF=promosBothLayouts
export function promosOfOther(names) {
  let n = 0;
  for (const id of names) {
    const e = document.getElementById(id); if (!e || e.closest('[data-preserve-promo],header,nav') || e.hasAttribute('data-pv-at') || e.querySelector('main,nav,header')) continue;
    if (getComputedStyle(e).position !== 'fixed' || e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    e.setAttribute('data-preserve-promo', ''); n++;
  }
  return n;
}
// Floating parts (fixed in the window, outside the site header) as a visitor finds them on arrival (gap row 120). Our
// recordings scroll the page through, and a plugin's own code can leave such a part in its scrolled look: Sander
// Martens' floating menu hides while a back-to-top button shows, and the copy, saved back at the top, kept it hidden
// (Dec 5). noteRest runs in the page before any scrolling; putRest, once the page is back at the top, gives those parts
// their classes on arrival again, and takes our "shows only further down" mark (scrollShown) off any that showed on
// arrival, since the scroll-down check ran after the site's code had hidden it. -> how many parts it put back.
export function noteRest() {
  // Whether the page itself can't scroll: a modal (a store's quick view, a lightbox) locks it with a class or style on
  // <html> or <body> while open.
  const rootLocked = () => { const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body); return /hidden|clip/.test(h.overflowY) || (/hidden|clip/.test(b.overflowY) && h.overflowY === 'visible') || b.position === 'fixed' || h.position === 'fixed'; };
  // The page as it arrived, before anything was opened (unlockRoot).
  window.__pvRootRest = { locked: rootLocked(), h: [document.documentElement.getAttribute('class'), document.documentElement.getAttribute('style')], b: [document.body.getAttribute('class'), document.body.getAttribute('style')] };
  if (!window.__pvNoStyleUnlock) window.__pvRootRest.sheets = new WeakSet(document.querySelectorAll('style,link[rel~="stylesheet"]'));
  // And how each part that reads as a slideshow's arrow stands on arrival (putArrowsRest): whether it shows, and the
  // display written on it.
  for (const b of document.querySelectorAll('[role="button"][aria-label],button[aria-label],a[aria-label]')) {
    if (!/prev|next|slide|arrow/i.test(b.getAttribute('aria-label') + ' ' + (typeof b.className === 'string' ? b.className : ''))) continue;
    b.__pvArrow0 = [getComputedStyle(b).display !== 'none', b.style.getPropertyValue('display')];
  }
  // And how a slideshow's own pause button reads (putPlayButtons).
  for (const b of document.querySelectorAll('button[aria-label],[role="button"][aria-label]')) if (/autoplay|(pause|play|stop|start)[\s_-]*(the\s*)?(slide|carousel)/i.test(b.getAttribute('aria-label') + ' ' + (b.getAttribute('class') || ''))) b.__pvPlay0 = [b.getAttribute('aria-label'), b.getAttribute('class')];
  const m = (window.__pvRest = new Map()), shown = (window.__pvRestShown = new Set());
  // (And the empty boxes in the site's top bar that take no room on arrival: putSpacers.)
  window.__pvSpacers = window.__pvNoSpacers ? [] : [...document.querySelectorAll('header *, [id*="header" i] *, [class*="header" i] *')].filter((e) => !e.firstElementChild && !/^(img|video|svg|iframe|canvas|input|br|hr|style|script|source|path)$/i.test(e.tagName) && !e.textContent.trim() && /^(0(px)?)?$/.test(e.style.height) && e.parentElement.getClientRects().length && e.getBoundingClientRect().height < 1);
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('header, [id^="preserve"]')) continue;
    const cs = getComputedStyle(e); if (cs.position !== 'fixed') continue;
    const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.5) shown.add(e);
    m.set(e, e.getAttribute('class')); for (const c of e.querySelectorAll('*')) if (!m.has(c)) m.set(c, c.getAttribute('class'));
  }
}
// A page that scrolled when it arrived but is locked when saved (Takamo, 2026-12-07: a product quick view opened
// during capture left body.ps-modal-lightbox-open, html and body overflow hidden, and the modal itself was dropped as
// a popup, so the desktop copy could not scroll). Take off what was added to <html> and <body> since arrival, one
// class or style at a time, keeping each removal that frees the page, until it scrolls again.
// A page whose scrolling is set on <body> with nothing set on the root (body{overflow-x:hidden;overflow-y:scroll}, as
// several store themes write it): the browser hands the body's setting to the window. The phone copy's sideways clip
// on the root (build.mjs CLIP_CSS) ends that, and a sticky top bar then goes away with the page. The root is marked
// so that the clip is written on <body> alone. -> whether it was marked.
export const marksBodyFlow = (prof) => prof === 'mobile' && (otherPlatform() || !ruleOff('bodyFlowAll')) && !ruleOff('bodyFlow');
export function noteBodyFlow() {
  const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body);
  const on = h.overflowX === 'visible' && h.overflowY === 'visible' && (b.overflowX !== 'visible' || b.overflowY !== 'visible');
  document.documentElement.toggleAttribute('data-pv-bodyflow', on);
  return on;
}
// What a lock that pins the page where it stood leaves behind: a theme that opens a window with a press writes "top:
// -<how far down the page was>" on <body> beside the class that pins it, and once only the class has gone, a body the
// theme places itself is drawn that far up. Little Big Bikes' desktop copy opened 2,414 px down the page, its hero out
// of reach above the window (Shopify working set, 2026-12-29). A root that is not pinned and did not arrive with such
// a "top" loses it. -> how many. PRESERVE_OFF=lockTopLeft
export function dropLockTop() {
  const r = window.__pvRootRest; if (!r) return 0;
  let n = 0;
  for (const [e, [, s0]] of [[document.documentElement, r.h], [document.body, r.b]]) {
    if (!/^-\d+(\.\d+)?px$/.test(e.style.top) || getComputedStyle(e).position === 'fixed' || /(^|;)\s*top\s*:/.test(s0 || '')) continue;
    e.style.removeProperty('top'); if (!e.getAttribute('style')) e.removeAttribute('style'); n++;
  }
  return n;
}
export function unlockRoot() {
  // Whether the page itself can't scroll: a modal (a store's quick view, a lightbox) locks it with a class or style on
  // <html> or <body> while open.
  const rootLocked = () => { const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body); return /hidden|clip/.test(h.overflowY) || (/hidden|clip/.test(b.overflowY) && h.overflowY === 'visible') || b.position === 'fixed' || h.position === 'fixed'; };
  const r = window.__pvRootRest; if (!r || r.locked || !rootLocked()) return 0;
  const tok = (v) => (v || '').split(/\s+/).filter(Boolean), undo = [];
  for (const [e, [c0, s0]] of [[document.documentElement, r.h], [document.body, r.b]]) {
    const was = new Set(tok(c0));
    for (const k of tok(e.getAttribute('class'))) if (!was.has(k) && !/^(preserve|pv-)/.test(k)) undo.push([() => e.classList.remove(k), () => e.classList.add(k)]);
    if ((e.getAttribute('style') || '') !== (s0 || '')) for (const p of ['overflow', 'overflow-y', 'overflow-x', 'position', 'top', 'height']) {
      const v = e.style.getPropertyValue(p), pr = e.style.getPropertyPriority(p);
      if (v) undo.push([() => e.style.removeProperty(p), () => e.style.setProperty(p, v, pr)]);
    }
  }
  // Or a stylesheet added since that locks the root: a cart add-on (Candy Rack) writes <style>html{overflow:hidden
  // !important}</style> for phones as its cart opens, and My Cure Store's phone copy could not be scrolled at all
  // (Shopify working set, 2026-12-28). Only one with a rule for <html> or <body> itself that stops scrolling.
  // Other platforms. PRESERVE_OFF=styleUnlock
  const locks = (rules) => [...rules].some((x) => (x.style ? /(^|[\s,>])(html|body|:root)([#.:\[][^\s,>]*)?\s*(,|$)/i.test(x.selectorText || '') && (/hidden|clip/.test(x.style.overflow + ' ' + x.style.overflowY) || x.style.position === 'fixed') : !!x.cssRules && locks(x.cssRules)));
  if (r.sheets) for (const e of document.querySelectorAll('style,link[rel~="stylesheet"]')) {
    if (r.sheets.has(e) || !e.parentNode || !e.sheet || e.sheet.disabled) continue;
    try { if (!locks(e.sheet.cssRules)) continue; } catch { continue; }
    const par = e.parentNode, mark = document.createComment(''); par.insertBefore(mark, e);
    undo.push([() => e.remove(), () => par.insertBefore(e, mark)]);
    (window.__pvUnlockMarks ||= []).push(mark);
  }
  // All off; if that frees the page, put back each one that doesn't lock it again.
  const done = () => { for (const m of window.__pvUnlockMarks || []) m.remove(); window.__pvUnlockMarks = null; };
  for (const [off] of undo) off();
  if (rootLocked()) { for (const [, on] of undo) on(); done(); return 0; }
  let n = 0;
  for (const [off, on] of undo) { on(); if (rootLocked()) { off(); n++; } }
  done();
  return n;
}
// A gallery's arrow that showed when the gallery was recorded and is hidden at the end by a "display: none" written
// on it since. A site's slider hides its "previous" arrow on the first slide and the site's own code shows it again,
// dimmed, after every tap (kintsugihealth.com's testimonials: Webflow's slider with a click handler on the window);
// something later in capture made the slider draw itself again with no tap, and the phone copy was saved without
// the arrow (held: "control-missing", working set 2026-12-25). The arrow is shown again as it was. -> how many.
// So is an arrow that showed when the page arrived (noteRest), or before the recorder pressed anything, and was
// hidden by the time the gallery had been recorded: on a fresh copy the same slider's redraw came before the
// recording (capture's small change of the window's size is enough for Webflow's slider), the arrow was noted as
// hidden and the copy was held again (2026-12-25). It gets the display it had then. PRESERVE_OFF=galleryArrowsStart
// And it runs once more as the page is saved, after pressed parts are put back home: that is the last thing that can
// write on an arrow that is also a pressed part. PRESERVE_OFF=galleryArrowsLate
// PRESERVE_OFF=galleryArrowsRest
export function putArrowsRest() {
  let n = 0;
  for (const b of document.querySelectorAll('[data-pv-gal-next],[data-pv-gal-prev]')) {
    const was = !window.__pvNoArrow0 && b.__pvArrow0;
    if ((b.__pvArrowShown !== true && !(was && was[0])) || b.style.getPropertyValue('display') !== 'none') continue;
    if (was && was[0] && was[1] && was[1] !== 'none') b.style.setProperty('display', was[1]); else b.style.removeProperty('display');
    if (getComputedStyle(b).display === 'none') { b.style.setProperty('display', 'none'); continue; }
    n++;
  }
  return n;
}
// The empty box a theme makes as tall as its top bar once the bar is held by the window, so that the page under it does
// not jump. Kerimé Ataker's theme does so as soon as the page has gone past its line of announcements; with that line
// left out it has nothing to go past, so any change of the window's width made the box 78 px tall at the very top, and
// the copy opened with an empty band under the bar (Shopify working set, 2026-12-30). A box that was empty and took no
// room when the page arrived takes none at the top of the copy, at any width. -> how many. PRESERVE_OFF=restSpacers
export function putSpacers() {
  if (scrollY > 5) return 0; let n = 0;
  // (Unless the bar is still held by the window as the page is saved: then the box is what keeps its place. The same
  // store's phone theme never lets go of the bar once it has held it, and with the box at nothing the page's opening
  // film began 70 px too high, half under the bar; 2027-01-01. PRESERVE_OFF=spacersHeld)
  const holding = (e) => { const h = parseFloat(e.style.height) || 0; return h > 0 && !!e.parentElement && [...e.parentElement.querySelectorAll('*')].slice(0, 400).some((x) => { const r = x.getBoundingClientRect(); return Math.abs(r.height - h) <= 2 && r.width >= innerWidth * 0.5 && getComputedStyle(x).position === 'fixed' && r.top < 200; }); };
  for (const e of window.__pvSpacers || []) {
    if (!e.isConnected || e.firstElementChild || e.textContent.trim()) continue;
    if (!window.__pvNoSpHeld && holding(e)) continue;
    let ws = null; try { ws = JSON.parse(e.getAttribute('data-pv-ws')); } catch {}
    if (ws && 'height' in ws) { delete ws.height; if (Object.keys(ws).some((k) => k !== '~')) e.setAttribute('data-pv-ws', JSON.stringify(ws)); else e.removeAttribute('data-pv-ws'); n++; }
    if (/^[\d.]+px$/.test(e.style.height) && parseFloat(e.style.height) > 0) { e.style.height = '0px'; n++; }
  }
  return n;
}
// A slideshow's own pause button, as it read on arrival: our recording stops the slideshow, and the button was saved as
// "play" in a copy that plays, each press turning it the wrong way round (Finishedge, on Shopify's own free theme;
// 2026-12-30). Where its press is recorded too, the recording is turned round with it. Runs in the page, at the end.
// -> how many. Other platforms. PRESERVE_OFF=playButtons
export function putPlayButtons() {
  let n = 0, acts = null; const store = document.getElementById('preserve-acts-data');
  try { acts = JSON.parse(store.textContent); } catch {}
  for (const b of document.querySelectorAll('button[aria-label],[role="button"][aria-label]')) {
    const was = b.__pvPlay0; if (!was || b.getAttribute('aria-label') === was[0]) continue;
    const id = b.getAttribute('data-pv-at'), d = id && (acts || []).find((d) => d.k === 'c' && d.t.includes(id) && (d.u || {}).again && !(d.add || []).length && d.ch[id]?.a?.['aria-label']?.[1] === was[0] && Object.values(d.ch).every((c) => Object.keys(c).every((k) => k === 'a' || k === 'c')));
    if (d) for (const [k, c] of Object.entries(d.ch)) {
      const e = document.querySelector(`[data-pv-at="${k}"]`);
      if (c.c) { if (e) { e.classList.add(...c.c[0]); e.classList.remove(...c.c[1]); } c.c.reverse(); }
      for (const a in c.a || {}) { const v = c.a[a][1]; if (e) { if (v === null) e.removeAttribute(a); else e.setAttribute(a, v); } c.a[a].reverse(); }
    } else { b.setAttribute('aria-label', was[0]); if (was[1] !== null) b.setAttribute('class', was[1]); }
    n++;
  }
  if (n && acts) store.textContent = JSON.stringify(acts);
  return n;
}
export function putRest() {
  const m = window.__pvRest; if (!m || scrollY > 5) return 0; let n = 0;
  for (const [e, c] of m) {
    if (!e.isConnected || e.getAttribute('class') === c) continue;
    const now = new Set((e.getAttribute('class') || '').split(/\s+/).filter(Boolean)), was = new Set((c || '').split(/\s+/).filter(Boolean));
    // Our own looks (entrance animations at their start, our markers) are not the site's.
    if ([...now, ...was].some((k) => /^(preserve|pv-)|^pre(Fade|Slide|Scale|Clip|Flex)$/.test(k))) continue;
    if (c === null) e.removeAttribute('class'); else e.setAttribute('class', c); n++;
  }
  for (const e of window.__pvRestShown || []) if (e.isConnected && e.hasAttribute('data-pv-scrollshow')) { e.removeAttribute('data-pv-scrollshow'); n++; }
  // The header's scroll classes (headerScroll), if the site's code left any on although the page is at the top. The site
  // header by its id first: Takamo's phone page has a list block's <header> ahead of it (Dec 8).
  const h = (window.__pvHdrDrawn || ((a, b) => (a && b && b.contains(a) ? b : a || b))(document.getElementById('header'), document.querySelector('header') || window.__pvHdrRoot || null));
  if (h && window.__pvHdrScrollTok) { const all = [h, ...h.querySelectorAll('*'), ...(window.__pvHdrOuts || [])]; for (const [i, c, t] of window.__pvHdrScrollTok) { const e = all[i]; if (!e) continue;
    if (c[0] === '@') { const k = c.indexOf('='), a = c.slice(1, k); if (e.getAttribute(a) === c.slice(k + 1)) { if (t === null || t === undefined) e.removeAttribute(a); else e.setAttribute(a, t); n++; } }
    else if (e.classList.contains(c)) { e.classList.remove(c); n++; } } }
  // Squarespace's fixed header "shrink": our header script puts it on as the page scrolls, so the copy is saved without
  // it, as the live page shows it at the top. (On Takamo's phone page the site's code had it on before the scroll pass
  // and even when the page arrived in our browser, so neither saw it change; the live page at the top has none, Dec 8.)
  if (h && document.body.classList.contains('tweak-fixed-header') && h.classList.contains('shrink') && scrollY < 10) { h.classList.remove('shrink'); n++; }
  return n;
}

// Buttons that only show once the visitor scrolls down, such as "back to top" (not crispy enough's yellow arrow,
// 2026-11-13): an owner script shows them, so the copy, saved at the top of the page, kept them hidden for good. Find
// fixed pieces hidden at the top that show further down, note how far down they show and whether clicking one takes
// the page back to the top, for our stand-in (build.mjs SCROLL_SHOW_SCRIPT).
// A theme that gives its film the browser's player bar only once the pointer comes over it or presses it (Aruwant's
// desktop film, Shopify working set, 2027-01-02): our own pointer had passed, and the copy showed the bar from the start.
// A film without the bar when the pointer first reached it is saved without it, and marked; in the copy the visitor's
// pointer brings it (FILM_BAR_SCRIPT, build.mjs). Platforms other than Squarespace. PRESERVE_OFF=filmControlsRest
export const FILM_BAR_INIT = () => { const f = (e) => { const v = e.target; if (v && v.localName === 'video' && v.__pvBar === undefined) v.__pvBar = v.hasAttribute('controls'); };
  for (const t of ['pointerover', 'mouseover', 'mouseenter', 'pointerdown', 'click']) addEventListener(t, f, true); };
export const filmBarsRest = () => { let n = 0; for (const v of document.querySelectorAll('video[controls]')) if (v.__pvBar === false) { v.removeAttribute('controls'); v.setAttribute('data-pv-bar', '1'); n++; } return n; };
// A store's "prove you are human" code comes in once one of its forms is touched, which our presses do. Its invisible
// kind shows a visitor nothing, but leaves a field for its answer, and a theme that styles every such field drew it as an
// empty white box, 120 px tall, in Steeltown Garage's newsletter form (Shopify working set, 2027-01-02). Emptied again, as
// it is before anyone touches the form. PRESERVE_OFF=quietCaptchas
export const quietCaptchas = () => { let n = 0; for (const e of document.querySelectorAll('.h-captcha[data-size="invisible"], .g-recaptcha[data-size="invisible"]')) if (e.childElementCount && e.querySelector('textarea[name$="captcha-response"]')) { e.replaceChildren(); n++; } return n; };

export async function scrollShown(page) {
  const vis = () => page.evaluate(() => {
    const out = {};
    document.querySelectorAll('[data-preserve-ss]').forEach((e) => {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      out[e.getAttribute('data-preserve-ss')] = r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.5 ? cs.display : '';
    });
    return out;
  });
  await page.evaluate(() => scrollTo(0, 0)); await sleep(600);
  const n = await page.evaluate(() => {
    let k = 0;
    for (const e of document.body.querySelectorAll('*')) {
      const cs = getComputedStyle(e);
      if (cs.position !== 'fixed' || e.closest('[data-preserve-ss]')) continue;
      if (e.querySelectorAll('*').length > 20 || e.textContent.trim().length > 40) continue;
      const r = e.getBoundingClientRect();
      // A backdrop filling most of the screen (Naughty Nancy's section backgrounds, 2026-11-28: a plugin pins each one
      // behind the page and fades it in as its section comes up) is not a button: it fades in step with the scroll,
      // which scrollLinked replays, rather than popping on.
      if (r.width * r.height > 0.5 * innerWidth * innerHeight) continue;
      if (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05) continue;
      e.setAttribute('data-preserve-ss', String(k++));
    }
    return k;
  }).catch(() => 0);
  if (!n) return [];
  const h = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const top = await vis(), found = {};
  // Where it stands and how tall it is, away and out: Skinolift's rises from under the window's edge and doubles in height
  // as it shows, and the copy's came on 100 px below the window (Shopify working set, 2027-01-01). Other platforms.
  // PRESERVE_OFF=scrollShowPlace
  const placeOn = otherPlatform() && !ruleOff('scrollShowPlace');
  const place = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-preserve-ss]')].map((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [e.getAttribute('data-preserve-ss'), { p: { transform: s.transform, translate: s.translate, height: s.height, width: s.width }, sides: { top: s.top, bottom: s.bottom, left: s.left, right: s.right }, near: [r.top + r.height / 2 > innerHeight / 2 ? 'bottom' : 'top', r.left + r.width / 2 > innerWidth / 2 ? 'right' : 'left'], out: r.bottom < 1 || r.top > innerHeight - 1 || r.right < 1 || r.left > innerWidth - 1 }]; }))).catch(() => ({}));
  const away = placeOn ? await place() : {};
  for (const y of [150, 400, 800, 1500, 2500, 3500, Math.round(h / 2)].filter((y, i, a) => y < h && (i === a.length - 1 || y < a[a.length - 1]))) {
    await page.evaluate((y) => scrollTo(0, y), y); await sleep(700);
    const v = await vis();
    for (const [k, d] of Object.entries(v)) if (d && !top[k] && !found[k]) found[k] = { y, d };
  }
  // Does clicking it take the page back to the top? (Only ones that don't lead to another page.)
  for (const k of Object.keys(found)) {
    await page.evaluate((y) => scrollTo(0, y), Math.round(h / 2)); await sleep(500);
    const edgeOn = !ruleOff('scrollShowEdge');
    if (away[k] && (away[k].out || edgeOn)) {
      let out = (await place())[k]; for (let i = 0; i < 4 && out; i++) { await sleep(250); const o = (await place())[k]; const still = JSON.stringify(o) === JSON.stringify(out); out = o; if (still) break; }
      const s = {}, px = (v) => /^-?[\d.]+px$/.test(v || '');
      if (out && !out.out) for (const [n, v] of Object.entries(out.p)) if ((away[k].out || (edgeOn && /^trans/.test(n))) && v !== away[k].p[n] && v !== 'auto' && away[k].p[n] !== 'auto') s[n] = [away[k].p[n], v]; // (one that waits outside the window; of one that waits inside it only its shift: Guests on Earth's comes up 40 px)
      // One that moves along its edge as it shows: B2B Lifelikes' rises from 10 px to 90 px above the bottom by a rule of the
      // mark that shows it, and the copy's stayed at 10 (Shopify working set, 2027-01-01). Kept as its distance from the
      // nearest edges, which holds in a window of any height. PRESERVE_OFF=scrollShowEdge
      if (edgeOn && out && !out.out) for (const n of out.near) { const v = out.sides[n], was = away[k].sides[n]; if (px(v) && px(was) && Math.abs(parseFloat(v) - parseFloat(was)) >= 2) s[n] = [was, v]; }
      if (Object.keys(s).length) found[k].s = s;
    }
    const box = await page.evaluate((k) => { const e = document.querySelector(`[data-preserve-ss="${k}"]`); const a = e.closest('a[href]'); if (a && !/^#|^javascript:/i.test(a.getAttribute('href'))) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
    if (!box) continue;
    await page.mouse.click(box.x, box.y); await sleep(1500);
    let at = await page.evaluate(() => scrollY);
    // A long page is still on its way up after that (B2B Lifelikes' phone page), and another layer over the button takes the
    // press (Guests on Earth's and Letao's did nothing in the copy, 2027-01-01): wait while it moves, and press the button
    // itself, or the one inside it, where nothing moved. Other platforms. PRESERVE_OFF=scrollShowWait
    if (at >= 40 && otherPlatform() && !ruleOff('scrollShowWait')) {
      const from = Math.round(h / 2), rise = async () => { for (let i = 0; i < 12 && at >= 40; i++) { await sleep(400); const y = await page.evaluate(() => scrollY); if (y >= at) break; at = y; } };
      if (at < from - 40) await rise();
      else { await page.evaluate((k) => { const e = document.querySelector(`[data-preserve-ss="${k}"]`); (e.querySelector('button, a[href^="#"], [role="button"]') || e).click(); }, k).catch(() => {}); await sleep(600); at = await page.evaluate(() => scrollY); if (at < from - 40) await rise(); }
    }
    if (at < 40) found[k].top = 1;
  }
  await page.evaluate(([found, leaving]) => {
    for (const [k, f] of Object.entries(found)) { const e = document.querySelector(`[data-preserve-ss="${k}"]`); if (!e) continue; e.setAttribute('data-pv-scrollshow', JSON.stringify(f));
      // One that leaves as the page opens (Steeltown Garage's shrinks to nothing) had that saved as its way in: the copy
      // played it, the part stayed away for good, and how it comes and goes was not recorded either, as a part with an
      // entrance is passed over there (Shopify working set, 2027-01-02). PRESERVE_OFF=leavingOpening
      if (leaving) try { const o = JSON.parse(e.getAttribute('data-pv-reveal') || 'null'), out = (k) => +k.opacity === 0 || /scale(3d)?\(0(,|\))|matrix\(0, 0, 0, 0/.test(k.transform || ''); if (o && o.f <= -2 && o.a.some((x) => out(x.k[x.k.length - 1]) && !out(x.k[0]))) e.removeAttribute('data-pv-reveal'); } catch {} }
    document.querySelectorAll('[data-preserve-ss]').forEach((e) => e.removeAttribute('data-preserve-ss'));
    scrollTo(0, 0);
  }, [found, otherPlatform() && !ruleOff('leavingOpening')]);
  await sleep(600);
  return Object.values(found);
}

// Where a view timeline counts from can be set by the page ("inset") or left to the browser, and the browser only
// ever tells where the timeline ends up. Browsers differ on the left-alone case (the one the tests and the runner use
// counts from the window's edges; newer ones count from the page's scroll padding), so what the page asked for is
// noted as each timeline is made, before the page's scripts run, and markViewTimelines passes it on as asked: nothing
// said ("none") or "auto" said outright, which that same older browser does not treat alike. Each visitor's browser
// then does in the copy what it would do on the live page.
export const VIEW_INIT = () => {
  const VT = window.ViewTimeline; if (!VT || window.__pvViewInset) return;
  const asked = new WeakMap();
  window.ViewTimeline = class ViewTimeline extends VT { constructor(o) { super(o); try { asked.set(this, o && o.inset != null ? String(o.inset) : ''); } catch (e) {} } };
  window.__pvViewInset = (t) => asked.get(t);
};
// Animations tied to the scroll by the browser itself (scroll-driven animations: a view or scroll timeline handed to
// element.animate). Squarespace's block animations set to "on scroll" work this way (Air Skydiving Club, 2026-12-03: a
// badge that turns twice as its section passes, words that slide sideways, a plane that crosses the page). The page's
// script makes them, the copy drops that script, and nothing moved: scrollLinked (below) watches for style attributes
// being rewritten, which these never do. The browser holds each one exactly (its keyframes, how often it repeats, which
// stretch of the element's way through the window it covers), so read that instead of sampling: marked on the element
// (data-pv-view) for our stand-in (build.mjs VIEW_FX_SCRIPT), which makes the same animation again. Animated custom
// properties only blend when the page's script has registered their type; that registration goes with the script, so
// note each one's type, starting value and whether children inherit it. Ones a stylesheet declares
// (animation-timeline) stay with the stylesheet and are not touched. Touches nothing on the page.
export async function markViewTimelines() {
  const VT = window.ViewTimeline, ST = window.ScrollTimeline;
  if (!VT || !ST) return 0;
  const rootEl = document.scrollingElement || document.documentElement;
  const point = (r, name, d) => {
    if (r == null || r === 'normal') return [name, d, '%'];
    const o = r.offset;
    if (o == null) return [r.rangeName || name, d, '%'];
    if (o.unit === 'percent') return [r.rangeName || name, o.value, '%'];
    if (o.unit === 'px') return [r.rangeName || name, o.value, 'px'];
    return null;
  };
  const kind = (vals) => vals.every((v) => /^-?[\d.]+(e-?\d+)?$/.test(v)) ? '<number>' : vals.every((v) => /^-?[\d.]+(e-?\d+)?(deg|rad|grad|turn)$/.test(v)) ? '<angle>' : vals.every((v) => /^-?[\d.]+(e-?\d+)?(px|%|r?em|v[wh]|vmin|vmax|ch|ex)?$/.test(v)) ? '<length-percentage>' : vals.every((v) => /^-?[\d.]+(e-?\d+)?m?s$/.test(v)) ? '<time>' : '*';
  const inherits = (name, val) => { const a = document.createElement('div'), b = document.createElement('div'); a.appendChild(b); a.style.cssText = 'position:absolute;visibility:hidden'; a.style.setProperty(name, val); document.body.appendChild(a); const r = getComputedStyle(b).getPropertyValue(name).trim() === getComputedStyle(a).getPropertyValue(name).trim(); a.remove(); return r; };
  const by = new Map(), probes = []; let subj = 0, n = 0;
  // Animations that run on the clock and start over when they end: Squarespace's block animations set to "Loop"
  // (Kosa, 2026-12-05: stickers that spin, pulse and swing all the time). The page's script plays each one once and
  // starts it again as it finishes, so the browser holds a single play. Which running ones are loops is seen by moving
  // each to just before its end and looking a moment later: a loop has started again from the beginning (one ending
  // for good has stopped). Ones the browser repeats by itself (a repeat count of for ever) are loops already.
  // The page pauses a loop while its block is out of the window and starts the next round only once the block is back
  // in it (Kosa's teal star, just below the first screen, stood still in the copy). So each paused one is brought into
  // the window and looked at the same way there, one at a time, and the page is scrolled back where it was after.
  const plain = (a) => a.effect instanceof KeyframeEffect && a.effect.target && !a.effect.pseudoElement && a.constructor.name === 'Animation' && a.timeline instanceof DocumentTimeline;
  const loops = new Set();
  {
    const timed = (a) => { const t = a.effect.getTiming(); return typeof t.duration === 'number' && t.duration >= 200 && t.duration <= 60000 && !t.delay && !t.endDelay; };
    const toEnd = (a) => { const t = a.effect.getTiming(); try { a.currentTime = t.duration * t.iterations - 40; } catch {} };
    const restarted = (el) => el.getAnimations().find((b) => plain(b) && b.playState === 'running' && b.currentTime != null && b.currentTime < 280);
    const all = document.getAnimations().filter((a) => plain(a) && timed(a));
    const cand = all.filter((a) => a.playState === 'running');
    for (const a of cand) { if (!isFinite(a.effect.getTiming().iterations)) loops.add(a); else toEnd(a); }
    if (cand.length > loops.size) {
      await new Promise((r) => setTimeout(r, 300));
      for (const a of cand) { if (loops.has(a)) continue; const again = restarted(a.effect.target); if (again) loops.add(again); }
    }
    const paused = all.filter((a) => a.playState === 'paused' && isFinite(a.effect.getTiming().iterations) && a.effect.target.isConnected).slice(0, 30);
    if (paused.length) {
      const sx = scrollX, sy = scrollY;
      for (const a of paused) {
        const el = a.effect.target, ct = a.currentTime;
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 250));
        const cur = el.getAnimations().find((b) => plain(b) && b.playState === 'running') || null;
        if (!cur) continue;
        toEnd(cur);
        await new Promise((r) => setTimeout(r, 300));
        const again = restarted(el);
        if (again) loops.add(again);
        else if (cur === a) try { a.pause(); a.currentTime = ct; } catch {}
      }
      scrollTo(sx, sy);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  for (const a of loops) {
    const fx = a.effect, el = fx.target, t = fx.getTiming();
    if (!el.isConnected || el.closest('[data-pv-gal]')) continue;
    const kf = fx.getKeyframes().map((k) => { const o = {}; for (const p in k) if (p !== 'computedOffset' && p !== 'composite') o[p] = k[p]; if (o.offset == null) o.offset = k.computedOffset; return o; });
    if (kf.length < 2) continue;
    const c = { k: kf, t: { it: 0, dir: t.direction, ease: t.easing, fill: 'both', is: t.iterationStart || 0 }, tl: 'time', d: t.duration };
    const reg = {};
    for (const p of Object.keys(kf[0])) {
      if (!p.startsWith('--')) continue;
      const init = getComputedStyle(document.documentElement).getPropertyValue(p).trim();
      if (!init) continue;
      const vals = kf.map((k) => String(k[p] ?? init).trim()), other = vals.find((v) => v !== init);
      reg[p] = [kind([init, ...vals]), other != null && inherits(p, other) ? 1 : 0, init];
    }
    if (Object.keys(reg).length) c.reg = reg;
    if (!by.has(el)) by.set(el, []);
    by.get(el).push(c); n++;
  }
  for (const a of document.getAnimations()) {
    const fx = a.effect, tl = a.timeline;
    if (!fx || !(fx instanceof KeyframeEffect) || !fx.target || fx.pseudoElement || a.constructor.name !== 'Animation') continue;
    const view = tl instanceof VT; if (!view && !(tl instanceof ST)) continue;
    if (!view && tl.source && tl.source !== rootEl && tl.source !== document.documentElement) continue;
    const el = fx.target, t = fx.getTiming();
    if (!isFinite(t.iterations) || !el.isConnected || el.closest('[data-pv-gal]')) continue;
    const rs = point(a.rangeStart, view ? 'cover' : null, 0), re = point(a.rangeEnd, view ? 'cover' : null, 100);
    if (!rs || !re) continue;
    const kf = fx.getKeyframes().map((k) => { const o = {}; for (const p in k) if (p !== 'computedOffset' && p !== 'composite') o[p] = k[p]; if (o.offset == null) o.offset = k.computedOffset; return o; });
    if (kf.length < 2) continue;
    const c = { k: kf, t: { it: t.iterations, dir: t.direction, ease: t.easing, fill: t.fill === 'auto' ? 'both' : t.fill, is: t.iterationStart || 0 }, tl: view ? 'view' : 'scroll', ax: tl.axis || 'block', rs, re };
    if (view) {
      const sj = tl.subject; if (!sj || !sj.isConnected) continue;
      if (sj !== el) { if (!sj.hasAttribute('data-pv-view-subj')) sj.setAttribute('data-pv-view-subj', String(++subj)); c.sj = sj.getAttribute('data-pv-view-subj'); }
      // A timeline can count from lines set in from the window's edges, and the browser only tells where it ends up
      // starting and ending. Ask the browser where a timeline on the same box with no insets would start and end
      // (probes, read below once the browser has laid them out) and take the difference.
      c.probe = probes.length; probes.push({ tl, zero: new VT({ subject: sj, axis: c.ax, inset: '0px' }) });
    }
    const reg = {};
    for (const p of Object.keys(kf[0])) {
      if (!p.startsWith('--')) continue;
      const init = getComputedStyle(document.documentElement).getPropertyValue(p).trim();
      if (!init) continue;  // not registered on the live page either: it jumps there too
      const vals = kf.map((k) => String(k[p] ?? init).trim()), other = vals.find((v) => v !== init);
      reg[p] = [kind([init, ...vals]), other != null && inherits(p, other) ? 1 : 0, init];
    }
    if (Object.keys(reg).length) c.reg = reg;
    if (!by.has(el)) by.set(el, []);
    by.get(el).push(c); n++;
  }
  if (probes.length) await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const V = rootEl.clientHeight, cs = getComputedStyle(rootEl), p1 = parseFloat(cs.scrollPaddingTop) || 0, p2 = parseFloat(cs.scrollPaddingBottom) || 0;
  for (const [el, list] of by) {
    for (const c of list) {
      if (c.probe == null) continue;
      const { tl, zero } = probes[c.probe]; delete c.probe;
      const so = tl.startOffset, eo = tl.endOffset, s0 = zero.startOffset, e0 = zero.endOffset;
      if (!so || !eo || !s0 || !e0 || so.unit !== 'px' || eo.unit !== 'px' || s0.unit !== 'px' || e0.unit !== 'px') continue;
      const i1 = e0.value - eo.value, i2 = so.value - s0.value;  // from the top edge, from the bottom edge
      // Left to the browser ("auto"), the lines sit at the page's scroll padding, whatever that is at each width.
      const asked = window.__pvViewInset && window.__pvViewInset(tl);
      if (asked === '') c.ins = 'none';
      else if (asked != null ? /^\s*auto(\s+auto)?\s*$/.test(asked) : (p1 || p2) && Math.abs(i1 - p1) < 1.5 && Math.abs(i2 - p2) < 1.5) c.ins = 'auto';
      else if (Math.abs(i1) > 1.5 || Math.abs(i2) > 1.5) c.ins = [Math.round(i1 / V * 1e4) / 100, Math.round(i2 / V * 1e4) / 100];
    }
    el.setAttribute('data-pv-view', JSON.stringify(list));
    // Animated custom properties do nothing by themselves: a rule of the page turns them into a look (Squarespace
    // adds each animation's turn, shift and size to the block's resting ones in one transform). The copy's styles are
    // rewritten as plain values (own-css.mjs), which would freeze that rule where it stood, so keep the formula with
    // the element: the declarations that read an animated property, with every other variable filled in.
    const names = new Set(list.flatMap((c) => Object.keys(c.k[0]).filter((p) => p.startsWith('--'))));
    if (!names.size) continue;
    const uses = {}, imp = {}, ecs = getComputedStyle(el);
    const take = (style) => { for (const prop of style) { if (prop.startsWith('--')) continue; const v = style.getPropertyValue(prop); if (!v.includes('var(') || ![...names].some((nm) => v.includes(nm))) continue; const pri = style.getPropertyPriority(prop) === 'important'; if (imp[prop] && !pri) continue; uses[prop] = v; imp[prop] = pri; } };
    const walk = (rules) => { for (const r of rules) { if (r.style && r.selectorText) { if (![...names].some((nm) => r.cssText.includes(nm))) continue; let hit = false; try { hit = el.matches(r.selectorText); } catch {} if (hit) take(r.style); } else if (r.cssRules && (!r.media || matchMedia(r.media.mediaText).matches)) walk(r.cssRules); } };
    for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch { continue; } walk(rs); }
    take(el.style);
    for (const prop in uses) uses[prop] = uses[prop].replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, nm, fb) => names.has(nm) ? `var(${nm})` : (ecs.getPropertyValue(nm).trim() || (fb || '').trim() || m));
    if (Object.keys(uses).length) el.setAttribute('data-pv-view-use', JSON.stringify(uses));
  }
  return n;
}

// Effects tied to the scroll position (2026-11-16: not crispy enough's piece that turns as you scroll, a plugin running
// GSAP's ScrollTrigger; any script that moves, turns, scales or fades something in step with the scroll): the owner's
// script is dropped, so the copy froze it where it sat at the top of the page. Find what such scripts move by watching
// which elements get their style rewritten while we scroll, then sample each one's transform and opacity at scroll
// positions down the page. Keep only those whose look depends on the scroll position alone: the same at a position
// whether you arrive there or wait there (not running on a timer) and when you come back up to it (not a one-time
// reveal). Positions are kept relative to the element's box's top, so our stand-in (build.mjs SCROLL_FX_SCRIPT) can
// replay them at any width.
// A scroll effect whose settings the page carries as data, read instead of sampled. Some add-ons write each effect's
// settings beside the page (a marker element naming the block, with its settings in data-config): where in the window
// the effect starts, holds and ends, and the start, middle and end amount of each kind (up or down in window heights,
// sideways in window widths, a turn in degrees), with other amounts for narrower windows. Measured on two live sites
// (2026-12-14): the piece follows the centre of its block through the window in straight lines between those places.
// The sampled record (scrollLinked) holds the look in pixels at the capture window's size, so a visitor with another
// window got the wrong travel and the wrong start; the settings give the same rule at any size (build.mjs
// SETTINGS_FX_SCRIPT). Only adds to the sampled record: a block whose settings hold anything not measured (a blur, an
// unknown kind) keeps the sampled one. Run after scrollLinked.
export function markSettingsScroll() {
  let n = 0;
  const lims = (() => { for (const sc of document.querySelectorAll('script:not([src])')) { const m = /\[\{"id":"1","value":"(\d+)"\},\{"id":"2","value":"(\d+)"\},\{"id":"3","value":"(\d+)"\}\]/.exec(sc.textContent || ''); if (m) return [+m[1], +m[2], +m[3]]; } return null; })();
  for (const m of document.querySelectorAll('[data-subject][data-config]')) {
    let c, box;
    try { c = JSON.parse(atob(m.getAttribute('data-config'))); box = document.querySelector(m.getAttribute('data-subject')); } catch { continue; }
    if (!box || !c || !Array.isArray(c.t) || !Array.isArray(c.e) || !c.e.length) continue;
    const num = (v) => typeof v === 'number' && Number.isFinite(v), ids = (l) => l.every((x) => [0, 1, 2, 3].includes(+x.id)) && l.some((x) => +x.id === 0);
    if (!ids(c.t) || !c.t.every((t) => Array.isArray(t.t) && t.t.length === 4 && t.t.every(num) && t.t[0] <= t.t[1] && t.t[1] <= t.t[2] && t.t[2] <= t.t[3])) continue;
    if (!c.e.every((e) => ['v', 'h', 'r'].includes(e.id) && Array.isArray(e.p) && e.p.length === 3 && e.p.every((l) => Array.isArray(l) && l.length && ids(l) && l.every((x) => num(x.value))))) continue;
    if ((c.t.length > 1 || c.e.some((e) => e.p.some((l) => l.length > 1))) && !lims) continue;
    // The piece the effect moves: the one the sampler found moving in the block, or the one whose own style holds the move.
    const el = [box, ...box.querySelectorAll('*')].find((x) => x.hasAttribute('data-pv-scroll')) || [box, ...box.querySelectorAll('*')].find((x) => /translate[XY]\([^)]*v[hw]\)|rotateZ\(/.test(x.getAttribute('style') || ''));
    if (!el || el.hasAttribute('data-pv-sfx')) continue;
    box.setAttribute('data-pv-sfx-box', '');
    el.setAttribute('data-pv-sfx', JSON.stringify({ t: c.t.map((t) => ({ id: +t.id, t: t.t })), e: c.e.map((e) => ({ id: e.id, p: e.p.map((l) => l.map((x) => ({ id: +x.id, v: x.value }))) })), w: lims || [] }));
    n++;
  }
  return n;
}

export async function scrollLinked(page) {
  if (otherPlatform() && !ruleOff('scrollCovered')) await page.evaluate(() => { window.__pvSlCover = 1; }).catch(() => {}); else await page.evaluate(() => { delete window.__pvSlCover; }).catch(() => {});
  if (ruleOff('trackRuleBox')) await page.evaluate(() => { window.__pvNoRuleBox = 1; }).catch(() => {});
  if (ruleOff('scrollWidthHeight')) await page.evaluate(() => { window.__pvNoScrollBoth = 1; }).catch(() => {});
  if (ruleOff('scrollClipShare')) await page.evaluate(() => { window.__pvNoClipShare = 1; }).catch(() => {});
  await page.evaluate((v) => { window.__pvClipRound = v; }, otherPlatform() && !ruleOff('scrollClipRound')).catch(() => {});
  await page.evaluate((v) => { window.__pvClipCorners = v; }, otherPlatform() && !ruleOff('scrollClipCorners')).catch(() => {});
  // With the pointer on nothing. The step before leaves it where it last pressed or dragged, and as the page scrolls
  // under it each part it passes over counts as pointed at: pictures that fade in under the mouse were written down as
  // fading in at that place of the scroll, and the copy swapped a resting picture for one of them part-way down the
  // page (first-copy fix, 2026-12-22). Past the window's bottom right corner no part is pointed at, and the page is
  // not told the pointer left through the top, which some pages take as "about to leave".
  if (!ruleOff('scrollPointerOff')) { const vp = page.viewportSize(); if (vp) { await page.mouse.move(vp.width + 50, vp.height + 50).catch(() => {}); await sleep(300); } }
  await page.evaluate(() => {
    window.__pvSL = new Set();
    window.__pvSLo = new MutationObserver((ms) => { for (const m of ms) if (m.target.nodeType === 1) window.__pvSL.add(m.target); });
    window.__pvSLo.observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
  });
  const { H, vh } = await page.evaluate(() => ({ H: document.documentElement.scrollHeight - innerHeight, vh: innerHeight }));
  const step = Math.max(100, Math.round(vh / 4));
  const ys = []; for (let y = 0; y < H; y += step) ys.push(y); ys.push(Math.max(0, H));
  // Each one's size is noted on the way down, its largest: a part the page's code hides once its section is passed
  // (Zipline's pinned "drone journey", set to display none at the end of its 10,800 px run, lines and all) had no
  // size where the size was read, at the foot of the page, and was passed over; the copy showed several screens of
  // empty background where live brings its lines in (custom-built sites, round 5, 2026-12-23). PRESERVE_OFF=scrollSizeSeen
  const sizeSeen = !ruleOff('scrollSizeSeen');
  const noteSize = () => page.evaluate(() => { let k = 0; for (const e of window.__pvSL) { if (++k > 1500) break; if (!e.isConnected) continue; const r = e.getBoundingClientRect(); const s = e.__pvSz || (e.__pvSz = [0, 0]); if (r.width > s[0]) s[0] = r.width; if (r.height > s[1]) s[1] = r.height; } }).catch(() => {});
  // (How each piece looks at each place is noted too: see the order of the pieces below.)
  const lookFirst = otherPlatform() && !ruleOff('scrollLookFirst');
  // And on every platform the looks are noted for the count below: past the sixtieth piece, one whose look was seen
  // to change on the walk down is still taken, up to two hundred. A page with three sections of words that drift in
  // as it scrolls had the first two take all sixty places, and the third section's eighteen words, saved see-through
  // and never looked at, stayed so: a whole screen of the copy stood blank where live brings its text in (Jeremy's
  // review of spot check 4, 2026-12-24, gap row 286). The first sixty are chosen as before. PRESERVE_OFF=scrollMoversPast
  const moversPast = !ruleOff('scrollMoversPast');
  const noteLook = () => page.evaluate(() => { let k = 0; { const h = document.documentElement; (h.__pvNv || (h.__pvNv = new Set())).add([...h.style].filter((p) => p.startsWith('--')).map((p) => p + ':' + h.style.getPropertyValue(p)).join(';')); } for (const e of window.__pvSL) { if (++k > 1500) break; if (!e.isConnected) continue; const c = getComputedStyle(e); (e.__pvLs || (e.__pvLs = new Set())).add(c.transform + '|' + c.opacity + '|' + c.translate + '|' + c.scale + '|' + c.rotate); (e.__pvNv || (e.__pvNv = new Set())).add([...e.style].filter((p) => p.startsWith('--')).map((p) => p + ':' + e.style.getPropertyValue(p)).join(';')); } }).catch(() => {});
  // A script may also move a part by holding an animation still and setting its place in time from the scroll
  // position (the Web Animations way, as Motion's scroll() does): no style is rewritten, so the watch above never
  // sees the part. Hikeep's copyright line slides up 40 px into place over the last stretch of the page, and the
  // copy had it in place all the way down (Shopify round 5, 2026-12-26). A part whose held animation stands at
  // another time than it did at the place before is watched too. Other platforms. PRESERVE_OFF=scrollHeldAnims
  const heldAnims = otherPlatform() && !ruleOff('scrollHeldAnims');
  const noteHeld = () => page.evaluate(() => { for (const a of document.getAnimations()) { const e = a.effect && a.effect.target; if (!e || e.nodeType !== 1 || a.playState !== 'paused' || (a.effect.pseudoElement)) continue; const t = +a.currentTime || 0; if (a.__pvT != null && Math.abs(a.__pvT - t) > 0.5 && document.body.contains(e)) window.__pvSL.add(e); a.__pvT = t; } }).catch(() => {});
  // (What each part's named values read before the walk: one that has run its course by the second look, a name that
  // fades out over the first 170 px, changed before its part was ever noted.)
  await page.evaluate(() => { for (const e of [document.documentElement, document.body, ...document.querySelectorAll('[style*="--"]')]) e.__pvNv0 = [...e.style].filter((p) => p.startsWith('--')).map((p) => p + ':' + e.style.getPropertyValue(p)).join(';'); }).catch(() => {});
  for (const y of ys) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(120); if (heldAnims) await noteHeld(); if (sizeSeen) await noteSize(); if (lookFirst || moversPast) await noteLook(); }
  // (Named values that never changed on the walk down, though, are the site's settings and not a scroll effect: a Framer
  // page writes its font and text colours as named values on every line of text, and redraws them as it scrolls.
  // Sully's 135 lines of text went first and filled every place, and the customer-story film that grows to full width
  // as you scroll was never looked at; the copy kept it small (custom-built sites, round 8, 2026-12-24). Those go with
  // the rest; a part first seen too late to have been watched still goes first. Other platforms only.
  // PRESERVE_OFF=scrollNamedChanged)
  const namedMoved = lookFirst && !ruleOff('scrollNamedChanged');
  const n = await page.evaluate(([sizeSeen, inSlides, lookFirst, namedMoved, moversPast, alikeMore, alikeAll, ownTurns, varUsers]) => {
    const hasNamed = (e) => [...e.style].some((p) => p.startsWith('--')) && (!namedMoved || !e.__pvNv || e.__pvNv.size > 1);
    window.__pvSLo.disconnect();
    // A piece the site's code hands named values as the page scrolls ("--clip-top: 120px" written on it, its own
    // stylesheet doing the rest) changes the look of what is inside it without touching those parts: a picture that
    // grows out of a small window and a film that fades up inside it were never looked at, and the copy's opening
    // section stood empty (spot check 4, 2026-12-18). What sits one or two levels inside such a piece is looked at
    // too, a few of them, beyond the usual count; those that do not change down the page are dropped as always.
    const inner = new Set();
    // Each such piece gets a turn before any gets a second: with the first pieces on the page taking all sixteen
    // places, the picture inside a later one (the photo in the line of text) was never looked at.
    const turns = [];
    for (const e of window.__pvSL) {
      if (!e.isConnected || !hasNamed(e)) continue;
      let c = 0; const mine = [];
      for (const d of e.querySelectorAll(':scope > *, :scope > * > *')) { if (c >= 8 || (window.__pvNoClipShare && inner.size >= 16)) break; if (window.__pvSL.has(d) || inner.has(d) || mine.includes(d)) continue; const r = d.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue; if (window.__pvNoClipShare) inner.add(d); else mine.push(d); c++; }
      turns.push(mine);
    }
    for (let j = 0; j < 8 && inner.size < 16; j++) for (const mine of turns) { if (inner.size >= 16) break; if (mine[j] && !inner.has(mine[j])) inner.add(mine[j]); }
    // And wherever it sits, the part whose own rule reads such a value: a theme writes "--scroll-away-opacity" on <body>
    // and only the store's name in its header takes its opacity from it, many levels down and inside the header, which
    // is otherwise left to its own recorder. Hazlewood's phone page kept half the name showing above the pinned bar
    // (Shopify held-back run 2, 2026-12-27). The names that changed on the way down are looked up in the page's rules,
    // and up to sixteen parts those rules dress are looked at. Other platforms only. PRESERVE_OFF=scrollVarUsers
    const ruled = new Set();
    if (varUsers) {
      const LOOK = /^(opacity|transform|translate|scale|rotate|clip-path|filter)$/, carriers = [];
      for (const e of [document.documentElement, ...window.__pvSL]) {
        if (!e.isConnected || !e.__pvNv) continue;
        const vals = new Set([e.__pvNv0 || '', ...e.__pvNv]); if (vals.size < 2) continue;
        const by = new Map(); for (const v of vals) for (const one of v.split(';')) { const c = one.indexOf(':'); if (c > 0) (by.get(one.slice(0, c)) || by.set(one.slice(0, c), new Set()).get(one.slice(0, c))).add(one.slice(c + 1)); }
        const names = [...by].filter(([n, vs]) => vs.size > 1 || ![...vals].every((v) => (';' + v).includes(';' + n + ':'))).map(([n]) => n); if (names.length) carriers.push([e, names]);
      }
      const walk = (rules) => { for (const r of rules) {
        if (r.media && !matchMedia(r.media.mediaText).matches) continue;
        if (r.selectorText && r.style && !/::|:(hover|focus|active)/.test(r.selectorText) && r.cssText.includes('var(--')) for (const [e, names] of carriers) {
          if (ruled.size >= 16) return;
          if (![...r.style].some((p) => LOOK.test(p) && names.some((n) => new RegExp('var\\(\\s*' + n + '\\s*[,)]').test(r.style.getPropertyValue(p))))) continue;
          let l = []; try { l = document.querySelectorAll(r.selectorText); } catch {}
          for (const d of l) { if (ruled.size >= 16) break; if (d === document.body || d === document.documentElement || d === e || !e.contains(d) || window.__pvSL.has(d)) continue; const q = d.getBoundingClientRect(); if (q.width >= 8 && q.height >= 8) ruled.add(d); }
        }
        if (r.cssRules && r.cssRules.length && ruled.size < 16) walk(r.cssRules);
      } };
      if (carriers.length) for (const sh of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) { let rs = null; try { rs = sh.cssRules; } catch {} if (rs) walk(rs); }
      for (const d of ruled) inner.add(d);
    }
    let k = 0, kin = 0, alike = 0; const kinds = new Map();
    const kindOf = (e) => e.tagName + '.' + (typeof e.className === 'string' ? (alikeAll ? e.className.replace(/\d+(?=\s|$)/g, '#') : e.className) : '');
    // (How many pieces of each kind are wide enough to count by themselves: a thin letter is taken where two such are.)
    const wide = new Map(); if (alikeAll && alikeMore) for (const e of window.__pvSL) { if (!e.isConnected) continue; const r = e.getBoundingClientRect(); if (r.width >= 8 && r.height >= 8) { const q = kindOf(e); wide.set(q, (wide.get(q) || 0) + 1); } }
    // The pieces that carry named values go first: on a page with many moving words they came after the sixtieth and
    // were never looked at, so the picture window they open stayed shut (same site, fresh copy, 2026-12-19).
    const named = [...window.__pvSL].filter((e) => e.isConnected && hasNamed(e));
    // Then those whose look was seen to change on the walk down: a page whose script rewrites the style of many parts
    // as it scrolls (Pluto's countdown figures and labels, a Framer site) had sixty of those taken first, and the
    // pictures and cards that rise into place as you scroll, eased by its script, were never looked at; the copy held
    // them all 128 px low (custom-built sites, round 7, 2026-12-24). Other platforms only. PRESERVE_OFF=scrollLookFirst
    const rest = [...window.__pvSL].filter((e) => !named.includes(e)), moves = (e) => lookFirst && e.__pvLs && e.__pvLs.size > 1;
    for (const e of [...named, ...rest.filter(moves), ...rest.filter((e) => !moves(e)), ...inner]) {
      if (!e.isConnected) continue;
      // (Past the sixty, more of a kind already taken: a headline split into letters that each brighten as the page
      // scrolls (Tarakshlaw's 133 letters, a Webflow site) had sixty brighten in the copy and the rest stay dim; the walk
      // down saw them unchanged, so the rule for parts seen moving did not take them. Up to 240 more parts of the same tag
      // and class as two taken. Other platforms only. PRESERVE_OFF=scrollAlikeMore)
      // (Letters that each carry a number in their class name are of one kind all the same, the thin ones count too,
      // and a text may run past three hundred of them: MobilityLab's paragraph, split by a script into 311 letters named
      // "gsap_split_letter36" and so on, had its first sixty brighten in the copy, less every i and l among them, and
      // the rest stay dim (Webflow held-back set, 2026-12-25). The number is left out of the kind, a piece of a kind
      // already taken twice may be as thin as a letter, and up to 440 are taken. PRESERVE_OFF=scrollAlikeAll)
      const kind = kindOf(e);
      if (inner.has(e)) { if (kin >= 16 && !ruled.has(e)) continue; } else if (k - kin >= 60 && !(moversPast && k - kin < 200 && e.__pvLs && e.__pvLs.size > 1) && !(alikeMore && (kinds.get(kind) || 0) >= 2 && alike < (alikeAll ? 440 : 240))) continue;
      if (e.hasAttribute('data-pv-view')) continue;
      // Not the page itself: a smooth-scrolling library names it while it scrolls (Lenis puts "lenis-scrolling" on <html>),
      // which read as every piece sitting inside a scrolling band, and no scroll effect on such a page was recorded
      // (two cards that fade in as they come up stayed hidden on a phone copy, Webflow held-back run, 2026-12-11).
      { const own = e.closest('[data-pv-dir], header, [data-pv-gal], [data-pv-pointer], [data-pv-scrollshow], .user-items-list-carousel, .gallery-reel, .gallery-slideshow, [class*="marquee"], [class*="scrolling"]'); // Nor a <header> used for a whole hero section, taller than the window (aPear's tilted wall of project shots
        // that straightens as you scroll, saved part-way and lying over the headline; held-back run 2, 2026-12-11).
        const hero = own && own.tagName === 'HEADER' && own.offsetHeight > innerHeight && !/fixed|sticky/.test(getComputedStyle(own).position);
        // (Nor a part inside one of a gallery's own slides that moves as the page scrolls: a picture that drifts within
        // its card was passed over because the card is a slide of a phone-only slider (Group1's drifting pictures, on
        // the phone only, a Webflow working-set site, 2026-12-23). The gallery's own rows and slides stay its own.
        // Other platforms only. PRESERVE_OFF=scrollInSlides)
        const inSlide = inSlides && own && own.hasAttribute('data-pv-gal') && !e.hasAttribute('data-pv-gi') && !e.hasAttribute('data-pv-gal') && (() => { const gi = e.parentElement && e.parentElement.closest('[data-pv-gi]'); return !!gi && own.contains(gi) && !gi.contains(e.querySelector('[data-pv-gi]')) && !e.querySelector('[data-pv-gi]') && !e.closest('[data-pv-dir], header, [data-pv-pointer], [data-pv-scrollshow], [class*="marquee"], [class*="scrolling"]'); })();
        if (own && own !== document.documentElement && own !== document.body && !hero && !inSlide && !(ruled.has(e) && own.tagName === 'HEADER')) continue; }
      // Nor the row or a slide of a Swiper slideshow that plays by itself: its turns fall in with the walk down the page
      // and read as a look that comes and goes with the scroll. Bumbede's last slide was kept shown that way, lying over
      // the others, so its opening slideshow turned underneath and stood still to see (Shopify held-back run 2,
      // 2026-12-27). Parts inside a slide are still looked at. (By Swiper's
      // own timer, by the theme's, el.__pvSwSelf, or fading, when only the slideshow writes which slide shows.) Other platforms only. PRESERVE_OFF=scrollNotSwiperTurns
      if (ownTurns) {
        const box = e.closest('.swiper-initialized, .swiper-container-initialized'), row = box && box.querySelector('.swiper-wrapper'), ap = box && box.swiper && box.swiper.params && box.swiper.params.autoplay;
        if (row && (e === row || e.parentElement === row) && (box.swiper?.autoplay?.running || (ap && ap.enabled !== false) || box.__pvSwSelf > 0 || box.swiper?.params?.effect === 'fade')) continue;
      }
      // (A piece whose written width has closed to nothing by the foot of the page, where this looks, still counts.)
      const r0 = e.getBoundingClientRect(), r = sizeSeen && e.__pvSz ? { width: Math.max(r0.width, e.__pvSz[0]), height: Math.max(r0.height, e.__pvSz[1]) } : r0; if ((r.width < 8 && !/^-?[\d.]+(%|px)$/.test(e.style.width) && !(alikeAll && alikeMore && r.width >= 1 && (wide.get(kind) || 0) >= 2 && !e.childElementCount && (e.textContent || '').trim())) || (r.height < 8 && !/^-?[\d.]+(%|px)$/.test(e.style.height))) continue;
      if (inner.has(e)) kin++;
      else if (k - kin >= 60) alike++;
      kinds.set(kind, (kinds.get(kind) || 0) + 1);
      e.setAttribute('data-preserve-sl', String(k++));
    }
    return k;
  }, [sizeSeen, otherPlatform() && !ruleOff('scrollInSlides'), lookFirst, namedMoved, moversPast, otherPlatform() && !ruleOff('scrollAlikeMore'), otherPlatform() && !ruleOff('scrollAlikeAll'), otherPlatform() && !ruleOff('scrollNotSwiperTurns'), otherPlatform() && !ruleOff('scrollVarUsers')]);
  if (!n) return 0;
  // A section GSAP pins (Strong Sites' picture sequence, gap row 122) is held in place by "position: fixed" while the page
  // scrolls past it, not by a transform, so its transform alone reads as still. Inside the box GSAP keeps its place with
  // (.pin-spacer), where it sits against that box is read instead, as the move a transform would make: the copy's
  // stand-in then holds it the same way.
  // Each look is kept in its part's own slot (by its number), so a part the site took out leaves a gap, not a shift of
  // every part after it onto its neighbour's slot.
  const read0 = () => page.evaluate((n) => { const out = new Array(n).fill(null); [...document.querySelectorAll('[data-preserve-sl]')].forEach((e) => { const k = +e.getAttribute('data-preserve-sl'); if (k >= 0 && k < n) out[k] = ((e) => {
    const cs = getComputedStyle(e); let t = cs.transform;
    // A move written as "translate" rather than as a transform (words of a headline that drift apart as the page
    // scrolls): read as the move a transform would make, and taken off the piece when it is kept (below), since
    // our stand-in writes the whole of it as a transform.
    { const tl = cs.translate && cs.translate !== 'none' ? cs.translate.split(/\s+/) : null;
      if (tl && tl.slice(0, 2).every((v) => /^-?[\d.e-]+px$/.test(v)) && (tl.length < 3 || parseFloat(tl[2]) === 0)) {
        const x = parseFloat(tl[0]), y = tl[1] ? parseFloat(tl[1]) : 0, m = t === 'none' ? [1, 0, 0, 1, 0, 0] : (t.match(/^matrix\((.*)\)$/) || [, ''])[1].split(',').map(Number);
        if (m.length === 6) { e.setAttribute('data-preserve-slt', ''); if (x || y || t !== 'none') t = `matrix(${m[0]}, ${m[1]}, ${m[2]}, ${m[3]}, ${Math.round((m[4] + x) * 100) / 100}, ${Math.round((m[5] + y) * 100) / 100})`; }
      } }
    const sp = e.parentElement;
    if (sp && sp.classList.contains('pin-spacer') && sp.firstElementChild === e) {
      const m = t === 'none' ? [1, 0, 0, 1, 0, 0] : (t.match(/^matrix\((.*)\)$/) || [, ''])[1].split(',').map(Number);
      if (m.length === 6 && m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1) {
        const r = e.getBoundingClientRect(), q = sp.getBoundingClientRect();
        t = `matrix(1, 0, 0, 1, ${Math.round(r.left - q.left)}, ${Math.round(r.top - q.top)})`;
        if (t === 'matrix(1, 0, 0, 1, 0, 0)' && cs.transform === 'none') t = 'none';
      }
    }
    // A row its page moves by writing its "left" rather than a transform, inside a box that sticks (Eddie Rocket's
    // sideways section, a SquareKicker add-on's: the copy's second panel could not be reached, 2026-12-15): read as the
    // move a transform would make, so the sideways-row rule below can see it. Used for that rule and nothing else.
    if (t === 'none' && /^-?[\d.]+px$/.test(e.style.left)) {
      let st = false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'sticky') { st = true; break; }
      if (st || e.hasAttribute('data-preserve-sll')) { e.setAttribute('data-preserve-sll', ''); const l = Math.round(parseFloat(e.style.left) * 100) / 100; if (l) t = `matrix(1, 0, 0, 1, ${l}, 0)`; }
    }
    // A blur that clears as the piece comes up (Kelly's service cards, 2026-12-11: shown by the recorded fade but left
    // blurred for good). Only a plain blur is read; any other filter stays as saved.
    const bl = /^blur\(([\d.]+)px\)$/.exec(cs.filter);
    // A width the site's code writes on the piece itself as the page scrolls (aPear's pinned text panel, half the
    // window at the top and closing to nothing as its wall of pictures takes over; saved part-way, so the wall lay
    // over the headline; held-back run 2, 2026-12-11). Read as written, in per cent or pixels; -1 when none is.
    // Or a height, when no width is written: a line that grows down the page as it scrolls (BetterPet Pro's progress
    // line beside its cards, saved at nothing; 2026-12-12). Marked "h%" or "hpx".
    const iw = e.style.width, wd = /^-?[\d.]+(%|px)$/.test(iw) ? Math.round(parseFloat(iw) * 100) / 100 : -1;
    if (wd >= 0) e.setAttribute('data-preserve-slw', iw.endsWith('%') ? '%' : 'px');
    const ih = e.style.height, hd = /^-?[\d.]+(%|px)$/.test(ih) ? Math.round(parseFloat(ih) * 100) / 100 : -1;
    if (hd >= 0) e.setAttribute('data-preserve-slh', ih.endsWith('%') ? 'h%' : 'hpx');
    // Whether any of it can be seen: inside the window and inside every box above it that clips (a picture in a frame
    // the page's code slides out of sight). Out of sight, a site's code often stops updating a piece, so it reads stale.
    let vr = e.getBoundingClientRect(), L = Math.max(0, vr.left), T = Math.max(0, vr.top), R = Math.min(innerWidth, vr.right), B = Math.min(innerHeight, vr.bottom);
    for (let x = e.parentElement; x && x !== document.body && R > L && B > T; x = x.parentElement) {
      const xs = getComputedStyle(x); if (xs.overflow === 'visible' && xs.clipPath === 'none') continue;
      const q = x.getBoundingClientRect(); L = Math.max(L, q.left); T = Math.max(T, q.top); R = Math.min(R, q.right); B = Math.min(B, q.bottom);
    }
    // And not fully behind something else: panels that hold still while the next one slides over them stand in the
    // window to the end, covered, and the site's code leaves their pictures wherever they were. Two of Kerimé
    // Ataker's three drifting photos were taken for one-time reveals there and stood still in the copy (Shopify
    // working set, 2027-01-01). Other platforms. PRESERVE_OFF=scrollCovered
    if (window.__pvSlCover && R > L && B > T) {
      const solid = (x) => { if (x.contains(e) || e.contains(x)) return false; const c = getComputedStyle(x); if (!/^(IMG|VIDEO|CANVAS)$/.test(x.tagName) && !/url\(/.test(c.backgroundImage) && !/^rgb\(/.test(c.backgroundColor)) return false; for (let y = x, k = 0; y && k < 8; y = y.parentElement, k++) if (+getComputedStyle(y).opacity < 0.99) return false; return true; };
      let hid = true;
      for (const fy of [0.1, 0.5, 0.9]) for (const fx of [0.1, 0.5, 0.9]) { if (!hid) break; const l = document.elementsFromPoint(L + (R - L) * fx, T + (B - T) * fy), i = l.indexOf(e); if (i < 1 || !l.slice(0, i).some(solid)) hid = false; }
      if (hid) R = L;
    }
    // Hidden outright at some places down the page and shown at others (a caption bar the site's code hides until
    // it has faded up): read as see-through there, and marked, so the stand-in hides and shows it at the same places.
    let op = Math.round(+cs.opacity * 1000) / 1000;
    if (cs.visibility === 'hidden' && e.style.visibility === 'hidden') { op = 0; e.setAttribute('data-preserve-slv', ''); }
    // What a box is cut down to, when it is a plain rectangle (a picture's window that opens to the full frame as the
    // page scrolls): the four edges, in hundredths of the box's own width and height so it fits any window.
    let clip = '', rnd = 0;
    { const bw = e.offsetWidth, bh = e.offsetHeight; let m = /^inset\(([^)]*)\)$/.exec(cs.clipPath);
      // (The same rectangle written by its four corners: My Cure Store's second full-screen picture comes up over the
      // first as the page scrolls, "polygon(0px 419px, 100% 419px, 100% 100%, 0% 100%)" with the first two moving. Not
      // read, it kept the sliver of its first change, and the first picture lay over both screens; Shopify working
      // set, 2026-12-28. PRESERVE_OFF=scrollClipCorners)
      if (!m && window.__pvClipCorners && bw > 0 && bh > 0) { const q = /^polygon\(([^)]*)\)$/.exec(cs.clipPath), pts = q && q[1].split(',').map((c) => c.trim().split(/\s+/));
        if (pts && pts.length === 4 && pts.every((c) => c.length === 2 && c.every((v) => /^-?[\d.e-]+(px|%)?$/.test(v)))) {
          const at = (v, whole) => v.endsWith('%') ? parseFloat(v) : parseFloat(v) / whole * 100, xs = pts.map((c) => at(c[0], bw)), ys = pts.map((c) => at(c[1], bh));
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), on = (v, a, b) => Math.abs(v - a) < 0.2 || Math.abs(v - b) < 0.2;
          if (xs.every((v) => on(v, x0, x1)) && ys.every((v) => on(v, y0, y1)) && (Math.abs(xs[0] - xs[1]) > 0.2 || Math.abs(ys[0] - ys[1]) > 0.2 || y1 - y0 < 0.2 || x1 - x0 < 0.2)) m = ['', `${y0}% ${100 - x1}% ${100 - y1}% ${x0}%`]; } }
      // (With round corners the cut ends in "round 16px". That was not read, so the whole effect was thrown away:
      // Hikeep's film, which opens from a small rounded card to the full width of the window, was full width all
      // along in the copy; Shopify working set, 2026-12-26. One size for all corners, in pixels. PRESERVE_OFF=scrollClipRound)
      if (m && window.__pvClipRound) { const q = / round (\d[\d.]*)px$/.exec(m[1]); if (q) { rnd = Math.round(+q[1] * 10) / 10; m[1] = m[1].slice(0, q.index); } }
      if (m && bw > 0 && bh > 0) { const v = m[1].trim().split(/\s+/);
        // A cut written in hundredths of the box ("inset(-20% 50%)", a small photo in a line of text that opens from
        // its middle as the page scrolls) is already in the unit kept here; only a cut in pixels was read, so that
        // photo stayed shut in the copy for good (spot check 4 rerun, 2026-12-23).
        const pc = !window.__pvNoClipShare;
        if (v.length <= 4 && v.every((x) => (pc ? /^-?[\d.e-]+(px|%)?$/ : /^-?[\d.e-]+(px)?$/).test(x))) { const q = [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]];
          clip = q.map((x, i) => x.endsWith('%') ? parseFloat(x) : parseFloat(x) / (i % 2 ? bw : bh) * 100).map((x) => Math.round(x * 100) / 100).join(' '); } } }
    return [t, op, bl ? Math.round(+bl[1] * 100) / 100 : 0, wd, hd, R - L > 1 && B - T > 1, clip, rnd];
  })(e); }); return out; }, n);
  // A part missing from a look reads as it last read (as plain, never seen, before it was first read), so it counts as
  // not moving while it is gone.
  const lastSeen = []; const read = async () => { const r = await read0(); r.forEach((v, i) => { if (v) lastSeen[i] = v; else r[i] = lastSeen[i] || ['none', 1, 0, -1, -1, false, '']; }); return r; };
  // (With "past", a cut that lies beyond the box's edge counts as one at the edge: both show the whole box. My Cure
  // Store's script leaves the cut 140 px above the box going down and 1 px inside it coming up, and the whole effect
  // was set aside as not tied to the scroll. PRESERVE_OFF=scrollClipCorners)
  const past = otherPlatform() && !ruleOff('scrollClipCorners');
  const clipNear = (a, b, tol) => { if ((a || '') === (b || '')) return true; if (!a || !b) return false; const x = a.split(' ').map(Number), y = b.split(' ').map(Number); return x.every((v, i) => Math.abs(v - y[i]) < tol || (past && ((v < 0.5 && y[i] < 0.5) || (v > 99.5 && y[i] > 99.5)))); };
  // (A piece the site took out while the page was scrolled reads as missing there: Lucid Motors, Pluto, Sully and
  // Base4bio lost every scroll effect to a crash on it, custom-built sites, rounds 4 and 5. It counts as changed.)
  const same = (a, b) => !a || !b ? a === b : a[0] === b[0] && Math.abs(a[1] - b[1]) < 0.01 && Math.abs((a[2] || 0) - (b[2] || 0)) < 0.1 && Math.abs((a[3] ?? -1) - (b[3] ?? -1)) < 0.05 && Math.abs((a[4] ?? -1) - (b[4] ?? -1)) < 0.05 && clipNear(a[6], b[6], 0.05);
  // A quick look first: only pieces whose look changes down the page are worth the slow, settled pass.
  { const seen = []; for (let j = 0; j < ys.length; j += 2) { await page.evaluate((y) => scrollTo(0, y), ys[j]); await sleep(150); seen.push(await read()); }
    const moving = seen[0].map((v, i) => seen.some((s) => !same(s[i], v)));
    if (!moving.some(Boolean)) { await page.evaluate(() => { document.querySelectorAll('[data-preserve-sl]').forEach((e) => e.removeAttribute('data-preserve-sl')); scrollTo(0, 0); }); return 0; } }
  // Back to the top a step at a time, not in one jump, and each place below reached by two scrolls, not one: a script
  // may write a part only while its section is in the window, or one scroll late, and a visitor's scrolling gives it
  // many. After a jump from the foot of the page to its top My Cure Store's second picture still read as uncovered
  // there (Shopify working set, 2026-12-28). Other platforms. PRESERVE_OFF=scrollInSteps
  const inSteps = otherPlatform() && !ruleOff('scrollInSteps');
  if (inSteps) await page.evaluate(async (ys) => { for (const y of [...ys].reverse()) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } }, ys);
  const t0 = Date.now();
  const samples = [], timed = new Set(), goes = [], twice = otherPlatform() && !ruleOff('scrollTimedTwice');
  for (const y of ys) {
    if (Date.now() - t0 > 240000) { for (let i = 0; i < n; i++) timed.add(i); break; }  // too slow to settle: leave it
    if (inSteps && y > 4) { await page.evaluate((y) => scrollTo(0, y), y - 4); await sleep(50); }
    await page.evaluate((y) => scrollTo(0, y), y); await sleep(250);
    // Smoothed effects ease into place over a second or so: wait for it to settle.
    let a = await read(), b = a;
    // Heavily smoothed ones creep the last little way for seconds (aPear's wall of project shots, a Webflow interaction
    // with smoothing: still a hair off after three seconds, so it read as moving by itself and was left frozen):
    // within half a pixel of the last look counts as settled, and a creep of under three is not a timer.
    // (A piece already seen moving while the page stood still is not waited for again: one that never rests made
    // every place take the full five seconds, the walk ran out of its four minutes part way down, and nothing on
    // the page was kept as tied to the scroll; what followed then read places never sampled and the whole step
    // ended in an error, on both layouts. ReqSuite's hero screens tilt as the page scrolls and stood flat in the
    // copy; Webflow clean test, 2026-12-23. And one still changing at the end of the five seconds is moving by
    // itself, however slowly: that page's badge turns a degree or two every quarter second, under what the look
    // after counts as a timer, so it was never set aside. PRESERVE_OFF=scrollSkipRestless)
    const restless = (i) => !ruleOff('scrollSkipRestless') && timed.has(i);
    for (let t = 0; t < 20; t++) {
      await sleep(250); b = await read();
      const moved = b.map((v, i) => (restless(i) || same(v, a[i]) || close(v, a[i], 0.6, 0.003) ? -1 : i)).filter((i) => i >= 0);
      if (!moved.length) break;
      if (t === 19 && !ruleOff('scrollSkipRestless')) for (const i of moved) timed.add(i);
      a = b;
    }
    const c = await read(); await sleep(250); const d = await read();
    // (Seen still going at one place only, an eased piece that took a little longer there to come to rest: four of
    // Pluto's rising cards were set aside so on one walk and kept on another. One that runs on a timer goes on at every
    // place it is seen. Other platforms only. PRESERVE_OFF=scrollTimedTwice)
    c.forEach((v, i) => { if (!same(v, d[i]) && !close(v, d[i], 3, 0.03)) { if (!twice || (goes[i] = (goes[i] || 0) + 1) >= 2) timed.add(i); } });
    samples.push(d);
    // (Which boxes around the pieces the window holds here, for the measure below.)
    if (inSteps) await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-sl]')) for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (!x.__pvWasFixed && getComputedStyle(x).position === 'fixed') x.__pvWasFixed = 1; }).catch(() => {});
  }
  // Coming back up: the same look at the same place, or it isn't tied to the scroll.
  const once = new Set(); let again = 0;
  for (let j = ys.length - 1; j >= 0; j -= 3) {
    if (inSteps && ys[j] > 4) { await page.evaluate((y) => scrollTo(0, y), ys[j] + 4); await sleep(50); }
    await page.evaluate((y) => scrollTo(0, y), ys[j]); await sleep(250);
    if (!samples[j]) continue;  // the walk down stopped before this place
    let v = await read();
    for (let t = 0; t < 20; t++) { await sleep(250); const w = await read(); if (w.every((x, i) => (!ruleOff('scrollSkipRestless') && timed.has(i)) || same(x, v[i]) || close(x, v[i], 0.6, 0.003))) break; v = w; }
    // A smoothed piece stops a little short of its place, from below going down and from above coming up: the
    // further it travels, the more room it gets (a twentieth of its whole travel).
    // Only where it can be seen: a site's code that moves a picture in step with the scroll only while its section is in
    // view leaves it where it was once it has gone, so coming back it differs out of sight and was taken for a one-time
    // reveal (Modern Human HR's section pictures, 2026-12-14: saved far down their frames, so the frames showed blank).
    // A smoothed fade stops short of its place too, a few hundredths from below going down and from above coming up,
    // and the two readings then differ by more than the hundredth a look may: a fade gets the same twentieth of its
    // whole travel (a blur a fifth of its own: under a pixel either way does not show), and a piece still off is read again for up to two seconds (twenty over the whole walk) before it
    // is taken for a one-time reveal. Kintsugi Health's six collage photos fade and rise in step with the scroll (a
    // Webflow interaction with smoothing): five of the six were kept in one run and two in the next, and the rest
    // were saved unseen, at the start of their fade (Webflow working set, 2026-12-23). PRESERVE_OFF=scrollFadeEased
    const eased = !ruleOff('scrollFadeEased');
    // And where a piece is in the stretch of the page over which it changes, coming up it need not be where it was
    // going down: an effect worked out from where the piece stands in the window moves the piece, which moves where
    // it stands, so it runs later one way than the other (the same six photos: at one place 0.56 seen going down and
    // 0.89 coming up, for good). There a reading anywhere between the piece's two ends passes. Above and below
    // that stretch the looks must still match, which is what tells a one-time reveal: that one keeps its end look
    // all the way back up.
    const changing = (i) => [j - 1, j + 1].some((k) => samples[k] && !same(samples[k][i], samples[j][i]) && !close(samples[k][i], samples[j][i], 3, 0.03));
    const between = (x, i) => { const o = samples.map((s) => s[i][1]); return x[1] >= Math.min(...o) - 0.03 && x[1] <= Math.max(...o) + 0.03; };
    const off = (w) => w.map((x, i) => { const r = samples[j][i]; return !x[5] || !r[5] || same(x, r) || close(x, r, Math.max(3, travel(i) * 0.05), 0.03, eased ? Math.max(0.01, fade(i) * 0.05) : 0.01, eased ? Math.max(0.1, fade(i, 2) * 0.2) : 0.1) || (eased && changing(i) && between(x, i)) ? -1 : i; }).filter((i) => i >= 0 && !once.has(i));
    let bad = off(v);
    for (let t = 0; eased && bad.length && t < 8 && again < 80; t++, again++) { await sleep(250); bad = off(await read()); }
    if (process.env.PV_DEBUG_SL && bad.length) console.log('scrollLinked once', ys[j], JSON.stringify(bad.map((i) => [i, samples[j][i].slice(0, 6), v[i].slice(0, 6)])).slice(0, 900));
    for (const i of bad) once.add(i);
  }
  // Two transforms within a distance of each other: tp for the places that hold a move in pixels, tm for the rest.
  function near(m1, m2, tp = 3, tm = 0.03) { const nums = (m) => { const n = (m.slice(m.indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number); return n.length === 6 ? [n[0], n[1], 0, 0, n[2], n[3], 0, 0, 0, 0, 1, 0, n[4], n[5], 0, 1] : n; }, a = nums(m1), b = nums(m2); return a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < ((a.length === 16 ? i >= 12 && i <= 14 : i >= a.length - 2) ? tp : tm)); }
  function travel(i) { const at = (m) => { const n = (m.slice(m.indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number); return n.length === 16 ? [n[12], n[13]] : n.length === 6 ? [n[4], n[5]] : [0, 0]; }; const p = samples.map((s) => at(s[i][0])); return Math.max(...[0, 1].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k])))); }
  function fade(i, k = 1) { const o = samples.map((s) => s[i][k] || 0); return Math.max(...o) - Math.min(...o); }
  function close(v, w, tp, tm, to = 0.01, tb = 0.1) { return (v[0] === w[0] || (v[0] !== 'none' && w[0] !== 'none' && near(v[0], w[0], tp, tm))) && Math.abs(v[1] - w[1]) < to && Math.abs((v[2] || 0) - (w[2] || 0)) < tb && Math.abs((v[3] ?? -1) - (w[3] ?? -1)) < tp && Math.abs((v[4] ?? -1) - (w[4] ?? -1)) < tp && clipNear(v[6], w[6], Math.max(0.3, tp / 5)); }
  // One whose readings swing back and forth along the page, down and up and down again, is on a timer, read at
  // whatever point of its round each place happened to catch it: a breathing figure that grows and shrinks with
  // holds between was seen settled at every place (each hold outlasted the wait), passed coming back up as "between
  // its two ends", and was kept as tied to the scroll, so in the copy it moved only as the page scrolled and stood
  // still at rest (soulsparitual.com's .ss-home-breath-inner, Webflow clean test, 2026-12-26). Four or more turns
  // over the walk, each of some size, set it aside like any timer. Other platforms. PRESERVE_OFF=scrollBackForth
  if (otherPlatform() && !ruleOff('scrollBackForth')) for (let i = 0; i < n; i++) {
    if (timed.has(i)) continue;
    const num = (v) => { if (!v) return null; const m = (v[0] || '').match(/-?[\d.e-]+/g); const t = m && m.length === 6 ? m.map(Number) : m && m.length === 16 ? [m[0], m[1], m[4], m[5], m[12], m[13]].map(Number) : [1, 0, 0, 1, 0, 0]; return [v[1], t[0], t[3], t[4] / 100, t[5] / 100]; };
    const xs = samples.map((s) => num(s[i])).filter(Boolean); if (xs.length < 6) continue;
    let turns = 0;
    for (let q = 0; q < 5; q++) { let dir = 0; for (let k = 1; k < xs.length; k++) { const d = xs[k][q] - xs[k - 1][q]; if (Math.abs(d) < 0.03) continue; const sg = Math.sign(d); if (dir && sg !== dir) turns++; dir = sg; } }
    if (turns >= 4) { timed.add(i); if (process.env.PV_DEBUG_SL) console.log('scrollLinked back and forth', i, turns); }
  }
  const keep = [];
  if (process.env.PV_DEBUG_SL) console.log('scrollLinked', { n, timed: [...timed], once: [...once] });
  for (let i = 0; i < n; i++) {
    if (timed.has(i) || once.has(i)) continue;
    const vals = samples.map((s) => s[i]);
    if (vals.some((v) => !v)) continue;
    if (vals.every((v) => same(v, vals[0]))) continue;
    keep.push(i);
  }
  // How a smoothed piece trails the scroll: the live page eases it into place after the scroll stops (the settled looks
  // above waited that out), where the copy snapped (frame comparison, BetterPet Pro's cards, 2026-12-12). For up to six
  // places where pieces change most, the page jumps one step and each piece there is read every frame until it holds
  // still; the time it takes to cover nine tenths of the way gives its pace (data-pv-scroll-s, ms). Under 120 ms it
  // follows the scroll directly and gets none.
  {
    const num = (v) => { const m = v[0], n = m === 'none' ? [] : (m.slice(m.indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number); return [...(n.length === 16 ? n : n.length === 6 ? n : [1, 0, 0, 1, 0, 0]), v[1] * 100, v[2] || 0, v[3] ?? 0, v[4] ?? 0]; };
    const dist = (a, b) => { const x = num(a), y = num(b); return x.length === y.length ? Math.max(...x.map((q, k) => Math.abs(q - y[k]))) : 0; };
    const at = new Map();
    for (const i of keep) { let bj = 0, bd = 0; for (let j = 1; j < samples.length; j++) { const d = dist(samples[j - 1][i], samples[j][i]); if (d > bd) { bd = d; bj = j; } } if (bj && bd > 4) (at.get(bj) || at.set(bj, []).get(bj)).push(i); }
    const places = [...at.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6);
    for (const [j, ids] of places) {
      await page.evaluate((y) => scrollTo(0, y), ys[j - 1]); await sleep(1300);
      const from = await read();
      const T = await page.evaluate(async ([y, ids]) => {
        const els = ids.map((i) => document.querySelector(`[data-preserve-sl="${i}"]`));
        const val = (e) => { if (!e) return ''; const c = getComputedStyle(e); return [c.transform, c.opacity, c.filter, e.style.width, e.style.height].join('|'); };
        const F = els.map((e) => [[0, val(e)]]); const t0 = performance.now(); let last = t0;
        scrollTo(0, y);
        while (performance.now() - last < 350 && performance.now() - t0 < 3500) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); els.forEach((e, k) => { const v = val(e), f = F[k]; if (v !== f[f.length - 1][1]) { f.push([now - t0, v]); last = now; } }); }
        return F.map((f) => f.map(([t, v]) => { const p = v.split('|'); return [t, p[0], +p[1]]; }));
      }, [ys[j], ids]);
      const sm = {};
      ids.forEach((i, k) => {
        const f = T[k]; if (!f || f.length < 2) return;
        const a = num(from[i]), q = (x) => num([x[1], x[2], from[i][2], from[i][3], from[i][4]]), z = q(f[f.length - 1]); if (a.length !== z.length) return;
        let c = 0; for (let x = 1; x < z.length; x++) if (Math.abs(z[x] - a[x]) > Math.abs(z[c] - a[c])) c = x;
        const span = z[c] - a[c]; if (Math.abs(span) < 2) return;
        const hit = f.find((x) => { const v = q(x); return v.length === z.length && (v[c] - a[c]) / span >= 0.9; });
        if (hit && hit[0] >= 120) sm[i] = Math.round(hit[0] / 2.3);
      });
      await page.evaluate((sm) => { for (const i in sm) { const e = document.querySelector(`[data-preserve-sl="${i}"]`); if (e) e.setAttribute('data-pv-scroll-s', String(sm[i])); } }, sm);
    }
  }
  // Back to the top before the boxes the positions are measured from are read: the pace test above leaves the page part
  // way down, and a box the page's code moves as it scrolls (a picture's frame held by the window and slid into view)
  // then read from where it sat there. Modern Human HR's first picture, inside such a frame, was saved over two
  // thousand off and stood out of sight from the top of the page (2026-12-14).
  // The places between two stops where a kept part's look turns (scroll-corners.mjs) are read as well, as settled as the
  // others were; at most forty, and no longer than forty seconds. PRESERVE_OFF=scrollCorners
  const extra = new Set();
  if (keep.length && samples.length === ys.length && !ruleOff('scrollCorners')) {
    const nums = (v) => { const m = v && v[0], n = !m ? null : m === 'none' ? [1, 0, 0, 1, 0, 0] : (m.slice(m.indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number); return n && n.length === 6 ? [...n, +v[1], v[2] || 0, Math.max(0, v[3] ?? 0), Math.max(0, v[4] ?? 0)] : null; };
    const opt = { ends: [null, null, null, null, null, null, [0, 1]], small: [0.01, 0.01, 0.01, 0.01, 2, 2, 0.02, 0.3, 2, 2] };
    const t1 = Date.now(), rows = [];
    for (const y of gatherStops(keep.map((i) => turningStops(ys, samples.map((q) => nums(q[i])), opt)))) {
      if (Date.now() - t1 > 40000) break;
      if (inSteps && y > 4) { await page.evaluate((y) => scrollTo(0, y), y - 4); await sleep(50); }
      await page.evaluate((y) => scrollTo(0, y), y); await sleep(250);
      let a = await read(), still = false;
      for (let t = 0; t < 12 && !still; t++) { await sleep(250); const b = await read(); still = keep.every((i) => b[i] && a[i] && (same(b[i], a[i]) || close(b[i], a[i], 0.6, 0.003))); a = b; }
      if (still) rows.push([y, a]);
    }
    for (const [y, a] of rows) { const j = ys.findIndex((q) => q > y); if (j < 1) continue; ys.splice(j, 0, y); samples.splice(j, 0, a); }
    for (const [y] of rows) extra.add(ys.indexOf(y));
    if (process.env.PV_DEBUG_SL) console.log('scrollLinked turning places', rows.map((q) => q[0]));
  }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(400);
  await page.evaluate(([keep, ys, samples, pctBase, noFlat, extra]) => {
    // A place read because another part turns there says nothing of a part that goes straight on through it.
    const num = (v) => [...(v[0] === 'none' ? [1, 0, 0, 1, 0, 0] : (v[0].slice(v[0].indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number)), v[1], v[2] || 0, v[3] || 0, v[4] || 0];
    const straight = (i, j) => { let a = j - 1, b = j + 1; while (extra.includes(a)) a--; while (extra.includes(b)) b++; if (!samples[a] || !samples[b]) return false;
      const A = num(samples[a][i]), V = num(samples[j][i]), B = num(samples[b][i]); if (A.length !== V.length || B.length !== V.length || String(samples[a][i][6]) !== String(samples[j][i][6]) || String(samples[b][i][6]) !== String(samples[j][i][6])) return false;
      const k = (ys[j] - ys[a]) / (ys[b] - ys[a]), p = V.length - 4; return V.every((v, c) => Math.abs(v - A[c] - (B[c] - A[c]) * k) <= (c === p ? 0.01 : c > p || (p === 6 ? c > 3 : c > 11 && c < 15) ? 0.6 : 0.004)); };
    // Positions are measured from the box the effect scrolls with: its parent, or, inside a section that sticks while you
    // scroll, the box around that section (a sticky box's own top moves with the scroll, so it can't be the measure).
    const sticky = (e) => { let s = null; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'sticky') s = x; return s; };
    const anchorEl = (e) => { const s = sticky(e); return s ? s.parentElement || s : e.parentElement || e; };
    // Inside a box the window holds (position: fixed), the box doesn't move with the page, and the page's code may slide
    // it about (Modern Human HR's section pictures sit in frames held by the window and slid into view as their section
    // comes up). The measure there is the section of the page the movement keeps step with: the full-width part in the
    // page's flow that starts where the movement starts, or a window height below it (data-pv-sa on the part, its number in
    // data-pv-scroll-a on the piece). A section above that is a window high (a full-screen first section) then moves it
    // along at any window size. None found: the page's scroll itself, from the top. Our stand-in does the same
    // (build.mjs SCROLL_FX_SCRIPT).
    const held = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; return false; };
    let parts = null, nSa = document.querySelectorAll('[data-pv-sa]').length;
    const sectionFor = (i) => {
      const v0 = samples[0][i]; let j = 1; while (j < samples.length && samples[j][i][0] === v0[0] && Math.abs(samples[j][i][1] - v0[1]) < 0.01) j++;
      if (j >= samples.length || j === 1) return null;  // moving from the very top: the page's own top is the measure
      const lo = ys[j - 1], hi = ys[j], vh = innerHeight;
      parts ||= [...document.querySelectorAll('body *')].filter((x) => { if (held(x) || x.closest('[data-preserve-sl]')) return false; const cs = getComputedStyle(x); if (cs.position === 'fixed' || cs.position === 'absolute' || cs.display === 'none') return false; const r = x.getBoundingClientRect(); return r.width >= innerWidth * 0.9 && r.height >= vh * 0.4; }).map((x) => ({ x, t: x.getBoundingClientRect().top + scrollY, h: x.offsetHeight }));
      const fit = parts.filter((p) => p.t > 0 && ((p.t >= lo - 2 && p.t <= hi + 2) || (p.t - vh >= lo - 2 && p.t - vh <= hi + 2))).sort((a, b) => a.h - b.h);
      return fit[0] || null;
    };
    // Inside a piece the site's code holds in the window by hand (moved down by exactly as far as the page has
    // scrolled, where "position: sticky" would not hold): that piece and all in it move with the page, so neither is
    // the measure; the box around the held piece is, as for a section that sticks. Measured from its own moving
    // parent, a headline inside such a piece never left its first look in the copy (spot check 4, 2026-12-18).
    const ty = (m) => { const n = (m.slice(m.indexOf('(') + 1).match(/-?[\d.e-]+/g) || []).map(Number); return n.length === 16 ? n[13] : n.length === 6 ? n[5] : 0; };
    const pinned = new Set(keep.filter((i) => { let run = 0, best = 0; for (let j = 1; j < ys.length; j++) { const dy = ys[j] - ys[j - 1], dt = ty(samples[j][i][0]) - ty(samples[j - 1][i][0]); if (dy > 0 && Math.abs(dt - dy) <= Math.max(2, dy * 0.05)) { run += dy; best = Math.max(best, run); } else run = 0; } return best >= innerHeight * 0.5; }));
    const pinOf = (e) => { let p = null; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (x.hasAttribute('data-preserve-sl') && pinned.has(+x.getAttribute('data-preserve-sl'))) p = x; return p; };
    const anchor = (e, i) => {
      { const pin = pinOf(e), box = pin && pin.parentElement;
        if (box && box !== document.body) { if (!box.hasAttribute('data-pv-sa')) box.setAttribute('data-pv-sa', String(nSa++)); e.setAttribute('data-pv-scroll-a', box.getAttribute('data-pv-sa')); return box.getBoundingClientRect().top + scrollY; } }
      // Nor a box in the page at the top and held by the window further down (My Cure Store's picture slides turn
      // "position: fixed" as their section passes, 2026-12-28): it stops moving with the page there. The box around it is.
      { let was = null; if (!held(e)) for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (x.__pvWasFixed) was = x;
        const box = was && was.parentElement;
        if (box && box !== document.body) { if (!box.hasAttribute('data-pv-sa')) box.setAttribute('data-pv-sa', String(nSa++)); e.setAttribute('data-pv-scroll-a', box.getAttribute('data-pv-sa')); return box.getBoundingClientRect().top + scrollY; } }
      const inHeld = held(e), own = () => anchorEl(e).getBoundingClientRect().top + scrollY;
      // (A box held by the window itself, the frame, is tied the same way; with no section found it keeps its parent's top.)
      if (!inHeld && getComputedStyle(e).position !== 'fixed') return own();
      const p = sectionFor(i); if (!p) return inHeld ? 0 : own();
      if (!p.x.hasAttribute('data-pv-sa')) p.x.setAttribute('data-pv-sa', String(nSa++));
      e.setAttribute('data-pv-scroll-a', p.x.getAttribute('data-pv-sa'));
      return p.t;
    };
    // A sideways track (State of Sage's gallery that scrolls sideways as you scroll down): a row wider than the sticky
    // section around it, moved left exactly as far as the page has scrolled past the section's top, until its far end
    // is in view. Kept as that rule rather than as distances, so it fits the row's width in any window.
    const track = (e, i, top) => {
      const s = sticky(e); if (!s) return null;
      const max = e.scrollWidth - s.clientWidth; if (max < 100) return null;
      const tx = [];
      for (const [j, y] of ys.entries()) { const m = samples[j][i][0]; const v = m === 'none' ? [1, 0, 0, 1, 0, 0] : (m.match(/^matrix\((.*)\)$/) || [, ''])[1].split(',').map(Number);
        if (v.length !== 6 || v[0] !== 1 || v[1] !== 0 || v[2] !== 0 || v[3] !== 1 || Math.abs(v[5]) > 0.5) return null; tx.push([y - top, v[4]]); }
      const lo = Math.min(...tx.map((t) => t[1])); if (Math.abs(lo + max) > Math.max(4, max * 0.03)) return null;
      const between = tx.filter((t) => t[1] < -2 && t[1] > lo + 2);
      const mid = between.map((t) => t[1] + t[0]);
      const o = mid.slice().sort((a, b) => a - b)[mid.length >> 1];
      if (mid.length >= 3 && !mid.some((c) => Math.abs(c - o) > 6)) return { o: Math.round(o) };
      // Or at another pace: the whole row passes while the page scrolls through the box around the sticky section,
      // however tall the page's code made that box (Eddie Rocket's: two panels pass in one window height of scrolling,
      // the box two windows tall at every window size). Kept as that rule ("p"), with the box's height in windows.
      // Where the box's height is the site's own rule rather than a height its code wrote on it (AEO Conf's sessions
      // row: a box of 300vh in the stylesheet), the copy has that rule too and no height is kept ("bh" 0): the row
      // then passes through whatever room the box has at each window size, as live (kept as distances it was 28px
      // out at a 1024-wide window and stopped short or ran past its end at any size but the saved one).
      const box = s.parentElement, room = box ? box.offsetHeight - s.offsetHeight : 0;
      if (!box || room < 50 || between.length < 2) return null;
      const written = /^[\d.]+px$/.test(box.style.height);
      if (!written && (box.style.height || window.__pvNoRuleBox || between.length < 3)) return null;
      if (between.some((t) => Math.abs(t[1] + max * Math.min(1, Math.max(0, t[0] / room))) > Math.max(6, max * 0.01))) return null;
      return { p: 1, bh: written ? Math.round(box.offsetHeight / innerHeight * 1000) / 1000 : 0 };
    };
    for (const i of keep) {
      const e = document.querySelector(`[data-preserve-sl="${i}"]`); if (!e) continue;
      const top = anchor(e, i), pts = [];
      const tr = track(e, i, top);
      if (tr) { e.setAttribute('data-pv-htrack', JSON.stringify(tr)); if (e.hasAttribute('data-preserve-sll')) e.style.left = '0px'; continue; }
      // (A written "left" that never changes down the page is no sideways move: the piece is read like any other,
      // without it. A picture window that opens by its cut-down box sat at a written left of nothing and was dropped
      // here, so it stayed shut in the copy; same site, 2026-12-19.)
      if (e.hasAttribute('data-preserve-sll')) { if (samples.some((s) => s[i][0] !== samples[0][i][0])) continue; for (const s of samples) s[i][0] = 'none'; }
      const blur = samples.some((s) => s[i][2] > 0);
      // A fifth value, the written width, only for a piece whose width changes down the page.
      const varies = (q) => samples.every((s) => s[i][q] >= 0) && samples.some((s) => Math.abs(s[i][q] - samples[0][i][q]) > 0.05);
      // (Or the written height, when the width stays as it is: a line that grows down the page.)
      const wq = varies(3) ? 3 : varies(4) ? 4 : 0, wide = wq > 0;
      const wv = (v) => (wide ? v[wq] : 0);
      ys.forEach((y, j) => { if (extra.includes(j) && straight(i, j)) return; const v = samples[j][i], last = pts[pts.length - 1], next = samples[j + 1] && samples[j + 1][i];
        // Drop points in the middle of a flat stretch.
        if (last && last[1] === v[0] && last[2] === v[1] && (last[3] || 0) === (v[2] || 0) && (last[4] || 0) === wv(v) && next && next[0] === v[0] && next[1] === v[1] && (next[2] || 0) === (v[2] || 0) && wv(next) === wv(v)) return;
        pts.push(wide ? [Math.round(y - top), v[0], v[1], v[2] || 0, v[wq]] : blur ? [Math.round(y - top), v[0], v[1], v[2] || 0] : [Math.round(y - top), v[0], v[1]]); });
      // A record that says the same at every place says nothing, and is not written: what differed down the page was
      // something the record does not carry. Left on, it made the part "tied to the scroll": Primitive Skate's phone
      // menu drawer carried one, so the menu button's press, which opens that drawer, was thrown out as changing a
      // scroll-tied part, and the phone menu did not open in the copy (Shopify working set, 2026-12-23). Not where the
      // record's other halves (the cut-down box, the hidden mark, a written translate) have something to say. Not on
      // Squarespace until a site check. PRESERVE_OFF=scrollFlatDropped
      if (noFlat && pts.length && pts.every((q) => q.slice(1).join('|') === pts[0].slice(1).join('|')) && !(samples.some((s) => s[i][6] !== samples[0][i][6]) && samples.every((s) => s[i][6])) && !e.hasAttribute('data-preserve-slv') && !e.hasAttribute('data-preserve-slt') && !e.hasAttribute('data-preserve-sll')) continue;
      e.setAttribute('data-pv-scroll', JSON.stringify(pts));
      // What the box is cut down to at each place, where that changes down the page (read above); the stand-in cuts
      // it the same way in between. And the two marks from the reading: hidden where see-through, and the move that
      // was written as "translate", now part of the transform the stand-in writes.
      if (samples.some((s) => s[i][6] !== samples[0][i][6]) && samples.every((s) => s[i][6])) {
        const cp = [], rd = samples.some((s) => s[i][7]), cut = (v) => v[6] + (rd ? ' ' + (v[7] || 0) : ''); ys.forEach((y, j) => { const c = cut(samples[j][i]), last = cp[cp.length - 1], next = samples[j + 1] && cut(samples[j + 1][i]); if (last && last[1] === c && next === c) return; cp.push([Math.round(y - top), c]); });
        e.setAttribute('data-pv-scroll-clip', JSON.stringify(cp));
      }
      if (e.hasAttribute('data-preserve-slv')) e.setAttribute('data-pv-scroll-vis', '');
      if (e.hasAttribute('data-preserve-slt')) e.style.translate = 'none';
      if (wide) e.setAttribute('data-pv-scroll-w', (wq === 4 ? e.getAttribute('data-preserve-slh') : e.getAttribute('data-preserve-slw')) || '%');
      // A piece whose written width AND height both change down the page (a picture that grows from a card to the
      // whole window as the page scrolls): the record's fifth value is the width, and the height goes beside it as a
      // record of its own. With the width alone the picture grew sideways only, and everything pinned to its box
      // ended some 230 px short (a studio's opening picture, spot check 4 rerun, 2026-12-23). `window.__pvNoScrollBoth`
      // (PRESERVE_OFF=scrollWidthHeight) leaves it out.
      if (wq === 3 && varies(4) && !window.__pvNoScrollBoth) {
        const hp = []; ys.forEach((y, j) => { const h = samples[j][i][4], last = hp[hp.length - 1], next = samples[j + 1] && samples[j + 1][i][4]; if (last && last[1] === h && next === h) return; hp.push([Math.round(y - top), h]); });
        e.setAttribute('data-pv-scroll-h', JSON.stringify(hp)); e.setAttribute('data-pv-scroll-hu', (e.getAttribute('data-preserve-slh') || 'hpx').replace(/^h/, ''));
      }
      // A move written as a share of the part's own size (translate(-50%, -50%) plus a few pixels of drift that
      // follow the scroll) is read here as pixels at this window's size. Played back as pixels in a narrower window,
      // where the part is smaller, it sat 77 px past the window's edge (Vino Disco's bottle picture at 1024 px,
      // Shopify working set, 2026-12-22). The shares and the size they were read at go with the record, and the
      // player moves the part by the difference. Only where the whole transform is such moves. Not Squarespace
      // until a site check there. PRESERVE_OFF=scrollShareOfSize
      if (pctBase) try {
        const tv = e.computedStyleMap().get('transform'), pc = (v) => (v && v.unit === 'percent' ? v.value : v && v.values ? [...v.values].reduce((t, x) => t + pc(x), 0) : 0);
        let px = 0, py = 0, ok = tv && tv.length > 0;
        // A turn of no angle and a scale of one beside the move change nothing ("translate3d(calc(-50% - 3px), …)
        // rotate3d(1, 0, 0, 0deg) scale(1, 1)", how Vino Disco's theme writes it): the transform is still only moves.
        const same = (c) => (c instanceof CSSRotate && c.angle && c.angle.value === 0) || (c instanceof CSSScale && [c.x, c.y, c.z].every((v) => v == null || v.value === 1));
        if (ok) for (const c of tv) { if (c instanceof CSSTranslate) { px += pc(c.x); py += pc(c.y); } else if (!same(c)) ok = false; }
        if (ok && (px || py) && e.offsetWidth > 0 && e.offsetHeight > 0) e.setAttribute('data-pv-scroll-pc', [px, py, e.offsetWidth, e.offsetHeight].join(','));
      } catch {}
    }
    document.querySelectorAll('[data-preserve-sl]').forEach((e) => e.removeAttribute('data-preserve-sl'));
    document.querySelectorAll('[data-preserve-slw],[data-preserve-slh],[data-preserve-sll],[data-preserve-slv],[data-preserve-slt]').forEach((e) => { for (const x of ['slw', 'slh', 'sll', 'slv', 'slt']) e.removeAttribute('data-preserve-' + x); });
    scrollTo(0, 0);
  }, [keep, ys, samples, otherPlatform() && !ruleOff('scrollShareOfSize'), otherPlatform() && !ruleOff('scrollFlatDropped'), [...extra]]);
  await sleep(600);
  return keep.length;
}

// Parts the window holds in place (a header, a bar along the bottom) that change with the WAY the page is moving, not
// with how far it has gone: a header that slides away as you scroll down and comes back the moment you scroll up
// (Fondation Rilke, Jeremy's spot check 2026-12-12: the copy's header stayed put). No depth of the page says which
// look it has, so the depth recorders see nothing. Watch, never the site's code, and no tag or class name is asked for:
// every part held by the window is watched while the page goes down some way, then a step up, then a step down again.
// One that looks different after the step up than after going down, and goes back when the page goes down again, turns
// with the direction. Its look is read every frame while it changes, so the copy plays the same movement
// (data-pv-dir: {dn, up: the two movements, y: how far down the page must be before going down counts}). The stand-in
// is build.mjs DIR_SCRIPT.
export async function scrollDirection(page) {
  // Which class names scrolling alone puts on a part or takes off it, for the press recorder (interact.mjs barNamesAside).
  if (otherPlatform() && !ruleOff('barNamesAside')) await page.evaluate(() => {
    const N = window.__pvScrollNames = window.__pvScrollNames || new Map();
    const note = (ms) => { for (const m of ms) { const was = new Set((m.oldValue || '').split(/\s+/).filter(Boolean)), now = m.target.classList || []; for (const x of [...[...now].filter((x) => !was.has(x)), ...[...was].filter((x) => !m.target.classList.contains(x))]) { if (!N.has(m.target)) N.set(m.target, new Set()); N.get(m.target).add(x); } } };
    const mo = new MutationObserver(note); mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    window.__pvScrollNamesOff = () => { note(mo.takeRecords()); mo.disconnect(); delete window.__pvScrollNamesOff; };
  }).catch(() => {});
  const r = await page.evaluate(async ([inner, longer, later, longerUp, fine, walk, back, downSeen, holds, restAway, notDepth]) => {
    const P = ['opacity', 'transform', 'translate', 'visibility', 'clipPath', 'filter', 'backgroundColor', 'height', 'boxShadow'];
    const H = document.documentElement.scrollHeight - innerHeight; if (H < 600) return { held: 0, kept: 0 };
    const frame = () => new Promise((r) => requestAnimationFrame(r)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const els = [];
    const collect = () => { for (const e of document.querySelectorAll('body *')) {
      if (els.length >= 24) break;
      const cs = getComputedStyle(e); if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      const b = e.getBoundingClientRect(); if (b.width < 40 || b.height < 12 || cs.display === 'none') continue;
      if (els.includes(e) || els.some((x) => x.contains(e)) || e.closest('[data-pv-gal], [data-pv-tick], [data-pv-cycle], [data-pv-scroll], [data-pv-view], [data-pv-reveal]')) continue;
      els.push(e);
    } };
    const flips = new Set(), base = new Map();
    // How every part near the top stands before the page has moved at all: brought back to the top, a header can keep
    // the pinning a step up gave it.
    if (holds) for (const e of document.querySelectorAll('body *')) { const b = e.getBoundingClientRect(); if (b.top < innerHeight && b.width >= 40 && b.height >= 12) base.set(e, { free: !/fixed|sticky/.test(getComputedStyle(e).position), cls: [...e.classList], foot: Math.round(b.bottom) }); }
    collect();
    // A header the window only takes hold of once the page has left the top is looked for there too: a theme's
    // header section lies in the page's flow at the top, is made sticky by a class the first scroll adds, and from
    // then on slides away going down and back going up. Looked for at the top alone it was never watched, and the
    // copy's header stayed over the page all the way down (Lobie, both layouts, a copy the check passed; Shopify
    // working set, 2026-12-23). Not Squarespace until a site check there. PRESERVE_OFF=dirHeldLater
    if (later) {
      const y1 = Math.min(H, Math.round(innerHeight * 1.5));
      for (let y = 100; y <= y1; y += 100) { scrollTo(0, y); await frame(); await frame(); }
      await wait(500); collect();
      // And one the window holds only while the page goes up: in the page's flow at the top and all the way down, pinned
      // by a class at the first step up and let go again going down (Mycurestore; dirHolds).
      if (holds) { const n1 = els.length; for (let y = y1 - 50; y >= y1 - 300; y -= 50) { scrollTo(0, y); await frame(); await frame(); } await wait(500); collect(); for (const e of els.slice(n1)) flips.add(e); }
      scrollTo(0, 0); await wait(500);
      // A header that was away while the page stood at its top had not come to rest: an earlier step had left it hidden
      // there, that was written down as how it stands at the top, and the copy opened without its header, the phone menu
      // with it (Contourkin's phone page, 2026-12-28). Read again now that the page has come back up to its top.
      // PRESERVE_OFF=dirRestAway
      if (restAway) for (const [e, o] of base) if (o.foot <= 0) { const b = e.getBoundingClientRect(); if (b.bottom > 4) base.set(e, { free: !/fixed|sticky/.test(getComputedStyle(e).position), cls: [...e.classList], foot: Math.round(b.bottom) }); }
    }
    if (!els.length) return { held: 0, kept: 0 };
    // And the part a held part is there to carry: some themes hold an outer box at the window's top and slide the
    // header inside it away and back (SoccerMaxx: a sticky section, the <header> in it moved up by its own height
    // while the page goes down; the copy's header never left, Shopify working set 2026-12-22). Up to three levels
    // in, wherever one part fills most of the held one. Not Squarespace until a site check there.
    // PRESERVE_OFF=dirInner
    const nHeld = els.length;
    if (inner) for (const h of els.slice()) {
      const hb = h.getBoundingClientRect(); let lvl = [h];
      for (let d = 0; d < 3 && els.length < 40; d++) {
        const nx = [];
        for (const p of lvl) for (const c of p.children) { const b = c.getBoundingClientRect(); if (b.width >= hb.width * 0.8 && b.height >= hb.height * 0.5 && getComputedStyle(c).display !== 'none') nx.push(c); }
        if (!nx.length || nx.length > 2) break;
        els.push(...nx); lvl = nx;
      }
    }
    const lookOf = (e) => { const c = getComputedStyle(e), l = P.map((p) => c[p]); if (flips.has(e)) l.push(c.position); return l; };
    // Do something to the page, and read every part's look each frame until all have held still for 300 ms.
    const during = async (act) => {
      const t0 = performance.now(), F = els.map((e) => [[0, lookOf(e)]]), K = F.map((f) => f[0][1].join('|')); let last = t0;
      await act(); last = performance.now();
      while (performance.now() - last < 300 && performance.now() - t0 < 3000) {
        await frame(); const now = performance.now();
        els.forEach((e, i) => { const L = lookOf(e), k = L.join('|'); if (k !== K[i]) { F[i].push([now - t0, L]); K[i] = k; last = now; } });
      }
      return F;
    };
    const go = async (from, to, st = 100) => { const d = to > from ? st : -st; for (let y = from + d; d > 0 ? y <= to : y >= to; y += d) { scrollTo(0, y); await frame(); await frame(); } };
    const key = (f) => f[f.length - 1][1].join('|');
    scrollTo(0, 0); await wait(400);
    const L0 = els.map((e) => lookOf(e).join('|')), at0 = els.map((e) => base.get(e) || { cls: [], foot: 0 });
    const D = Math.min(H - 200, 1200);
    await during(() => go(0, D));
    let Ld = els.map((e) => lookOf(e).join('|'));
    let up = await during(() => go(D, D - 100));
    let dn = await during(() => go(D - 100, D));
    // Nothing answered the step up: some sites want to hear of the scroll more than once before they call it "going
    // up". Glacier's top bar slides away going down and comes back going up, but only at the second scroll event the
    // same way: one step of 100 px never brings it back, two of 50 px do. Nothing was recorded and the copy's bar
    // stayed for good, over every screen (Shopify working set, 2026-12-25). The same step once more in four parts.
    // Other platforms. PRESERVE_OFF=dirFineSteps
    let upLong = false;
    if (fine && !els.some((e, i) => key(up[i]) !== Ld[i] && up[i].length > 1)) {
      up = await during(() => go(D, D - 100, 25));
      dn = await during(() => go(D - 100, D, 25));
      // Answered now: the way back to the top is walked too, as below, not jumped.
      if (els.some((e, i) => key(up[i]) !== Ld[i] && up[i].length > 1)) upLong = true;
    }
    // A part one step up did not change: the site may want more than one scroll going up before it counts as "going
    // up" (Petra Labs' Framer header leaves at once going down and comes back only on the second step up, so the jump
    // back to the top left it away too and nothing seemed to change; the copy's bar never left, held-back custom
    // sites, 2026-12-25). Three steps up and three down,
    // read the same way. PRESERVE_OFF=dirLongerUp
    if (longerUp && D >= 500 && els.some((e, i) => up[i].length === 1)) {
      const up2 = await during(() => go(D - 100, D - 400));
      const dn2 = await during(() => go(D - 400, D - 100));
      els.forEach((e, i) => { if (up[i].length === 1 && up2[i].length > 1 && key(up2[i]) !== Ld[i] && key(dn2[i]) === Ld[i] && dn2[i].length > 1) { up[i] = up2[i]; dn[i] = dn2[i]; upLong = true; } });
      // The same three steps down may be what a part that came back on the first step up was waiting for (see "Three
      // steps further down" below): it is away by the time that pass looks, which then sees nothing change. Glacier's
      // top bar wants 200 px before it leaves, and other parts there had asked for this pass (Shopify, 2026-12-28).
      // Other platforms. PRESERVE_OFF=dirDownSeen
      if (downSeen) els.forEach((e, i) => { if (up[i].length > 1 && key(up[i]) !== Ld[i] && key(dn[i]) !== Ld[i] && key(dn2[i]) === Ld[i] && dn2[i].length > 1) dn[i] = dn2[i]; });
      // The longer way ends a step short of where it began; the passes below take the page to stand where the first
      // pass left it. From a step short their step up moved nothing, their step down hid the bar that the way back had
      // just hidden, and every part read as unchanged both ways: Tote Label's phone top bar, which the first pass had
      // read rightly, was dropped, and in the copy it stayed showing all the way down the page (round 5,
      // 2026-12-25). The page is taken back down that last step. PRESERVE_OFF=dirBackToDepth
      if (back) { await go(D - 100, D); await wait(350); }
    }
    // A part still as it was after the long way down that changed on the step down just made: the site did not take
    // the first run as "going down" (SoccerMaxx's header stays through a fast run of scroll steps and leaves on the
    // next slow one). What it looks like now is its going-down look: one more step up and down against that.
    if (inner && els.some((e, i) => key(up[i]) === Ld[i] && key(dn[i]) !== Ld[i] && dn[i].length > 1)) {
      Ld = els.map((e) => lookOf(e).join('|'));
      up = await during(() => go(D, D - 100));
      dn = await during(() => go(D - 100, D));
    }
    // And a part that changed both ways but did not come back to quite the look the long way down left it with: the
    // first step up gave it something it keeps from then on (Lobie's header slides away see-through the first time
    // and gets its cream background on the first step up, which it keeps while away). One more round from the look
    // it has now. With dirHeldLater.
    if (later && els.some((e, i) => key(up[i]) !== Ld[i] && key(dn[i]) !== Ld[i] && key(dn[i]) !== key(up[i]) && up[i].length > 1 && dn[i].length > 1)) {
      Ld = els.map((e) => lookOf(e).join('|'));
      up = await during(() => go(D, D - 100));
      dn = await during(() => go(D - 100, D));
    }
    // A part that came back on the step up and did not leave again on the one step down: the site wants more of a
    // move before it counts as "going down" (Acova's bar hides after a few steps of the wheel, not after one of
    // 100 px; the copy's bar never left, Webflow round f5, 2026-12-23). Three steps further down, read the same way.
    // PRESERVE_OFF=dirLongerDown
    if (longer && D + 300 <= H && els.some((e, i) => key(up[i]) !== Ld[i] && up[i].length > 1 && key(dn[i]) !== Ld[i])) {
      const dn2 = await during(() => go(D, D + 300));
      els.forEach((e, i) => { if (key(up[i]) !== Ld[i] && key(dn[i]) !== Ld[i] && key(dn2[i]) === Ld[i] && dn2[i].length > 1) dn[i] = dn2[i]; });
    }
    let kept = 0; const picked = [];
    els.forEach((e, i) => { if (key(up[i]) !== Ld[i] && key(dn[i]) === Ld[i] && up[i].length > 1 && dn[i].length > 1 && !picked.some((j) => els[j].contains(e))) picked.push(i); });
    // A bar that takes its place at one DEPTH looks like one that turns with the direction when that depth lies between
    // the two ends of the walk: Ivankyo's pins itself some 1,060 px down, the walk went from 1,200 to 800 and back, and
    // the copy's bar played the movement without ever being pinned (Shopify held-back stores, 2026-12-30). So the same
    // walk is made once more further down: a part that does not change there is told by the depth, and is left to the
    // header recorder. Other platforms. PRESERVE_OFF=dirNotDepth
    if (notDepth && picked.length && D + 900 <= H) {
      await go(D, D + 800); await wait(500); const a = els.map((e) => lookOf(e).join('|'));
      await go(D + 800, D + 300, 25); await wait(500); const b = els.map((e) => lookOf(e).join('|'));
      for (let j = picked.length - 1; j >= 0; j--) if (a[picked[j]] === Ld[picked[j]] && b[picked[j]] === a[picked[j]]) picked.splice(j, 1);
      await go(D + 300, D - 100); await go(D - 100, D); await wait(400); // (left as the walk above left it: having come down)
    }
    if (!picked.length) { scrollTo(0, 0); await wait(500); return { held: nHeld, kept: 0, ...(window.__pvDebug ? { dbg: els.map((e, i) => [Ld[i], key(up[i]), key(dn[i]), up[i].length, dn[i].length]) } : {}) }; }
    // A header that lies in the page's flow at the top and is only pinned once the page has gone past it: the pinning
    // belongs to the record too. Dawn's header section gets "sticky" from a class its script adds below the header; the
    // copy, saved at the top, had the movement down and up but nothing to hold the header in the window, so scrolling
    // up brought no header back (Tote Label, Lobie, Contourkin's phone page, copies the check passed; 2026-12-28).
    // The class names it has then and not at the top go with it, and the ones it lost: its background, its words'
    // colour and its room hang off them. Read down the page after some steps up. Other platforms. PRESERVE_OFF=dirHolds
    const hold = {}, goneCls = {};
    if (holds && picked.some((i) => at0[i].free)) {
      const y1 = scrollY; await go(y1, y1 - 300, 50); await wait(600);
      for (const i of picked) {
        const e = els[i], c = getComputedStyle(e); if (!at0[i].free || c.position !== 'sticky' || c.top === 'auto') continue;
        const now = [...e.classList]; hold[i] = { top: c.top, z: c.zIndex, on: now.filter((x) => !at0[i].cls.includes(x)), off: at0[i].cls.filter((x) => !now.includes(x)), ...(flips.has(e) ? { flip: 1 } : {}) };
      }
      await go(y1 - 300, y1, 50); await wait(500);
      for (const i of picked) if (hold[i]) goneCls[i] = [...els[i].classList];
    }
    // How far down the page must be before going down counts: from the top, a little at a time. (Back to the top a
    // step at a time where one jump up is not taken as going up, as above.)
    if (upLong) await go(D, 0); else scrollTo(0, 0);
    await wait(700);
    let top = els.map((e) => lookOf(e).join('|')); const yMin = picked.map(() => null);
    // A part still away at the top after that jump: on some sites only scrolling up brings it back, and a page that
    // lands on the top in one jump keeps it away, which no visitor's scroll does. Contourkin's phone bar slides out
    // going down and back at the first step up; jumped to the top it stayed out, the look at the top never matched
    // the look after a step up, nothing was recorded, and the copy opened with no bar at all, for good (Shopify
    // round 5, 2026-12-25). The top is come to again as a visitor does, down a little and up in steps, and the
    // capture is told to arrive that way before it saves the page (walkTop). Other platforms. PRESERVE_OFF=dirWalkTop
    let walkTop = false;
    const awayAtTop = () => picked.some((i) => top[i] !== key(up[i]));
    if (walk && awayAtTop()) {
      const y1 = Math.min(D, 600); await go(0, y1); await wait(300); await go(y1, 0, 50); await wait(700);
      const t2 = els.map((e) => lookOf(e).join('|'));
      if (picked.some((i) => t2[i] !== top[i])) { top = t2; walkTop = true; }
    }
    // A name it wears while away, and no longer wears now that it stands at the top, is not how it rests there: read at
    // the start with its slide out only just begun, it was still in the window and passed for at rest (the same store's
    // next copy). With dirRestAway.
    if (restAway) for (const i of picked) if (hold[i] && goneCls[i]) hold[i].off = hold[i].off.filter((x) => !goneCls[i].includes(x) || els[i].classList.contains(x));
    for (let y = 10; y <= 400 && yMin.some((v) => v == null); y += 10) {
      scrollTo(0, y); await wait(120);
      picked.forEach((i, j) => { if (yMin[j] == null && lookOf(els[i]).join('|') !== top[i]) yMin[j] = y - 10; });
    }
    if (walkTop) { await go(Math.round(scrollY / 50) * 50, 0, 50); await wait(500); }
    const frames = (F) => {
      const d = Math.max(16, F[F.length - 1][0] - F[1][0] + 16), t1 = F[1][0] - 16;
      const f = F.length <= 18 ? F : F.filter((_, i) => i === 0 || i % Math.ceil(F.length / 16) === 0 || i === F.length - 1);
      const vary = P.filter((p, j) => new Set(f.map((x) => x[1][j])).size > 1);
      const k = f.map((x, i) => { const o = { offset: i ? +Math.min(1, Math.max(0, (x[0] - t1) / d)).toFixed(4) : 0 }; for (const p of vary) o[p] = x[1][P.indexOf(p)]; return o; });
      k[k.length - 1].offset = 1; for (let i = 1; i < k.length; i++) if (k[i].offset < k[i - 1].offset) k[i].offset = k[i - 1].offset;
      return { k, d: Math.round(d) };
    };
    picked.forEach((i, j) => {
      // At the top it must look as it does after a step up (the look the copy is saved with).
      // Held against the look at the top in what the two movements change, no more (SoccerMaxx's header is also 16 px
      // shorter once the page has left the top: another recorder's matter). And a transform that moves nothing is
      // "none": a theme that slides its header back writes translateY(0) where the untouched page has none.
      const same = (a, b) => {
        if (a === b) return true; if (!inner) return false;
        const A = a.split('|'), B = b.split('|'), nn = (v) => v.replace(/matrix\(1, 0, 0, 1, 0, 0\)/g, 'none');
        const vary = P.map((_, k) => new Set([...dn[i], ...up[i]].map((x) => x[1][k])).size > 1);
        return P.every((_, k) => !vary[k] || nn(A[k]) === nn(B[k]));
      };
      if (!same(top[i], key(up[i]))) { if (window.__pvDebug) (window.__pvDirDbg = window.__pvDirDbg || []).push([els[i].tagName + '.' + String(els[i].className).slice(0, 40), top[i], key(up[i]), Ld[i]]); return; }
      els[i].setAttribute('data-pv-dir', JSON.stringify({ dn: frames(dn[i]), up: frames(up[i]), y: hold[i] && hold[i].flip ? Math.max(0, at0[i].foot) : yMin[j] == null ? 400 : yMin[j], ...(hold[i] ? { hold: hold[i] } : {}) })); kept++;
    });
    scrollTo(0, 0); await wait(700);
    return { held: nHeld, kept, ...(walkTop ? { walkTop: true } : {}) };
  }, [otherPlatform() && !ruleOff('dirInner'), !ruleOff('dirLongerDown'), otherPlatform() && !ruleOff('dirHeldLater'), otherPlatform() && !ruleOff('dirLongerUp'), otherPlatform() && !ruleOff('dirFineSteps'), otherPlatform() && !ruleOff('dirWalkTop'), otherPlatform() && !ruleOff('dirBackToDepth'), otherPlatform() && !ruleOff('dirDownSeen'), otherPlatform() && !ruleOff('dirHolds'), otherPlatform() && !ruleOff('dirRestAway'), otherPlatform() && !ruleOff('dirNotDepth')]);
  await page.evaluate(() => window.__pvScrollNamesOff && window.__pvScrollNamesOff()).catch(() => {});
  return r;
}

// Class names the page's root or body carries only while the page is moving up, or only while it is moving down
// ("scroll-up", "scroll-down"), which the page's own rules hang a look on: Little Cup's menu words turn dark and its
// header closes the gap the announcement strip left only under body.scroll-up, so the copy's header came back white on
// cream and 72 px too low (Shopify, 2026-12-28). The scroll recorder (scrollSpy) leaves such names out, since no depth
// of the page says which is on. Read twice each way, well down the page; a name counts when it was there both times
// one way and neither time the other. data-pv-pdir on the element: {u: on going up, d: on going down}; the stand-in is
// build.mjs PDIR_SCRIPT, and own-css.mjs writes both looks. Not Squarespace until a site check. PRESERVE_OFF=pageDirection
export async function pageDirection(page) {
  return page.evaluate(async () => {
    const H = document.documentElement.scrollHeight - innerHeight; if (H < innerHeight * 1.5) return { kept: 0 };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), els = [document.documentElement, document.body];
    const go = async (to) => { const st = to > scrollY ? 100 : -100; for (let k = 0; k < 200 && (st > 0 ? scrollY < to - 1 : scrollY > to + 1); k++) { const y = scrollY; scrollTo({ top: st > 0 ? Math.min(to, y + st) : Math.max(to, y + st), behavior: 'instant' }); await wait(30); if (scrollY === y) break; } await wait(500); return els.map((e) => new Set(e.classList)); };
    const D = Math.min(H - 50, Math.round(innerHeight * 1.5) + 400), up = D - 300;
    await go(D - 100); const d1 = await go(D), u1 = await go(up), d2 = await go(D), u2 = await go(up);
    let kept = 0; const names = [];
    els.forEach((e, i) => {
      const u = [...u1[i]].filter((c) => u2[i].has(c) && !d1[i].has(c) && !d2[i].has(c)), d = [...d1[i]].filter((c) => d2[i].has(c) && !u1[i].has(c) && !u2[i].has(c));
      let spy = []; try { spy = JSON.parse(e.getAttribute('data-pv-spy')).v || []; } catch {}
      const c = { u: u.filter((x) => !spy.includes(x)), d: d.filter((x) => !spy.includes(x)) }; if (!c.u.length && !c.d.length) return;
      e.setAttribute('data-pv-pdir', JSON.stringify(c)); names.push(...c.u.map((x) => '+' + x), ...c.d.map((x) => '-' + x)); kept++;
    });
    await go(0); await wait(300);
    return { kept, names };
  });
}
// How far down a visitor's page the header changes, asked of the page opened afresh. A theme can work the depth out again
// whenever the window changes size, and by the time the header is read our recorder has changed it many times over:
// Ivankyo's bar takes its pinned look 324 px down for a visitor and 1,060 px down after a resize, so the copy had no bar
// at the top for a screen of scrolling and the check held it for an entrance it lost (Shopify held-back stores,
// 2026-12-30). Only for changes read more than 250 px down, and only where the fresh page makes the same change more
// than 100 px away from there. Not Squarespace until a site check there. PRESERVE_OFF=headerFreshDepth
export async function headerFreshDepth(page) {
  const vp = page.viewportSize();
  const want = await page.evaluate(() => {
    const o = new Map();
    for (const e of document.querySelectorAll('[data-pv-hscroll]')) { let l; try { l = JSON.parse(e.getAttribute('data-pv-hscroll')); } catch { continue; }
      for (const [c, y] of l) { if (!(y > 250) || o.has(y) || !/^[a-zA-Z_][\w-]*$/.test(c)) continue;
        const own = [...e.classList].filter((x) => /^[a-zA-Z_][\w-]*$/.test(x) && !l.some((q) => q[0].replace(/^!/, '') === x));
        const sel = e.id && !/\d{5,}/.test(e.id) ? '#' + CSS.escape(e.id) : e.localName + own.map((x) => '.' + x).join('');
        if (document.querySelectorAll(sel).length === 1) o.set(y, { y, c, sel }); } }
    return [...o.values()].slice(0, 3);
  });
  if (!want.length) return 0;
  const p = await page.context().newPage(); const moved = [];
  try {
    if (vp) await p.setViewportSize(vp); await p.goto(page.url(), { waitUntil: 'load', timeout: 40000 }).catch(() => {}); await sleep(3000);
    const far = Math.max(...want.map((w) => w.y)) + 120;
    for (let y = 0; y <= far && moved.length < want.length; y += 24) {
      const on = await p.evaluate(async ([y, want]) => { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 70)); return want.map((w) => { const e = document.querySelector(w.sel); return !!(e && e.classList.contains(w.c)) && scrollY > y - 30; }); }, [y, want]);
      want.forEach((w, i) => { if (on[i] && !moved.some((m) => m[0] === w.y)) moved.push([w.y, Math.max(1, y - 12)]); });
    }
  } finally { await p.close().catch(() => {}); }
  const L = moved.filter(([a, b]) => b > 30 && Math.abs(a - b) > 100); if (!L.length) return 0;
  return page.evaluate((L) => { let n = 0; for (const e of document.querySelectorAll('[data-pv-hscroll]')) { let l; try { l = JSON.parse(e.getAttribute('data-pv-hscroll')); } catch { continue; } let did = false; for (const q of l) { const m = L.find((x) => x[0] === q[1]); if (m) { q[1] = m[1]; did = true; n++; } } if (did) e.setAttribute('data-pv-hscroll', JSON.stringify(l)); } return n; }, L);
}

// A header whose look switches once the page scrolls a little way, by a class name some code puts on it (Jon Keen,
// Dec 7 audit: code the owner pasted into the page's head adds "scrollNav" past 100 px, and the header turns navy and
// shows its links). Squarespace's own fixed header is HEADER_SCRIPT's; this is any other. Watch, never the code:
// scroll down in steps and note each class name that comes on in the header at one depth, stays on below it and goes
// at the top. The depth is narrowed to a pixel. Marked for our stand-in (build.mjs HEADER_SCROLL_SCRIPT) as
// data-pv-hscroll: [[class, depth], ...] (on from that depth down; "!class": off from that depth down). When a box called "header" sits inside the page's
// <header>, the <header> is the one watched (Lantern, 2026-12-08: its "stickyhead" went on the outer <header>, so the
// inner box saw no change and the copy's menu stayed at the top of the page).
export async function headerScroll(page) {
  // What the bar does on scroll is read with the pointer on nothing (lib.mjs parkPointer): a bar pointed at can stay as
  // it is at every depth (Kidznbaby's, with an earlier recorder's pointer left in the window's corner).
  if (otherPlatform() && !ruleOff('pointerOffPage')) { await parkPointer(page); await sleep(300); }
  if (await sidewaysHome(page)) await sleep(300);
  // Not on Squarespace, a state the site's code writes as a data attribute counts too (Horizon's header carries
  // data-sticky-state="inactive", "active" once the page has scrolled, and its solid background hangs off that: the copy's
  // header stayed see-through all the way down, measuring K14). It is noted as "@name=value" beside the class names.
  const attrs = otherPlatform();
  // Each part is followed as itself, not as the part at that place in the header: a Framer header swaps its whole
  // inside for its scrolled look, and the part at a given place then is another part. Sully's links were noted as
  // taking a drawing's class names and losing their own, and the copy's links fell into a heap over the films once the
  // page scrolled (custom-built sites, round 8, 2026-12-24). A part that is not there at every place is not followed.
  // Other platforms only. PRESERVE_OFF=headerSameParts
  const same = attrs && !ruleOff('headerSameParts');
  // (And, followed so, the look the site's script writes on a part itself, a few properties of it: Framer turns its
  // header by writing a pale glass background and a blur on it, not by a class, and Sully's copy kept a clear header
  // with light links over the pale page. Noted "~property=value", on from its depth down. PRESERVE_OFF=headerScrollStyle)
  const sty = same && !ruleOff('headerScrollStyle');
  // (And a height the site's script writes on a part, or takes off it: Primitive Skate's phone header folds its
  // search row away once the page has left the top by writing "height: 0px" on the row's box and taking the height
  // off the box under it, no class changed; the copy's header stayed 124 px tall where the live one is 89 (Shopify
  // working set, 2026-12-25). Noted "~height=value", and "~height=" where the part carries none.
  // PRESERVE_OFF=headerScrollHeight)
  const hgt = sty && !ruleOff('headerScrollHeight');
  const read = () => page.evaluate(([attrs, same, sty, hgt]) => { const h = (window.__pvHdrDrawn || ((a, b) => (a && b && b.contains(a) ? b : a || b))(document.getElementById('header'), document.querySelector('header') || window.__pvHdrRoot || null)); if (!h) return null; const look = (e) => [...(sty ? ['background-color', 'backdrop-filter', 'color', 'box-shadow', 'border-color', 'border-bottom-color'].map((q) => [q, e.style.getPropertyValue(q)]).filter(([, v]) => v && v.length <= 80 && !/["\\\]]/.test(v)).map(([q, v]) => `~${q}=${v}`) : []), ...(hgt && e.style.getPropertyValue('height').length <= 24 ? ['~height=' + e.style.getPropertyValue('height')] : []), ...(e.getAttribute('class') || '').split(/\s+/).filter(Boolean), ...(attrs ? [...e.attributes].filter((a) => /^data-/.test(a.name) && !/^data-(pv|preserve)/.test(a.name) && a.value.length <= 40 && !/["\\\]]/.test(a.value)).map((a) => `@${a.name}=${a.value}`) : [])]; const outs = window.__pvHdrOuts || [], all = [h, ...h.querySelectorAll('*'), ...outs];
    if (!same) return all.map(look);
    if (!window.__pvHsId) { window.__pvHsId = new WeakMap(); window.__pvHsN = all.length; all.forEach((e, i) => window.__pvHsId.set(e, i)); }
    const out = new Array(window.__pvHsN).fill(null); for (const e of all) { const k = window.__pvHsId.get(e); if (k !== undefined) out[k] = e === document.documentElement ? look(e).filter((c) => c[0] !== '@' && c[0] !== '~') : outs.includes(e) ? look(e).filter((c) => c[0] === '@' || c.startsWith('~height=')) : look(e); } return out; }, [attrs, same, sty, hgt]);
  await page.evaluate(() => { delete window.__pvHsId; delete window.__pvHdrRoot; delete window.__pvHdrDrawn; delete window.__pvHdrOuts; }).catch(() => {});
  // A site with no <header> and nothing called "header": the box the window holds at its top that carries the site's
  // ways about (a link home, a menu) is its header all the same. Primitive Skate's is a plain box, "site-header",
  // held at the top of the window; nothing of it was watched (Shopify working set, 2026-12-25). Other platforms.
  // PRESERVE_OFF=headerByPlace
  if (attrs && !ruleOff('headerByPlace')) await page.evaluate(() => {
    if (document.getElementById('header') || document.querySelector('header')) return;
    const home = (a) => { try { const u = new URL(a.href, location.href); return u.origin === location.origin && u.pathname.replace(/\/+$/, '') === ''; } catch { return false; } };
    let best = null;
    for (const e of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(e); if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      if (e.closest('[data-preserve-promo]') || cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = e.getBoundingClientRect();
      if (r.top > 4 || r.bottom < 30 || r.width < innerWidth * 0.9 || r.height > innerHeight * 0.4) continue;
      if (![...e.querySelectorAll('a[href]')].some(home) && !e.querySelector('nav, [role="navigation"]')) continue;
      if (!best || best.contains(e) === false && !e.contains(best)) { if (!best) best = e; } else if (e.contains(best)) best = e;
    }
    if (best) window.__pvHdrRoot = best;
  }).catch(() => {});
  // The part with the header's name may be the other layout's, not drawn at this width: Bezier Games' theme keeps its
  // phone bar in #header and draws a plain box of class "header" on desktop, so an empty box was watched and the copy's
  // top bar went away with the page (Shopify, 2026-12-27). Then the drawn box at the top of the page that is named a
  // header and holds the site's ways about is the header. Other platforms. PRESERVE_OFF=headerDrawnOne
  if (attrs && !ruleOff('headerDrawnOne')) await page.evaluate(() => {
    scrollTo(0, 0); const drawn = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const named = [document.getElementById('header'), ...document.querySelectorAll('header')].filter(Boolean); if (!named.length || named.some(drawn)) return;
    const l = [...document.querySelectorAll('[class~="header"],[class*="-header"],[class*="header-"],[class*="_header"],[role="banner"]')].filter((e) => { const r = e.getBoundingClientRect();
      return r.top > -5 && r.top < 120 && r.height >= 30 && r.height < innerHeight * 0.4 && r.width >= innerWidth * 0.9 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[data-preserve-promo]') && e.querySelectorAll('a[href]').length > 2; });
    const e = l.find((x) => !l.some((y) => y !== x && y.contains(x))); if (e) window.__pvHdrDrawn = e;
  }).catch(() => {});
  // A box around the header that holds nothing else can carry the state: B2B Lifelikes' theme writes
  // data-revealed="true" and the bar's height on its <sticky-block>, whose rule then fixes the header inside it to the
  // window; only the header and its own parts were watched, and the copy's bar scrolled away on both layouts (Shopify
  // held-back set, 2026-12-27). Up to four such boxes are watched too, for their settings and their height only
  // (their class names are the scroll spy's). Other platforms. PRESERVE_OFF=headerOuterBoxes
  if (hgt && !ruleOff('headerOuterBoxes')) await page.evaluate(() => {
    scrollTo(0, 0); const h = (window.__pvHdrDrawn || ((a, b) => (a && b && b.contains(a) ? b : a || b))(document.getElementById('header'), document.querySelector('header') || window.__pvHdrRoot || null)); if (!h) return;
    const r = h.getBoundingClientRect(), outs = []; if (r.height < 20) return;
    for (let p = h.parentElement; p && p !== document.body && outs.length < 4; p = p.parentElement) { const q = p.getBoundingClientRect(); if (Math.abs(q.height - r.height) > 2 || Math.abs(q.width - r.width) > 2) break; outs.push(p); }
    window.__pvHdrOuts = outs;
  }).catch(() => {});
  // And the page's root, for its class names: Fiesta Factory's theme writes "sticky-header-active nav-bar-hidden" on <html>
  // as the page leaves the top, which folds the bar of menus away, and nothing watched it (the scroll spy looks inside
  // the body only), so the copy's header kept its full height (Shopify held-back stores, 2026-12-30). Other platforms.
  // PRESERVE_OFF=headerRootClass
  if (same && !ruleOff('headerRootClass')) await page.evaluate(() => { window.__pvHdrOuts = [...(window.__pvHdrOuts || []), document.documentElement]; }).catch(() => {});
  // (With heights noted, a look is read once it has stopped changing: such a fold is drawn out over a moment, and
  // a height read half way, "34.7px", is no state of the header.)
  // (Where each step really came to is kept for the note below: a page that does not move when asked shows nothing.)
  const trail = [];
  const at = async (y) => { await page.evaluate((y) => scrollTo(0, y), y); await sleep(250); if (trail.length < 8) trail.push([y, ...(await page.evaluate(() => [Math.round(scrollY), innerWidth, innerHeight, document.documentElement.scrollHeight, getComputedStyle(document.body).position + '/' + getComputedStyle(document.documentElement).position]).catch(() => []))]); let r = await read(); if (!hgt) return r;
    for (let k = 0; k < 5; k++) { await sleep(200); const r2 = await read(); const eq = JSON.stringify(r2) === JSON.stringify(r); r = r2; if (eq) break; } return r; };
  const fixed = await page.evaluate(() => document.body.classList.contains('tweak-fixed-header'));
  const top = await at(0); if (!top) return { header: false };
  const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  // (And a bar can take its place further down than that, once the opening picture has gone by: Ivankyo's at some
  // 1,060 px. Other platforms. PRESERVE_OFF=headerDeeper)
  const ys = [10, 30, 60, 100, 150, 220, 320, 480, 700, 1000, ...(attrs && !ruleOff('headerDeeper') ? [1400, 1900] : [])].filter((y) => y <= H);
  const steps = []; for (const y of ys) steps.push([y, await at(y)]);
  const back = await at(0);
  const own = (c) => /^(preserve|pv-|data-pv)/.test(c) || (fixed && c === 'shrink');
  const found = [];
  // (The same names in another order are the same look: Bezier Games' bar takes "is-absolute" off and puts it back last.
  // Other platforms. PRESERVE_OFF=headerAnyOrder)
  const anyOrder = attrs && !ruleOff('headerAnyOrder');
  const cls = (l) => { const n = l.filter((c) => c[0] !== '@' && c[0] !== '~'); return (anyOrder ? n.sort() : n).join(' '); };
  // An attribute counts when its value at the top is back once the page is back at the top (one that says which way the
  // page last moved is not a depth).
  const topVal = (l, c) => { const n = c.slice(0, c.indexOf('=') + 1), t = l.find((x) => x.startsWith(n)); return t === undefined ? null : t.slice(n.length); };
  const backOk = (i, c) => (c[0] !== '@' && c[0] !== '~') || (!back[i].includes(c) && topVal(back[i], c) === topVal(top[i], c));
  top.forEach((c0, i) => {
    if (!c0 || !back[i] || cls(back[i]) !== cls(c0)) return;
    if (same && steps.some(([, s]) => !s[i])) return;
    const added = new Set(); for (const [, s] of steps) for (const c of s[i] || []) if (!c0.includes(c) && !own(c) && backOk(i, c)) added.add(c);
    for (const c of added) {
      const k = steps.findIndex(([, s]) => (s[i] || []).includes(c));
      if (k < 0 || !steps.slice(k).every(([, s]) => (s[i] || []).includes(c))) continue;
      found.push([i, c, k ? steps[k - 1][0] : 0, steps[k][0]]);
    }
    // And each class the scroll takes off at one depth, off from there down, back at the top, noted "!name": Guardian's
    // header (a React site) swaps "theme--dark" for "theme--light" past 41 px, and with only the new class put on, the
    // copy kept both and its header stayed dark over the white page (custom-built sites, round 1, 2026-12-22).
    if (!ruleOff('headerScrollOff')) for (const c of c0) {
      if (c[0] === '@' || c[0] === '~' || own(c)) continue;
      const k = steps.findIndex(([, s]) => !(s[i] || []).includes(c));
      if (k < 0 || !steps.slice(k).every(([, s]) => !(s[i] || []).includes(c))) continue;
      found.push([i, '!' + c, k ? steps[k - 1][0] : 0, steps[k][0]]);
    }
  });
  // Every class the scroll put on the header and took off again back at the top, ours to switch or not (Squarespace's
  // "shrink" on a fixed header is our header script's): putRest takes any still on at the end off again, so the copy is
  // saved with the header as it looks at the top (Takamo's phone copy was saved with "shrink scrollNav", a half-size
  // logo, gap row 132).
  const tok = [];
  top.forEach((c0, i) => { if (!c0 || !back[i] || cls(back[i]) !== cls(c0)) return; const seen = new Set(); for (const [, s] of steps) for (const c of s[i] || []) if (!c0.includes(c) && !/^(preserve|pv-)/.test(c) && !seen.has(c) && backOk(i, c)) { seen.add(c); tok.push([i, c, c[0] === '@' ? topVal(c0, c) : null]); } });
  await page.evaluate((tok) => { window.__pvHdrScrollTok = tok; }, tok);
  const marks = [];
  // (Up to forty, where each part is followed as itself: Sully's six links each swap a class and a setting when the
  // header turns, which with the header's own made more than twelve, and half the links kept their light text over the
  // pale scrolled header. Those that turn between the same two places are tried first at the place found for the
  // last one there, the page read once on each side of it.)
  const cache = new Map();
  for (const [i, c, lo0, hi0] of found.slice(0, same ? 40 : 12)) {
    let lo = lo0, hi = hi0;
    const on = (s) => (c[0] === '!' ? !(s[i] || []).includes(c.slice(1)) : (s[i] || []).includes(c));
    const hit = same && cache.get(lo0 + '|' + hi0);
    if (hit && on(hit.at) && !on(hit.before)) { marks.push([i, c, hit.y]); continue; }
    while (hi - lo > 1) { const m = (lo + hi) >> 1; const s = await at(m); if (on(s)) hi = m; else lo = m; }
    marks.push([i, c, hi]);
    if (same && !cache.has(lo0 + '|' + hi0)) cache.set(lo0 + '|' + hi0, { y: hi, at: await at(hi), before: await at(hi - 1) });
  }
  await at(0);
  await page.evaluate((marks) => {
    const h = (window.__pvHdrDrawn || ((a, b) => (a && b && b.contains(a) ? b : a || b))(document.getElementById('header'), document.querySelector('header') || window.__pvHdrRoot || null)), all = [h, ...h.querySelectorAll('*'), ...(window.__pvHdrOuts || [])], by = new Map();
    const ids = window.__pvHsId; if (ids) { const m = []; for (const e of all) { const k = ids.get(e); if (k !== undefined) m[k] = e; } all.length = 0; all.push(...m); }
    for (const [i, c, y] of marks) { const e = all[i]; if (!e) continue; (by.get(e) || by.set(e, []).get(e)).push([c, y]); }
    for (const [e, l] of by) e.setAttribute('data-pv-hscroll', JSON.stringify(l));
  }, marks);
  // When nothing is kept, what was looked at is noted with the result, so a top bar lost in a copy can be traced from
  // the capture's record alone (Kidznbaby's phone bar, twice running, kept by this recorder when run by itself).
  let why; if (!marks.length) why = await page.evaluate(([nb, ng, nf, nt]) => { const h = (window.__pvHdrDrawn || ((a, b) => (a && b && b.contains(a) ? b : a || b))(document.getElementById('header'), document.querySelector('header') || window.__pvHdrRoot || null)); const r = h.getBoundingClientRect();
    return { root: (h.tagName + '#' + h.id + '.' + String(h.className)).slice(0, 90), box: [Math.round(r.top), Math.round(r.width), Math.round(r.height)], parts: h.querySelectorAll('*').length, backDiffers: nb, gone: ng, found: nf, seen: nt, y: Math.round(scrollY), lock: getComputedStyle(document.documentElement).overflowY + '/' + getComputedStyle(document.body).overflowY }; },
    [top.filter((c0, i) => c0 && back[i] && cls(back[i]) !== cls(c0)).length, top.filter((c0, i) => c0 && steps.some(([, st]) => !st[i])).length, found.length, tok.length]).catch(() => undefined);
  if (why) why.trail = trail;
  return { header: true, marks: marks.map(([, c, y]) => `${c}@${y}`), ...(why ? { why } : {}) };
}

// Navigation that follows the scroll, and links within the page that glide rather than jump (ilovecreatives, manual
// review 2026-12-03: the dots down the left side of the page, Squarespace's "index navigation"). On the live page,
// clicking a dot glides to its section, the dot of the section on screen is the filled one, and the dots turn from
// white to black once the first, dark section has passed. The copy drops the script that does all three, so a click
// jumped, and the first dot stayed filled and white for good (white dots on white sections: hard to see at all).
// Watch, never the site's code: scroll down the page and note which elements change their class names as it goes.
// Those whose class names come back the same on the way up and stay put while the page sits still are tied to the
// scroll. Each switch is then tied to the page's own sections (the places its links within the page lead to), so it
// holds at any window size. Marked for our stand-in (build.mjs SPY_SCRIPT): the sections (data-pv-spyt, in order), and
// per element the class names that change, those it has at the top, and each switch (data-pv-spy). The page's links
// within the page are clicked once to see whether they glide (data-pv-glide on the root). Touches nothing else.
export async function scrollSpy(page) {
  // What the page does on scroll is read with the pointer on nothing (lib.mjs parkPointer).
  if (otherPlatform() && !ruleOff('pointerOffPage')) { await parkPointer(page); await sleep(300); }
  const out = await page.evaluate(async (inFlow) => {
    const T = [], seen = new Set();
    for (const a of document.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1); if (!id || seen.has(id)) continue; seen.add(id);
      let t = null; try { t = document.getElementById(decodeURIComponent(id)); } catch (e) {}
      if (!t || t.closest('header')) continue;
      const r = t.getBoundingClientRect(); if (r.height < 40) continue;
      T.push(t);
    }
    // A section stays where it is on the page as the page scrolls. A part the window carries along does not, and is no
    // section: Babywinkel's skip links name its search box and its menu drawer, both inside the header, the header's
    // switch to "fixed" was tied to the drawer (held by the window, so always "reached"), and the copy opened with the
    // header in its scrolled look and the message strip above it gone (2026-12-22). Not on Squarespace until a site check.
    if (inFlow && T.length) {
      const top = (t) => t.getBoundingClientRect().top + scrollY, shown = (t) => { const c = getComputedStyle(t); return c.visibility !== 'hidden' && c.display !== 'none'; };
      const was = T.map(top), H = document.documentElement.scrollHeight - innerHeight, y = Math.min(H, Math.round(innerHeight * 1.5));
      if (y > 60) {
        scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 350));
        const now = T.map(top);
        scrollTo({ top: 0, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 350));
        for (let i = T.length - 1; i >= 0; i--) if (Math.abs(now[i] - was[i]) > Math.max(8, y * 0.5) || !shown(T[i])) T.splice(i, 1);
      }
    }
    T.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    T.forEach((t, i) => t.setAttribute('data-preserve-spyt', String(i)));
    return { targets: T.length, H: document.documentElement.scrollHeight - innerHeight, vh: innerHeight };
  }, otherPlatform() && !ruleOff('spyTargetsInFlow'));
  const clean = () => page.evaluate(() => { document.querySelectorAll('[data-preserve-spyt],[data-preserve-spy]').forEach((e) => { e.removeAttribute('data-preserve-spyt'); e.removeAttribute('data-preserve-spy'); }); scrollTo(0, 0); });
  // No sections named by links within the page (BetterPet Pro's "how it works" panel: the text beside the wavy line is
  // switched by a class name as each card passes; no links): the switches are found the same way and tied to whichever
  // parts of the page they keep step with (anySpy, below).
  const any = out.targets < 2;
  if (any) await page.evaluate(() => document.querySelectorAll('[data-preserve-spyt]').forEach((e) => e.removeAttribute('data-preserve-spyt')));
  const { H, vh } = out;
  const step = Math.max(80, Math.round(vh / 6));
  const ys = []; for (let y = 0; y < H; y += step) ys.push(y); ys.push(Math.max(0, H));
  await page.evaluate(() => {
    window.__pvSP = new Set();
    window.__pvSPo = new MutationObserver((ms) => { for (const m of ms) if (m.target.nodeType === 1) window.__pvSP.add(m.target); });
    window.__pvSPo.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
  });
  for (const y of ys) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(120); }
  const n = await page.evaluate((slides) => {
    window.__pvSPo.disconnect();
    let k = 0;
    // Which slide of a carousel is the current one is the carousel's own doing, not the scroll's. A review app's
    // carousel on Girlfriend's phone page set its marks as the page first moved, they were taken for a scroll effect,
    // and the copy's page then never stood in the state its pinned top bar's rule was saved under: the bar left with
    // the page (Shopify, 2026-12-27). One of several parts named a slide that stand side by side. Other platforms.
    // PRESERVE_OFF=spyNotSlides
    const isSlide = (e) => e.getAttribute('aria-roledescription') === 'slide' || /(^|[\s_-])slide($|\s)/i.test(e.getAttribute('class') || '');
    const inRow = (e) => { if (!isSlide(e) || !e.parentElement) return false; const t = e.getBoundingClientRect(); return [...e.parentElement.children].some((x) => { if (x === e || !isSlide(x)) return false; const q = x.getBoundingClientRect(); return q.width > 0 && Math.abs(q.top - t.top) < 4 && Math.abs(q.left - t.left) > 20; }); };
    for (const e of window.__pvSP) {
      if (!e.isConnected || k >= 60) continue;
      if (slides && inRow(e)) continue;
      // Not the page itself, as in scrollLinked: a theme can name the whole page for its scrolling (Squarespace 7.0's
      // Marquee puts "parallax-scrolling" on <body>), which read as every part sitting inside a scrolling band, and
      // Modern Human HR's section dots at the side were never recorded and stayed blank in the copy (2026-12-14).
      { const own = e.closest('[data-pv-dir], header, [data-pv-gal], [data-pv-pointer], [data-pv-scrollshow], [data-pv-scroll], [data-pv-htrack], [data-pv-view], [data-pv-tick], .user-items-list-carousel, .gallery-reel, .gallery-slideshow, .sqs-gallery, [class*="marquee"], [class*="scrolling"], img, video, picture');
        if (own && own !== document.documentElement && own !== document.body) continue; }
      e.setAttribute('data-preserve-spy', String(k++));
    }
    return k;
  }, otherPlatform() && !ruleOff('spyNotSlides'));
  // Along with its class names a part can switch a word-valued attribute its styles hang on: Alias Mae's header
  // wrapper goes from data-header-transparent="true" to "false" as it sticks, and the copy, which only switched the
  // classes, kept the header's words white over its now white bar (Shopify working set, 2026-12-22). Such
  // attributes (data-* and aria-*, a short word for a value) are read as further names, written "[name=value]",
  // and switched by the stand-in with the rest. Not Squarespace until a site check there. PRESERVE_OFF=spyAttributes
  const read = () => page.evaluate((attrs) => {
    const top = (e) => e.getBoundingClientRect().top + scrollY;
    const names = (e) => (e.getAttribute('class') || '') + (attrs ? [...e.attributes].filter((a) => /^(data|aria)-/.test(a.name) && !/^data-(pv|preserve)/.test(a.name) && /^[a-z][a-z-]{0,23}$/i.test(a.value)).map((a) => ` [${a.name}=${a.value}]`).join('') : '');
    return { y: scrollY, cls: [...document.querySelectorAll('[data-preserve-spy]')].sort((a, b) => a.getAttribute('data-preserve-spy') - b.getAttribute('data-preserve-spy')).map(names),
      tops: [...document.querySelectorAll('[data-preserve-spyt]')].sort((a, b) => a.getAttribute('data-preserve-spyt') - b.getAttribute('data-preserve-spyt')).map(top) };
  }, otherPlatform() && !ruleOff('spyAttributes'));
  const settle = async () => { let a = await read(); for (let t = 0; t < 8; t++) { await sleep(200); const b = await read(); if (b.cls.every((c, i) => c === a.cls[i])) return b; a = b; } return null; };
  const down = [], unsettled = new Set();
  // The top is read as a visitor finds it coming back up the page, not as a jump from far below leaves it: Dawn's
  // header keeps the names it took down the page when the page lands on the top in one jump, and lets go of them
  // only when it is scrolled up to (Escale Designs: every reading, the top's included, said "sticky", so nothing
  // changed down the page and nothing was recorded). Not Squarespace until a site check there.
  // PRESERVE_OFF=spyTopFromBelow
  // (In short steps at the end: that header lets go somewhere in the last few dozen pixels and does nothing at 0.)
  const fromBelow = n > 0 && otherPlatform() && !ruleOff('spyTopFromBelow');
  const toTop = async () => { for (const y of [vh, vh * 0.5, 240, 120, 60, 40, 20, 8, 2, 0]) { await page.evaluate((y) => scrollTo(0, y), Math.round(Math.min(y, H))); await sleep(110); } await sleep(200); };
  if (fromBelow) await toTop();
  if (!n) down.push(await read());
  else for (const y of ys) {
    await page.evaluate((y) => scrollTo(0, y), y); await sleep(200);
    const s = await settle(); if (!s) { const b = await read(); b.cls.forEach((c, i) => unsettled.add(i)); down.push(b); continue; }
    down.push(s);
  }
  // Coming back up: the same class names at the same place, or it isn't tied to the scroll.
  const once = new Set(), ups = [];
  for (let j = n ? down.length - 1 : -1; j >= 0; j -= 2) {
    if (fromBelow && ys[j] === 0) await toTop(); else { await page.evaluate((y) => scrollTo(0, y), ys[j]); await sleep(200); }
    const s = (await settle()) || (await read());
    s.cls.forEach((c, i) => { if (c !== down[j].cls[i]) once.add(i); });
    ups.push([j, s]);
  }
  // A part that slides as its name switches changes its own switching place: an owner's script fades each picture up
  // 35 px as it comes into the window and measures the picture as drawn, so coming back up the name goes 35 px later
  // than it came. Where a reading fell in between, up and down disagreed, the part was set aside, and it stayed in its
  // hidden start for good: pictures missing from a photographer's page (60-site test, 2026-12-29). Up and down may
  // differ right at a switch, by one reading, where the part agrees elsewhere while switched. PRESERVE_OFF=spyEdgeLag
  if (once.size && !ruleOff('spyEdgeLag')) for (const i of [...once]) {
    const at = (j) => down[j]?.cls[i];
    const off = ups.filter(([j, s]) => s.cls[i] !== at(j)), sws = down.filter((_, j) => j && at(j) !== at(j - 1)).length;
    if (off.length > sws || !off.every(([j, s]) => s.cls[i] === at(j - 1) || s.cls[i] === at(j + 1))) continue;
    if (ups.some(([j, s]) => s.cls[i] === at(j) && at(j) !== at(0))) once.delete(i);
  }
  // A part can carry names that follow the place on the page beside one that follows the way the page last moved:
  // Dawn's header section takes "shopify-section-header-sticky animate" once the page has left the top, whichever
  // way it is going, and "shopify-section-header-hidden" by direction. Coming back up it read differently at every
  // place, the whole part was set aside as not tied to the scroll, and the copy's menu bar, never told to stick, went
  // away with the page where the live one stays (Escale Designs, Shopify working set, 2026-12-23). The names that
  // differ between the two passes at the same place are the direction's (the direction recorder's business where
  // they change how the part looks); with those left out of every reading, a part whose other names agree both
  // ways is tied to the scroll after all. Not Squarespace until a site check there. PRESERVE_OFF=spyDirNames
  let readAll = read;
  if (once.size && otherPlatform() && !ruleOff('spyDirNames')) {
    const tok = (c) => String(c).split(/\s+/).filter(Boolean), drop = new Map();
    for (const [j, s] of ups) for (const i of once) { const a = new Set(tok(s.cls[i])), b = new Set(tok(down[j].cls[i])); for (const t of [...a, ...b]) if (a.has(t) !== b.has(t)) { if (!drop.has(i)) drop.set(i, new Set()); drop.get(i).add(t); } }
    const strip = (b) => { b.cls = b.cls.map((c, i) => (drop.has(i) ? tok(c).filter((t) => !drop.get(i).has(t)).join(' ') : c)); return b; };
    // Only where the names left over do change down the page, and agree both ways.
    const back = [...drop.keys()].filter((i) => { const d = down.map((x) => strip({ cls: x.cls.slice() }).cls[i]); return d.some((x) => x !== d[0]) && ups.every(([j, s]) => strip({ cls: s.cls.slice() }).cls[i] === d[j]); });
    if (process.env.PV_DEBUG_SPY) console.log('spy dir names', JSON.stringify([...drop].map(([i, v]) => [i, [...v]])), 'back', JSON.stringify(back));
    if (back.length) {
      for (const i of [...drop.keys()]) if (!back.includes(i)) drop.delete(i);
      // A name left out this way that the part carries at the top of the page and at no place further down on the
      // way down would be saved on it for good, and the copy, which no longer switches it, would then wear it at
      // every scroll position: Girlfriend's theme writes "hide-header" on <body> while a visitor scrolls up through
      // the first hundred pixels (and as the page opens), and takes it off at the first move down; saved on, the
      // copy's bar slid out of the window the moment the page was scrolled, where the live bar stays (Shopify
      // working set, 2026-12-23). Where taking the name off changes nothing a visitor sees at the top, the part is
      // saved without it, as it stands for a visitor who has just begun to scroll. PRESERVE_OFF=spyTopOnlyNames
      if (!ruleOff('spyTopOnlyNames')) {
        const offAt = {};
        for (const i of back) { const t0 = new Set(tok(down[0].cls[i])), names = [...drop.get(i)].filter((t) => !t.startsWith('[') && t0.has(t) && down.slice(1).every((x) => !tok(x.cls[i]).includes(t))); if (names.length && down.length > 2) offAt[i] = names; }
        if (Object.keys(offAt).length) {
          if (fromBelow) await toTop(); else { await page.evaluate(() => scrollTo(0, 0)); await sleep(300); }
          await page.evaluate(async ([offAt, retry]) => {
            const look = () => { const out = []; let k = 0; for (const e of document.body.getElementsByTagName('*')) { const r = e.getBoundingClientRect(); if (r.top > innerHeight * 1.5 || r.bottom < -innerHeight * 0.5 || (!r.width && !r.height)) continue; if (++k > 2500) break; const c = getComputedStyle(e); out.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), c.opacity, c.visibility, c.display, c.transform, c.backgroundColor, c.color].join()); } return out; };
            const wait = (ms) => new Promise((r) => setTimeout(r, ms));
            // What moves by itself (a slideshow on its timer, a gliding strip) is not the name's doing: the parts that
            // differ between two looks with nothing touched are left out of the comparison, and a try spoilt by a
            // change that began just then is made again. With the whole first screen compared as one, Girlfriend's
            // press quotes changing by their timer kept the name on in some saves, and those copies' bar left
            // with the page as before (2026-12-23). PRESERVE_OFF=spyTopOnlyRetry
            const tries = retry ? 3 : 1;
            for (const i in offAt) {
              const e = document.querySelector(`[data-preserve-spy="${i}"]`); if (!e || scrollY > 2) continue;
              const names = offAt[i].filter((t) => e.classList.contains(t)); if (!names.length) continue;
              for (let k = 0; k < tries; k++) {
                const a0 = retry ? look() : null; if (retry) await wait(450);
                const a = look(); for (const t of names) e.classList.remove(t);
                await wait(450);
                const b = look();
                const same = a.length === b.length && a.every((x, j) => x === b[j] || (a0 && a0.length === a.length && a0[j] !== x));
                if (same) { e.setAttribute('data-preserve-spyoff', names.join(' ')); break; }
                for (const t of names) e.classList.add(t);
                if (k < tries - 1) await wait(700);
              }
            }
          }, [offAt, !ruleOff('spyTopOnlyRetry')]).catch(() => {});
        }
      }
      for (const x of down) strip(x);
      for (const i of back) once.delete(i);
      readAll = async () => strip(await read());
    }
  }
  if (any) {
    const r = n ? await anySpy(page, { n, ys, down, unsettled, once, vh, read: readAll }) : { kept: 0 };
    await clean(); await sleep(400);
    return { targets: r.anchors || 0, changing: n, kept: r.kept, any: true };
  }
  const tops = down[0].tops;
  // Each switch is placed between the two samples where it happened and tied to a section: "this many window heights
  // after section k starts". The dots switch as a section reaches the top of the window, the colour as one reaches the
  // middle, some kinds of section a third of the way down; the nearest section is not always the one that caused it, so
  // the elements of one kind side by side (the dots of one navigation) vote on the share of the window they switch at,
  // and each switch is tied to the section that starts at that share. The sections are measured again in the
  // visitor's window, so the switches stay with them at any window size.
  const keep = [];
  for (let i = 0; i < n; i++) {
    if (unsettled.has(i) || once.has(i)) continue;
    const vals = down.map((s) => s.cls[i]);
    if (vals.every((v) => v === vals[0])) continue;
    keep.push(i);
  }
  const kin = await page.evaluate(() => { const ps = new Map(); return [...document.querySelectorAll('[data-preserve-spy]')].sort((a, b) => a.getAttribute('data-preserve-spy') - b.getAttribute('data-preserve-spy')).map((e) => { const p = e.parentElement; if (!ps.has(p)) ps.set(p, ps.size); return ps.get(p) + ':' + e.tagName + ':' + (e.getAttribute('class') || '').split(/\s+/)[0]; }); });
  const sw = {};
  for (const i of keep) {
    sw[i] = [];
    for (let j = 1; j < down.length; j++) if (down[j].cls[i] !== down[j - 1].cls[i]) sw[i].push({ j, y: (down[j - 1].y + down[j].y) / 2, tops: down[j].tops });
  }
  const TOL = Math.max(0.1, step / vh * 0.6);
  const share = {};
  for (const g of new Set(keep.map((i) => kin[i]))) {
    const all = keep.filter((i) => kin[i] === g).flatMap((i) => sw[i]);
    let best = null;
    for (let a = -1; a <= 0.25001; a += 0.025) {
      const hits = all.filter((x) => x.tops.some((t) => Math.abs((x.y - t) / vh - a) <= TOL)).length;
      if (!best || hits > best.hits || (hits === best.hits && Math.abs(a) < Math.abs(best.a))) best = { a, hits };
    }
    share[g] = best.a;
  }
  const kept = await page.evaluate(([keep, down, sw, kin, share, vh, TOL]) => {
    const tok = (c) => new Set(c.split(/\s+/).filter(Boolean));
    let k = 0;
    for (const i of keep) {
      const e = document.querySelector(`[data-preserve-spy="${i}"]`); if (!e) continue;
      const all = down.map((d) => tok(d.cls[i])), varies = new Set();
      for (const a of all) for (const b of all) for (const x of a) if (!b.has(x)) varies.add(x);
      const on = (j) => [...varies].filter((x) => all[j].has(x));
      const want = share[kin[i]];
      const b = sw[i].map(({ j, y, tops }) => {
        let q = 0, d = Infinity;
        tops.forEach((t, x) => { const dd = Math.abs((y - t) / vh - want); if (dd < d) { d = dd; q = x; } });
        if (d > TOL) tops.forEach((t, x) => { if (Math.abs(t - y) < Math.abs(tops[q] - y)) q = x; });
        return [q, +((y - tops[q]) / vh).toFixed(3), on(j), Math.round(y)];
      });
      e.setAttribute('data-pv-spy', JSON.stringify({ v: [...varies], s0: on(0), b }));
      k++;
    }
    return k;
  }, [keep, down, sw, kin, share, vh, TOL]);
  // Do the page's links within the page glide? One that leads a screen or more down, clicked once from the top.
  let glide = false;
  {
    await page.evaluate(() => scrollTo(0, 0)); await sleep(400);
    glide = await page.evaluate(async () => {
      const href = location.href;
      const a = [...document.querySelectorAll('a[href^="#"]')].find((a) => { const t = document.querySelector('[data-preserve-spyt]:not([data-preserve-spyt="0"])'); return t && a.getAttribute('href') === '#' + t.id; });
      if (!a) return false;
      const ys = []; let go = true; const f = () => { ys.push(scrollY); if (go) requestAnimationFrame(f); }; requestAnimationFrame(f);
      a.click();
      await new Promise((r) => setTimeout(r, 1500)); go = false;
      const end = scrollY; history.replaceState(history.state, '', href);
      return end > innerHeight / 2 && ys.filter((y) => y > 2 && y < end - 2).length >= 3;
    }).catch(() => false);
    if (glide) await page.evaluate(() => document.documentElement.setAttribute('data-pv-glide', ''));
  }
  await page.evaluate((kept) => {
    if (kept) document.querySelectorAll('[data-preserve-spyt]').forEach((t) => t.setAttribute('data-pv-spyt', t.getAttribute('data-preserve-spyt')));
    document.querySelectorAll('[data-preserve-spyt],[data-preserve-spy]').forEach((e) => { e.removeAttribute('data-preserve-spyt'); e.removeAttribute('data-preserve-spy'); });
    scrollTo(0, 0);
  }, kept);
  await sleep(800);
  return { targets: tops.length, changing: n, kept, glide };
}

// scrollSpy on a page with no links within the page to name its sections. Each switch of class names is narrowed down
// to a few pixels of scroll (the page is tied to the scroll, so any point can be looked at again), then tied to a part
// of the page it keeps step with: for the elements of one kind side by side, the kind of part (same tag and class
// names) whose members each sit at the same share of the window when a switch happens. Failing that, the nearest part
// above. Marked exactly as scrollSpy marks them, for the same stand-in. Parts whose arrival was recorded as a one-time
// entrance but turn out to follow the scroll lose that mark.
async function anySpy(page, { n, ys, down, unsettled, once, vh, read }) {
  const keep = [];
  for (let i = 0; i < n; i++) { if (unsettled.has(i) || once.has(i)) continue; const v = down.map((s) => s.cls[i]); if (!v.every((x) => x === v[0])) keep.push(i); }
  if (!keep.length) return { kept: 0 };
  const at = async (y) => { await page.evaluate((y) => scrollTo(0, y), y); await sleep(160); let a = await read(); for (let t = 0; t < 4; t++) { await sleep(140); const b = await read(); if (keep.every((i) => b.cls[i] === a.cls[i])) return b; a = b; } return a; };
  const same = (a, b) => keep.every((i) => a.cls[i] === b.cls[i]);
  // Every point where something switches, to within 4 px.
  const pts = []; let reads = 0;
  const refine = async (lo, hi, A, B) => {
    if (same(A, B)) return;
    if (hi - lo <= 4 || reads > 300) { pts.push({ y: (lo + hi) / 2, cls: B.cls }); return; }
    const mid = Math.round((lo + hi) / 2); reads++; const M = await at(mid);
    await refine(lo, mid, A, M); await refine(mid, hi, M, B);
  };
  for (let j = 1; j < down.length; j++) await refine(ys[j - 1], ys[j], down[j - 1], down[j]);
  if (!pts.length) return { kept: 0 };
  // What the window holds once the page has left the top is noted there: a header that lies in the page's flow at the
  // top and is pinned by a class the scroll puts on BODY carries what is inside it along from then on. Girlfriend's
  // "has-scrolled" switch was tied to a menu panel inside such a header, came undone the moment it happened, and the
  // copy's header left with the page (top-bar-not-held; Shopify working set, 2026-12-23). Not on Squarespace until a
  // site check. PRESERVE_OFF=spyHeldLater
  if (otherPlatform() && !ruleOff('spyHeldLater')) {
    await page.evaluate(() => { scrollTo({ top: Math.min(document.documentElement.scrollHeight - innerHeight, Math.round(innerHeight * 1.5)), behavior: 'instant' }); }); await sleep(450);
    await page.evaluate(() => { let n = 0; for (const e of document.querySelectorAll('body *')) { if (n >= 80) break; const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') { e.setAttribute('data-preserve-hl', ''); n++; } } });
  }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(300);
  return page.evaluate(([keep, cls0, pts, vh, other]) => {
    const tok = (c) => new Set(String(c).split(/\s+/).filter(Boolean));
    // Parts a switch could be tied to: in the page's flow (not held by the window), big enough to be a part.
    const hl = [...document.querySelectorAll('[data-preserve-hl]')]; for (const x of hl) x.removeAttribute('data-preserve-hl');
    const held = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { if (hl.includes(x)) return true; const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
    // (Nor a part inside an element that switches: a header that is pinned to the window once its class says "stuck"
    // carries what is inside it along, the switch tied to such a part came undone the moment it happened, and the
    // header flipped between stuck and not at every other step of the scroll. Spence, phone, 2026-12-22.)
    const sws = other ? keep.map((i) => document.querySelector(`[data-preserve-spy="${i}"]`)).filter((x) => x && x !== document.body && x.getBoundingClientRect().height < innerHeight * 0.5) : [];
    const A = [];
    for (const e of document.querySelectorAll('body *')) {
      if (A.length >= 1500) break;
      const r = e.getBoundingClientRect(); if (r.height < 24 || r.width < 60 || held(e) || sws.some((x) => x.contains(e))) continue;
      A.push({ e, top: r.top + scrollY, kind: e.tagName + '.' + (e.getAttribute('class') || '').trim().split(/\s+/).filter((c) => !/^(active|current|is-|w--)/.test(c)).join('.') });
    }
    if (!A.length) return { kept: 0 };
    const kinds = new Map(); for (const a of A) { const l = kinds.get(a.kind) || []; l.push(a); kinds.set(a.kind, l); }
    const els = keep.map((i) => document.querySelector(`[data-preserve-spy="${i}"]`));
    const ps = new Map(); const kin = els.map((e) => { if (!e) return null; const p = e.parentElement; if (!ps.has(p)) ps.set(p, ps.size); return ps.get(p) + ':' + e.tagName + ':' + ((e.getAttribute('class') || '').split(/\\s+/)[0]); });
    const used = new Map(); let kept = 0;
    const idx = (a) => { if (!used.has(a.e)) used.set(a.e, used.size); return used.get(a.e); };
    for (const g of new Set(kin.filter(Boolean))) {
      const mine = keep.map((i, x) => x).filter((x) => kin[x] === g);
      // This group's switches: the points where any of its elements changes.
      const sw = []; let prev = cls0;
      for (const p of pts) { if (mine.some((x) => p.cls[keep[x]] !== prev[keep[x]])) sw.push(p.y); prev = p.cls; }
      if (!sw.length) continue;
      // The kind of part whose members each stand at one share of the window as the switches happen.
      let best = null;
      for (const [k, l] of kinds) {
        if (l.length < Math.min(2, sw.length)) continue;
        const pick = sw.map((y) => { let b = null; for (const a of l) { const s = (y - a.top) / vh; if (s >= -1.05 && s <= 0.3 && (!b || Math.abs(s - (-0.4)) < Math.abs(b.s - (-0.4)))) b = { a, s }; } return b; });
        if (pick.some((x) => !x)) continue;
        // Try each member's share as the one share; each switch takes the member nearest to it.
        for (const c of pick) {
          const fit = sw.map((y) => { let b = null; for (const a of l) { const d = Math.abs((y - a.top) / vh - c.s); if (!b || d < b.d) b = { a, d, s: (y - a.top) / vh }; } return b; });
          const worst = Math.max(...fit.map((f) => f.d)), distinct = new Set(fit.map((f) => f.a.e)).size;
          if (worst > 8 / vh || distinct < Math.min(sw.length, 2)) continue;
          const score = worst + l.length * 1e-5 + Math.abs(c.s) * 1e-4;
          if (!best || score < best.score) best = { score, fit };
        }
      }
      const tie = (y, j) => { if (best) return [best.fit[j].a, best.fit[j].s]; let b = null; for (const a of A) if (a.top <= y + vh && (!b || Math.abs(a.top - y) < Math.abs(b.top - y))) b = a; return [b, (y - b.top) / vh]; };
      const ties = sw.map(tie);
      for (const x of mine) {
        const e = els[x], i = keep[x]; if (!e) continue;
        const all = [cls0[i], ...pts.map((p) => p.cls[i])].map(tok), varies = new Set();
        for (const a of all) for (const b of all) for (const c of a) if (!b.has(c)) varies.add(c);
        const on = (c) => [...varies].filter((v) => tok(c).has(v));
        const b = []; let prev = cls0[i], j = 0, pp = cls0;
        for (const p of pts) {
          const inGroup = mine.some((m) => p.cls[keep[m]] !== pp[keep[m]]); pp = p.cls;
          if (!inGroup) continue;
          if (p.cls[i] !== prev) { b.push([idx(ties[j][0]), +ties[j][1].toFixed(4), on(p.cls[i]), Math.round(p.y)]); prev = p.cls[i]; }
          j++;
        }
        if (!b.length) continue;
        e.setAttribute('data-pv-spy', JSON.stringify({ v: [...varies], s0: on(cls0[i]), b }));
        e.removeAttribute('data-pv-reveal'); kept++;
      }
    }
    // The stand-in reads the tied parts in order of their number.
    for (const [e, k] of used) e.setAttribute('data-pv-spyt', String(k));
    return { kept, anchors: used.size, tied: kept };
  }, [keep, down[0].cls, pts, vh, otherPlatform() && !ruleOff('spyAnchorOutside')]);
}

// Things that move on their own, on a timer (2026-11-17, Chelsey Arce's logo strip: a plugin turns a list into a strip
// that slides sideways forever and stops while the pointer is over it): the plugin's script is dropped, so the copy
// froze the strip wherever it was. Find them by watching which elements get their style rewritten while the page sits
// still, at each screen's worth down the page, and which run a stylesheet animation that never ends. Keep those that move steadily one way (sideways, up or down, or turning),
// and work out where the motion repeats: for a strip, the distance at which its items start over (plugins copy the
// items so the strip has no end); for a turn, a full circle. Then hover each one to see whether it stops. Each is
// marked for our stand-in (build.mjs TICKER_SCRIPT): which way, how fast, how far before it repeats, and whether
// hovering stops it. One that moves some other way stays frozen, as before.
// A script may slide its strip by where it is placed (left, or a margin) and never touch its transform: read by its
// transform alone, B2B Lifelikes' two strips of running words stood still and were saved frozen (Shopify, 2026-12-27).
// Such a place counts as the shift it is, and the mark says which one it was (pr), for the player to run from nought.
// Only where the strip is long enough to cover its holder all the way round. Other platforms. PRESERVE_OFF=tickByPlace
export async function timedMotion(page, { hover = true } = {}) {
  const byPlace = otherPlatform() && !ruleOff('tickByPlace');
  await page.evaluate((byPlace) => {
    window.__pvPlace = (e) => { if (!byPlace || getComputedStyle(e).transform !== 'none') return null; for (const k of ['left', 'marginLeft']) if (/^-?[\d.]+px$/.test(e.style[k])) return [k, parseFloat(e.style[k])]; return null; };
    window.__pvTM = new Set();
    // How often each one's style was rewritten and how many different transforms it showed: a strip that slides on is
    // rewritten every frame with a new transform, so it is looked at before parts that only fade or step once.
    window.__pvTMn = new Map();
    window.__pvTMo = new MutationObserver((ms) => { if (!window.__pvTMon) return; for (const m of ms) if (m.target.nodeType === 1) { const e = m.target; window.__pvTM.add(e); const c = window.__pvTMn.get(e) || { n: 0, t: new Set() }; c.n++; if (c.t.size < 8) c.t.add(e.style.transform || e.style.translate || (byPlace && (e.style.left || e.style.marginLeft)) || ''); window.__pvTMn.set(e, c); } });
    window.__pvTMo.observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
  }, byPlace);
  const { H, vh } = await page.evaluate(() => ({ H: document.documentElement.scrollHeight - innerHeight, vh: innerHeight }));
  for (let y = 0; ; y += vh) {
    await page.evaluate((y) => scrollTo(0, y), Math.min(y, H)); await sleep(400);
    await page.evaluate(() => { window.__pvTMon = true; }); await sleep(700);
    // Stylesheet animations that run forever move things too, with no style rewritten (plugins' own stylesheets).
    await page.evaluate(() => { window.__pvTMon = false; for (const a of document.getAnimations()) { const t = a.effect && a.effect.target, tm = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && t.nodeType === 1 && tm && tm.iterations === Infinity && a.playState === 'running') window.__pvTM.add(t); } });
    if (y >= H) break;
  }
  const n = await page.evaluate(() => {
    window.__pvTMo.disconnect();
    let k = 0;
    // Steady movers first (rewritten often, many transforms; or a stylesheet animation that never ends), then the rest
    // in the order seen. Only 20 are looked at: on ramp.com about 60 parts were rewritten while the page sat still
    // (fades, counters, step animations), and the review marquees near the bottom were never among the first 20 (2026-12-12).
    const score = (e) => { const c = window.__pvTMn.get(e); return !c ? 50 : c.n >= 4 && c.t.size >= 3 ? 100 + c.n : Math.min(c.n, 49); };
    for (const e of [...window.__pvTM].map((e, i) => [e, score(e), i]).sort((a, b) => (b[1] >= 50) - (a[1] >= 50) || (b[1] >= 100) - (a[1] >= 100) || a[2] - b[2]).map((x) => x[0])) {
      // Up to 40 steady movers; the rest only while fewer than 20 have been taken.
      if (!e.isConnected || k >= 40 || (k >= 20 && score(e) < 100)) continue;
      if (e.hasAttribute('data-pv-view')) continue;
      if (e.closest('[data-pv-dir], header, [data-pv-gal], [data-pv-pointer], [data-pv-scrollshow], [data-pv-scroll], [data-pv-htrack], .gallery-slideshow, .sqs-block-marquee, [data-pv-tick]')) continue;
      const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
      e.setAttribute('data-preserve-tm', String(k++));
    }
    return k;
  });
  let kept = 0;
  // Under two minutes for the whole watch: a long shop page with dozens of moving strips took over five and ran
  // the capture past its limit (Girlfriend Collective, 2026-12-12). The steady movers come first, so what is cut is
  // the least likely to matter.
  const tEnd = Date.now() + 110000;
  for (let i = 0; i < n; i++) {
    if (Date.now() > tEnd) break;
    const sel = `[data-preserve-tm="${i}"]`;
    await page.evaluate((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); scrollTo(0, Math.max(0, r.top + scrollY - innerHeight / 3)); }, sel);
    await sleep(500);
    const read = () => page.evaluate((s) => { const e = document.querySelector(s); const m = (getComputedStyle(e).transform.match(/-?[\d.e-]+/g) || []).map(Number), q = window.__pvPlace(e); return { t: performance.now(), m: q ? [1, 0, 0, 1, q[1], 0] : m }; }, sel);
    const pts = []; for (let j = 0; j < 12; j++) { pts.push(await read()); await sleep(150); }
    const kind = motionKind(pts);
    if (process.env.PV_DEBUG_TM) console.log("timedMotion sample", i, kind, pts.map((p) => p.m.join(",")).slice(0, 4));
    if (!kind) continue;
    const p = kind.k === 'r' ? 360 : await page.evaluate(([s, ax]) => {
      // Where the items start over: the first child that looks like the first one.
      // The items may sit one or two boxes down (Zalcore's client logos, a Webflow interaction moving a wrapper whose
      // only child is the list of logos, each a bare picture; held-back run 2, 2026-12-11: no repeat found, so the
      // strip was saved frozen where it stood, far enough along that the phone's band was empty).
      const e = document.querySelector(s); let kids = [...e.children];
      for (let d = 0; d < 3 && kids.length === 1; d++) kids = [...kids[0].children];
      if (kids.length < 2) return 0;
      const sig = (c) => c.tagName + '|' + c.textContent.replace(/\s+/g, ' ').trim() + '|' + (c.tagName === 'IMG' ? [c] : [...c.querySelectorAll('img')]).map((im) => (im.currentSrc || im.src || '').split('?')[0]).join(',');
      const s0 = sig(kids[0]);
      for (let j = 1; j < kids.length; j++) if (sig(kids[j]) === s0) {
        const a = kids[0].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
        return Math.round((ax === 'x' ? b.left - a.left : b.top - a.top) * 100) / 100;
      }
      return 0;
    }, [sel, kind.k]);
    let p2 = p, wrap = 0;
    const place = kind.k === 'x' && byPlace ? await page.evaluate(([s, p]) => { const e = document.querySelector(s), q = window.__pvPlace(e); return q && [q[0], p > 0 && Math.max(e.offsetWidth, e.scrollWidth) - p >= e.parentElement.clientWidth - 1]; }, [sel, p]).catch(() => null) : null;
    if (place && !place[1]) continue;
    // No repeated items: some strips simply run their length and jump back to the start (Zalcore: 22 different logos,
    // a Webflow interaction sliding them 1,664 px in 20 s and starting over). Watch for the jump; the distance it
    // covers is the repeat. Only when the run ends or starts at the strip's resting place, which is what our ticker plays.
    // A strip of the same kind beside one whose repeat is already known (same parent, tag and class names, same size,
    // same speed) repeats the same way: the repeat is taken over instead of watched for again. Uptut's logos run in two
    // such rows; the watch for the first used up the time and the second, with 8 s left of a 40 s round, was saved
    // standing still beside a gliding one (widget-frozen; redo round, 2026-12-25). PRESERVE_OFF=tickLikeSibling
    if (!(p2 > 0) && kind.k !== 'r' && !ruleOff('tickLikeSibling')) {
      const sib = await page.evaluate(([s, k, v]) => {
        const e = document.querySelector(s), par = e.parentElement; if (!par) return null;
        for (const o of par.children) {
          if (o === e || o.tagName !== e.tagName || (o.getAttribute('class') || '') !== (e.getAttribute('class') || '') || !o.hasAttribute('data-pv-tick')) continue;
          if (Math.abs(o.offsetWidth - e.offsetWidth) > 1 || Math.abs(o.offsetHeight - e.offsetHeight) > 1 || o.children.length !== e.children.length) continue;
          let c; try { c = JSON.parse(o.getAttribute('data-pv-tick')); } catch { continue; }
          if (c && c.k === k && c.p > 0 && Math.sign(c.v) === Math.sign(v) && Math.abs(c.v - v) <= Math.abs(v) * 0.05) return { p: c.p, w: c.w ? 1 : 0 };
        }
        return null;
      }, [sel, kind.k, kind.v]).catch(() => null);
      if (sib) { p2 = sib.p; wrap = sib.w; if (process.env.PV_DEBUG_TM) console.log('timedMotion like sibling', i, p2); }
    }
    if (!(p2 > 0) && kind.k !== 'r') {
      const ix = kind.k === 'x' ? 4 : 5, t0 = Date.now(); let prev = null;
      // Or each item, once it has left, is moved on by the strip's whole length to queue up behind the last one, and the
      // strip itself never jumps back (ramp.com's phone ticker and review rows, a Framer Motion ticker: the strip slid on
      // for good while its first item took translateX(1345px), the length of all seven, 2026-12-12). Then that length is
      // the repeat, and our ticker moves the items round the same way (w).
      const wrapLen = () => page.evaluate(([s, ax]) => {
        const e = document.querySelector(s), kids = [...e.children]; if (kids.length < 2) return 0;
        const a = kids[0], z = kids[kids.length - 1];
        const len = ax === 'x' ? z.offsetLeft + z.offsetWidth - a.offsetLeft : z.offsetTop + z.offsetHeight - a.offsetTop;
        for (const c of kids) { const m = (getComputedStyle(c).transform.match(/-?[\d.e-]+/g) || []).map(Number); if (m.length !== 6) continue;
          const d = Math.abs(ax === 'x' ? m[4] : m[5]); if (len > 0 && Math.abs(d - len) < len * 0.05) return Math.round(d * 100) / 100; }
        return 0;
      }, [sel, kind.k]);
      const watchMs = Math.min(40000, Math.max(8000, tEnd - Date.now()));
      // Or the strip is one of two or more alike set side by side, each carried along the same way: what shows repeats
      // every time they have gone the distance from one to the next, whenever the code puts them back. Sapporo's row
      // of social photos (Webflow, 2026-12-25) is three lists of thirty-nine photos, each 14,976 px long and moved at
      // 125 px a second: two minutes to the jump back, far past the watch, so the row was saved standing still and
      // the copy held for it. The distance to its twin is the repeat, with no wait. PRESERVE_OFF=tickTwinLen
      if (!ruleOff('tickTwinLen')) p2 = await page.evaluate(([s, ax]) => {
        const e = document.querySelector(s), M = (x) => { const m = (getComputedStyle(x).transform.match(/-?[\d.e-]+/g) || []).map(Number); return m.length === 6 ? (ax === 'x' ? m[4] : m[5]) : null; };
        if (e.hasAttribute('data-pv-tick')) return -1;   // a twin's mark already: one speed for the whole row
        const size = ax === 'x' ? e.offsetWidth : e.offsetHeight, me = M(e); if (!(size > 0) || me === null) return 0;
        if (!e.childElementCount) return 0;
        // (The twin may sit one or two parts up: each list alone in a wrapper of its own, the wrappers side by side.)
        let u = e; const up = [];
        for (let k = 0; k < 3; k++) {
          for (const w of [u.nextElementSibling, u.previousElementSibling]) {
            let o = w; if (!o || o.tagName !== u.tagName) continue;
            for (let q = up.length - 1; q >= 0 && o; q--) o = o.childElementCount === 1 && o.firstElementChild.tagName === up[q] ? o.firstElementChild : null;
            if (!o || o === e || o.tagName !== e.tagName || (o.getAttribute('class') || '') !== (e.getAttribute('class') || '') || o.childElementCount !== e.childElementCount) continue;
            const os = ax === 'x' ? o.offsetWidth : o.offsetHeight, mo = M(o); if (Math.abs(os - size) > 1 || mo === null || Math.abs(mo - me) > 2) continue;
            const a = e.getBoundingClientRect(), z = o.getBoundingClientRect(), d = Math.abs(ax === 'x' ? z.left - a.left : z.top - a.top);
            if (d >= size * 0.98 && d <= size * 1.2) {
              // (Every strip of the row takes the first one's mark: one of them gliding beside two that stand would be worse than none.)
              for (const x of u.parentElement.children) { let t = x.tagName === u.tagName ? x : null; for (let q = up.length - 1; q >= 0 && t; q--) t = t.childElementCount === 1 && t.firstElementChild.tagName === up[q] ? t.firstElementChild : null;
                if (t && t !== e && t.tagName === e.tagName && (t.getAttribute('class') || '') === (e.getAttribute('class') || '') && t.childElementCount === e.childElementCount && Math.abs((ax === 'x' ? t.offsetWidth : t.offsetHeight) - size) <= 1 && M(t) !== null && Math.abs(M(t) - me) <= 2) t.setAttribute('data-preserve-tm-tw', ''); }
              return Math.round(d * 100) / 100;
            }
          }
          const par = u.parentElement; if (!par || par === document.body || par.childElementCount !== 1) break;
          up.push(u.tagName); u = par;
        }
        return 0;
      }, [sel, kind.k]).catch(() => 0) || p2;
      if (p2 === -1) continue;
      while (!(p2 > 0) && Date.now() - t0 < watchMs) {
        const wl = await wrapLen(); if (wl > 0) { p2 = wl; wrap = 1; break; }
        const cur = await read();
        if (cur.m.length === 6 && prev && Math.sign(cur.m[ix] - prev.m[ix]) === -Math.sign(kind.v) && Math.abs(cur.m[ix] - prev.m[ix]) > 40) {
          const from = prev.m[ix] + kind.v * (cur.t - prev.t) / 2000, to = cur.m[ix];
          if (Math.abs(Math.max(from, to)) < 16) p2 = Math.round(Math.abs(to - from));
          break;
        }
        if (cur.m.length === 6) prev = cur;
        await sleep(60);
      }
      if (process.env.PV_DEBUG_TM) console.log('timedMotion jump', i, p2, wrap ? 'items wrap' : '');
    }
    // (No repeat found: its kind and speed are noted, in case a strip like it further on turns out to have one.)
    if (!(p2 > 0)) { if (kind.k !== 'r' && !ruleOff('tickLikeSibling')) await page.evaluate(([s, c]) => document.querySelector(s).setAttribute('data-preserve-tm-k', JSON.stringify(c)), [sel, { k: kind.k, v: Math.round(kind.v * 100) / 100 }]).catch(() => {}); continue; }
    let hp = 0;
    if (hover) {
      const box = await page.locator(sel).boundingBox().catch(() => null);
      if (box) {
        // The middle of the part on screen: a strip is often far wider than the window.
        const vw = page.viewportSize()?.width || 1440, x0 = Math.max(0, box.x), x1 = Math.min(vw, box.x + box.width);
        const hx = (x0 + x1) / 2, hy = box.y + box.height / 2;
        // A popup or bar over it would take the hover: set aside whatever is on top there for the test.
        await page.evaluate(([s, x, y]) => { const e = document.querySelector(s); let top = document.elementFromPoint(x, y);
          // Never the page or its body: with nothing over the part but the page (a sticker the mouse passes through), that
          // set the whole page aside, and a second pass recorded "hidden" as its value to put back, so hello-world-kosa's
          // desktop Preserve was saved blank (2026-12-05).
          for (let k = 0; k < 5 && top && !e.contains(top); k++) { let c = top; while (c.parentElement && c.parentElement !== document.body && getComputedStyle(c).position !== 'fixed') c = c.parentElement;
            if (c === document.documentElement || c === document.body || c.contains(e) || c.hasAttribute('data-preserve-tm-aside')) break;
            c.setAttribute('data-preserve-tm-aside', c.style.visibility || ''); c.style.visibility = 'hidden'; top = document.elementFromPoint(x, y); } }, [sel, hx, hy]);
        await page.mouse.move(hx, hy); await sleep(400);
        const a = await read(); await sleep(400); const b = await read();
        hp = a.m.every((v, j) => Math.abs(v - b.m[j]) < 0.5) ? 1 : 0;
        if (process.env.PV_DEBUG_TM) console.log("timedMotion hover", { box, a: a.m, b: b.m });
        await parkPointer(page); await sleep(200);
        await page.evaluate(() => document.querySelectorAll('[data-preserve-tm-aside]').forEach((c) => { c.style.visibility = c.getAttribute('data-preserve-tm-aside'); c.removeAttribute('data-preserve-tm-aside'); }));
      }
    }
    // (With the strip's own length along its way, l: the copy's player scales the round where the strip's length follows
    // the window's width. build.mjs TICKER_SCRIPT. PRESERVE_OFF=tickLength)
    await page.evaluate(([s, c, len]) => { const e = document.querySelector(s), l = len && c.k !== 'r' ? Math.round(c.k === 'x' ? e.offsetWidth : e.offsetHeight) : 0; e.setAttribute('data-pv-tick', JSON.stringify(l > 0 ? { ...c, l } : c)); }, [sel, { k: kind.k, v: Math.round(kind.v * 100) / 100, p: p2, hp, ...(wrap ? { w: 1 } : {}), ...(place ? { pr: place[0] } : {}) }, !ruleOff('tickLength')]);
    await page.evaluate((s) => { const v = document.querySelector(s).getAttribute('data-pv-tick'); for (const t of document.querySelectorAll('[data-preserve-tm-tw]')) { t.removeAttribute('data-preserve-tm-tw'); if (!t.hasAttribute('data-pv-tick')) t.setAttribute('data-pv-tick', v); } }, sel).catch(() => {});
    // The row's own travel, seen while the page was scrolled past it, had been kept as an entrance (scrollReveals runs
    // first): replayed as the visitor reached the row, it held the row's place for its few seconds while our ticker
    // tried to move it, and the row shook on the spot before it set off (ramp.com's three rows of reviews, Jeremy's
    // review 2026-12-14). The row's place is the ticker's: the entrance keeps only what else it changed (a fade).
    await page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.hasAttribute('data-pv-reveal')) return; let d; try { d = JSON.parse(e.getAttribute('data-pv-reveal')); } catch { return; }
      const place = /^(transform|translate|left|right|top|bottom|margin|inset|offset$|easing$|composite$)/; let left = 0;
      for (const a of d.a || []) { for (const k of a.k || []) for (const n of Object.keys(k)) if (n !== 'offset' && n !== 'easing' && n !== 'composite' && place.test(n)) delete k[n]; a.k = (a.k || []).filter((k) => Object.keys(k).some((n) => n !== 'offset' && n !== 'easing' && n !== 'composite')); if (a.k.length >= 2) left++; }
      d.a = (d.a || []).filter((a) => a.k.length >= 2);
      if (left) e.setAttribute('data-pv-reveal', JSON.stringify(d)); else e.removeAttribute('data-pv-reveal'); }, sel).catch(() => {});
    kept++;
  }
  // The same the other way round: a strip looked at before the one like it whose repeat was found takes it over now.
  kept += await page.evaluate(() => {
    let n = 0;
    for (const e of document.querySelectorAll('[data-preserve-tm-k]')) {
      let me; try { me = JSON.parse(e.getAttribute('data-preserve-tm-k')); } catch { me = null; }
      e.removeAttribute('data-preserve-tm-k');
      const par = e.parentElement; if (!me || !par || e.hasAttribute('data-pv-tick')) continue;
      for (const o of par.children) {
        if (o === e || o.tagName !== e.tagName || (o.getAttribute('class') || '') !== (e.getAttribute('class') || '') || !o.hasAttribute('data-pv-tick')) continue;
        if (Math.abs(o.offsetWidth - e.offsetWidth) > 1 || Math.abs(o.offsetHeight - e.offsetHeight) > 1 || o.children.length !== e.children.length) continue;
        let c; try { c = JSON.parse(o.getAttribute('data-pv-tick')); } catch { continue; }
        if (!(c && c.k === me.k && c.p > 0 && Math.sign(c.v) === Math.sign(me.v) && Math.abs(c.v - me.v) <= Math.abs(me.v) * 0.05)) continue;
        e.setAttribute('data-pv-tick', JSON.stringify({ k: me.k, v: me.v, p: c.p, hp: c.hp || 0, ...(c.w ? { w: 1 } : {}), ...(c.l ? { l: c.l } : {}) })); n++; break;
      }
    }
    return n;
  }).catch(() => 0);
  // Strips alike in one row go at one speed. Each was timed on its own, so on a busy machine they came out a little
  // apart: Mini Mad Things' ten message strips, one 8-second round on the live page, were saved at 48.8 to 53.2 px a
  // second, drifted out of step, and at every jump back two of them lay over each other (Shopify working set,
  // 2026-12-29). Where the site itself states the round (an endless even animation of its own over the same way), the
  // speed is that one; the others of a row take what most agree on. Not Squarespace until a site check.
  // PRESERVE_OFF=tickRowSpeed
  if (otherPlatform() && !ruleOff('tickRowSpeed')) await page.evaluate(() => {
    const rows = [], get = (e) => { try { return JSON.parse(e.getAttribute('data-pv-tick')); } catch { return null; } };
    const stated = (e, c) => {
      if (!(c.p > 0) || (c.k !== 'x' && c.k !== 'y')) return 0;
      for (const a of e.getAnimations ? e.getAnimations() : []) {
        let t, k; try { t = a.effect.getTiming(); k = a.effect.getKeyframes(); } catch { continue; }
        if (t.iterations !== Infinity || !(t.duration > 0) || t.easing !== 'linear' || !/^(normal|reverse)$/.test(t.direction) || k.length !== 2 || k.some((q) => !q.transform || (q.easing || 'linear') !== 'linear')) continue;
        const v = c.p / (t.duration / 1000) * Math.abs(a.playbackRate || 1); if (Math.abs(v - Math.abs(c.v)) <= Math.abs(c.v) * 0.15) return Math.sign(c.v) * v;
      }
      return 0;
    };
    for (const e of document.querySelectorAll('[data-pv-tick]')) {
      const c = get(e); if (!c || !c.v) continue;
      const alike = (o) => o.e.parentElement === e.parentElement && o.e.tagName === e.tagName && (o.e.getAttribute('class') || '') === (e.getAttribute('class') || '') && o.c.k === c.k && Math.abs(o.c.p - c.p) <= 1 && Math.sign(o.c.v) === Math.sign(c.v) && Math.abs(o.c.v - c.v) <= Math.abs(c.v) * 0.15;
      const r = rows.find((q) => alike(q[0])); if (r) r.push({ e, c }); else rows.push([{ e, c }]);
    }
    for (const r of rows) {
      const own = r.map((o) => stated(o.e, o.c)).find(Boolean) || 0; if (!own && r.length < 2) continue;
      const vs = r.map((o) => o.c.v).sort((x, y) => x - y), v = Math.round((own || vs[vs.length >> 1]) * 100) / 100;
      for (const o of r) if (o.c.v !== v || o.c.p !== r[0].c.p) { o.c.v = v; o.c.p = r[0].c.p; o.e.setAttribute('data-pv-tick', JSON.stringify(o.c)); }
    }
  }).catch(() => {});
  await page.evaluate(() => { document.querySelectorAll('[data-preserve-tm]').forEach((e) => e.removeAttribute('data-preserve-tm')); scrollTo(0, 0); });
  await sleep(400);
  return kept;
}

// Steady motion one way from timed samples of a transform matrix: sideways (x), up or down (y) or turning (r), with its
// speed in pixels or degrees a second. Null when it isn't steady (eases, stops, goes back and forth) or isn't one of those.
export function motionKind(pts) {
  const ok = pts.filter((p) => p.m.length === 6); if (ok.length < 6) return null;
  const ang = (m) => Math.atan2(m[1], m[0]) * 180 / Math.PI;
  const pure = ok.every((p) => Math.abs(Math.hypot(p.m[0], p.m[1]) - 1) < 0.01);
  const series = { x: ok.map((p) => p.m[4]), y: ok.map((p) => p.m[5]), r: ok.map((p) => ang(p.m)) };
  const ts = ok.map((p) => p.t / 1000);
  const moving = Object.keys(series).filter((k) => Math.abs(series[k][series[k].length - 1] - series[k][0]) > 0.5 || series[k].some((v) => Math.abs(v - series[k][0]) > 0.5));
  if (moving.length !== 1 || !pure) return null;
  const k = moving[0], s = series[k];
  if (k !== 'r' && ok.some((p) => Math.abs(p.m[0] - 1) > 0.001 || Math.abs(p.m[1]) > 0.001)) return null;
  // Speeds between samples, leaving out one jump back where the motion starts over.
  const v = []; for (let j = 1; j < s.length; j++) { let d = s[j] - s[j - 1]; if (k === 'r') { while (d > 180) d -= 360; while (d < -180) d += 360; } v.push(d / ((ts[j] - ts[j - 1]) || 1)); }
  const sorted = [...v].sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
  if (Math.abs(med) < 2) return null;
  const off = v.filter((x) => Math.abs(x - med) > Math.abs(med) * 0.25 + 3).length;
  if (off > 1) return null;
  return { k, v: med };
}

// A class on the page's root that the site's own code switches on a timer, round and round (grow-genius, spot check 3,
// 2026-12-17: the designer's script gives the body "slideOne", "slideTwo", "slideThree" every six seconds and the
// stylesheet shows a different slide, page colour and dot for each; that script is dropped, so the copy froze on
// whichever one the capture caught and its dots did nothing). classCyclesArm starts counting the root's class changes
// early, so a page that never changes one costs nothing here. classCycles then watches the page at rest until the
// changes have gone once round and begun again the same way, and marks the root (data-pv-tcyc: the names that vary,
// the names on at each stop, how long each stop lasts) for our stand-in (build.mjs TCYC_SCRIPT; own-css.mjs writes
// each stop's look). A row of small parts, one per stop, where the part for the current stop looks different and a
// press on another moves the page to that stop, is marked as its dots (data-pv-tcd). No platform knowledge.
export function classCyclesArm() {
  if (window.__pvCC) return; const roots = [document.documentElement, document.body], read = () => roots.map((e) => String(e.getAttribute('class') || '')).join('\n');
  const cc = window.__pvCC = { t0: performance.now(), n: 0, last: read() };
  cc.mo = new MutationObserver(() => { const s = read(); if (s !== cc.last) { cc.last = s; cc.n++; } });
  roots.forEach((e) => cc.mo.observe(e, { attributes: true, attributeFilter: ['class'] }));
}
export async function classCycles(page, { quietMs = 8000, maxMs = 50000 } = {}) {
  return page.evaluate(async ([quietMs, maxMs]) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cc = window.__pvCC; if (cc) { cc.mo.disconnect(); if (!cc.n && performance.now() - cc.t0 >= quietMs) return { found: 0, why: 'no change seen' }; }
    const roots = [document.documentElement, document.body], cls = (e) => String(e.getAttribute('class') || ''), read = () => roots.map(cls).join('\n');
    const log = [[performance.now(), read()]];
    const mo = new MutationObserver(() => { const s = read(); if (s !== log[log.length - 1][1]) log.push([performance.now(), s]); });
    roots.forEach((e) => mo.observe(e, { attributes: true, attributeFilter: ['class'] }));
    // The latest changes: once round and two stops more, each the same as a round before (a class that changed once
    // while the page was still settling is left behind). a is where that round starts; log[0] began before the watch,
    // so it has no length.
    const round = () => { const S = log.map((x) => x[1]);
      for (let n = 2; n <= 8; n++) { const a = S.length - n - 2; if (a < 1) return null; if (new Set(S.slice(a, a + n)).size !== n) continue;
        if (S[a + n] === S[a] && S[a + n + 1] === S[a + 1]) return [n, a]; }
      return null; };
    const t0 = performance.now(); let hit = null;
    while (performance.now() - t0 < maxMs && log.length < 40) { await sleep(250); if (log.length === 1 && performance.now() - t0 > quietMs) break; if ((hit = round())) break; }
    mo.disconnect();
    if (!hit) return { found: 0, why: log.length === 1 ? 'no change at rest' : 'no round in ' + (log.length - 1) + ' changes' };
    // (Timed from the round's second stop on: its first may have begun with a change that was not part of the round.)
    const [n, a0] = hit, a = a0 + 1, dt = []; for (let i = a; i < a + n; i++) dt.push(Math.round((log[i + 1][0] - log[i][0]) / 50) * 50);
    if (dt.some((d) => d < 800 || d > 30000)) return { found: 0, why: 'stops of ' + dt.join(',') + ' ms' };
    const per = (k) => log.slice(a, a + n).map((x) => x[1].split('\n')[k].split(/\s+/).filter(Boolean));
    const vary = (L) => { const all = new Set(L.flat()); return [...all].filter((c) => !L.every((s) => s.includes(c))); };
    const vh = vary(per(0)), vb = vary(per(1));
    if (vh.length && vb.length) return { found: 0, why: 'both roots change' };
    const k = vb.length ? 1 : 0, root = roots[k], v = k ? vb : vh, seq = per(k).map((s) => s.filter((c) => v.includes(c)));
    const at = () => { const now = cls(root).split(/\s+/); return seq.findIndex((s) => v.every((c) => s.includes(c) === now.includes(c))); };
    // Its dots: n small parts side by side, the one for the stop the page is on looking unlike the rest.
    // (Looked at once the change just seen has had time to finish: a dot's own colour can take a second to follow.)
    let dots = 0; await sleep(Math.min(1500, Math.max(0, Math.min(...dt) - 1500)));
    const look = (e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.opacity, c.color, c.borderTopColor, c.transform, c.width, c.height].join('|'); };
    const safe = (e) => !e.closest('a[href]:not([href^="#"]), form, input, select, textarea, label') && !e.querySelector('a[href]:not([href^="#"]), input, select, textarea');
    const oddOf = (K) => { const L = K.map(look); return L.findIndex((x) => L.filter((y) => y === x).length === 1 && L.filter((y) => y !== x).every((y, _, r) => y === r[0])); };
    const cands = [...document.body.querySelectorAll('*')].filter((p) => { if (p.children.length !== n) return false;
      return [...p.children].every((c) => { const r = c.getBoundingClientRect(); return r.width > 3 && r.height > 3 && r.width <= 80 && r.height <= 80 && safe(c); }); }).filter((p) => oddOf([...p.children]) >= 0).slice(0, 4);
    for (const p of cands) {
      const K = [...p.children]; if (at() < 0) break;
      // Each part is pressed once: together they must reach every stop, one each. (The stops are in the order the
      // watch met them, which need not be the order of the dots.)
      const to = []; for (const c of K) { c.click(); await sleep(200); to.push(at()); }
      if (to.some((x) => x < 0) || new Set(to).size !== n) continue;
      K.forEach((c, j) => c.setAttribute('data-pv-tcd', '0:' + to[j])); dots = n; break;
    }
    root.setAttribute('data-pv-tcyc', JSON.stringify({ id: 0, v, seq, dt }));
    return { found: 1, on: k ? 'body' : 'html', stops: n, dt, names: v.length, dots };
  }, [quietMs, maxMs]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Sets of parts that step between places on a timer and pause there (ramp.com's hero, 2026-12-12: eleven cards in a
// fan, every 3.1 s each card slides and scales into its neighbour's place over 0.7 s; the site's code is dropped, so
// the copy's fan stood still). Found by watching for a parent whose children are restyled in bursts; then, with the
// set on screen, its children's looks are read until it has rested three times. Each rest must be the one before with
// the looks handed round (every child taking the place another one had), the same way both times. Marked for our
// stand-in (build.mjs CYCLE_SCRIPT): the parent's data-pv-cycle holds the places (each one's look as written), which
// place each moves to, how long a step and a pause take; each child's data-pv-cyc the place it held at the first rest.
// The kind of site doesn't matter: only what the page does.
export async function steppingSets(page, { perScreenMs = 4000, maxScreens = 20 } = {}) {
  await page.evaluate(() => {
    window.__pvCy = new Map();
    // Children whose place changed: a transform, or a left / top written in. (Fades and colour changes are not steps.)
    window.__pvCyo = new MutationObserver((ms) => { for (const m of ms) { const e = m.target; if (e.nodeType !== 1 || !e.parentElement) continue;
      const w = e.style.transform + '|' + e.style.left + '|' + e.style.top, was = e.__pvCyw; e.__pvCyw = w; if (was === undefined || was === w) continue;
      const p = e.parentElement; let s = window.__pvCy.get(p); if (!s) window.__pvCy.set(p, s = new Set()); s.add(e); } });
    window.__pvCyo.observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
  });
  const { H, vh } = await page.evaluate(() => ({ H: document.documentElement.scrollHeight - innerHeight, vh: innerHeight }));
  // At most about 40 s in all: a long page gets less time on each screen.
  const per = Math.max(1500, Math.min(perScreenMs, 40000 / Math.max(1, Math.ceil(H / vh) + 1)));
  for (let y = 0, i = 0; i < maxScreens; y += vh, i++) {
    await page.evaluate((y) => scrollTo(0, y), Math.min(y, H)); await sleep(per);
    if (y >= H) break;
  }
  const n = await page.evaluate(() => {
    window.__pvCyo.disconnect(); let k = 0;
    for (const [p, kids] of window.__pvCy) {
      if (k >= 8 || !p.isConnected || kids.size < 3 || p.children.length > 40) continue;
      if (p.closest('[data-pv-gal], [data-pv-tick], [data-pv-cycle], [data-pv-scroll], [data-pv-htrack], [data-pv-pointer]')) continue;
      // Nor the slides of a carousel our slider script plays already (a Swiper, known by what it leaves on its element):
      // marked as a stepping set too, two scripts moved the same slides, and a slideshow that opens the page was pushed
      // out of view with everything on it, leaving the first screen bare (2026-12-14).
      { let own = !!p.closest('.swiper-initialized, .swiper-container-initialized'); for (let a = p; a && !own; a = a.parentElement) if (a.swiper || a.__pvSwiper) own = true; if (own) continue; }
      const r = p.getBoundingClientRect(); if (r.width < 40 || r.height < 40) continue;
      p.setAttribute('data-preserve-cy', String(k++));
    }
    return k;
  });
  const found = [];
  for (let i = 0; i < n; i++) {
    const sel = `[data-preserve-cy="${i}"]`;
    await page.evaluate((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); scrollTo(0, Math.max(0, r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2))); }, sel);
    await sleep(300);
    const res = await page.evaluate(async ([s, arrowsOn]) => {
      const p = document.querySelector(s), K = [...p.children];
      const look = (e) => { const c = getComputedStyle(e), m = new DOMMatrix(c.transform === 'none' ? undefined : c.transform);
        return { v: [m.m41, m.m42, Math.hypot(m.m11, m.m12), +c.opacity, c.visibility === 'hidden' ? 1 : 0, parseInt(c.zIndex) || 0], t: c.transform, o: c.opacity, vis: c.visibility, z: c.zIndex }; };
      const same = (a, b) => Math.abs(a[0] - b[0]) <= 3 + Math.abs(b[0]) * 0.02 && Math.abs(a[1] - b[1]) <= 3 + Math.abs(b[1]) * 0.02 && Math.abs(a[2] - b[2]) <= 0.02 && Math.abs(a[3] - b[3]) <= 0.03 && a[4] === b[4];
      const still = (A, B) => A.every((a, j) => Math.abs(a.v[0] - B[j].v[0]) < 0.6 && Math.abs(a.v[1] - B[j].v[1]) < 0.6 && Math.abs(a.v[2] - B[j].v[2]) < 0.003 && Math.abs(a.v[3] - B[j].v[3]) < 0.01 && a.v[4] === B[j].v[4]);
      const rests = []; let prev = null, cur = null, t0 = performance.now(), since = t0, lastMove = null;
      const map = (A, B) => { const m = []; for (let j = 0; j < K.length; j++) { const to = A.findIndex((a) => same(B[j].v, a.v)); if (to < 0) return null; m.push(to); } return new Set(m).size === m.length ? m : null; };
      // Up to 14 s, and no longer once the first step is plainly not a handing round, or nothing has rested in 8 s.
      while (performance.now() - t0 < 14000 && rests.length < 3) {
        if (rests.length === 2 && !map(rests[0].L, rests[1].L)) break;
        if (!rests.length && performance.now() - t0 > 8000) break;
        const L = K.map(look), t = performance.now();
        if (prev && still(prev, L)) { if (!cur && t - since >= 250) { cur = { t: since, L, moved: lastMove }; rests.push(cur); } }
        else { if (prev) { if (cur) lastMove = { from: t }; cur = null; since = t; if (lastMove) lastMove.to = t; } }
        prev = L; await new Promise((r) => setTimeout(r, 60));
      }
      if (rests.length < 3) return { why: 'rested ' + rests.length + ' times' };
      const m1 = map(rests[0].L, rests[1].L), m2 = map(rests[0].L, rests[2].L);
      if (!m1 || !m2) return { why: 'not handed round' };
      if (m1.every((x, j) => x === j)) return { why: 'did not move' };
      // The second step does what the first did: whoever was in place a went to place m1[a].
      if (!m2.every((x, j) => x === m1[m1[j]])) return { why: 'steps differ' };
      // (The first rest may have begun before we looked: its start says nothing.)
      const T = Math.round(rests[2].t - rests[1].t), d = Math.round(Math.min(T * 0.9, Math.max(150, (rests[1].t - (rests[1].moved?.from ?? rests[1].t - 600)))));
      const places = rests[0].L.map((l) => ({ t: l.t, o: l.o, vis: l.vis, z: l.z }));
      // Only what differs between places is ours to write.
      const keys = ['t', 'o', 'vis', 'z'].filter((k) => new Set(places.map((q) => q[k])).size > 1);
      K.forEach((e, j) => e.setAttribute('data-pv-cyc', String(j)));
      const cy = { T, d, m: m1, keys, places: places.map((q) => Object.fromEntries(keys.map((k) => [k, q[k]]))) };
      // Its own arrows, when it has them: the nearest box around it that holds one control saying "next" (and at most one
      // saying "previous"), outside the moving parts. Named on the control's words, class, label or its attributes' names
      // (AvroKO's slider writes data-slider-button-next). Our stand-in steps the set from them (build.mjs CYCLE_SCRIPT);
      // without, AvroKO's hero arrows did nothing in the copy (Jeremy's review, 2026-12-23). PRESERVE_OFF=cycleArrows
      let arrows = 0;
      if (arrowsOn) {
        const cid = document.querySelectorAll('[data-pv-cycle]').length; cy.id = cid;
        const says = (e, re) => { if (re.test(e.getAttribute('aria-label') || '') || re.test(e.getAttribute('title') || '') || re.test(String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || ''))) return true; for (const at of e.getAttributeNames()) if (/^(data-|aria-controls)/.test(at) && re.test(at)) return true; return false; };
        const NX = /(^|[-_\s])next($|[-_\s])/i, PV = /(^|[-_\s])prev(ious)?($|[-_\s])/i;
        for (let a = p.parentElement, up = 0; a && a !== document.body && up < 5; a = a.parentElement, up++) {
          const pick = (re) => { const L = [...a.querySelectorAll('*')].filter((e) => !p.contains(e) && !e.contains(p) && says(e, re) && e.getBoundingClientRect().width >= 8); return L.filter((e) => !L.some((o) => o !== e && o.contains(e))); };
          const nx = pick(NX); if (!nx.length) continue;
          const pv = pick(PV); if (nx.length > 1 || pv.length > 1) break;
          nx[0].setAttribute('data-pv-cycn', cid + ':1'); arrows++;
          if (pv.length) { pv[0].setAttribute('data-pv-cycn', cid + ':-1'); arrows++; }
          a.setAttribute('data-pv-cycscope', String(cid));
          break;
        }
      }
      // Places a whole number of the parts' own widths (or heights) apart, as slides side by side are: the size they
      // had here goes along, so the stand-in steps by the size they have at the window's width. Saved as plain
      // distances, a slideshow of window-wide pictures overlapped or left gaps at every other width (a first-copy
      // fix on a hotel group's opening slideshow, 2026-12-23). `window.__pvNoCycleUnit` turns it off.
      if (!window.__pvNoCycleUnit && keys.includes('t')) {
        // (The size as laid out, to a fraction of a pixel and whatever the part's own transform: a whole pixel off per
        // slide would show as a seam.)
        const size = (e) => { const c = getComputedStyle(e); return [parseFloat(c.width) || e.offsetWidth, parseFloat(c.height) || e.offsetHeight]; };
        const [w, h] = size(K[0]), v0 = rests[0].L[0].v;
        const whole = (x, u) => u >= 40 && Math.abs(x / u - Math.round(x / u)) <= 0.01 + 1.5 / u;
        const dx = rests[0].L.map((l) => l.v[0] - v0[0]), dy = rests[0].L.map((l) => l.v[1] - v0[1]);
        const ux = dx.some((x) => Math.abs(x) > 1) && K.every((e) => Math.abs(size(e)[0] - w) < 1) && dx.every((x) => whole(x, w));
        const uy = dy.some((y) => Math.abs(y) > 1) && K.every((e) => Math.abs(size(e)[1] - h) < 1) && dy.every((y) => whole(y, h));
        if (ux || uy) cy.u = [ux ? Math.round(w * 100) / 100 : 0, uy ? Math.round(h * 100) / 100 : 0];
      }
      p.setAttribute('data-pv-cycle', JSON.stringify(cy));
      return { T, d, n: K.length, keys, arrows };
    }, [sel, otherPlatform() && !ruleOff('cycleArrows')]);
    if (process.env.PV_DEBUG_TM) console.log('steppingSets', i, JSON.stringify(res));
    if (res && res.T) found.push(res);
  }
  await page.evaluate(() => { document.querySelectorAll('[data-preserve-cy]').forEach((e) => e.removeAttribute('data-preserve-cy')); scrollTo(0, 0); });
  await sleep(300);
  return found.length;
}

// Scenes that play themselves in a loop (ramp.com's product demos, 2026-12-12: a question is typed out, a pointer
// glides to a button, a dashboard fades in and its figures count up, then it all starts over about every ten seconds,
// done by the site's code rewriting texts and styles on a fixed set of parts; the code is dropped, so the copy showed
// one frozen moment). Found by what the page does, whatever built it: with nothing touching the page, parts whose
// written styles or texts keep changing are grouped by the section-sized box around them, and each box is watched
// until what it does repeats: every part restyled again one period later, and the whole box looking the same one
// period apart at its quiet moments. One period is kept, each part's written styles and text with their times, for
// our stand-in to play round (build.mjs SCENE_SCRIPT): the box's data-pv-scene is its number in
// script#preserve-scenes-data, each part's data-pv-sc its place in that scene. Parts another recorder had marked as
// an entrance or as a set stepping between places, and which the scene restyles, are the scene's from then on.
// A box whose doings do not repeat, or that adds and removes elements, is left as it is and named in the report.
export async function scenes(page, { surveyMs = 3400, quietMs = 1200, maxScreens = 20, watchMs = 46000, maxRegions = 5, budgetMs = 240000 } = {}) {
  const t00 = Date.now();
  const { H, vh } = await page.evaluate(() => ({ H: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight), vh: innerHeight }));
  await page.mouse.move(2, Math.round(vh / 2)).catch(() => {});
  await page.evaluate(() => {
    const W = window.__pvSc = { n: new Map(), roots: [] };
    // Nor anything inside a carousel our slider script plays already (a Swiper, known by what it leaves on its element):
    // recorded as a scene too, a slideshow that opens the page was replayed by two scripts and stood stuck between two
    // slides (2026-12-14).
    W.swiper = (e) => { if (e.closest('.swiper-initialized,.swiper-container-initialized')) return true; for (let a = e; a; a = a.parentElement) if (a.swiper || a.__pvSwiper) return true; return false; };
    W.skip = (e) => !!e.closest('[data-pv-tick],[data-pv-scroll],[data-pv-dir],[data-pv-gal],[data-pv-pointer],[data-pv-follow],video,iframe,canvas') || W.swiper(e);
    W.textOnly = (m) => m.type === 'characterData' || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 3));
    W.mo = new MutationObserver((ms) => { for (const m of ms) {
      if (m.type === 'childList' && !W.textOnly(m)) continue;
      const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!e || !e.isConnected) continue;
      W.n.set(e, (W.n.get(e) || 0) + 1); } });
    W.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], characterData: true, childList: true });
  });
  // First look: a screen at a time, what still changes by itself once arriving there has settled.
  // (The first screen is watched for longer and never left early: a headline that rolls to its next word every five
  // seconds or so was seen moving in that short look one time in four. Archtober's desktop word roller was found on
  // the phone layout and missed on desktop, where the copy's headline stood still (Webflow thread, 2026-12-26). Other
  // platforms only. PRESERVE_OFF=sceneFirstLong)
  const firstLong = otherPlatform() && !ruleOff('sceneFirstLong');
  for (let i = 0, y = 0; i < maxScreens && y < H && Date.now() - t00 < budgetMs * 0.45; i++, y += vh) {
    await page.evaluate((y) => scrollTo(0, y), y); await sleep(quietMs);
    // A screen where nothing at all changes by itself in the first 700 ms is left at once: most screens of most
    // pages, which then cost 1.9 s each and not 3.4 s.
    await page.evaluate(() => window.__pvSc.n.clear()); await sleep(700);
    const long = firstLong && i === 0;
    if (!long && !await page.evaluate(() => { const W = window.__pvSc; return [...W.n.keys()].some((e) => e.isConnected && !W.skip(e)); }).catch(() => true)) continue;
    await sleep(Math.max(0, (long ? Math.max(surveyMs, 6500) : surveyMs) - quietMs - 700));
    await page.evaluate(() => {
      const W = window.__pvSc, vh = innerHeight;
      const act = [...W.n].filter(([e, n]) => n >= 3 && e.isConnected && !W.skip(e)).map(([e]) => e).filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 2 && r.bottom > 0 && r.top < vh; });
      for (const e of act) {
        let g = e; for (; g.parentElement && g.parentElement !== document.body && g.parentElement !== document.documentElement; g = g.parentElement) { const r = g.getBoundingClientRect(); if (r.width >= 280 && r.height >= 180) break; }
        const r = g.getBoundingClientRect(); if (g === document.body || r.height > vh * 2 || r.width < 40) continue;
        // One box per scene: a box inside one already found is that one's; one around boxes already found takes
        // their place while it still fits a screen and a half.
        if (W.roots.some((x) => x === g || x.contains(g))) continue;
        const inner = W.roots.filter((x) => g.contains(x));
        if (inner.length && r.height > vh * 1.5) continue;
        W.roots = W.roots.filter((x) => !inner.includes(x)); W.roots.push(g);
      }
    });
  }
  // Parents whose elements were put in and taken out at a steady pace since the page began (CHURN_INIT): the box
  // around each goes to swaps(), and is not watched as a scene.
  await page.evaluate(() => { const W = window.__pvSc, C = window.__pvChurn; if (!C) return; const boxes = [];
    for (const [p, L] of C) { if (L.length < 3 || !p.isConnected || W.skip(p)) continue;
      // A steady pace: the shortest wait between two swaps was kept to at least twice (longer waits are the times
      // the box was off screen, where such timers often rest).
      const d = []; for (let k = 1; k < L.length; k++) d.push(L[k] - L[k - 1]);
      const m = Math.min(...d); if (m < 900 || m > 20000 || d.filter((x) => x - m < m * 0.2 + 150).length < 2) continue;
      let g = p; for (; g.parentElement && g.parentElement !== document.body && g.parentElement !== document.documentElement; g = g.parentElement) { const r = g.getBoundingClientRect(); if (r.width >= 280 && r.height >= 180) break; }
      const r = g.getBoundingClientRect(); if (g === document.body || g === document.documentElement || r.height > innerHeight * 2 || r.width < 40 || r.height < 20) continue;
      // Parents that swap at the same moments at the same pace are one box: the smallest one around them all.
      const same = boxes.find((x) => Math.abs(x.m - m) < 150 && Math.abs(x.t - L[L.length - 1]) < 400);
      if (same) { let a = same.g; while (a && !a.contains(g)) a = a.parentElement; if (a && a !== document.body && a !== document.documentElement && a.getBoundingClientRect().height <= innerHeight * 2) same.g = a; continue; }
      boxes.push({ g, m, t: L[L.length - 1] }); }
    let B = boxes.map((x) => x.g); B = B.filter((g, i) => !B.some((x, j) => j !== i && x.contains(g) && (x !== g || j < i)));
    { const boxes = B;
    boxes.slice(0, 4).forEach((g) => g.setAttribute('data-preserve-swapbox', ''));
    W.roots = W.roots.filter((x) => !boxes.some((g) => g === x || g.contains(x) || x.contains(g))); } });
  await page.evaluate(() => { const W = window.__pvSc; W.mo.disconnect(); W.roots.slice(0, 8).forEach((g, i) => g.setAttribute('data-preserve-scn', String(i))); });
  const nRoots = await page.evaluate(() => document.querySelectorAll('[data-preserve-scn]').length);
  const out = { boxes: nRoots, kept: 0, scenes: [], left: [] };
  const data = [];
  for (let i = 0; i < nRoots && out.kept < maxRegions; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    const sel = `[data-preserve-scn="${i}"]`;
    const ok = await page.evaluate((sel) => {
      const g = document.querySelector(sel); if (!g) return false;
      const r = g.getBoundingClientRect(), at = { y: Math.round(r.top + scrollY), h: Math.round(r.height) }; scrollTo(0, Math.max(0, r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2)));
      return at;
    }, sel);
    if (!ok) continue;
    await sleep(900);
    await page.evaluate((sel) => {
      const g = document.querySelector(sel), W = window.__pvSc;
      const R = W.rec = { t0: performance.now(), els: [], ix: new Map(), churn: 0, attrs: 0, an: {} };
      const leaf = (e) => e.childNodes.length > 0 && [...e.childNodes].every((n) => n.nodeType === 3);
      const all = [g, ...g.querySelectorAll('*')].slice(0, 2500);
      // How each part stood when the watch began.
      for (const e of all) { e.__pvS0 = e.getAttribute('style') || ''; if (leaf(e) || !e.childNodes.length) e.__pvX0 = e.textContent; }
      const of = (e) => { let o = R.ix.get(e); if (!o) { o = { e, s0: e.__pvS0, x0: e.__pvX0, s: [], x: [], g: {}, g0: {} }; if (o.s0 === undefined) o.s0 = ''; R.ix.set(e, o); R.els.push(o); } return o; };
      R.mo = new MutationObserver((ms) => { const t = performance.now() - R.t0; for (const m of ms) {
        if (m.type === 'attributes') {
          if (m.attributeName === 'style') { const e = m.target; if (W.skip(e)) continue; const v = e.getAttribute('style') || '', o = of(e), l = o.s.length ? o.s[o.s.length - 1][1] : o.s0; if (v !== l) o.s.push([t, v]); }
          // A drawing's own attributes (a circle's place and size, a path's shape) are kept like written styles.
          else if (m.target instanceof SVGElement && !/^(class$|data-|aria-|tabindex$|id$|href$|xlink:)/.test(m.attributeName)) { const e = m.target; if (W.skip(e)) continue; const a = m.attributeName, v = e.getAttribute(a), o = of(e), L = (o.g[a] ||= []); if (!L.length) o.g0[a] = m.oldValue; const l = L.length ? L[L.length - 1][1] : m.oldValue; if (v !== l) L.push([t, v]); }
          else if (!/^(data-pv|data-preserve|aria-|tabindex|id$|title$)/.test(m.attributeName) && m.target.getAttribute(m.attributeName) !== m.oldValue) { R.attrs++; const k = m.target.tagName.toLowerCase() + '@' + m.attributeName; R.an[k] = (R.an[k] || 0) + 1; }
          continue;
        }
        if (m.type === 'childList' && !W.textOnly(m)) { if ([...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(n.tagName))) R.churn++; continue; }
        const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!e || !e.isConnected || W.skip(e)) continue;
        if (!(e.childNodes.length === 0 || leaf(e))) continue;
        const v = e.textContent, o = of(e), l = o.x.length ? o.x[o.x.length - 1][1] : o.x0; if (v !== l) o.x.push([t, v]);
      } });
      R.mo.observe(g, { subtree: true, attributes: true, attributeOldValue: true, characterData: true, childList: true });
      // When do its doings repeat? Bursts (a part changing again after a pause) must come round one period later,
      // and the box must look the same one period apart at moments when nothing is changing.
      W.period = () => {
        const now = performance.now() - R.t0, ev = (o) => o.s.concat(o.x, ...Object.values(o.g)).map((x) => x[0]).sort((a, b) => a - b);
        const B = []; let first = Infinity;
        R.els.forEach((o, i) => { const T = ev(o); T.forEach((t, k) => { if (k === 0 || t - T[k - 1] > 350) B.push([i, t]); }); if (T.length) first = Math.min(first, T[0]); });
        if (B.length < 4) return { T: 0, bursts: B.length };
        const by = new Map(); for (const [i, t] of B) { const L = by.get(i) || []; L.push(t); by.set(i, L); }
        let cand = []; for (const L of by.values()) for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length && b < a + 12; b++) { const d = L[b] - L[a]; if (d >= 1200 && d <= 23000) cand.push(d); }
        cand.sort((a, b) => a - b); const C = []; for (const d of cand) { const l = C[C.length - 1]; if (l && d - l[0] / l[1] < 120) { l[0] += d; l[1]++; } else C.push([d, 1]); }
        const has = (i, t) => (by.get(i) || []).some((x) => Math.abs(x - t) <= 200);
        const num = (v) => String(v).replace(/-?\d*\.?\d+(e-?\d+)?/g, (m) => String(Math.round(+m * 2) / 2));
        const at = (L, v0, t) => { let v = v0; for (const x of L) { if (x[0] <= t) v = x[1]; else break; } return v; };
        const all = R.els.flatMap(ev).sort((a, b) => a - b);
        for (const [sum, n] of C) {
          const T = sum / n; if (now - first < 2 * T + 400) continue;
          const fw = B.filter(([, t]) => t <= now - T - 500), bw = B.filter(([, t]) => t >= first + T + 500);
          if (fw.length < 3 || fw.filter(([i, t]) => has(i, t + T)).length < fw.length * 0.85 || bw.filter(([i, t]) => has(i, t - T)).length < bw.length * 0.85) continue;
          // Quiet moments (nothing within 150 ms either side), or failing that any moments, compared one period on.
          const q = []; for (let k = 0; k + 1 < all.length; k++) if (all[k + 1] - all[k] > 320 && all[k] + 160 < now - T - 200) q.push(all[k] + 160);
          const calm = q.length >= 2, probe = calm ? q.filter((_, k) => k % Math.ceil(q.length / 6) === 0) : [0.15, 0.4, 0.65, 0.9].map((f) => first + (now - T - first) * f);
          let good = 0;
          for (const t of probe) { let same = 0, tot = 0; for (const o of R.els) { if (!o.s.length && !o.x.length) continue; tot++; const a = num(at(o.s, o.s0, t)) + '\u0001' + at(o.x, o.x0, t), b = num(at(o.s, o.s0, t + T)) + '\u0001' + at(o.x, o.x0, t + T); if (a === b) same++; } if (tot && same >= tot * (calm ? 0.9 : 0.5)) good++; }
          if (good >= Math.ceil(probe.length * 0.75)) return { T, calm, bursts: B.length, first, now, q };
        }
        return { T: 0, bursts: B.length, cands: C.length };
      };
    }, sel);
    let per = null; const w0 = Date.now();
    while (Date.now() - w0 < watchMs) {
      await sleep(Date.now() - w0 < 7000 ? 7000 : 2500);
      per = await page.evaluate(() => window.__pvSc.period()).catch(() => null);
      if (per && per.T) break;
      if (per && per.bursts < 2 && Date.now() - w0 > 12000) break;
      // A box that adds and removes elements is not a scene (swaps() looks at it next): no need to watch on.
      if (Date.now() - w0 >= 7000 && await page.evaluate(() => window.__pvSc.rec.churn > 0).catch(() => false)) { per = null; break; }
    }
    const res = await page.evaluate(([sel, per, n]) => {
      const W = window.__pvSc, R = W.rec, g = document.querySelector(sel); R.mo.disconnect();
      const why = (w) => ({ why: w, churn: R.churn, attrs: R.attrs, an: R.an, parts: R.els.filter((o) => o.s.length || o.x.length || Object.keys(o.g).length).length });
      if (R.churn) { g.setAttribute('data-preserve-swapbox', ''); return why('adds and removes elements'); }
      if (!per || !per.T) return why(per && per.bursts < 2 ? 'nothing repeats (it had stopped)' : 'no repeat found');
      const T = per.T, now = performance.now() - R.t0;
      // One period, starting just before a burst that follows the longest pause (the seam falls where nothing moves).
      const all = R.els.flatMap((o) => o.s.concat(o.x, ...Object.values(o.g)).map((x) => x[0])).sort((a, b) => a - b);
      let a0 = Math.max(0, now - T - 50), gap = 0;
      for (let k = 0; k + 1 < all.length; k++) { const d = all[k + 1] - all[k], st = all[k + 1] - Math.min(60, d / 2); if (d > gap && st >= per.first && st + T <= now) { gap = d; a0 = st; } }
      const probe = document.createElement('i');
      const decl = (txt) => { probe.style.cssText = txt || ''; const o = {}; for (const k of probe.style) o[k] = probe.style.getPropertyValue(k) + (probe.style.getPropertyPriority(k) ? ' !important' : ''); return o; };
      const short = (v) => v.replace(/-?\d+\.\d{3,}/g, (m) => String(+(+m).toFixed(2)));
      const at = (L, v0, t) => { let v = v0; for (const x of L) { if (x[0] <= t) v = x[1]; else break; } return v; };
      const E = [];
      for (const o of R.els) {
        const S = o.s.filter((x) => x[0] > a0 && x[0] <= a0 + T), X = o.x.filter((x) => x[0] > a0 && x[0] <= a0 + T);
        const ent = { e: o.e };
        for (const a in o.g) {
          const L = o.g[a].filter((x) => x[0] > a0 && x[0] <= a0 + T); if (!L.length) continue;
          let F = [[0, at(o.g[a], o.g0[a], a0)], ...L.map(([t, v]) => [Math.round(t - a0), v])].map(([t, v]) => [t, v == null ? null : short(String(v))]);
          let kept = -1e9; F = F.filter((f, k) => { if (k === 0 || k === F.length - 1 || F[k + 1][0] - f[0] > 70 || f[0] - kept >= 40) { kept = f[0]; return true; } return false; });
          (ent.g ||= {})[a] = F;
        }
        if (!S.length && !X.length && !ent.g) continue;
        if (S.length) {
          const fr = [[0, decl(at(o.s, o.s0, a0))], ...S.map(([t, v]) => [Math.round(t - a0), decl(v)])];
          const names = [...new Set(fr.flatMap((f) => Object.keys(f[1])))].filter((k) => !/^(transition|animation)/.test(k) && fr.some((f) => (f[1][k] || '') !== (fr[0][1][k] || '')) && !fr.some((f) => /url\(/.test(f[1][k] || '')));
          if (names.length) {
            let F = fr.map(([t, d]) => [t, names.map((k) => short(d[k] || ''))]);
            // A frame every 40 ms is enough (the stand-in glides between them); the last frame before each pause stays.
            let kept = -1e9; F = F.filter((f, k) => { if (k === 0 || k === F.length - 1 || F[k + 1][0] - f[0] > 70 || f[0] - kept >= 40) { kept = f[0]; return true; } return false; });
            F = F.filter((f, k) => k === 0 || f[1].join('\u0001') !== F[k - 1][1].join('\u0001') || (k + 1 < F.length && F[k + 1][1].join('\u0001') !== f[1].join('\u0001')));
            if (F.length > 600) { const st = Math.ceil(F.length / 600); F = F.filter((_, k) => k % st === 0 || k === F.length - 1); }
            ent.k = names; ent.f = F;
          }
        }
        if (X.length) ent.x = [[0, at(o.x, o.x0, a0)], ...X.map(([t, v]) => [Math.round(t - a0), v.slice(0, 400)])];
        if (ent.k || ent.x || ent.g) E.push(ent);
      }
      if (!E.length) return why('nothing to keep');
      if (E.length > 120) return why('too many parts');
      const size = JSON.stringify(E.map((x) => [x.k, x.f, x.x, x.g])).length; if (size > 400000) return why('too much to keep');
      g.setAttribute('data-pv-scene', String(n));
      E.forEach((x, i) => { x.e.setAttribute('data-pv-sc', n + ':' + i); x.e.removeAttribute('data-pv-reveal'); });
      // A stepping set whose parts the scene moves is the scene's now (one clock for the whole box).
      for (const p of [g, ...g.querySelectorAll('[data-pv-cycle]')]) if (p.hasAttribute('data-pv-cycle') && [...p.children].some((c) => c.hasAttribute('data-pv-sc'))) { p.removeAttribute('data-pv-cycle'); [...p.children].forEach((c) => c.removeAttribute('data-pv-cyc')); }
      return { T: Math.round(T), parts: E.length, size, attrs: R.attrs, an: R.an, data: { T: Math.round(T), e: E.map((x) => ({ k: x.k, f: x.f, x: x.x, g: x.g })) } };
    }, [sel, per, data.length]).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (process.env.PV_DEBUG_TM) console.log('scenes', i, JSON.stringify({ ...res, data: undefined }), JSON.stringify(per && { T: per.T, calm: per.calm, bursts: per.bursts }));
    if (res && res.data) { data.push(res.data); out.kept++; out.scenes.push({ ...ok, T: res.T, parts: res.parts, size: res.size, otherAttrs: res.attrs }); }
    else if (res) out.left.push({ ...ok, ...res });
  }
  await page.evaluate((data) => {
    document.querySelectorAll('[data-preserve-scn]').forEach((e) => e.removeAttribute('data-preserve-scn'));
    if (data.length) { let el = document.getElementById('preserve-scenes-data'); if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-scenes-data'; document.body.appendChild(el); } el.textContent = JSON.stringify(data); }
    delete window.__pvSc; scrollTo(0, 0);
  }, data);
  await sleep(300);
  return out;
}

// Pointer followers (2026-11-13: hello world studio's 3D cursor, not crispy enough's little pictures that follow the
// pointer over some blocks): owner scripts hide the arrow and move a small fixed element with the pointer, everywhere
// or only while it is over one block. Those scripts are dropped, so the copy showed the follower frozen where it sat
// (or not at all). Find them by watching what moves with the mouse: anything fixed that ignores the pointer and moves
// by as much as the mouse did. For the hidden ones, hover each block to find the one that shows it. Each is marked with
// what our stand-in (build.mjs POINTER_SCRIPT) needs: where it sits relative to the pointer, the block that shows it,
// and whether the arrow is hidden there. Desktop only: phones have no pointer.
export async function pointerFollowers(page) {
  const other = otherPlatform(), more = other && !ruleOff('pointerLagLook');
  const n = await page.evaluate((other) => {
    let k = 0;
    for (const el of document.body.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.pointerEvents !== 'none') continue;
      const par = el.parentElement && getComputedStyle(el.parentElement);
      const onPage = cs.position === 'absolute' && (!el.offsetParent || el.offsetParent === document.body || el.offsetParent === document.documentElement) && (!par || par.position === 'static');
      // (Webflow's own pattern: a fixed layer that ignores the pointer, with the follower as a plain child moved by a
      // transform; the layer is hidden until the pointer is over one section. Brandworks, first Webflow round, Dec 10.)
      if (cs.position !== 'fixed' && !onPage && !((cs.position === 'absolute' || (other && /^(static|relative)$/.test(cs.position))) && par && par.position === 'fixed' && par.pointerEvents === 'none')) continue;
      if (el.querySelectorAll('*').length > 30 || el.textContent.trim().length > 60) continue;
      el.setAttribute('data-preserve-fc', String(k++));
    }
    return k;
  }, other).catch(() => 0);
  if (!n) return [];
  const snap = () => page.evaluate(() => [...document.querySelectorAll('[data-preserve-fc]')].map((e) => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return { k: +e.getAttribute('data-preserve-fc'), vis: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none', x: r.left, y: r.top, w: r.width, h: r.height, tf: e.style.transform, il: e.style.left + '|' + e.style.top };
  }));
  const cursorAt = (x, y) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? getComputedStyle(e).cursor : ''; }, [x, y]);
  const moved = (a, b, dx, dy) => a && b && a.vis && b.vis && Math.abs((b.x - a.x) - dx) < Math.abs(dx) * 0.25 + 4 && Math.abs((b.y - a.y) - dy) < Math.abs(dy) * 0.25 + 4;
  const found = [];
  // Everywhere on the page.
  await page.evaluate(() => scrollTo(0, 0)); await sleep(300);
  await page.mouse.move(300, 300, { steps: 5 }); await sleep(700);
  const s1 = await snap();
  await page.mouse.move(700, 500, { steps: 12 }); await sleep(1000);
  const s2 = await snap();
  for (const b of s2) {
    const a = s1.find((x) => x.k === b.k);
    if (moved(a, b, 400, 200)) found.push({ k: b.k, t: 'page', by: a.tf !== b.tf ? 'transform' : a.il !== b.il ? 'left' : '', dx: Math.round(b.x - 700), dy: Math.round(b.y - 500), cx: Math.round(b.x + b.w / 2 - 700), cy: Math.round(b.y + b.h / 2 - 500), cur: await cursorAt(700, 500) === 'none' ? 'none' : '' });
  }
  // (Other platforms: one that shows only over a section passes for page-wide when both spots above fell inside that
  // section. Page-wide means it is still there in a far corner; otherwise it is looked for block by block below.)
  if (other && found.length) {
    await page.mouse.move(60, 60, { steps: 6 }); await sleep(1000);
    const s3 = await snap();
    for (const f of [...found]) { const c = s3.find((x) => x.k === f.k); if (!c || !c.vis) { found.splice(found.indexOf(f), 1); const o = s2.find((x) => x.k === f.k); if (o) o.vis = false; } }
  }
  // Only over a block: hover each block and see which hidden follower appears and moves with the pointer.
  const hidden = s2.filter((x) => !x.vis && !found.some((f) => f.k === x.k)).map((x) => x.k);
  if (hidden.length) {
    const blocks = await page.evaluate((other) => {
      // On other platforms: the parts of the page where the site hides the arrow (the outermost of each), then its sections.
      const noArrow = other ? [...document.body.querySelectorAll('*')].filter((e) => getComputedStyle(e).cursor === 'none' && (!e.parentElement || getComputedStyle(e.parentElement).cursor !== 'none')).slice(0, 40) : [];
      const bs = [...new Set([...noArrow, ...document.querySelectorAll('.sqs-block[id], .fe-block[id], [id^="block-"]' + (other ? ', section, main > div' : ''))])].slice(0, 200);
      bs.forEach((b, i) => b.setAttribute('data-preserve-pb', String(i)));
      return bs.length;
    }, other);
    for (let i = 0; i < blocks && hidden.length; i++) {
      // Sites often scroll smoothly: jump, then measure once the page has settled.
      const ok = await page.evaluate((i) => { const b = document.querySelector(`[data-preserve-pb="${i}"]`); if (!b) return false; b.scrollIntoView({ block: 'center', behavior: 'instant' }); return true; }, i);
      if (!ok) continue;
      await sleep(150);
      // (On other platforms a block can be taller than the window: the middle of the part in view will do.)
      const box = await page.evaluate(([i, other]) => { const r = document.querySelector(`[data-preserve-pb="${i}"]`).getBoundingClientRect(); if (other) { const t = Math.max(r.top, 0), b = Math.min(r.bottom, innerHeight), l = Math.max(r.left, 0), rt = Math.min(r.right, innerWidth); return rt - l > 20 && b - t > 60 ? { x: (l + rt) / 2, y: Math.min(innerHeight - 45, (t + b) / 2) } : null; } return r.width > 20 && r.height > 20 && r.top >= 0 && r.bottom <= innerHeight + r.height ? { x: r.left + r.width / 2, y: Math.max(10, Math.min(innerHeight - 30, r.top + r.height / 2)) } : null; }, [i, other]);
      if (!box) continue;
      // (Other platforms' followers glide to the pointer and fade in: give them time to arrive.)
      await page.mouse.move(box.x, box.y, { steps: 2 }); await sleep(other ? 900 : 120);
      const a = await snap();
      if (!a.some((x) => x.vis && hidden.includes(x.k))) continue;
      await page.mouse.move(box.x + 30, box.y + 15, { steps: 4 }); await sleep(other ? 900 : 250);
      const b = await snap();
      for (const k of [...hidden]) {
        const p = a.find((x) => x.k === k), q = b.find((x) => x.k === k);
          if (!moved(p, q, 30, 15)) continue;
        const f = { k, t: 'block', b: i, like: other, dx: Math.round(q.x - box.x - 30), dy: Math.round(q.y - box.y - 15), cur: await cursorAt(box.x + 30, box.y + 15) === 'none' ? 'none' : '' };
        found.push(f);
        hidden.splice(hidden.indexOf(k), 1);
        // Some travel less than the pointer does (Brandworks' circle crosses three quarters of the window while the
        // pointer crosses all of it): two spots well apart inside the block give how far it goes for the pointer's move.
        if (other) {
          const span = await page.evaluate((i) => { const r = document.querySelector(`[data-preserve-pb="${i}"]`).getBoundingClientRect(); const l = Math.max(r.left, 0), rt = Math.min(r.right, innerWidth), t = Math.max(r.top, 0), bt = Math.min(r.bottom, innerHeight); return { x1: l + (rt - l) * 0.15, x2: l + (rt - l) * 0.85, y1: t + (bt - t) * 0.25, y2: t + (bt - t) * 0.75 }; }, i).catch(() => null);
          if (span && span.x2 - span.x1 >= 100) {
            await page.mouse.move(span.x1, span.y1, { steps: 4 }); await sleep(1100); const p1 = (await snap()).find((x) => x.k === k);
            await page.mouse.move(span.x2, span.y2, { steps: 8 }); await sleep(1100); const p2 = (await snap()).find((x) => x.k === k);
            if (p1 && p2 && p1.vis && p2.vis) {
              const ax = (p2.x - p1.x) / (span.x2 - span.x1), ay = span.y2 - span.y1 >= 60 ? (p2.y - p1.y) / (span.y2 - span.y1) : 1;
              if (ax > 0.3 && ax < 1.5 && Math.abs(ax - 1) > 0.06) { f.ax = Math.round(ax * 1000) / 1000; f.bx = Math.round(p2.x - f.ax * span.x2); }
              if (ay > 0.3 && ay < 1.5 && Math.abs(ay - 1) > 0.06) { f.ay = Math.round(ay * 1000) / 1000; f.by = Math.round(p2.y - f.ay * span.y2); }
            }
          }
        }
      }
    }
  }
  // The look of each page-wide one at rest and over a link: some grow or change colour over links, some take a class.
  // (Other platforms: also how much larger it stands, by its transform, and its border: a ring that doubles and gains
  // a line over links without changing its box or its class, and how long the site lets it take to catch up with the
  // pointer, where the property it is moved by has a transition: Capital Group's pointer circle, 2026-12-23.)
  const look = (k) => page.evaluate(([k, more]) => { const e = document.querySelector(`[data-preserve-fc="${k}"]`); if (!e) return null; const cs = getComputedStyle(e); const o = { w: cs.width, h: cs.height, bg: cs.backgroundColor, cls: e.className };
    if (more) { const m = /^matrix\(([-\d.e]+),\s*([-\d.e]+)/.exec(cs.transform); o.sc = m ? Math.round(Math.hypot(+m[1], +m[2]) * 1000) / 1000 : 1; o.bd = cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor;
      const ps = cs.transitionProperty.split(',').map((x) => x.trim()), ds = cs.transitionDuration.split(',').map((x) => parseFloat(x) * (/ms$/.test(x.trim()) ? 0.001 : 1)), fs2 = cs.transitionTimingFunction.split(/,(?![^(]*\))/).map((x) => x.trim());
      o.tr = ps.map((q, i2) => [q, ds[i2 % ds.length] || 0, fs2[i2 % fs2.length] || 'ease']); }
    return o; }, [k, more]);
  const pageWide = found.filter((f) => f.t === 'page');
  if (pageWide.length) {
    await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
    const spot = await page.evaluate(() => {
      const plain = (x, y) => { const e = document.elementFromPoint(x, y); return e && !e.closest('a,button,[role="button"],input,select,textarea,label'); };
      const link = [...document.querySelectorAll('a[href]')].map((a) => a.getBoundingClientRect()).find((r) => r.width > 8 && r.height > 8 && r.top > 0 && r.bottom < innerHeight);
      let rest = null; for (let y = 120; y < innerHeight - 40 && !rest; y += 60) for (let x = 80; x < innerWidth - 80 && !rest; x += 120) if (plain(x, y)) rest = { x, y };
      return { rest, link: link ? { x: link.left + link.width / 2, y: link.top + link.height / 2 } : null };
    });
    if (spot.rest) {
      await page.mouse.move(spot.rest.x, spot.rest.y, { steps: 4 }); await sleep(900);
      for (const f of pageWide) f.rest = await look(f.k);
      if (spot.link) {
        await page.mouse.move(spot.link.x, spot.link.y, { steps: 4 }); await sleep(900);
        for (const f of pageWide) { const l = await look(f.k); if (l && f.rest && (l.w !== f.rest.w || l.h !== f.rest.h || l.bg !== f.rest.bg || l.cls !== f.rest.cls || (more && (Math.abs(l.sc / (f.rest.sc || 1) - 1) > 0.05 || l.bd !== f.rest.bd)))) f.link = l; }
      }
      // Leave it as it looks at rest, so the saved page doesn't keep a link's look.
      await page.mouse.move(spot.rest.x, spot.rest.y, { steps: 4 }); await sleep(900);
    }
  }
  await page.evaluate((found) => {
    for (const f of found) {
      const e = document.querySelector(`[data-preserve-fc="${f.k}"]`); if (!e) continue;
      const c = { dx: f.dx, dy: f.dy, cur: f.cur, ...(f.cx != null ? { cx: f.cx, cy: f.cy } : {}) };
      if (getComputedStyle(e).position === 'absolute' && getComputedStyle(e.parentElement).position === 'static') c.pg = 1;
      // The layer around it is what the site shows and hides: ours does the same.
      if (/^(static|relative)$/.test(getComputedStyle(e).position) && getComputedStyle(e.parentElement).position === 'fixed') c.wrap = 1;
      if (f.ax != null) { c.ax = f.ax; c.bx = f.bx; } if (f.ay != null) { c.ay = f.ay; c.by = f.by; }
      if (f.rest && f.link) {
        c.hov = { w: f.rest.w, h: f.rest.h, bg: f.rest.bg, lw: f.link.w, lh: f.link.h, lbg: f.link.bg };
        // Classes the owner's code adds over a link (Naughty Nancy's dot gets "active" and its stylesheet doubles it).
        const had = new Set(String(f.rest.cls || '').split(/\s+/)), add = String(f.link.cls || '').split(/\s+/).filter((x) => x && !had.has(x));
        if (add.length) c.hov.add = add.slice(0, 4);
        if (f.link.sc != null && f.rest.sc > 0 && Math.abs(f.link.sc / f.rest.sc - 1) > 0.05) c.hov.sc = Math.round(f.link.sc / f.rest.sc * 1000) / 1000;
        if (f.link.bd != null && f.link.bd !== f.rest.bd) c.hov.bd = [f.rest.bd, f.link.bd];
      }
      if (f.by && f.rest && f.rest.tr) { const want = f.by === 'transform' ? ['transform', 'all', 'translate'] : ['left', 'top', 'all', 'inset'], t = f.rest.tr.find((x) => want.includes(x[0]) && x[1] >= 0.03 && x[1] <= 1);
        if (t) c.lag = [Math.round(t[1] * 1000) / 1000, t[2]]; }
      if (f.t === 'block') {
        const b = document.querySelector(`[data-preserve-pb="${f.b}"]`); if (!b) continue; b.setAttribute('data-pv-ptrig', String(f.k)); c.on = String(f.k);
        // One follower often serves a row of like boxes (Brandworks' dot over each of 16 project pictures): the
        // others of the same kind show it too.
        if (f.like && b.className) for (const o of document.querySelectorAll('[data-preserve-pb]')) if (o !== b && o.tagName === b.tagName && o.className === b.className && !o.hasAttribute('data-pv-ptrig')) o.setAttribute('data-pv-ptrig', String(f.k));
      }
      e.setAttribute('data-pv-pointer', JSON.stringify(c));
    }
    document.querySelectorAll('[data-preserve-fc]').forEach((e) => e.removeAttribute('data-preserve-fc'));
    document.querySelectorAll('[data-preserve-pb]').forEach((e) => e.removeAttribute('data-preserve-pb'));
    scrollTo(0, 0);
  }, found);
  await parkPointer(page); await sleep(300);
  await sleep(500);
  return found.map((f) => ({ t: f.t, dx: f.dx, dy: f.dy, cur: f.cur, link: !!f.link }));
}

// Squarespace's block animations set to play on hover (not crispy enough's boxes tilt a little, 2026-11-13): the
// settings sit in a JSON script next to the block, which Squarespace's own code reads and the copy drops. Keep the
// hover's end state on the block itself (data-pv-hover with CSS variables) for our stylesheet (build.mjs HOVER_FX_CSS).
export function markBlockHovers() {
  let n = 0;
    // Our stand-in (rest pose, hover) turns and moves the block with rotate/scale/translate. Where Squarespace's script
    // had already written its motion settings on the block itself, its own transform rule still works in the copy and
    // the pose was applied twice (hello-world-kosa's Apply Now tab, set to 275deg, came out turned 190deg, gap 115).
    // Those settings go, so its rule falls apart as it does where they were never written, unless they hold a tilt or
    // shift ours doesn't stand in for.
    const dropMotion = (el) => {
      const g = (k) => el.style.getPropertyValue(k).trim();
      if (!g('--m-rotation-z') && !g('--m-opacity') && !g('--m-scale-x')) return;
      const zero = (k) => !g(k) || parseFloat(g(k)) === 0;
      if (!['--m-0-offset-x', '--m-0-offset-y', '--m-0-offset-z', '--m-offset-z', '--m-rotation-x', '--m-rotation-y', '--m-skew-x', '--m-skew-y'].every(zero)) return;
      for (const k of [...el.style]) if (k.startsWith('--m-')) el.style.removeProperty(k);
    };
  for (const t of document.querySelectorAll('script[data-block-animations]')) {
    let j; try { j = JSON.parse(t.textContent); } catch { continue; }
    const mine = (x, k) => x.trigger === k && (x.triggerElement || 'self') === 'self' && x.transforms && x.transforms[0];
    const a = (j.animations || []).find((x) => mine(x, 'hover')), f = (j.animations || []).find((x) => mine(x, 'follow'));
    const el = t.closest('.fe-block') || t.closest('.sqs-block');
    if ((!a && !f) || !el) continue;
    const v = (o, d) => (o && o.value != null ? o.value : d), u = (o, d) => (o && o.unit) || d;
    // The pose the block rests in (its own settings: turned a little, larger, hidden until hovered). Squarespace's rule
    // builds it from properties its script registers, so in the copy the rule fell apart and the block showed plain:
    // Air Skydiving Club's four pictures, hidden until the pointer is over them, showed all the time (2026-12-03).
    // The block's settings as they stand at this window's width: Squarespace keeps what a narrower layout changes (a shift
    // of 20px on phones) beside the main ones, under the breakpoint's name, and the phone copy rested where the desktop
    // one does (an arrow drawn over a circle sat beside it, 2026-12-23).
    const R = ((j) => { const R = JSON.parse(JSON.stringify(j.transforms || {}));
      if (window.__pvNoRestBreakpoints) return R;
      for (const b of j.websitesBreakpoints || []) { const o = b && b.maxWidth && (j.breakpointOverrides || {})[b.id], T = o && o.transforms;
        if (!T || !matchMedia(`(max-width: ${b.maxWidth})`).matches) continue;
        for (const k of Object.keys(T)) R[k] = T[k] && typeof T[k] === 'object' && T[k].value === undefined ? { ...(R[k] || {}), ...T[k] } : T[k]; }
      return R; })(j), rr = v(R.rotation && R.rotation.z, 0), rsx = v(R.scale && R.scale.x, 100) / 100, rsy = v(R.scale && R.scale.y, 100) / 100, ro = v(R.opacity, 100) / 100;
    const rtx = `${v(R.offset && R.offset.x, 0)}${u(R.offset && R.offset.x, 'px')}`, rty = `${v(R.offset && R.offset.y, 0)}${u(R.offset && R.offset.y, 'px')}`;
    if (rr || rsx !== 1 || rsy !== 1 || ro !== 1 || parseFloat(rtx) || parseFloat(rty)) {
      el.style.setProperty('--pv-rr', `${rr}deg`); el.style.setProperty('--pv-rs', `${rsx} ${rsy}`); el.style.setProperty('--pv-ro', String(ro));
      el.style.setProperty('--pv-rtx', rtx); el.style.setProperty('--pv-rty', rty);
      if (R.origin) el.style.setProperty('--pv-hog', `${v(R.origin.x, 50)}${u(R.origin.x, '%')} ${v(R.origin.y, 50)}${u(R.origin.y, '%')}`);
      el.setAttribute('data-pv-rest', ''); dropMotion(el);
    }
    // Set to follow the pointer: while the pointer is within reach of the block's middle, the block shifts towards it,
    // by the set distance at the edge of reach, and eases back when the pointer goes (build.mjs TRAIL_SCRIPT). Only
    // the plain kind, a shift; one that also turns or grows with the pointer is left at rest.
    if (f) {
      const y = f.transforms[0], plain = !v(y.rotation && y.rotation.z, 0) && v(y.scale && y.scale.x, 100) === 100 && v(y.scale && y.scale.y, 100) === 100 && v(y.opacity, 100) === 100;
      const ce = String(f.customEase || '').split(',').map(Number);
      if (plain) el.setAttribute('data-pv-trail', JSON.stringify({ x: [v(y.offset && y.offset.x, 0), u(y.offset && y.offset.x, 'px')], y: [v(y.offset && y.offset.y, 0), u(y.offset && y.offset.y, 'px')], rad: v(f.radius, 100), inv: f.invert ? 1 : 0, snap: f.snapBack === false ? 0 : 1,
        d: Math.max(0.05, Math.min(3, v(f.duration, 0.4))), e: ce.length === 4 && ce.every((q) => isFinite(q)) ? `cubic-bezier(${ce.join(',')})` : 'ease-out', rr, sx: rsx, sy: rsy }));
      if (plain) n++;
    }
    if (!a) continue;
    const x = a.transforms[0];
    const dur = Math.max(0.05, Math.min(3, v(a.duration, 0.5)));
    // The curves, as the live page hands them to the browser (read from its running animations with other settings
    // swapped in, Dec 4; no code of theirs read). A spring moves turn, size and shift: a plain damped spring whose
    // damping is 1 less the bounce, swinging once per duration, run until it stays within a thousandth of rest
    // (checked every sixth of a second) and squeezed into the duration. Fade goes on a curve the bounce bends. Other
    // curves are fixed: ease, ease out, ease in, ease in and out, linear, or the owner's four numbers. A delay holds
    // the hover back, not the way out of it.
    const ce = String(a.customEase || '').split(',').map(Number), b = Math.max(0, Math.min(1, +a.bounce || 0));
    const FIXED = { ease: 'cubic-bezier(.4,.2,.2,1)', 'ease-out': 'cubic-bezier(.22,.6,.36,1)', 'ease-in': 'cubic-bezier(.22,0,.74,0)', 'ease-in-out': 'cubic-bezier(.78,0,.22,1)', linear: 'linear' };
    let ease = FIXED[a.ease] || (a.ease === 'custom' && ce.length === 4 && ce.every((q) => isFinite(q)) ? `cubic-bezier(${ce.join(',')})` : 'linear'), fade = ease;
    if (a.ease === 'spring') {
      const z = Math.max(0.05, Math.min(1, 1 - b)), w = (2 * Math.PI) / dur, wd = w * Math.sqrt(Math.max(1e-9, 1 - z * z));
      const X = (t) => (z >= 1 ? 1 - Math.exp(-w * t) * (1 + w * t) : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t)));
      let T = 1 / 6;
      for (; T < 30; T += 1 / 6) { let ok = true; for (let k = 0; k <= 48 && ok; k++) ok = Math.abs(X(T + (k * 2 * Math.PI) / wd / 24) - 1) < 1e-3; if (ok) break; }
      ease = `linear(${Array.from({ length: 61 }, (_, i) => `${+X((T * i) / 60).toFixed(5)} ${+((100 * i) / 60).toFixed(3)}%`).join(',')})`;
      const f = Math.pow(2, -5 * b);
      fade = `cubic-bezier(${+(0.1 + 0.2 * f).toFixed(4)},${+(1 - 0.2 * f).toFixed(4)},${+(0.2 + 0.35 * f).toFixed(4)},${+(1 + 0.2 * b).toFixed(4)})`;
    }
    const delay = Math.max(0, Math.min(5, v(a.delay, 0)));
    const o = j.transforms && j.transforms.origin;
    el.style.setProperty('--pv-hr', `${v(x.rotation && x.rotation.z, 0)}deg`);
    el.style.setProperty('--pv-hs', `${v(x.scale && x.scale.x, 100) / 100} ${v(x.scale && x.scale.y, 100) / 100}`);
    el.style.setProperty('--pv-ht', `${v(x.offset && x.offset.x, 0)}${u(x.offset && x.offset.x, 'px')} ${v(x.offset && x.offset.y, 0)}${u(x.offset && x.offset.y, 'px')}`);
    el.style.setProperty('--pv-ho', `${v(x.opacity, 100) / 100}`);
    el.style.setProperty('--pv-hd', `${dur}s ${ease}`);
    el.style.setProperty('--pv-hod', `${dur}s ${fade}`);
    if (delay) el.style.setProperty('--pv-hdl', `${delay}s`);
    if (o) el.style.setProperty('--pv-hog', `${v(o.x, 50)}${u(o.x, '%')} ${v(o.y, 50)}${u(o.y, '%')}`);
    el.setAttribute('data-pv-hover', ''); dropMotion(el);
    n++;
  }
  return n;
}

// Squarespace's block animations set to play as the block comes into view (chelsey arce's posters grow from nothing as
// you scroll to them, 2026-11-17). Settings sit in the same JSON script as the hover ones (markBlockHovers); the copy
// drops Squarespace's code and so showed every block at rest from the start. Keep the start state on the block (CSS
// variables) and when it plays (data-pv-appear) for our stand-in (build.mjs APPEAR_SCRIPT). "scrolls" ones follow the
// scroll between two points of the block's way up the screen and, as live, don't go back once played.
export function markBlockAppears() {
  let n = 0;
    // Our stand-in (rest pose, hover) turns and moves the block with rotate/scale/translate. Where Squarespace's script
    // had already written its motion settings on the block itself, its own transform rule still works in the copy and
    // the pose was applied twice (hello-world-kosa's Apply Now tab, set to 275deg, came out turned 190deg, gap 115).
    // Those settings go, so its rule falls apart as it does where they were never written, unless they hold a tilt or
    // shift ours doesn't stand in for.
    const dropMotion = (el) => {
      const g = (k) => el.style.getPropertyValue(k).trim();
      if (!g('--m-rotation-z') && !g('--m-opacity') && !g('--m-scale-x')) return;
      const zero = (k) => !g(k) || parseFloat(g(k)) === 0;
      if (!['--m-0-offset-x', '--m-0-offset-y', '--m-0-offset-z', '--m-offset-z', '--m-rotation-x', '--m-rotation-y', '--m-skew-x', '--m-skew-y'].every(zero)) return;
      for (const k of [...el.style]) if (k.startsWith('--m-')) el.style.removeProperty(k);
    };
  for (const t of document.querySelectorAll('script[data-block-animations]')) {
    let j; try { j = JSON.parse(t.textContent); } catch { continue; }
    const a = (j.animations || []).find((x) => x.trigger === 'appear' && (x.triggerElement || 'self') === 'self' && x.transforms && x.transforms[0]);
    const el = t.closest('.fe-block') || t.closest('.sqs-block');
    if (!a || !el || el.hasAttribute('data-pv-hover')) continue;
    const x = a.transforms[0], v = (o, d) => (o && o.value != null ? o.value : d), u = (o, d) => (o && o.unit) || d;
    // The pose the block rests in (turned, moved, resized, faded), as markBlockHovers keeps it: Squarespace's rule adds
    // each animation's turn and shift to the resting ones and multiplies sizes and fades, from properties its script
    // registers, so in the copy the block rested plain (gap 109, 2026-12-03). The appear then plays into this pose.
    if (!el.hasAttribute('data-pv-view') && !el.hasAttribute('data-pv-rest')) {
      // The block's settings as they stand at this window's width: Squarespace keeps what a narrower layout changes (a shift
    // of 20px on phones) beside the main ones, under the breakpoint's name, and the phone copy rested where the desktop
    // one does (an arrow drawn over a circle sat beside it, 2026-12-23).
    const R = ((j) => { const R = JSON.parse(JSON.stringify(j.transforms || {}));
      if (window.__pvNoRestBreakpoints) return R;
      for (const b of j.websitesBreakpoints || []) { const o = b && b.maxWidth && (j.breakpointOverrides || {})[b.id], T = o && o.transforms;
        if (!T || !matchMedia(`(max-width: ${b.maxWidth})`).matches) continue;
        for (const k of Object.keys(T)) R[k] = T[k] && typeof T[k] === 'object' && T[k].value === undefined ? { ...(R[k] || {}), ...T[k] } : T[k]; }
      return R; })(j), rr = v(R.rotation && R.rotation.z, 0), rsx = v(R.scale && R.scale.x, 100) / 100, rsy = v(R.scale && R.scale.y, 100) / 100, ro = v(R.opacity, 100) / 100;
      const rtx = `${v(R.offset && R.offset.x, 0)}${u(R.offset && R.offset.x, 'px')}`, rty = `${v(R.offset && R.offset.y, 0)}${u(R.offset && R.offset.y, 'px')}`;
      if (rr || rsx !== 1 || rsy !== 1 || ro !== 1 || parseFloat(rtx) || parseFloat(rty)) {
        el.style.setProperty('--pv-rr', `${rr}deg`); el.style.setProperty('--pv-rs', `${rsx} ${rsy}`); el.style.setProperty('--pv-ro', String(ro));
        el.style.setProperty('--pv-rtx', rtx); el.style.setProperty('--pv-rty', rty);
        if (R.origin) el.style.setProperty('--pv-hog', `${v(R.origin.x, 50)}${u(R.origin.x, '%')} ${v(R.origin.y, 50)}${u(R.origin.y, '%')}`);
        el.setAttribute('data-pv-rest', ''); dropMotion(el);
      }
    }
    const sx = v(x.scale && x.scale.x, 100) / 100, sy = v(x.scale && x.scale.y, 100) / 100, r = v(x.rotation && x.rotation.z, 0);
    const tx = `${v(x.offset && x.offset.x, 0)}${u(x.offset && x.offset.x, 'px')}`, ty = `${v(x.offset && x.offset.y, 0)}${u(x.offset && x.offset.y, 'px')}`;
    const op = v(x.opacity, 100) / 100;
    if (sx === 1 && sy === 1 && !r && /^0[a-z%]*$/.test(tx) && /^0[a-z%]*$/.test(ty) && op === 1) continue;  // starts at rest: nothing to play
    el.style.setProperty('--pv-ar', `${r}deg`);
    el.style.setProperty('--pv-as', `${Math.max(sx, 0.000001)} ${Math.max(sy, 0.000001)}`);
    el.style.setProperty('--pv-at', `${tx} ${ty}`);
    el.style.setProperty('--pv-ao', String(op));
    const o = j.transforms && j.transforms.origin;
    if (o) el.style.setProperty('--pv-aog', `${v(o.x, 50)}${u(o.x, '%')} ${v(o.y, 50)}${u(o.y, '%')}`);
    const rng = (q, m, d) => [(q && q.mode) || m, v(q && q.value, d) / 100];
    // The curves, the same as a hover's (markBlockHovers has the reasoning; the live appear hands the browser the same
    // spring and fade, read on Air Skydiving Club's opening picture with bounce 0.2 over 1 s, Dec 4). The two copies
    // must stay alike: each runs alone in the page, so neither can call the other.
    const dur = Math.max(0.05, Math.min(4, v(a.duration, 1)));
    const ce = String(a.customEase || '').split(',').map(Number), bo = Math.max(0, Math.min(1, +a.bounce || 0));
    const FIXED = { ease: 'cubic-bezier(.4,.2,.2,1)', 'ease-out': 'cubic-bezier(.22,.6,.36,1)', 'ease-in': 'cubic-bezier(.22,0,.74,0)', 'ease-in-out': 'cubic-bezier(.78,0,.22,1)', linear: 'linear' };
    let tc = FIXED[a.ease] || (a.ease === 'custom' && ce.length === 4 && ce.every((q) => isFinite(q)) ? `cubic-bezier(${ce.join(',')})` : 'linear'), fc = tc;
    if (a.ease === 'spring') {
      const z = Math.max(0.05, Math.min(1, 1 - bo)), w = (2 * Math.PI) / dur, wd = w * Math.sqrt(Math.max(1e-9, 1 - z * z));
      const X = (t) => (z >= 1 ? 1 - Math.exp(-w * t) * (1 + w * t) : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t)));
      let T = 1 / 6;
      for (; T < 30; T += 1 / 6) { let ok = true; for (let k = 0; k <= 48 && ok; k++) ok = Math.abs(X(T + (k * 2 * Math.PI) / wd / 24) - 1) < 1e-3; if (ok) break; }
      tc = `linear(${Array.from({ length: 61 }, (_, i) => `${+X((T * i) / 60).toFixed(5)} ${+((100 * i) / 60).toFixed(3)}%`).join(',')})`;
      const f = Math.pow(2, -5 * bo);
      fc = `cubic-bezier(${+(0.1 + 0.2 * f).toFixed(4)},${+(1 - 0.2 * f).toFixed(4)},${+(0.2 + 0.35 * f).toFixed(4)},${+(1 + 0.2 * bo).toFixed(4)})`;
    }
    el.setAttribute('data-pv-appear', JSON.stringify({ tc, fc,
      s: a.action === 'scrolls' ? 1 : 0, rs: rng(a.rangeStart, 'entry', 0), re: rng(a.rangeEnd, 'cover', 50),
      ap: a.appearPoint || 'middle', d: dur, dl: Math.max(0, Math.min(4, v(a.delay, 0))), e: a.ease || 'ease',
    }));
    n++;
  }
  return n;
}

// Section backgrounds Squarespace draws with a script, which the copy drops (chelsey arce, 2026-11-17):
// - Background images with an effect (parallax, film grain, liquid...) live as a hidden picture under a WebGL drawing.
//   The drawing only paints near the screen, so photographing it (canvasStills) left most such sections black. For
//   parallax (a zoom and drift with the scroll) we keep the picture itself and our stand-in redoes the movement from the
//   section's own settings (build.mjs PARALLAX_SCRIPT). Other effects keep their photo when it took (afterCanvasStills).
// - Background videos hosted on Vimeo or YouTube (Squarespace's own are clipped to MP4 by video.mjs). Jeremy
//   (2026-11-17): play them through the provider's own player, over a still from the video that stays if the video is
//   ever taken down. Here we put the still in (so it is saved like any picture) and note the video for
//   build.mjs BGVIDEO_SCRIPT. Their player is never saved.
// Pictures the page's style rules show only in some state, such as on hover (ilovecreatives' "slashie" definition card,
// manual review 2026-12-03: the owner's own rule puts a picture beside a text block while the pointer is over it), are
// never requested while we capture, so the copy had nothing to show there. Every picture a rule names that we don't
// have yet is fetched: the site's own files and Squarespace's, at most 40, each under 8 MB.
export async function stateImages(page, request, outDir, manifest) {
  const urls = await page.evaluate(() => {
    const out = new Set();
    const walk = (rules, base) => {
      for (const r of rules) {
        if (r.styleSheet) { try { walk(r.styleSheet.cssRules, r.styleSheet.href || base); } catch (e) {} }
        if (r.cssRules) { try { walk(r.cssRules, base); } catch (e) {} }
        const t = r.style && r.style.cssText; if (!t || t.indexOf('url(') < 0) continue;
        for (const m of t.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) { try { out.add(new URL(m[2], base).href); } catch (e) {} }
      }
    };
    for (const s of document.styleSheets) { try { walk(s.cssRules, s.href || document.baseURI); } catch (e) {} }
    return [...out];
  });
  const site = new URL(page.url()).host;
  const ours = (u) => { const h = new URL(u).host; return h === site || /(^|\.)(squarespace\.com|squarespace-cdn\.com|sqspcdn\.com)$/.test(h); };
  const want = urls.filter((u) => /^https?:/.test(u) && /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(u) && !manifest[u] && ours(u)).slice(0, 40);
  let fetched = 0;
  for (const u of want) {
    try {
      const r = await request.get(u, { timeout: 20000 });
      if (!r.ok() || !/^image\//.test(r.headers()['content-type'] || '')) continue;
      const body = await r.body(); if (body.length > 8e6) continue;
      const file = hash(u);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[u] = { status: 200, ct: r.headers()['content-type'], file, size: body.length, type: 'image' };
      fetched++;
    } catch (e) {}
  }
  return { named: want.length, fetched };
}

// Squarespace's own video player finishes setting itself up a moment after the page loads: it puts the chosen still
// over the video, marks the player click-to-play and adds the small picture sheet its play button draws from. When the
// snapshot is taken before that (or the player gave up loading the clip in our browser), the copy shows our first frame
// of the clip, often a darker, different shot, under a grey circle with no triangle (Styling With Kenzie, gap row 139).
// Wait a few seconds for players that are still setting up, then finish any that never did: the still is the one the
// block names (its video address with "thumbnail"), and the play triangle is our own drawing.
export async function finishVideoPlayers(page, request, outDir, manifest) {
  const sel = '.native-video-player .plyr';
  const n = await page.evaluate((s) => document.querySelectorAll(s).length, sel);
  if (!n) return { players: 0 };
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].every((p) => p.classList.contains('plyr__poster-enabled')), sel, { timeout: 6000 }).catch(() => {});
  const r = await page.evaluate(async (s) => {
    const out = { players: 0, finished: 0, posters: [], icon: false };
    for (const pl of document.querySelectorAll(s)) {
      out.players++;
      if (pl.classList.contains('plyr__poster-enabled')) continue;
      let cfg = {};
      try { cfg = JSON.parse(pl.closest('[data-config-video]')?.getAttribute('data-config-video') || '{}'); } catch (e) {}
      const po = pl.querySelector('.plyr__poster');
      if (po && !po.style.backgroundImage && typeof cfg.alexandriaUrl === 'string' && cfg.alexandriaUrl.includes('{variant}')) {
        const u = cfg.alexandriaUrl.replace('{variant}', 'thumbnail');
        const ok = await new Promise((res) => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = u; setTimeout(() => res(false), 10000); });
        if (ok) { po.style.backgroundImage = `url("${u}")`; out.posters.push(u); }
      }
      pl.classList.add('plyr__poster-enabled', 'video-player__container--click-to-play');
      out.finished++;
    }
    const wants = [...document.querySelectorAll('use')].some((u) => (u.getAttribute('xlink:href') || u.getAttribute('href')) === '#video-player__icon-play');
    if (wants && !document.getElementById('video-player__icon-play')) {
      const d = document.createElement('div');
      d.className = 'video-player__icons';
      d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      d.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="video-player__icon-play" viewBox="0 0 72 72"><path d="M25 17.5v37L55.5 36z"/></symbol></svg>';
      document.body.appendChild(d);
      out.icon = true;
    }
    return out;
  }, sel);
  // The still is fetched here too when the page's own load of it was not recorded.
  for (const u of r.posters) {
    if (manifest[u]) continue;
    try {
      const res = await request.get(u, { timeout: 20000 });
      const ct = res.headers()['content-type'] || '';
      if (!res.ok() || !/^image\//.test(ct)) continue;
      const body = await res.body(); const file = hash(u);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[u] = { status: 200, ct, file, size: body.length, type: 'image' };
    } catch (e) {}
  }
  return r;
}

export function bgVideoId(u) {
  let m;
  if ((m = /vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,}))?/i.exec(u))) {
    const h = m[2] || (/[?&]h=([0-9a-f]+)/i.exec(u) || [])[1];
    return { p: 'vimeo', id: m[1], ...(h ? { h } : {}) };
  }
  if ((m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(u))) return { p: 'youtube', id: m[1] };
  return null;
}
// A frame of the playing video, drawn from inside the provider's player: the still owners pick on Vimeo is often the
// black first frame (chelsey arce's reel). Watch a few seconds and keep the brightest, busiest frame.
async function grabVideoFrame(page, v) {
  const fr = page.frames().find((f) => f.url().includes(v.id) && (v.p === 'vimeo' ? /player\.vimeo\.com\/video\//.test(f.url()) : /youtube(-nocookie)?\.com\/embed\//.test(f.url())));
  if (!fr) return null;
  // Neither the player nor its frame may hold the capture up: a player that never gets its video leaves play()
  // waiting for good, and the whole capture sat there until its 20-minute limit (a YouTube background the provider
  // would not start in our browser; 22nd of Never, 2026-12-16). Three seconds for play to answer, 20 for the lot.
  const grab = fr.evaluate(async () => {
    const vid = document.querySelector('video'); if (!vid) return null;
    vid.muted = true; try { await Promise.race([vid.play(), new Promise((r) => setTimeout(r, 3000))]); } catch {}
    const c = document.createElement('canvas'); let best = null, bestS = -1;
    for (let k = 0; k < 8; k++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!vid.videoWidth || vid.readyState < 2) continue;
      const w = Math.min(1920, vid.videoWidth), h = Math.round(w * vid.videoHeight / vid.videoWidth);
      c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(vid, 0, 0, w, h);
      let d; try { d = x.getImageData(0, 0, w, h).data; } catch { return null; }  // a video from another site can't be read
      let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; s2 += l * l; n++; }
      const mean = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mean * mean)), score = mean + sd;
      if (score > bestS) { bestS = score; best = c.toDataURL('image/jpeg', 0.85); }
      if (mean > 40 && sd > 30) break;
    }
    return best && bestS > 12 ? best : null;
  }).catch(() => null);
  let t; const out = await Promise.race([grab, new Promise((r) => { t = setTimeout(() => r(null), 20000); })]); clearTimeout(t);
  return out;
}
export async function mediaBackgrounds(page, request, outDir, manifest) {
  const found = { parallax: 0, liquid: 0, videos: [] };
  found.parallax = await page.evaluate(() => {
    let n = 0;
    for (const c of document.querySelectorAll('[data-controller="BackgroundImageFXParallax"]')) {
      const im = c.querySelector('img.background-image-fx'); if (!im) continue;
      let fx = {};
      try { fx = JSON.parse(c.closest('[data-current-context]').getAttribute('data-current-context')).backgroundMediaEffect || {}; } catch {}
      const f = (im.getAttribute('data-image-focal-point') || '0.5,0.5').split(',').map(Number);
      im.setAttribute('data-pv-parallax', JSON.stringify({ a: +fx.intensity || 0, r: +fx.rotation || 0, z0: +fx.zoomStart || 0, z1: +fx.zoomEnd || 0, fx: Number.isFinite(f[0]) ? f[0] : 0.5, fy: Number.isFinite(f[1]) ? f[1] : 0.5 }));
      c.querySelectorAll('canvas').forEach((cv) => (cv.closest('.background-fx-canvas') || cv).remove());
      im.style.visibility = 'visible';
      n++;
    }
    return n;
  }).catch(() => 0);
  // Squarespace's "liquid", "refracted circles" and "refracted lines" image effects, on image blocks and section
  // backgrounds (liquid: Xanadu, The Garret Group; 2026-11-27):
  // the picture ripples slowly. Live draws it with WebGL, which a snapshot can't keep, so the copy showed a still photo
  // of one moment. Keep the picture itself, note the effect's settings (data-pv-liquid) and drop the drawing; our own
  // stand-in (build.mjs LIQUID_SCRIPT) redraws the ripple over the picture from those settings.
  found.liquid = await page.evaluate((blockStart) => {
    let n = 0;
    const mark = (im, fx, box) => {
      // Film grain on an image block (Xanadu's wordmark, 2026-11-30): the clean picture, with our grain laid over its
      // drawn parts only (build.mjs GRAIN_SCRIPT, data-pv-grainmask), not over the see-through parts around them.
      if (im && fx && fx.type === 'filmGrain' && box.classList.contains('imageEffectContainer')) {
        im.setAttribute('data-pv-fx', 'film-grain'); im.setAttribute('data-pv-grainmask', '1');
        // The block's own settings, so ours is as strong and as fast as live (build.mjs GRAIN_SCRIPT draws it from them).
        const gv = (v) => (v != null && Number.isFinite(+v) ? +v : undefined);
        im.setAttribute('data-pv-grain', JSON.stringify({ i: gv(fx.intensity), sh: gv(fx.shadow), v: gv(fx.speed) }));
        box.querySelectorAll('canvas').forEach((cv) => cv.remove());
        im.style.visibility = 'visible';
        n++;
        return;
      }
      // Parallax on an image block (Air Skydiving Club's opening picture, Dec 4): the same settings as a section's
      // (intensity, direction, zoom at start and end), so the section's script moves it (build.mjs PARALLAX_SCRIPT),
      // measured against the picture's own frame. A block's effect runs from where the block comes in at the window's
      // bottom, also for a block that is on screen when the page opens (b: 1); a section's starts at the top of the
      // page then. With the section's start, a block near the top opened shifted (a studio's arched portrait drawn
      // larger and lower than live, first-copy fix 2026-12-22; a section hero checked the same day does start at the top).
      if (im && fx && fx.type === 'parallax' && box.classList.contains('imageEffectContainer')) {
        const f = (im.getAttribute('data-image-focal-point') || '0.5,0.5').split(',').map(Number);
        im.setAttribute('data-pv-parallax', JSON.stringify({ a: +fx.intensity || 0, r: +fx.rotation || 0, z0: +fx.zoomStart || 0, z1: +fx.zoomEnd || 0, fx: Number.isFinite(f[0]) ? f[0] : 0.5, fy: Number.isFinite(f[1]) ? f[1] : 0.5, ...(blockStart ? { b: 1 } : {}) }));
        box.querySelectorAll('canvas').forEach((cv) => cv.remove());
        im.style.visibility = 'visible';
        n++;
        return;
      }
      if (!im || !fx || !['liquid', 'refractedCircles', 'refractedLines'].includes(fx.type)) return;
      const f = (im.getAttribute('data-image-focal-point') || '0.5,0.5').split(',').map(Number);
      const num = (v, d) => (Number.isFinite(+v) ? +v : d);
      const fp = { fx: Number.isFinite(f[0]) ? f[0] : 0.5, fy: Number.isFinite(f[1]) ? f[1] : 0.5 };
      // Refracted circles and lines (build.mjs REFRACT_SCRIPT): their settings as the site saved them.
      if (fx.type !== 'liquid') im.setAttribute('data-pv-refract', JSON.stringify({ ...fx, ...fp }));
      else im.setAttribute('data-pv-liquid', JSON.stringify({ i: num(fx.intensity, 10), s: num(fx.scale, 2), r: num(fx.rotation, 0), v: num(fx.speed, 50), m: num(fx.morphSpeed, 5), sh: num(fx.shadow, 0), sm: num(fx.smoothness, 100), sd: num(fx.seed, 1), q: 1, ...fp }));
      box.querySelectorAll('canvas').forEach((cv) => (cv.closest('.background-fx-canvas') || cv).remove());
      im.style.visibility = 'visible';
      n++;
    };
    for (const c of document.querySelectorAll('.imageEffectContainer[data-effect]')) {
      let fx = null; try { fx = JSON.parse(c.getAttribute('data-effect')); } catch {}
      mark(c.parentElement && c.parentElement.querySelector('img'), fx, c);
    }
    for (const c of document.querySelectorAll('[data-controller="BackgroundImageFXLiquid"], [data-controller="BackgroundImageFXRefractedCircles"], [data-controller="BackgroundImageFXRefractedLines"]')) {
      let fx = null; try { fx = JSON.parse(c.closest('[data-current-context]').getAttribute('data-current-context')).backgroundMediaEffect; } catch {}
      mark(c.querySelector('img.background-image-fx'), fx, c);
    }
    return n;
  }, !ruleOff('blockParallaxStart')).catch(() => 0);
  // Off Squarespace the designer drops the provider's background player straight into a box (Brandworks' project
  // slideshow: sixteen Vimeo "background=1" frames, each filling its own box; Webflow round 2, 2026-12-10). The copy
  // showed white boxes. Such a frame, filling a box that holds nothing else, is a background video like any other.
  const vids = await page.evaluate((other) => {
    const boxes = [...document.querySelectorAll('.sqs-video-background[data-config-url]:not([data-config-video])')].map((e) => [e, e.getAttribute('data-config-url')]);
    if (other) for (const f of document.querySelectorAll('iframe[src]')) {
      const u = f.getAttribute('src') || '', p = f.parentElement;
      const bg = /player\.vimeo\.com\/video\/\d+[^#]*[?&]background=1/i.test(u) || (/player\.vimeo\.com\/video\/\d+/i.test(u) && /[?&]autoplay=1/.test(u) && /[?&]controls=0/.test(u)) || (/youtube(-nocookie)?\.com\/embed\//i.test(u) && /[?&]autoplay=1/.test(u) && /[?&]mute=1/.test(u) && /[?&]controls=0/.test(u));
      if (!bg || !p || [...p.children].some((c) => c !== f && !/^(STYLE|SCRIPT)$/.test(c.tagName)) || !/absolute|fixed/.test(getComputedStyle(f).position)) continue;
      boxes.push([p, u]);
    }
    return boxes.map(([e, u], i) => { e.setAttribute('data-preserve-bgv', String(i)); return u; });
  }, otherPlatform()).catch(() => []);
  const stills = new Map();  // one still per video, however many boxes show it (a phone and a desktop box per slide)
  for (let i = 0; i < vids.length; i++) {
    const v = bgVideoId(vids[i] || '');
    if (!v) continue;
    let poster = null, ar = 16 / 9;  // the provider's still, if we can't take our own
    const had = stills.get(v.p + v.id);
    if (had) ({ poster, ar } = had);
    else try {
      if (v.p === 'vimeo') {
        const r = await request.get(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${v.id}${v.h ? `/${v.h}` : ''}`)}&width=1920`, { timeout: 20000 });
        if (r.ok()) { const j = await r.json(); poster = j.thumbnail_url || null; if (j.width && j.height) ar = j.width / j.height; }
      } else {
        for (const n of ['maxresdefault', 'sddefault', 'hqdefault']) {
          const u = `https://i.ytimg.com/vi/${v.id}/${n}.jpg`;
          const r = await request.get(u, { timeout: 20000 });
          // A missing size comes back as a small grey picture with a 404.
          if (r.ok()) { poster = u; break; }
        }
      }
    } catch {}
    // Our own frame of the video, saved as the picture the page asks for (the export finds it like any other).
    const frame = had ? null : await grabVideoFrame(page, v);
    if (frame) {
      const u = `https://preserve.invalid/video-still/${v.p}-${v.id}.jpg`, body = Buffer.from(frame.split(',')[1], 'base64'), file = hash(u);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[u] = { status: 200, ct: 'image/jpeg', file, size: body.length, type: 'image' };
      poster = u;
    }
    stills.set(v.p + v.id, { poster, ar });
    const ok = await page.evaluate(async ([i, v, poster, ar, own]) => {
      const box = document.querySelector(`[data-preserve-bgv="${i}"]`); if (!box) return false;
      box.removeAttribute('data-preserve-bgv');
      box.setAttribute('data-pv-bgvideo', JSON.stringify({ ...v, ar: Math.round(ar * 1000) / 1000 }));
      box.querySelectorAll('iframe, #player > *').forEach((e) => e.remove());
      if (!poster) return true;
      const im = document.createElement('img');
      im.alt = ''; im.className = 'pv-bgvideo-poster'; im.setAttribute('aria-hidden', 'true');
      im.setAttribute('style', 'position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none');
      box.prepend(im);
      if (own) { im.src = poster; return true; }  // saved already; nothing to load from there
      await new Promise((res) => { im.onload = im.onerror = res; im.src = poster; setTimeout(res, 15000); });
      return im.naturalWidth > 0;
    }, [i, v, poster, ar, !!frame || (!!had && /^https:\/\/preserve\.invalid\//.test(poster || ''))]).catch(() => false);
    found.videos.push({ ...v, poster: !!poster && ok, frame: !!frame });
  }
  await page.evaluate(() => document.querySelectorAll('[data-preserve-bgv]').forEach((e) => e.removeAttribute('data-preserve-bgv'))).catch(() => {});
  return found;
}
// Other background effects whose drawing couldn't be photographed (off screen, or blank): show their picture instead of
// an empty section.
function afterCanvasStills() {
  let n = 0;
  for (const c of document.querySelectorAll('[data-controller^="BackgroundImageFX"]')) {
    const im = c.querySelector('img.background-image-fx'), cv = c.querySelector('canvas');
    if (!im || !cv || cv.hasAttribute('data-preserve-canvas')) continue;
    (cv.closest('.background-fx-canvas') || cv).remove();
    im.style.visibility = 'visible';
    n++;
  }
  return n;
}

// Widgets built as web components (e.g. a third-party search box) draw inside a shadow root, which a DOM snapshot can't
// keep, so the copy would show nothing there. Photograph each visible one now, as the visitor sees it, and mark the
// element so the export puts the picture in its place (same size; clicking it shows the replica note).
// On other platforms a component that only arranges content of the page (a theme's <overflow-list> around the menu's
// own links, a <scroll-shadow> around a row, a product card element) is kept as it is instead: its shadow tree, a slot
// or two and a few rules, is written on the element (data-pv-shadow) and the copy attaches it again (build.mjs
// SHADOW_SCRIPT). A picture there lost the links, the hover looks and every recorded press inside, and was a picture
// of whatever stood behind a see-through header: Cranks and Coffee's whole menu was a strip of the hero photo with
// white words on it, on a white header once the page scrolled, in a copy the check called ready (2026-12-22). Only
// a small open tree with a slot and nothing to fetch or run is kept; anything else is photographed as before.
export async function shadowStills(page, outDir, prof, info) {
  const keep = otherPlatform() && !ruleOff('shadowKept');
  await page.evaluate(slottedHelper);
  // An empty custom element that holds no sealed part at all is drawn by the page's own style rules and stays as it is;
  // the browser's inspector says so, of a closed part too. Steeltown Garage's colour chips (<variant-swatch>, a colour
  // and a hairline ring around it) were seventy small photos without the ring, which lies outside the box (Shopify
  // working set, 2026-12-29). PRESERVE_OFF=stillNotBare
  if (otherPlatform() && !ruleOff('stillNotBare')) try {
    const cdp = await page.context().newCDPSession(page), t0 = Date.now(); let bare = 0;
    try {
      const { result } = await cdp.send('Runtime.evaluate', { expression: `[...document.querySelectorAll('*')].filter((e) => e.localName.includes('-') && !/^(sqs-|preserve-)/.test(e.localName) && !e.shadowRoot && !e.children.length && !e.textContent.trim() && customElements.get(e.localName) && e.getClientRects().length).slice(0, 600)` });
      const { result: props } = await cdp.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
      for (const q of props) { if (!/^\d+$/.test(q.name) || !q.value?.objectId || Date.now() - t0 > 15000) continue;
        const { node } = await cdp.send('DOM.describeNode', { objectId: q.value.objectId, depth: 0, pierce: true });
        if (!(node.shadowRoots || []).length) { await cdp.send('Runtime.callFunctionOn', { objectId: q.value.objectId, functionDeclaration: 'function(){this.__pvBare=1}' }); bare++; } }
    } finally { await cdp.detach().catch(() => {}); }
    if (bare) (info.shadowBare ||= {})[prof] = bare;
  } catch {}
  const [n, kept, moved] = await page.evaluate(async ([keep, marker, slots, outer, partsLive, partsWhole, partsRoot, moves]) => {
    let i = 0; const kept = [], moved = [];
    let acts = []; try { acts = JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch {}
    // The page's own rules for the named pieces of a sealed part (".drawer::part(content) {…}"): the copy's stylesheet
    // is written from what the page's ordinary elements look like, and has nothing for these. They are written into the
    // part, with the values of the style variables they name as they stand on its element. Element Matcha's phone menu
    // opened as a narrow list on top of the page, with no box, no veil and a bare close button (Shopify, 2026-12-28).
    // Where a rule hangs on the element's state ([open]), it still does. PRESERVE_OFF=shadowParts
    const split = (t) => { const o = []; let d = 0, c = ''; for (const ch of t) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; };
    const partRules = []; if (keep && outer) {
      const walk = (rules, wraps) => { for (const q of rules) {
        if (q.selectorText !== undefined) { if (q.selectorText.includes('::part(') && q.style.cssText && !/url\(/i.test(q.style.cssText)) for (const one of split(q.selectorText)) { const m = /^(.*?)::part\(([^)]+)\)(.*)$/.exec(one); if (m) partRules.push({ host: m[1].trim() || '*', part: m[2].trim().split(/\s+/), rest: m[3], css: q.style.cssText, wraps }); } }
        else if (q.cssRules) walk(q.cssRules, q.conditionText && /^@(media|supports)/.test(q.cssText) ? [...wraps, q.cssText.slice(0, q.cssText.indexOf('{')).trim()] : wraps); } };
      for (const sh of document.styleSheets) {
        let list = null; try { list = sh.cssRules; } catch {}
        if (!list && sh.href && !/fonts?[.-]/i.test(new URL(sh.href).host)) try { const q = await fetch(sh.href); const t = q.ok ? await q.text() : ''; if (t.includes('::part(')) { const c = new CSSStyleSheet(); c.replaceSync(t); list = c.cssRules; } } catch {}
        if (list) walk(list, sh.media && sh.media.mediaText && sh.media.mediaText !== 'all' ? ['@media ' + sh.media.mediaText] : []);
      }
    }
    const STATE = /:not\(\[[^\]]*\]\)|\[(?:open|active|inert|hidden|aria-[\w-]+|data-(?:open|active|state))[^\]]*\]|:(?:hover|focus(?:-within|-visible)?|open)\b/g;
    const fromPage = (el) => {
      if (!partRules.length) return '';
      // A value a press writes on the part or on a box around it stays by name, so the piece follows when the press is
      // played: Mackage's phone menu is the window less "--menu-offset-top", written as it opens; saved as it stood at
      // rest it was the whole window tall and its foot hung below the screen (Shopify, 2026-12-28). PRESERVE_OFF=shadowPartsLive
      const live = new Set(), held = []; if (partsLive) for (const d of acts) for (const id in d.ch || {}) { const n = Object.keys(d.ch[id].s || {}).filter((x) => x.startsWith('--')); if (n.length && document.querySelector(`[data-pv-at="${id}"]`)?.contains(el)) n.forEach((x) => live.add(x)); }
      // And one the site keeps on the page's root by script, which the copy keeps there too: the height of the bar of
      // announcements the copy leaves out is nought there, and Mackage's menu veil, saved with the height it had, began
      // 45 px under the header (Shopify, 2026-12-28). PRESERVE_OFF=shadowPartsRoot
      if (partsRoot) for (const x of document.documentElement.style) if (x.startsWith('--') && getComputedStyle(el).getPropertyValue(x).trim() === document.documentElement.style.getPropertyValue(x).trim()) live.add(x);
      const cs = getComputedStyle(el), val = (t) => { for (let k = 0; k < 6 && t.includes('var('); k++) t = t.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (m, name, other) => { const v = cs.getPropertyValue(name).trim(); if (live.has(name) && !held.some((h) => h[0] === name)) { held.push([name, `@@${held.length}@@`]); } const h = held.find((x) => x[0] === name); if (h) { h[2] = v || (other !== undefined ? other : ''); return h[1]; } return v || (other !== undefined ? other : m); }); for (const h of held) t = t.split(h[1]).join(h[2] ? `var(${h[0]}, ${h[2]})` : `var(${h[0]})`); return t; };
      // A shorthand that names a variable, with one of its longhands set again after it ("background: rgb(var(--background));
      // background-image: var(--gradient)"), reads back from the browser with every other longhand empty: those are
      // written as the piece has them. Mackage's product window opened with no background, the page showing through
      // its words (Shopify, 2026-12-28). PRESERVE_OFF=shadowPartsWhole
      const whole = (q) => {
        if (!partsWhole || !/: ;/.test(q.css)) return q.css;
        const piece = el.shadowRoot && el.shadowRoot.querySelector(q.part.map((x) => `[part~="${x}"]`).join('')), ps = piece && getComputedStyle(piece, /^::?(before|after)$/.test(q.rest) ? q.rest : null);
        return q.css.replace(/([\w-]+): ;/g, (m, n) => { const v = ps && ps.getPropertyValue(n); return v ? `${n}: ${v};` : ''; });
      };
      let out = '';
      for (const q of partRules) {
        const on = (q.host.match(STATE) || []).join(''), bare = q.host.replace(STATE, '').replace(/([\s>+~])$/, '$1*').trim() || '*';
        let hit = false; try { hit = el.matches(bare); } catch {} if (!hit) continue;
        // Heavier page rules still win over lighter ones: the piece is named as many times over as the rule had classes.
        const w = Math.min(6, (q.host.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '').match(/[.#[]|:(?!:)/g) || []).length);
        const line = `${on ? `:host(${on}) ` : ''}${q.part.map((x) => `[part~="${x}"]`).join('')}${`[part]`.repeat(w + 1)}${q.rest}{${val(whole(q))}}`;
        out += q.wraps.reduceRight((t, x) => `${x}{${t}}`, line);
      }
      return out;
    };
    const tree = async (el, open) => {
      const sr = el.shadowRoot; if (!sr || !(el.children.length || el.textContent.trim()) || !sr.querySelector('slot')) return null;
      for (const e of sr.querySelectorAll('*')) if (e.shadowRoot || /^(IMG|PICTURE|VIDEO|AUDIO|IFRAME|SCRIPT|OBJECT|EMBED|CANVAS)$/.test(e.tagName)) return null;
      let css = ''; try { for (const sh of sr.adoptedStyleSheets || []) for (const r of sh.cssRules) css += r.cssText; } catch { return null; }
      // A style sheet the tree links to (a theme's overflow-list.css) is written into it.
      const box = document.createElement('div'); box.innerHTML = open || sr.innerHTML;
      const from = [...sr.querySelectorAll('link')], to = [...box.querySelectorAll('link')];
      for (let k = 0; k < from.length; k++) {
        if (!/stylesheet/i.test(from[k].rel)) { to[k].remove(); continue; }
        let t = null; try { t = [...from[k].sheet.cssRules].map((r) => r.cssText).join(''); } catch {}
        if (t === null) try { const r = await fetch(from[k].href); if (r.ok) t = await r.text(); } catch {}
        if (t === null) return null;
        const st = document.createElement('style'); st.textContent = t; to[k].replaceWith(st);
      }
      const theirs = fromPage(el);
      const html = (css ? '<style>' + css + '</style>' : '') + box.innerHTML + (theirs ? '<style>' + theirs + '</style>' : '');
      if (html.length > 40000 || /url\(|@import/i.test(html)) return null;
      return html;
    };
    const slotted = window.__pvSlotted;   // lib.mjs slottedHelper
    for (const el of document.querySelectorAll('*')) {
      // Custom elements whose drawing lives in a shadow root (open or closed): defined, sized, and no light-DOM content.
      const tag = el.tagName.toLowerCase();
      // ...and any block a refinement's AI pick asked to show as a picture (pins.mjs markPinStills).
      const pinned = el.hasAttribute('data-preserve-pin-still');
      if (el.__pvBare && !pinned) continue;
      if (!pinned && (!tag.includes('-') || /^(sqs-|preserve-)/.test(tag) || !(el.shadowRoot || (customElements.get(tag) && !el.textContent.trim() && !el.children.length)))) continue;
      const r = el.getBoundingClientRect();
      // A window that a recorded press opened and that is shut now (interact.mjs __pvShOpen): its box as it stood open.
      if (keep && !pinned && el.__pvShOpen && getComputedStyle(el).display === 'none') {
        const html = await tree(el, el.__pvShOpen);
        if (html !== null) { el.setAttribute('data-pv-shadow', btoa(unescape(encodeURIComponent(html)))); kept.push(tag + ' (shut)'); }
        continue;
      }
      // One whose element has no box of its own, shut or open (display: contents), and is shut by what is inside the
      // sealed part: nothing of it was saved, so what it holds stood in the page. Mackage's sign-up window, 635 px at
      // the top of the desktop copy (2026-12-27). It is switched off until the press gives it "open" again.
      if (keep && !pinned && el.__pvShOpen && el.__pvShByOpen && !el.hasAttribute('open') && r.width < 8 && getComputedStyle(el).display === 'contents') {
        const html = await tree(el, el.__pvShOpen);
        if (html !== null) { el.setAttribute('data-pv-shadow', btoa(unescape(encodeURIComponent(html + '<style>:host(:not([open])){display:none!important}</style>')))); kept.push(tag + ' (shut)'); }
        else el.style.setProperty('display', 'none');
        continue;
      }
      // Or one that stood in such a window, not drawn now that it is shut: Shopify's account button in The Landmark
      // Project's phone menu lost the padding its shadow tree gives it, and "Log in" stood 40 px to the left.
      if (keep && !pinned && el.__pvSlotOpen && (r.width < 8 || !el.checkVisibility({ visibilityProperty: true }))) { el.setAttribute('data-pv-shadow', btoa(unescape(encodeURIComponent(el.__pvSlotOpen)))); kept.push(tag + ' (shut)'); continue; }
      if (r.width < 8 || r.height < 8 || getComputedStyle(el).visibility === 'hidden') continue;
      // One pinned to the window floats over the page (a chat bubble, an app's floating button): its box is see-through,
      // so its photo is a photo of the page behind it, and the picture, which takes the element's place in the page's
      // flow, landed after the footer as a stray screen-sized picture of the first screen (Element Matcha's
      // <shopify-chat>, 900 px added to the page, first Shopify round 2026-12-09). Floating app widgets are left as
      // the empty elements they are without their scripts, like the chat and offer overlays the copy drops.
      if (!pinned && getComputedStyle(el).position === 'fixed') continue;
      // Nor an empty element laid over its holder that says it shows nothing and takes no presses (Shopify's
      // <storefront-view-event aria-hidden="true">, a marker over each product card that reports the card being
      // seen): its photo was a photo of the card under it, and the picture, set in the card's flow, made every card
      // of Glacier PC Gaming's product rows twice as tall (1,013 px for 507, Shopify working set, 2026-12-23). Not
      // Squarespace until a site check there. PRESERVE_OFF=stillNotMarker
      if (marker && !pinned && !el.shadowRoot && !el.children.length && !el.textContent.trim()) {
        const cs = getComputedStyle(el);
        if (cs.position === 'absolute' && (el.getAttribute('aria-hidden') === 'true' || cs.pointerEvents === 'none')) continue;
      }
      // A movement the component's script gives a part of its sealed tree for ever (Element.animate with no end): written
      // into the kept tree's own rules. Aglaiaco's strip of press logos glides by one, on the slot of the theme's
      // <marquee-text>, and stood still in the copy (Shopify held-back stores, 2026-12-30). PRESERVE_OFF=shadowMoves
      const mv = []; let mcss = '';
      if (moves && keep && !pinned && el.shadowRoot) for (const e of el.shadowRoot.querySelectorAll('*')) for (const a of e.getAnimations()) {
        if (a instanceof CSSAnimation || a instanceof CSSTransition || !a.effect || a.effect.target !== e || a.effect.pseudoElement) continue;
        const t = a.effect.getTiming(); if (t.iterations !== Infinity || !(+t.duration >= 100) || mv.includes(e)) continue;
        const skip = /^(offset|computedOffset|easing|composite)$/, dash = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
        // (Its values by name are written out: the copy's own stylesheet does not carry a name only a sealed part uses, and
        // Aglaiaco's strip, "var(--transform-logical-flip) * -100%", ran on the spot; 2026-12-30.)
        const own = getComputedStyle(e), plain = (v) => { let t = String(v); for (let n = 0; n < 5 && /var\(/.test(t); n++) t = t.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, k, or) => own.getPropertyValue(k).trim() || (or || '').trim() || m); return t; };
        const kf = a.effect.getKeyframes().map((f) => `${+(f.computedOffset * 100).toFixed(3)}%{${Object.keys(f).filter((k) => !skip.test(k)).map((k) => `${dash(k)}:${plain(f[k])}`).join(';')};animation-timing-function:${f.easing}}`).join('');
        if (/[<>]/.test(kf)) continue;
        const k = mv.length, name = `pv-sm-${i}-${kept.length}-${k}`; mv.push(e); e.setAttribute('data-pv-sm', k);
        mcss += `@keyframes ${name}{${kf}}[data-pv-sm="${k}"]{animation:${name} ${+t.duration}ms ${t.easing} ${+t.delay}ms infinite ${a.playbackRate < 0 && t.direction === 'normal' ? 'reverse' : t.direction} ${t.fill === 'auto' ? 'none' : t.fill}!important}`;
      }
      let html = keep && !pinned ? await tree(el) : null;
      if (html !== null && mcss && /data-pv-sm=/.test(html)) { html += `<style>${mcss}</style>`; moved.push(tag); }
      for (const e of mv) e.removeAttribute('data-pv-sm');
      if (html === null && keep && slots && !pinned) html = slotted(el);
      if (html !== null) { el.setAttribute('data-pv-shadow', btoa(unescape(encodeURIComponent(html)))); kept.push(tag); continue; }
      el.setAttribute('data-preserve-still', `${i++}`);
    }
    return [i, kept, moved];
  }, [keep, otherPlatform() && !ruleOff('stillNotMarker'), !ruleOff('shadowSlotted'), !ruleOff('shadowParts'), !ruleOff('shadowPartsLive'), !ruleOff('shadowPartsWhole'), !ruleOff('shadowPartsRoot'), otherPlatform() && !ruleOff('shadowMoves')]);
  if (moved.length) (info.shadowMoves ||= {})[prof] = moved;
  if (kept.length) (info.shadowKept ||= {})[prof] = kept;
  if (!n) return;
  fs.mkdirSync(path.join(outDir, 'stills'), { recursive: true });
  info.shadowStills = info.shadowStills || {};
  // A part that never stands still (a player in a row that glides) is never "ready" for the browser's own photo of
  // one element: bringing it into view waited its full half minute and the photo its quarter minute, for nothing, on
  // each of fifteen video players in mikom.fr's gliding rows, eleven minutes of one layout's capture with no picture
  // to show for it (second Webflow clean test, 2026-12-26). On other platforms the wait is short, a part that would
  // not hold still is photographed as it stands in the window, and the step has two minutes in all.
  // PRESERVE_OFF=stillsOnTheMove
  const onTheMove = otherPlatform() && !ruleOff('stillsOnTheMove'), stillsT0 = Date.now();
  for (let i = 0; i < n; i++) {
    const el = await page.$(`[data-preserve-still="${i}"]`);
    if (!el) continue;
    if (onTheMove && Date.now() - stillsT0 > 120000) { await el.evaluate((e) => e.removeAttribute('data-preserve-still')).catch(() => {}); info.shadowStillsLeft = (info.shadowStillsLeft || 0) + 1; continue; }
    if (onTheMove) await el.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => el.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest' })).catch(() => {}));
    else await intoView(el);
    // The mouse rests wherever the last step left it; scrolling can bring a menu link under it, and the menu panel that
    // opens lands in the photo (see below). Parked in the corner first, on other platforms.
    if (otherPlatform()) await parkPointer(page, 0, 0);
    await sleep(600);
    // Fixed headers and badges that don't contain the widget would otherwise land in the photo, and so would marketing
    // pop-ups (the copy drops them). Faded out rather than made invisible: a pop-up's inner box that sets its own
    // visibility showed through and landed in a refinement's photo (chelsey arce's newsletter pop-up, 2026-11-17).
    await page.evaluate(([i, sel, other]) => {
      const w = document.querySelector(`[data-preserve-still="${i}"]`);
      const hide = (e) => { if (e.hasAttribute('data-preserve-hid') || e.contains(w)) return; e.setAttribute('data-preserve-hid', e.style.getPropertyValue('opacity') + '|' + e.style.getPropertyPriority('opacity')); e.style.setProperty('opacity', '0', 'important'); };
      for (const e of document.querySelectorAll(sel)) hide(e);
      for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position === 'fixed') hide(e);
      // On other platforms also: a header that sticks to the top of the window while the page scrolls is over the
      // widget just as a fixed one is, with whatever menu panel hangs from it, and a widget's own floating part (a
      // video app's pop-out player, pinned to the window from inside its shadow root) is not in the widget's place in
      // the page. Goondiwindi Cotton's video carousel was saved as a photo with the store's open "Sale" menu and the
      // app's docked mini player in it, and the check passed the copy (measuring thread, 2026-12-11).
      // (Only while the part is still in the page: a site that draws a part anew after it was marked leaves no part
      // with the mark, and reading its place stopped the whole capture; Harvey, a custom build, 2026-12-25.)
      if (other && w) {
        const wr = w.getBoundingClientRect();
        for (const e of document.querySelectorAll('body *')) {
          if (getComputedStyle(e).position !== 'sticky' || e.contains(w) || w.contains(e)) continue;
          const r = e.getBoundingClientRect(); let bottom = r.bottom;
          for (const c of e.querySelectorAll('*')) { const cs = getComputedStyle(c); if (cs.position === 'absolute' && cs.visibility !== 'hidden' && cs.display !== 'none') bottom = Math.max(bottom, c.getBoundingClientRect().bottom); }
          if (r.width > 0 && r.height > 0 && r.top < wr.bottom && bottom > wr.top && r.left < wr.right && r.right > wr.left) hide(e);
        }
        const inShadow = (root) => { for (const e of root.querySelectorAll('*')) { if (getComputedStyle(e).position === 'fixed') { if (!e.hasAttribute('data-preserve-hid')) { e.setAttribute('data-preserve-hid', e.style.getPropertyValue('opacity') + '|' + e.style.getPropertyPriority('opacity')); e.style.setProperty('opacity', '0', 'important'); (window.__pvShadowHid ||= []).push(e); } } else if (e.shadowRoot) inShadow(e.shadowRoot); } };
        for (const e of document.querySelectorAll('body *')) if (e.shadowRoot) inShadow(e.shadowRoot);
      }
    }, [i, OVERLAY_SELECTORS.join(','), otherPlatform()]);
    const box = await el.boundingBox();
    const file = `${prof}-${i}.png`;
    // One that stands wholly off to the side of the window after being brought into view (a slide waiting its turn in
    // a row that glides) cannot be photographed where it is; it is not waited for.
    const vp0 = page.viewportSize(), aside = onTheMove && box && vp0 && (box.x + box.width <= 0 || box.x >= vp0.width);
    // The part alone, on nothing: what it leaves clear stays clear in the picture, and the page behind it in the copy
    // shows through. Sharge's moving logo was photographed with the white bar behind it, and in the phone menu, which
    // is grey, the logo stood on a white box (Shopify working set, 2026-12-28). A pinned block keeps its photo as it
    // was. PRESERVE_OFF=stillsClear
    const clear = otherPlatform() && !ruleOff('stillsClear') && await el.evaluate((e) => {
      if (e.hasAttribute('data-preserve-pin-still') || getComputedStyle(e).visibility !== 'visible') return false;
      const s = document.createElement('style'); s.id = 'pv-still-clear';
      s.textContent = 'html,body{background:transparent!important}body,body *{transition:none!important}body *{visibility:hidden!important}[data-pv-clear],[data-pv-clear] *{visibility:inherit!important}[data-pv-clear]{visibility:visible!important}';
      for (const x of e.querySelectorAll('*')) if (getComputedStyle(x).visibility !== 'visible') return false;
      e.setAttribute('data-pv-clear', ''); document.head.appendChild(s); return true;
    }).catch(() => false);
    const omitBackground = !!clear;
    let ok = box && !aside && await el.screenshot({ path: path.join(outDir, 'stills', file), omitBackground, timeout: onTheMove ? 5000 : 15000 }).then(() => true, () => false);
    // As it stands in the window, at a moment when all of it is inside.
    for (let t = 0; onTheMove && box && !aside && !ok && t < 6; t++) {
      const b2 = await el.boundingBox().catch(() => null), vp = page.viewportSize();
      if (b2 && vp && b2.width >= 8 && b2.height >= 8 && b2.x >= 0 && b2.y >= 0 && b2.x + b2.width <= vp.width + 0.5 && b2.y + b2.height <= vp.height + 0.5) {
        ok = await page.screenshot({ path: path.join(outDir, 'stills', file), clip: { x: b2.x, y: b2.y, width: Math.min(b2.width, vp.width - b2.x), height: Math.min(b2.height, vp.height - b2.y) }, omitBackground, timeout: 8000 }).then(() => true, () => false);
        if (ok) { box.width = b2.width; box.height = b2.height; (info.shadowStillsMoving ||= []).push(file); }
        break;
      }
      await sleep(350);
    }
    if (clear) await page.evaluate(() => { document.getElementById('pv-still-clear')?.remove(); for (const e of document.querySelectorAll('[data-pv-clear]')) e.removeAttribute('data-pv-clear'); }).catch(() => {});
    await page.evaluate(() => { for (const e of [...document.querySelectorAll('[data-preserve-hid]'), ...(window.__pvShadowHid || [])]) { const [v, pr] = e.getAttribute('data-preserve-hid').split('|'); if (v) e.style.setProperty('opacity', v, pr); else e.style.removeProperty('opacity'); e.removeAttribute('data-preserve-hid'); } window.__pvShadowHid = []; });
    await el.evaluate((e, [f, miss]) => { if (f) e.setAttribute('data-preserve-still', f); else { e.removeAttribute('data-preserve-still'); if (miss) e.setAttribute('data-pv-still-miss', '1'); } }, [ok ? file : null, onTheMove]);
    if (ok) info.shadowStills[file] = { tag: await el.evaluate((e) => e.tagName.toLowerCase()), w: Math.round(box.width), h: Math.round(box.height) };
  }
  // One that got no picture takes the picture of its twin: the same element with the same attributes (what it plays)
  // at the same size, as the copies a carousel makes of its slides to go round are. PRESERVE_OFF=stillsOnTheMove
  if (onTheMove) { const tw = await page.evaluate(() => {
    const sig = (e) => { const a = [...e.attributes].filter((x) => !/^(data-preserve-still|data-pv-still-miss|id|style|class)$/.test(x.name)).map((x) => x.name + '=' + x.value).sort(); if (!a.some((x) => x.length - x.indexOf('=') > 4)) return null; const r = e.getBoundingClientRect(); return e.tagName + '|' + a.join('|') + '|' + Math.round(r.width) + 'x' + Math.round(r.height); };
    const have = new Map(); for (const e of document.querySelectorAll('[data-preserve-still$=".png"]')) { const k = sig(e); if (k && !have.has(k)) have.set(k, e.getAttribute('data-preserve-still')); }
    let n = 0; for (const e of document.querySelectorAll('[data-pv-still-miss]')) { e.removeAttribute('data-pv-still-miss'); const k = sig(e), f = k && have.get(k); if (f) { e.setAttribute('data-preserve-still', f); n++; } }
    return n; }).catch(() => 0); if (tw) info.shadowStillsTwins = (info.shadowStillsTwins || 0) + tw; }
  // The room such an element keeps above and below itself goes with its picture (export-static.mjs): Shopify's "Pay over
  // time" line holds 12 px over and 8 px under it, and without them everything under it on Augustink's page stood 20 px
  // too high, on both layouts (Shopify working set, 2026-12-28). Not Squarespace. PRESERVE_OFF=stillRoom
  if (otherPlatform() && !ruleOff('stillRoom')) await page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-preserve-still$=".png"]')) {
      const cs = getComputedStyle(e), t = parseFloat(cs.marginTop) || 0, b = parseFloat(cs.marginBottom) || 0;
      if ((t || b) && cs.display !== 'inline' && !/absolute|fixed/.test(cs.position)) e.setAttribute('data-pv-still-room', `${t} ${b}`);
    }
  }).catch(() => {});
  // And the side of its holder it stands at: the picture was always put in the middle, so Premiata's country picker, at
  // the left under its heading, stood 60 px too far right on the phone (Shopify working set, 2026-12-29). Only one that
  // is narrower than its holder, stands plainly off the middle and has no neighbour on its line. PRESERVE_OFF=stillSide
  if (otherPlatform() && !ruleOff('stillSide')) await page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-preserve-still$=".png"]')) {
      const p = e.parentElement; if (!p || /absolute|fixed/.test(getComputedStyle(e).position)) continue;
      const cs = getComputedStyle(p), r = e.getBoundingClientRect(), q = p.getBoundingClientRect(); if (r.width < 8 || r.height < 4) continue;
      const l = r.left - q.left - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.paddingLeft) || 0), t = q.right - r.right - (parseFloat(cs.borderRightWidth) || 0) - (parseFloat(cs.paddingRight) || 0);
      if (l < -1 || t < -1 || Math.abs(l - t) <= 8) continue;
      if ([...p.children].some((x) => { const b = x.getBoundingClientRect(); return x !== e && b.width > 2 && b.height > 2 && b.top < r.bottom - 2 && b.bottom > r.top + 2; })) continue;
      e.setAttribute('data-pv-still-side', l < t ? `l ${Math.max(0, Math.round(l))}` : `r ${Math.max(0, Math.round(t))}`);
    }
  }).catch(() => {});
  await page.evaluate(() => scrollTo(0, 0)); await sleep(500);
}

// Drawings on a <canvas> (Squarespace's section background effects: animated gradients, blobs, liquid; owner
// graphics) live only in the canvas's pixels, which a DOM snapshot can't keep, so the copy showed an empty section
// (backbipoc, 2026-11-10). Photograph each visible canvas on its own (everything else hidden, transparent around it) and
// mark it so the export puts the picture in its place, at the canvas's own size and position.
// Sizes a site's own script works out from the window and writes on its parts in pixels: the columns of a photo wall,
// the slides of a strip of pictures, the cards of a product grid, the curve of a section's edge. The copy has no such
// script, so those parts stood at the sizes of the capture window: right at that width, wrong at every other (an empty
// band beside the gallery on a wide screen, two cards across where the live page shows three, a section edge too
// shallow; found by eye on the Dec 15 spot check, "a major issue" - Jeremy). Platform-neutral: the page is taken
// through a row of window widths and every written value that follows the width is kept, per part, as a short table
// (data-pv-ws: property -> [[width, value, step?], ...]); the copy reads the table at the visitor's width
// (build.mjs WIDTH_SIZES_SCRIPT), in a straight line between two widths, or at once from one to the next where the
// live page jumps (a grid going from two columns to three).
// Custom properties are left out (but for kfVars, below): our stylesheet step works their values into its rules at the capture width, so a
// table that moved them changed the page before that step and not after it (a stylesheet mismatch at 1920 wide).
// Each table carries the capture width under "~": the copy only takes a value over while it still reads as saved, so
// a part one of our own players moves (a carousel's slides) is the player's from its first move on.
// Left out: what changes by itself with no resize (something playing), what does not come back when the window does
// (a slideshow that moved on meanwhile), and what scripts of ours already keep right at any width (the header's
// padding, text fitted to its line, masked pictures).
const WS_SNAP = ([ownsPad, redrawn, autoGal, textVars, ownTurns, autoFade, kfVars]) => {
  // A length the site's script writes as a custom property for an animation to read: an add-on slides a timeline
  // sideways as the page scrolls, by "--wm-timeline-max-translate: 8825.6px", worked out anew for each window. Keyframes
  // that use var() are kept as written, so this one value is not worked into our rules, and the copy moved by the capture
  // width's distance everywhere: the cards stood up to 160 px behind the live page's at 1024 (2027-01-01). Lengths in
  // pixels are read on any part that plays a stylesheet's animation or holds one that does; the stylesheet step keeps
  // the ones a kept animation reads (data-pv-wsv). PRESERVE_OFF=keyframeVars
  const plays = new Set();
  if (kfVars) for (const a of document.getAnimations()) { if (!a.animationName) continue; for (let x = a.effect && a.effect.target; x && !plays.has(x); x = x.parentElement) plays.add(x); }
  // (A part a self-playing slideshow of ours moves: where it stands is the slideshow's doing, a different slide at
  // each width we happen to visit, not the width's. See widthSizes, autoGalleryOwn.)
  const galMoves = (e) => { if (!autoGal || !e.hasAttribute('data-pv-gi')) return false; const g = e.closest('[data-pv-gal]'); return !!g && /"auto":[1-9]/.test(g.getAttribute('data-pv-gal') || ''); };
  // (The same for a Swiper slideshow that plays by itself: which slide shows, and where its row stands, is its turn's
  // doing. Bumbede's last slide was written down as shown at one width and not at the next, the copy held it at the
  // capture width's value, and it lay over the slides turning underneath. A slide's own width and place in the row do
  // follow the window and are kept. Other platforms only. PRESERVE_OFF=swiperTurnsNotWidths)
  const swMoves = (e) => {
    if (!ownTurns || !e.parentElement) return null;
    const box = e.closest('.swiper-initialized, .swiper-container-initialized'), row = box && box.querySelector('.swiper-wrapper');
    if (!row || (e !== row && e.parentElement !== row)) return null;
    const sw = box.swiper, ap = sw && sw.params && sw.params.autoplay;
    if (!(box.__pvSwSelf > 0 || (sw && ((sw.autoplay && sw.autoplay.running) || (ap && ap.enabled !== false) || (sw.params && sw.params.effect === 'fade'))))) return null;
    return e === row ? /^(transform|translate|transition.*)$/ : /^(opacity|visibility|transition.*)$/;
  };
  // A part the site draws afresh whenever the window changes size (an Instagram grid whose app replaces its whole
  // holder, the px sizes written on it worked out anew each time) is another element at every width, and no element
  // was seen at more than one: the grid kept the 1270 px it had at the capture width in a window 1024 wide, where the
  // live page gives it 994 (Misfit Panda, Shopify held-back stores, 2026-12-22). A new part standing exactly where a
  // part that has left the page stood (the same tags in the same order from the body down) carries on under that
  // part's number. Not on Squarespace until a site check.
  const P = (window.__pvWsP ||= new Map());
  const pathOf = (e) => { const a = []; for (let x = e; x && x !== document.body && a.length < 60; x = x.parentElement) { let i = 0; for (let q = x.previousElementSibling; q; q = q.previousElementSibling) if (q.tagName === x.tagName) i++; a.push(x.tagName + i); } return a.join('>'); };
  const number = (e) => { if (!redrawn) return 'w' + (++window.__pvWsN); const k = pathOf(e), h = P.get(k); if (h && h.e !== e && !h.e.isConnected) { h.e = e; return h.id; } const id = 'w' + (++window.__pvWsN); if (!h || !h.e.isConnected) P.set(k, { id, e }); return id; };
  const out = {}, G = ['d', 'points', 'viewBox', 'x', 'y', 'width', 'height', 'transform', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry'];
  window.__pvWsN = window.__pvWsN || 0;
  const first = !window.__pvWsSeen; window.__pvWsSeen = 1;
  for (const e of document.body.getElementsByTagName('*')) {
    const svg = e instanceof SVGElement;
    // Where a photo fitted in pixels is cut, seen at the widths where it is larger or smaller than its box: at the width
    // we save it may match the box exactly on one side, and that says nothing of where the site holds it. A hero photo
    // the live page holds at its left edge was centred in the copy, and sat 0 px off at our width and a sixth off in a
    // window 1024 wide (an insurance office, 2026-12-30). Read when the picture is marked (data-pv-fit).
    if (e.tagName === 'IMG' && e.parentElement && /px$/.test(e.style.width) && /px$/.test(e.style.height) && (e.style.left || e.style.top)) {
      const q = e.parentElement, F = (e.__pvFitAt ||= {});
      for (const [k, o, box, size] of [['x', parseFloat(e.style.left) || 0, q.clientWidth, parseFloat(e.style.width)], ['y', parseFloat(e.style.top) || 0, q.clientHeight, parseFloat(e.style.height)]])
        if (box > 8 && Math.abs(box - size) > 20) (F[k] ||= []).push(Math.max(0, Math.min(100, Math.round(o / (box - size) * 1000) / 10)));
    }
    // Class names the site's script gives a part for the room it has (a film player marked "medium" from a certain
    // width up, with a bigger play button): each name that comes or goes on a part that was there from the start is
    // read like a written value, '1' with the name and '' without, under the name with a dot before it.
    const cn = typeof e.className === 'string' ? e.className : e.getAttribute('class') || '';
    if (e.__pvC0 === undefined) { e.__pvC0 = cn; if (!first) e.__pvCx = 1; }
    let cls = null;
    if (!e.__pvCx && (cn !== e.__pvC0 || e.__pvCs)) {
      const a = new Set(e.__pvC0.split(/\s+/).filter(Boolean)), b = new Set(cn.split(/\s+/).filter(Boolean)), S = (e.__pvCs ||= new Set());
      for (const x of b) if (!a.has(x)) S.add(x);
      for (const x of a) if (!b.has(x)) S.add(x);
      if (S.size > 6) e.__pvCx = 1; else if (S.size) { cls = {}; for (const x of S) cls['.' + x] = b.has(x) ? '1' : ''; }
    }
    // So is a mark the script puts on a part as an attribute of its own ("fit-nav" on a header whose links no longer
    // fit beside the logo, "hidden" on the links, so that the rules fold them into a menu button: Reverie Hats' links
    // ran 73 px off the window's edge at 1024 wide in the copy, where the live page shows the button; Shopify round
    // 3): listed with a question mark before its name, '1' and its value where the part carries it, '' where not.
    if (!svg) {
      const av = {};
      for (const at of e.attributes) { const n = at.name; if (at.value.length > 60 || /^(class|style|id|href|src|srcset|sizes|value|title|alt|data-pv-|data-preserve|data-pz)/.test(n)) continue; av[n] = at.value; }
      if (e.__pvA0 === undefined) e.__pvA0 = av;
      else if (!e.__pvCx) {
        for (const n of new Set([...Object.keys(av), ...Object.keys(e.__pvA0)])) if (av[n] !== e.__pvA0[n]) (e.__pvAs ||= new Set()).add(n);
        if (e.__pvAs && e.__pvAs.size > 4) e.__pvCx = 1;
        else if (e.__pvAs) { cls ||= {}; for (const n of e.__pvAs) cls['?' + n] = n in av ? '1' + av[n] : ''; }
      }
      if (e.__pvCx) cls = null;
    }
    if (cls && !svg && !(e.style && e.style.length) && !e.__pvWs) { e.__pvWs = number(e); out[e.__pvWs] = cls; continue; }
    if (!svg && !(e.style && e.style.length) && !e.__pvWs) continue;
    // A shape block's drawing is ours to keep right too (fitShapes gives it the box it was drawn for, and the copy's
    // shape script redraws a rounded box for its size). With a table on its path as well, a copy opened at another
    // width got the path for that width inside the box of the capture width: a panel 150 px too narrow, its words
    // running off its edge (found by the go-live check and on a second site, 2026-12-16).
    if (e.closest('[data-pv-fittext],[class*="scaled-text"],[data-pv-mask-r],.image-component-container-fit,svg.sqs-shape,svg.ps-shape')) continue;
    const o = {};
    const gm = e.style && e.style.length ? galMoves(e) : false, sm = e.style && e.style.length ? swMoves(e) : null;
    if (e.style) for (let k = 0; k < e.style.length; k++) { const p = e.style[k]; if ((ownsPad && (p === 'padding-top' || p === '--sqs-first-section-header-offset')) || p.startsWith('--') || (gm && (autoFade ? /^(transform|translate|left|margin-left|opacity|visibility|z-index)$/ : /^(transform|translate|left|margin-left)$/).test(p)) || (sm && sm.test(p))) continue; const v = e.style.getPropertyValue(p); if (v.length < 4000) o[p] = v; }
    if (e.style && plays.has(e)) for (let k = 0; k < e.style.length; k++) { const p = e.style[k]; if (!/^--(?!pv-|sqs-first-section)/.test(p)) continue; const v = e.style.getPropertyValue(p).trim(); if (/^-?[\d.]+px$/.test(v)) o[p] = v; }
    // A text whose size the site writes on it as its own custom property, a new value at each width (Framer writes
    // "--framer-font-size: 92px" on a heading at 1440 and 80px at 1024): custom properties are left out above, so
    // the copy kept the capture width's size everywhere (Billow's headline at 1024, 11.6% of the first screen). Where
    // such a property is written on the part, the size, line height and letter spacing it gives are read as written
    // values; the copy writes them on the part at each width, and what is inside it follows. Other platforms only.
    // PRESERVE_OFF=widthTextVars
    if (textVars && e.style && e.style.length) {
      let tv = 0; for (let k = 0; k < e.style.length; k++) if (/^--.*(font-size|line-height|letter-spacing)/.test(e.style[k])) { tv = 1; break; }
      if (tv) { const cs = getComputedStyle(e); for (const q of ['font-size', 'line-height', 'letter-spacing']) if (!(q in o)) o[q] = cs.getPropertyValue(q); }
    }
    if (svg) for (const a of G) { const v = e.getAttribute(a); if (v != null && /\d/.test(v) && v.length < 4000) o['@' + a] = v; }
    if (cls) Object.assign(o, cls);
    if (!Object.keys(o).length && !e.__pvWs) continue;
    if (!e.__pvWs) e.__pvWs = number(e);
    out[e.__pvWs] = o;
  }
  // The page's body itself, for the room it leaves above and below: a template pins its small header at the narrower
  // widths and pushes the page down by that bar's height, written on the body. Saved at a wide window, the copy had
  // no such room and its first screen stood 76 px up, under the bar, at 1024 (2026-12-30). Listed at every width,
  // empty where nothing is written, so a room that comes only at some widths is seen.
  if (!window.__pvNoBodyRoom) {
    const b = document.body, o = {}; for (const q of ['margin-top', 'margin-bottom', 'padding-top', 'padding-bottom']) { const v = b.style.getPropertyValue(q); if (v && !(ownsPad && q === 'padding-top')) o[q] = v; }
    if (!b.__pvWs) b.__pvWs = 'w' + (++window.__pvWsN);
    out[b.__pvWs] = o;
  }
  return out;
};
const WS_NUM = /-?\d*\.?\d+(?:e-?\d+)?/g;
const WS_UNIT = /-?\d*\.?\d+(?:e-?\d+)?([a-z%]*)/g;
const wsNums = (v) => (String(v).match(WS_NUM) || []).map(Number);
const wsShape = (v) => String(v).replace(WS_NUM, '#');
// Small numbers (a curve drawn in a box one unit wide) are told apart finely, pixel sizes to about half a pixel.
const wsSame = (a, b) => { if (a === b) return true; if (a == null || b == null || wsShape(a) !== wsShape(b)) return false; const x = wsNums(a), y = wsNums(b); return x.every((n, i) => Math.abs(n - y[i]) <= (Math.abs(n) < 5 && Math.abs(y[i]) < 5 ? 0.002 : Math.max(0.6, Math.abs(n) * 0.002))); };
// Between two neighbouring widths: does the value jump (another shape of value, or a change far steeper than on either
// side), so that a straight line between them would be wrong?
export function wsJump(S, i) {
  const a = S[i], b = S[i + 1]; if (wsShape(a[1]) !== wsShape(b[1])) return true;
  const slope = (p, q) => { const x = wsNums(p[1]), y = wsNums(q[1]); return wsShape(p[1]) === wsShape(q[1]) ? x.map((n, k) => Math.abs(y[k] - n) / (q[0] - p[0])) : null; };
  const here = slope(a, b), before = i > 0 ? slope(S[i - 1], a) : null, after = i + 2 < S.length ? slope(b, S[i + 2]) : null;
  if (!before && !after) return false;
  return here.some((h, k) => { const x = wsNums(a[1])[k], around = Math.max(before ? before[k] : 0, after ? after[k] : 0); return h * (b[0] - a[0]) > Math.max(1.5, Math.abs(x) * 0.08) && h > 4 * around + 1e-4; });
}
// The table for one written value: the widths in order, the ones a straight line between their neighbours already
// gives left out, a jump marked on the width it starts from.
export function wsTable(S) {
  S = S.slice().sort((a, b) => a[0] - b[0]);
  const jump = S.map((_, i) => i < S.length - 1 && wsJump(S, i));
  const keep = S.map(() => true);
  for (let i = 1; i < S.length - 1; i++) {
    if (jump[i - 1] || jump[i]) continue;
    let a = i - 1; while (a > 0 && !keep[a]) a--;
    const p = S[a], q = S[i + 1]; if (jump.slice(a, i + 1).some(Boolean) || wsShape(p[1]) !== wsShape(q[1])) continue;
    // A third of a pixel off the line is nothing; a third of a percent of a wide row is five pixels (a product grid
    // came out 4 px narrow per card): only pixel lengths get the loose measure.
    const x = wsNums(p[1]), y = wsNums(q[1]), m = wsNums(S[i][1]), t = (S[i][0] - p[0]) / (q[0] - p[0]), px = [...String(S[i][1]).matchAll(WS_UNIT)].map((u) => u[1] === 'px');
    if (m.every((n, k) => Math.abs(x[k] + (y[k] - x[k]) * t - n) <= (px[k] ? 0.3 : Math.abs(n) * 0.0005 + 0.0005))) keep[i] = false;
  }
  const out = []; S.forEach((r, i) => { if (keep[i]) out.push(jump[i] ? [r[0], r[1], 1] : [r[0], r[1]]); });
  // A jump whose far side was left out as "on the line" would lose its mark: marks ride on kept rows only, and a row
  // next to a jump is always kept (above).
  return out;
}
// Parts the site draws only at other window widths. A Framer site builds a part anew for each range of widths it is
// designed for (its header with a menu button below 1200 px, its hero set smaller), keeps only the one for the width
// it is opened at, and takes away the style rules that told them apart: the copy, saved at 1440, showed the wide
// header and hero at 1024 too, a sixth of the first screen off (billow.so, amby.com, sully.ai; custom-built sites,
// round 1, 2026-12-22). Nothing here knows the platform: a child that appears at other widths under a parent that
// was there before, of a kind (tag and class names) that parent did not hold at this width, is saved beside this
// width's children, as the site drew it, with the range of widths it shows at (data-pv-wband="from,to", "to" empty
// for no end); a child of this width that is gone at other widths gets the range it stays at. Each edge of a range is
// found to within a few pixels. build.mjs WBAND_CSS shows each where it belongs.
const WV_PROBES = [1024, 1152, 1280, 1360, 1536, 1728, 1920];
// The tour of widths leaves the sizes as they stood, as the one before it does (widthSizes: "put back"). A slideshow
// can size itself a step behind the window: Grundig's (Flickity) reads its slides before they have taken the new width,
// so back at 1440 it kept the 750 px of 1920, and the copy's opening slideshow stood 187 px too tall over a white gap
// (Shopify held-back run 2, 2026-12-27). A size written on a part that read the same twice before the tour and reads
// otherwise after it is put back. Not Squarespace until a site check there. PRESERVE_OFF=variantsPutBack
export async function widthVariants(page, prof, opts = {}) {
  const keep = prof !== 'mobile' && otherPlatform() && !ruleOff('variantsPutBack');
  const note = () => page.evaluate(() => { const M = window.__pvVSz, now = new Map(), P = ['width', 'height', 'min-height', 'max-height', 'min-width', 'max-width', 'padding-top', 'padding-bottom', 'margin-top', 'margin-bottom'];
    for (const e of document.body.querySelectorAll('[style*="px"]')) { const o = {}; for (const p of P) { const v = e.style.getPropertyValue(p); if (/px$/.test(v)) o[p] = v; } if (Object.keys(o).length) now.set(e, o); }
    if (M) for (const [e, o] of M) for (const p in o) if ((now.get(e) || {})[p] !== o[p]) delete o[p];
    if (!M) window.__pvVSz = now; }).catch(() => {});
  if (keep) { await page.evaluate(() => { delete window.__pvVSz; }).catch(() => {}); await note(); await sleep(400); await note(); }
  try { return await variantsTour(page, prof, opts); } finally {
    if (keep) await page.evaluate(() => { for (const [e, o] of window.__pvVSz || []) { if (!e.isConnected) continue; for (const p in o) { const v = e.style.getPropertyValue(p); if (v && v !== o[p] && Math.abs(parseFloat(v) - parseFloat(o[p])) > 1) { e.style.setProperty(p, o[p], e.style.getPropertyPriority(p)); window.__pvVBack = (window.__pvVBack || 0) + 1; } } } delete window.__pvVSz; }).catch(() => {});
  }
}
async function variantsTour(page, prof, { beforePut = null } = {}) {
  const vp = page.viewportSize(); if (!vp || prof === 'mobile') return 0;
  const W = vp.width, H = vp.height;
  // The kinds of children each parent holds, by tag and class names.
  const look = (w) => page.evaluate(([w, first, same]) => {
    const V = window.__pvV ||= { els: [], paths: [], psig: [], base: [], seen: {}, at: {}, kid: new WeakMap() };
    const sig = (e) => e.tagName + '.' + String(e.getAttribute('class') || '').trim().split(/\s+/).sort().join('.');
    // A parent is found again by where it sits, not as the same element: the site may have drawn it again too.
    const kind = (e) => e.tagName + '.' + (String(e.getAttribute('class') || '').trim().split(/\s+/)[0] || '');
    // At each step down, the child of the same kind nearest its old place: parts of other widths come and go beside it.
    const pathOf = (e) => { const o = []; for (let x = e; x && x !== document.body; x = x.parentElement) o.unshift([[...x.parentElement.children].indexOf(x), kind(x)]); return o; };
    const find = (i) => {
      if (V.els[i].isConnected) return V.els[i];
      let x = document.body;
      for (const [k, s] of V.paths[i]) { let best = null, d = 1e9; [...x.children].forEach((c, j) => { if (Math.abs(j - k) < d && kind(c) === s) { best = c; d = Math.abs(j - k); } }); if (!best) return null; x = best; }
      return x;
    };
    window.__pvVfind = find;
    const skip = (e) => /^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE|IFRAME|BR)$/.test(e.tagName) || !e.querySelector('*');
    if (first) {
      for (const e of document.body.getElementsByTagName('*')) {
        const kids = [...e.children].filter((c) => !skip(c)); if (!kids.length) continue;
        V.els.push(e); V.paths.push(pathOf(e)); V.psig.push(sig(e)); V.base.push(new Set(kids.map(sig)));
        if (same) for (const c of kids) V.kid.set(c, sig(c));
      }
      return 0;
    }
    // What each parent holds at this width. A kind of child not there when the step began is kept (cloned) the first
    // time it is seen; which of them belong to other widths is decided at the end, against what the parent holds once
    // the window is back at this width (Framer draws its parts again after the first change of width, with other
    // class names: compared with the page as it arrived, Billow's own parts at 1440 were taken for parts of 1536 up
    // and its hero showed twice at 1024).
    let n = 0; const at = (V.at[w] ||= {});
    V.paths.forEach((_, i) => {
      const p = find(i); if (!p) return;
      // A wrapper drawn as only its children (display: contents, as Framer's per-width variants are) has no box of its own.
      const tall = (c) => getComputedStyle(c).display === 'contents' ? [...c.children].some(tall) : c.getBoundingClientRect().height >= 2;
      // The very element that was there when the step began is that part still, whatever class names the site's code
      // gives it by the window's width (a reviews row named "large", "medium" or "small" by its own width, Girlfriend's
      // Okendo carousel: taken for three parts, it was saved twice, and the one for wide windows in its narrowest
      // state, one card across where the live store shows four). The width tables carry such names.
      const now = new Map(); for (const c of p.children) if (!skip(c) && tall(c)) now.set(V.kid.get(c) || sig(c), c);
      at[i] = [...now.keys()];
      for (const [s, c] of now) if (!V.base[i].has(s)) {
        const k = i + ' ' + s, x = V.seen[k] ||= { i, s, c: null, after: null };
        if (!x.c) {
          n++; x.c = c.cloneNode(true); x.after = c.previousElementSibling ? sig(c.previousElementSibling) : null;
          // Pictures as the browser chose them at that width, so the copy keeps what was loaded.
          const a = [c, ...c.querySelectorAll('img')].filter((y) => y.tagName === 'IMG'), b = [x.c, ...x.c.querySelectorAll('img')].filter((y) => y.tagName === 'IMG');
          a.forEach((y, j) => { if (b[j] && y.currentSrc) { b[j].setAttribute('src', y.currentSrc); b[j].removeAttribute('srcset'); b[j].removeAttribute('loading'); } });
          // A film with no sound that plays by itself at that width plays by itself in the copy too (Billow's clouds
          // film at 1024 stood still: the site's code starts it, and the saved version had no autoplay of its own).
          const va = [c, ...c.querySelectorAll('video')].filter((y) => y.tagName === 'VIDEO'), vb = [x.c, ...x.c.querySelectorAll('video')].filter((y) => y.tagName === 'VIDEO');
          va.forEach((y, j) => {
            if (!vb[j] || vb[j].hasAttribute('data-pv-vhov') || !(y.muted || y.volume === 0) || !(y.autoplay || !y.paused || (y.played && y.played.length) || y.hasAttribute('data-pv-played'))) return;
            for (const n of ['autoplay', 'muted', 'playsinline', 'data-pv-played']) vb[j].setAttribute(n, '');
            if (y.loop) vb[j].setAttribute('loop', '');
          });
        }
      }
    });
    return n;
  }, [w, w === W, !ruleOff('variantSameElement')]);
  // At width w, is the kept part of key k there (gone: is this width's part of key k missing, with another width's
  // part in its parent's room)? Against what each parent holds back at this width ("end").
  const has = (w, k, gone) => page.evaluate(([w, k, gone]) => {
    const V = window.__pvV, [i, ...r] = k.split(' '), s = r.join(' '), L = V.at[w] && V.at[w][i], E = V.at.end && V.at.end[i];
    if (!L || !E) return false;
    if (!gone) return L.includes(s);
    return !L.includes(s) && L.some((t) => !E.includes(t));
  }, [w === W ? 'end' : w, k, gone]);
  // Once to another width and back first: a site drawn on the server and taken over by its script in the browser
  // (Framer) draws its parts anew at the first change of width, without the server's wrappers. Compared with the page as
  // it arrived, Billow's own parts at 1440 were taken for other widths' and some of its parts showed twice at 1024.
  await page.setViewportSize({ width: WV_PROBES[0], height: H }); await sleep(1200);
  await page.setViewportSize({ width: W, height: H }); await sleep(1500);
  await look(W);
  const probes = WV_PROBES.filter((w) => w !== W);
  for (const w of probes) { await page.setViewportSize({ width: w, height: H }); await sleep(1200); await look(w); }
  await page.setViewportSize({ width: W, height: H }); await sleep(1200); await look('end');
  // Parts of other widths: kinds a parent does not hold back at this width. Parts of this width that may make room
  // for them: what it does hold, where at some width it does not and holds another kind instead.
  const keys = await page.evaluate(() => {
    const V = window.__pvV, E = V.at.end, seen = [], gone = new Set();
    for (const k of Object.keys(V.seen)) { const x = V.seen[k]; if (!E[x.i] || E[x.i].includes(x.s)) { delete V.seen[k]; continue; } seen.push(k); }
    for (const w of Object.keys(V.at)) { if (w === 'end') continue; for (const i of Object.keys(V.at[w])) { const L = V.at[w][i]; if (!E[i] || !L.some((t) => !E[i].includes(t))) continue; for (const s of E[i]) if (!L.includes(s)) gone.add(i + ' ' + s); } }
    return { seen, gone: [...gone] };
  });
  if (!keys.seen.length) { await page.evaluate(() => { delete window.__pvV; delete window.__pvVfind; }); return 0; }
  // The range each shows at: from the probes it was seen at, each edge then narrowed between the last width it showed
  // at and the first it didn't. Every edge is looked at once for all parts that share it.
  const all = [...probes, W].sort((a, b) => a - b);
  const ranges = {};
  const edges = new Map();
  for (const [list, gone] of [[keys.seen, false], [keys.gone, true]]) for (const k of list) {
    const on = []; for (const w of all) on.push(gone ? !(await has(w, k, true)) && true : w !== W && await has(w, k, false));
    if (!gone) on[all.indexOf(W)] = false;
    let lo = on.indexOf(true), hi = on.lastIndexOf(true); if (lo < 0) continue;
    // Only one run of widths: a part seen at 1024 and 1920 but not between is not a version for a range.
    if (on.slice(lo, hi + 1).some((x) => !x)) continue;
    ranges[k] = { gone, from: lo === 0 ? [0, 0] : [all[lo - 1], all[lo]], to: hi === all.length - 1 ? null : [all[hi], all[hi + 1]] };
    for (const e of [ranges[k].from, ranges[k].to]) if (e && e[1]) edges.set(e.join('-'), e);
  }
  // Narrow each edge: at a width between, is the new kind of child there? The first range that uses the edge decides.
  const exact = {};
  for (const [name, [a0, b0]] of edges) {
    const k = Object.keys(ranges).find((k) => [ranges[k].from, ranges[k].to].some((e) => e && e.join('-') === name)); const r = ranges[k];
    let a = a0, b = b0; const showsAtA = r.from && r.from.join('-') === name ? false : true;
    while (b - a > 4) {
      const m = (a + b) >> 1; await page.setViewportSize({ width: m, height: H }); await sleep(900); await look(m);
      const shows = r.gone ? !(await has(m, k, true)) : await has(m, k, false);
      if (shows === showsAtA) a = m; else b = m;
    }
    exact[name] = b;
  }
  await page.setViewportSize({ width: W, height: H }); await sleep(1500);
  if (beforePut) await beforePut();
  const k = await page.evaluate(([ranges, exact]) => {
    const V = window.__pvV, sig = (e) => e.tagName + '.' + String(e.getAttribute('class') || '').trim().split(/\s+/).sort().join('.');
    let k = 0;
    // Parts of other widths first; a part of this width is given a range only where its parent took one in (else it
    // would leave a hole where nothing replaces it).
    const took = new Set();
    for (const [key, r] of Object.entries(ranges).sort((a, b) => a[1].gone - b[1].gone)) {
      const from = r.from && r.from[1] ? exact[r.from.join('-')] : 0, to = r.to ? exact[r.to.join('-')] : '';
      // A range a few pixels wide is the page settling while the window changed, not a version of its own (amby.com).
      if (to !== '' && to - from < 40) continue;
      const x = r.gone ? { i: key.split(' ')[0], s: key.split(' ').slice(1).join(' ') } : V.seen[key], p = window.__pvVfind(+x.i); if (!p) continue;
      if (r.gone) { if (!took.has(+x.i)) continue; (window.__pvVband ||= {})[key] = from + ',' + to; const c = [...p.children].find((c) => sig(c) === x.s); if (c) { c.setAttribute('data-pv-wband', from + ',' + to); k++; } continue; }
      const after = x.after && [...p.children].find((c) => sig(c) === x.after);
      // Names the page's own parts carry are theirs: a link to "#pricing" goes to the part of this width.
      for (const e of [x.c, ...x.c.querySelectorAll('[id]')]) if (e.id && document.getElementById(e.id)) e.removeAttribute('id');
      if (after) after.after(x.c); else p.prepend(x.c);
      x.c.setAttribute('data-pv-wband', from + ',' + to); k++; took.add(+x.i);
    }
    window.__pvVgone = Object.entries(ranges).filter(([, r]) => r.gone).map(([key]) => key);
    return k;
  }, [ranges, exact]);
  // The site can draw a part of this width again at once, once others are put in beside it (Framer, its server wrapper
  // drawn anew with other class names): Billow's 1440 picture label lost its mark that way and showed beside the 1024
  // one. A moment later, a parent that took parts of other widths and holds exactly one unmarked part of a kind that is
  // not there at every width gets the range its lost part of this width had.
  await sleep(1500);
  await page.evaluate(() => {
    const V = window.__pvV, sig = (e) => e.tagName + '.' + String(e.getAttribute('class') || '').trim().split(/\s+/).sort().join('.');
    const byParent = {}; for (const key of window.__pvVgone || []) (byParent[key.split(' ')[0]] ||= []).push(key);
    for (const [i, keys] of Object.entries(byParent)) {
      const p = window.__pvVfind(+i); if (!p) continue;
      const always = new Set(Object.values(V.at).map((A) => A[i] || []).reduce((a, b) => a.filter((x) => b.includes(x))));
      const marked = [...p.children].filter((c) => c.hasAttribute('data-pv-wband'));
      const gone = marked.filter((c) => keys.some((k) => k.endsWith(' ' + sig(c))));
      if (gone.length >= keys.length) continue;
      const loose = [...p.children].filter((c) => !c.hasAttribute('data-pv-wband') && !always.has(sig(c)) && !/^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE)$/.test(c.tagName));
      const band = window.__pvVband && window.__pvVband[keys[0]];
      if (keys.length === 1 && loose.length === 1 && band) loose[0].setAttribute('data-pv-wband', band);
    }
    delete window.__pvV; delete window.__pvVfind; delete window.__pvVgone; delete window.__pvVband;
  }).catch(() => {});
  // The live tab is still looked at after this (the reference shots the check compares with): there too each part
  // shows only at its widths, or the page at 1440 stacks every width's header and hero (Billow, twice as long).
  const bands = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-pv-wband]')].map((e) => e.getAttribute('data-pv-wband')))]);
  if (bands.length) await addStyle(page, wbandCss(bands)).catch(() => {});
  return k;
}
// A section shown only in narrower (or wider) windows, held unseen by the site's own rules until a visitor comes to it: at
// this width it has no box, so it was never scrolled to, and it was saved still waiting. Almada draws one collection for
// large windows and another for small ones; at 1024 the live page faded the second in and the copy had 1,500 px of
// nothing there (Shopify held-back stores, 2026-12-30). Each such part is visited here at a width that shows it, and
// where the site then brings it in, it is saved in view. Not Squarespace until a site check there. Off: PRESERVE_OFF=widthWaiters
export async function widthWaiters(page, prof) {
  if (prof !== 'desktop') return 0;
  const vp = page.viewportSize(); if (!vp) return 0;
  const n = await page.evaluate(() => {
    const out = [];
    for (const e of document.body.querySelectorAll('*')) {
      if (out.length >= 40) break;
      if (e.getClientRects().length || out.some((x) => x.contains(e)) || +getComputedStyle(e).opacity > 0.05 || !(e.textContent.trim() || e.querySelector('img,video,picture'))) continue;
      // Taken away by the page's rules for this width, not shut: no window, fold-out or tab that something opens.
      let shut = false; for (let x = e; x && x !== document.body; x = x.parentElement) if (x.hidden || x.style.display === 'none' || x.matches('dialog,[role=dialog],[aria-hidden=true],[aria-modal],details:not([open]),[role=tabpanel],template,noscript,[data-preserve-promo]') || /^(fixed|absolute)$/.test(getComputedStyle(x).position)) { shut = true; break; }
      if (!shut) out.push(e);
    }
    window.__pvWaiters = out; return out.length;
  });
  if (!n) return 0;
  const y0 = await page.evaluate(() => scrollY), shown = new Set();
  try {
    for (const w of [1024, 1920]) {
      if (w === vp.width || shown.size === n) continue;
      await page.setViewportSize({ width: w, height: vp.height }); await sleep(600);
      const here = await page.evaluate(() => window.__pvWaiters.map((e, i) => { const r = e.getBoundingClientRect(); return e.isConnected && r.width >= innerWidth * 0.3 && r.height >= 60 ? i : -1; }).filter((i) => i >= 0));
      for (const i of here.slice(0, 12)) {
        if (shown.has(i)) continue;
        await page.evaluate((i) => window.__pvWaiters[i].scrollIntoView({ block: 'start', behavior: 'instant' }), i);
        for (let k = 0; k < 10; k++) { await sleep(250); if (await page.evaluate((i) => +getComputedStyle(window.__pvWaiters[i]).opacity > 0.95 && (window.__pvWaiters[i].__pvTf = getComputedStyle(window.__pvWaiters[i]).transform, true), i)) { shown.add(i); break; } }
      }
    }
  } finally { await page.setViewportSize(vp).catch(() => {}); await sleep(600); await page.evaluate((y) => scrollTo(0, y), y0).catch(() => {}); }
  return page.evaluate((L) => { for (const i of L) { const e = window.__pvWaiters[i], c = getComputedStyle(e); e.style.setProperty('opacity', '1', 'important'); if (e.__pvTf === 'none' && c.transform !== 'none') e.style.setProperty('transform', 'none', 'important'); } delete window.__pvWaiters; return L.length; }, [...shown]);
}
// A part placed by its own height: the site's script writes the part's height on it as a custom property
// ("--block-height: 104px") and a rule of the site's reads it (a block pinned to the middle of the screen sits at
// "50% less half its height"). Our stylesheet step works the number into its rule at the capture width, so at every
// other width, where the part is shorter or taller, it sat off by half the difference (three pinned labels 10 px too
// high at 1024 wide; cause list "sticky block vertical centering", 2026-12-25). Platform-neutral: any part carrying
// a custom property that reads as its own height in px is tried: the property is nudged by 40 px for one reading,
// and an offset of the part's that moves with it is saved with how far it moves per px (data-pv-selfh). The copy
// then keeps that offset in step with the part's height (build.mjs SELF_HEIGHT_SCRIPT). Nothing is left changed on
// the page. PRESERVE_OFF=selfHeightOffsets
export const markSelfHeight = () => {
  const P = ['top', 'bottom', 'left', 'right', 'margin-top', 'margin-bottom'];
  let n = 0;
  for (const e of document.body.querySelectorAll('[style*="--"]')) {
    const h = e.offsetHeight; if (h < 12 || n >= 60) continue;
    const cs = getComputedStyle(e); if (cs.display === 'none') continue;
    for (let i = 0; i < e.style.length; i++) {
      const v = e.style[i]; if (v.indexOf('--') !== 0) continue;
      const val = e.style.getPropertyValue(v).trim(), m = /^(-?[\d.]+)px$/.exec(val); if (!m || Math.abs(+m[1] - h) > 0.6) continue;
      const pr = e.style.getPropertyPriority(v), before = P.map((p) => parseFloat(cs.getPropertyValue(p)));
      e.style.setProperty(v, (+m[1] + 40) + 'px', pr);
      const after = P.map((p) => parseFloat(getComputedStyle(e).getPropertyValue(p)));
      e.style.setProperty(v, val, pr);
      const d = {}; P.forEach((p, j) => { const k = (after[j] - before[j]) / 40; if (isFinite(k) && Math.abs(k) >= 0.05 && Math.abs(k) <= 4) d[p] = +k.toFixed(4); });
      if (Object.keys(d).length) { e.setAttribute('data-pv-selfh', JSON.stringify({ v, h: +m[1], d })); n++; break; }
    }
  }
  return n;
};

// The same once more just before the page is saved, for a part the site sized again after the width pass: the wall's
// script lays its pictures out anew as later steps scroll and resize, and wrote 27 of 34 back in pixels. A part that
// changed along the widths, holds a width in px with no table of its own, and sits (up to three boxes down) in a
// box whose width does follow the window, takes "100%" where that leaves its size as it is.
export const wsFullAtSave = () => {
  let n = 0;
  const near = (x, y) => Math.abs(x - y) <= 2.5 && Math.abs(x - y) <= Math.max(x, y) * 0.02;
  const follows = (e) => { try { return 'width' in JSON.parse(e.getAttribute('data-pv-ws') || '{}'); } catch { return false; } };
  for (const e of document.body.getElementsByTagName('*')) {
    if (!e.__pvWs || !/^-?[\d.]+px$/.test(e.style.width) || follows(e)) continue;
    let box = null; for (let q = e.parentElement, up = 0; q && up < 3; q = q.parentElement, up++) if (follows(q)) { box = q; break; }
    if (!box) continue;
    const was = e.style.width, pr = e.style.getPropertyPriority('width'), a = e.getBoundingClientRect(); if (a.width < 2 || a.height < 2) continue;
    e.style.setProperty('width', '100%', pr); const b = e.getBoundingClientRect();
    if (near(a.width, b.width) && near(a.height, b.height)) n++; else e.style.setProperty('width', was, pr);
  }
  return n;
};

export async function widthSizes(page, prof) {
  const vp = page.viewportSize(); if (!vp) return 0;
  if (ruleOff('bodyRoom')) await page.evaluate(() => { window.__pvNoBodyRoom = 1; }).catch(() => {});   // PRESERVE_OFF=bodyRoom
  const W = vp.width, H = vp.height;
  const widths = (prof === 'mobile' ? [320, 344, 360, 375, 414, 430] : [1024, 1152, 1280, 1360, 1536, 1632, 1728, 1920, 2240, 2560]).filter((w) => w !== W);
  // The pointer rests wherever the last step left it, often mid-window. As the window changes width the page moves
  // under it, and whatever it then points at answers: a hero of three columns, each showing its own picture when
  // pointed at, had a different column under the pointer at 1024, 1440 and 2240, the class that marks the shown picture
  // was written down as something that changes with the window's width, and the copy opened at 1024 or 1728 on a
  // different picture than the live page (Tenn Travel, a third of the first screen; Shopify round 4, 2026-12-22).
  // Parked in the corner for the width pass. Not on Squarespace until a site check there.
  // Parked off the page, that is: the corner itself is over the site's header, and a header that is see-through over
  // the hero until it is pointed at was saved in its pointed-at colours, cream across the top of the copy where
  // the live page shows the hero through it (Lobie, Shopify held-back stores, 2026-12-22). A pointer moved past the
  // window's edge is on nothing: the page is told it left, and no part counts as pointed at.
  if (prof !== 'mobile' && otherPlatform() && !ruleOff('widthsPointerParked')) { await parkPointer(page, 0, 0); await sleep(400); }
  const ownsPad = await page.evaluate(() => !!document.querySelector('header')).catch(() => false);
  // Where a slideshow that plays by itself stands is not tabled by width: Little Big Bikes' row of review cards moves
  // on every five seconds, so each width visited found it somewhere else, "translateX(-2790px)" was written down for
  // 1024, and the copy opened there on other cards than the live page shows (Shopify working set, 2026-12-23). The
  // slideshow's own record says where it stands. Not Squarespace until a site check there. PRESERVE_OFF=autoGalleryOwn
  // Nor is which slide of a fading one shows: Girlfriend's press quotes were written down half faded at 1320 and
  // another quote as shown at 1632, over the one whose turn it is (Shopify working set, 2026-12-29).
  // PRESERVE_OFF=autoGalleryFade
  const snap = () => page.evaluate(WS_SNAP, [ownsPad, otherPlatform() && !ruleOff('widthsRedrawn'), otherPlatform() && !ruleOff('autoGalleryOwn'), otherPlatform() && !ruleOff('widthTextVars'), otherPlatform() && !ruleOff('swiperTurnsNotWidths'), otherPlatform() && !ruleOff('autoGalleryFade'), !ruleOff('keyframeVars')]);
  // A layout script can glide its parts to their new places (Masonry waits a tenth of a second after the window
  // changes, then moves each photo over 0.4 s): read at 450 ms they were still on the way, twice looked at was twice
  // different, and no place was kept, so Outpace's collage stood at the 1440 places in every window and ran off a
  // narrower one (Shopify held-back set, 2026-12-27). While a part with a written place is gliding, the look waits, a
  // second and a half at most. Not Squarespace until a site check there. PRESERVE_OFF=widthsWaitGlide
  const glide = otherPlatform() && !ruleOff('widthsWaitGlide');
  const gliding = () => page.evaluate(() => document.getAnimations().some((a) => { const t = a.effect && a.effect.target; return a.transitionProperty && a.playState === 'running' && /^(transform|translate|left|top|right|bottom|width|height)$/.test(a.transitionProperty) && t && t.style && (t.style.left || t.style.top || t.style.transform); })).catch(() => false);
  // A slideshow that plays by itself can pass over a change of the window: Flickity does nothing about one that comes
  // while a slide is on its way. Grundig's hero, three seconds a slide, kept the height of another width at two widths
  // in six, the second visit gave another height than the first, and no height was kept: at 1024 the copy had a white
  // band under the hero and at 1728 its foot was cut off (Shopify working set, 2026-12-28). Such a page is told again
  // that the window changed while its slideshows stand still, up to three times until nothing was moving meanwhile.
  // Not Squarespace until a site check there. PRESERVE_OFF=widthsWhileStill
  const auto = otherPlatform() && !ruleOff('widthsWhileStill') && await page.evaluate(() => [...document.querySelectorAll('[data-pv-gal]')].some((g) => /"auto":[1-9]/.test(g.getAttribute('data-pv-gal') || '') && g.querySelector('[data-pv-gi]'))).catch(() => false);
  const toldAgain = () => page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const parts = [...document.querySelectorAll('[data-pv-gal]')].filter((g) => /"auto":[1-9]/.test(g.getAttribute('data-pv-gal') || '')).flatMap((g) => [...g.querySelectorAll('[data-pv-gi]')].slice(0, 12));
    const where = () => parts.map((e) => Math.round(e.getBoundingClientRect().left)).join();
    // (Two looks 60 ms apart are the same: standing still. A strip that never rests is given up on after two seconds.)
    const still = async () => { for (let k = 0; k < 30; k++) { const a = where(); await wait(60); if (where() === a) return true; } return false; };
    for (let k = 0; k < 3; k++) { if (!await still()) return; const a = where(); dispatchEvent(new Event('resize')); await wait(220); if (where() === a) return; }
  }).catch(() => {});
  const at = async (w) => { await page.setViewportSize({ width: w, height: H }); await sleep(450); if (auto) await toldAgain(); if (glide) for (let k = 0; k < 15 && await gliding(); k++) await sleep(100); return stood(await snap()); };
  // A mark or a hidden look that a change of the window brings up is looked at again a second later before it is taken
  // for that width's: a blog list hides its posts on every change and fades them back in, and two posts still on their
  // way at 1024 were missing there from the copy (2026-12-30). One that stood once is not waited for again.
  // PRESERVE_OFF=marksStand
  const stand = new Set(), MARK = /^[.?]|^(opacity|visibility|display)$/;
  const stood = async (now) => {
    if (ruleOff('marksStand')) return now;
    const fresh = (o) => Object.keys(o).flatMap((id) => Object.keys(o[id]).filter((q) => MARK.test(q) && o[id][q] !== '' && o[id][q] !== ((s0[id] || {})[q] ?? '')).map((q) => id + ' ' + q));
    const a = fresh(now).filter((k) => !stand.has(k)); if (!a.length) return now;
    await sleep(1000); const later = await snap(), b = new Set(fresh(later)); for (const k of a) if (b.has(k)) stand.add(k);
    return later;
  };
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  const s0 = await snap(); await sleep(700); const s0b = await snap();
  const S = {}, again = {}; let s1, C0 = {};
  // What each part's class names were before the tour, for the names that came or went on the way.
  const bases = () => page.evaluate(() => { const o = {}; for (const e of document.body.getElementsByTagName('*')) { if (!e.__pvWs || (!e.__pvCs && !e.__pvAs) || e.__pvCx) continue; const a = new Set(e.__pvC0.split(/\s+/).filter(Boolean)); o[e.__pvWs] = {}; for (const x of e.__pvCs || []) o[e.__pvWs]['.' + x] = a.has(x) ? '1' : ''; for (const n of e.__pvAs || []) o[e.__pvWs]['?' + n] = n in e.__pvA0 ? '1' + e.__pvA0[n] : ''; } return o; }).catch(() => ({}));
  // A class name reads as it did before the tour wherever a look did not list it (it is listed from the first look
  // that finds it changed); a written value that is not there reads ''; a part that is not there reads null.
  const at0 = (snap, id, p) => (p[0] === '.' || p[0] === '?' ? (C0[id] && p in C0[id] ? (snap[id] && p in snap[id] ? snap[id][p] : C0[id][p]) : null) : snap[id] ? snap[id][p] ?? '' : null);
  try {
    for (const w of widths) S[w] = await at(w);
    // Where the live page jumps between two widths, look again half-way, a few times over: the jump is then known to
    // within a few dozen pixels of window width.
    for (let round = 0; round < 4; round++) {
      const ws = [W, ...Object.keys(S).map(Number)].sort((a, b) => a - b), more = new Set();
      C0 = await bases();
      for (const id of new Set([...Object.keys(s0), ...Object.keys(C0)])) for (const p of new Set([...Object.keys(s0[id] || {}), ...Object.keys(C0[id] || {}), ...Object.values(S).flatMap((x) => Object.keys(x[id] || {}))])) {
        if (p.startsWith('--') || at0(s0b, id, p) !== at0(s0, id, p)) continue;
        const rows = ws.map((w) => [w, at0(w === W ? s0 : S[w], id, p)]).filter((r) => r[1] != null);
        for (let i = 0; i < rows.length - 1; i++) if (rows[i + 1][0] - rows[i][0] > 24 && wsJump(rows, i)) more.add(Math.round((rows[i][0] + rows[i + 1][0]) / 2));
      }
      if (!more.size || more.size > 6) break;
      for (const w of more) S[w] = await at(w);
    }
    // What a width gave once it must give again: a second visit to two of the widths tells the values that follow the
    // window from those that were simply somewhere else each time (a slideshow going on to its next slide).
    for (const w of [widths[0], widths[widths.length - 3] || widths[widths.length - 1]]) again[w] = await at(w);
  } finally { await page.setViewportSize({ width: W, height: H }).catch(() => {}); await sleep(900); if (auto) await toldAgain(); s1 = await snap().catch(() => ({})); C0 = await bases(); await page.evaluate((y) => { if (Math.abs(scrollY - y) > 2) scrollTo(0, y); }, y0).catch(() => {}); }
  const tables = {}, fixed = {}, tryFull = [], wall = []; let n = 0, moving = 0, notBack = 0, classes = 0;
  if (process.env.PV_DEBUG_WS) console.log('ws parts seen', Object.keys(s0).length, 'svg d', Object.values(s0).filter((o) => o['@d']).length, 'widths', Object.keys(S).join(' '));
  // Every part and property seen at any width: one the page writes only at some widths (a card that starts a new row
  // at two across and not at three) reads '' where it is not written, and the copy takes it off there.
  const seen = {}; for (const snap of [s0, ...Object.values(S)]) for (const id in snap) for (const p in snap[id]) (seen[id] ||= new Set()).add(p);
  for (const id in seen) for (const p of seen[id]) {
    const base = at0(s0, id, p); if (base == null) continue;
    if (at0(s0b, id, p) !== base) { moving++; continue; }
    const rows = [[W, base]]; let differs = false;
    for (const w in S) { const v = at0(S[w], id, p); if (v == null) continue; rows.push([+w, v]); if (!wsSame(v, base)) differs = true; }
    if (!differs || rows.length < 3) continue;
    if (Object.keys(again).some((w) => !wsSame(at0(again[w], id, p), at0(S[w], id, p)))) { moving++; continue; }
    // The same at every other width, narrower and wider alike, and otherwise only at the width that was not come to by
    // a change of the window: that is what the page does when the window changes, not what it is at a width. A blog
    // list hides its posts each time, lays them out and fades them back in, later than we look; the third post was
    // missing from the copy at every width but the capture's (2026-12-30). Marks and what shows or hides a part only:
    // a size is read as before. PRESERVE_OFF=resizeNotWidth
    if (!ruleOff('resizeNotWidth') && /^[.?]|^(opacity|visibility|display|transform|scale)$/.test(p)) {
      const oth = rows.filter((r) => r[0] !== W);
      if (oth.length >= 4 && oth.some((r) => r[0] < W) && oth.some((r) => r[0] > W) && oth.every((r) => r[1] === oth[0][1])) { notBack++; continue; }
    }
    // Back at its own width the page may write the value in another way than it did on load ("100%" where the first
    // layout wrote pixels): what it writes now is what the saved page holds, and it counts when it sits in line with
    // the widths on either side. A value that is simply somewhere else (a slideshow that moved on) is left out.
    const back = at0(s1, id, p);
    // A class name follows the window only when it is back as it was once the window is: one that stays (a part
    // marked "seen" as it first comes into view) is the page moving on, and so is one that comes and goes more than
    // twice along the widths.
    // An attribute counts as such a mark when it has two states in all (there or not, one word or another): a number
    // a script keeps on a part for its own sums (a ratio, a font size) is not one.
    if (p[0] === '.' || p[0] === '?') { if (back === base && (p[0] === '.' || new Set(rows.map((r) => r[1])).size <= 2) && wsTable(rows).filter((r) => r[2]).length <= 2 && Object.keys(tables).filter((k) => Object.keys(tables[k]).some((q) => q[0] === '.' || q[0] === '?')).length < 40) { (tables[id] ||= {})[p] = wsTable(rows); n++; classes++; } else notBack++; continue; }
    if (back == null) { notBack++; if (process.env.PV_DEBUG_WS) console.log('gone', id, p, JSON.stringify(rows).slice(0, 300)); continue; }
    if (!wsSame(back, base)) {
      rows[0][1] = back; const r = rows.slice().sort((a, b) => a[0] - b[0]), i = r.findIndex((x) => x[0] === W);
      if ((i > 0 && wsJump(r, i - 1)) || (i < r.length - 1 && wsJump(r, i))) { notBack++; if (process.env.PV_DEBUG_WS) console.log('notBack', id, p, JSON.stringify(r).slice(0, 300)); continue; }
    }
    // (One that, put back as the page now writes it, reads the same at every width follows no width at all: the saved
    // page holds it already. Framer resets its appear effects when the window changes, so Amby's cards and headings,
    // shown at the start, were written at every other width and on the way back as not yet shown. A table of "hidden
    // at every width" held them hidden in the copy, over the entrance that shows them; most of the desktop copy stood
    // empty (custom-built sites, every round, 2026-12-24). Other platforms only. PRESERVE_OFF=wsAllSame)
    if (otherPlatform() && !ruleOff('wsAllSame') && rows.every((r) => wsSame(r[1], rows[0][1]))) continue;
    const T = wsTable(rows);
    if (T.filter((r) => r[2]).length > 2) {
      // A value the page writes now one way, now another, for the same size ("100%" at some widths, the same width
      // in pixels at others, in no order): the form that reads the same at every width it was seen at is right at
      // any width, and is what the saved page gets. Anything else that jumps about is left as saved.
      const forms = {}; for (const r of rows) (forms[wsShape(r[1])] ||= new Set()).add(r[1]);
      const steady = Object.keys(forms).length > 1 && Object.values(forms).find((f) => f.size === 1 && [...f][0] !== '' && rows.filter((r) => f.has(r[1])).length >= rows.length / 3);
      // (Seen at fewer widths than that, a form in per cent is tried on the part itself, below: wsFullMeasured.)
      const pct = !steady && Object.keys(forms).length > 1 ? Object.values(forms).find((f) => f.size === 1 && /^\d+(\.\d+)?%$/.test([...f][0])) : null;
      if (steady) (fixed[id] ||= {})[p] = [...steady][0]; else { notBack++; if (pct && /^(width|height)$/.test(p)) tryFull.push([id, p, [...pct][0]]); if (/^(transform|left|top)$/.test(p)) wall.push([id, p, T]); if (process.env.PV_DEBUG_WS) console.log('jumpy', id, p, JSON.stringify(T).slice(0, 400)); }
      continue;
    }
    (tables[id] ||= {})[p] = T; n++;
  }
  // A wall of photos laid in rows starts its rows with other photos at other widths, so a photo's place can jump from
  // row to row at more widths than the two allowed above. Such a photo was left at its place for the capture width
  // while its neighbours moved, and at 1024 five of 31 photos lay over others (a film site's photo wall, 2026-12-30).
  // Its place read the same on every second look, like the rest, so where the page places most of the parts beside it
  // by the window's width it gets its table too. PRESERVE_OFF=wsWallPlaces
  if (wall.length && !ruleOff('wsWallPlaces')) {
    const kin = await page.evaluate((ids) => { const by = {}; for (const e of document.body.getElementsByTagName('*')) if (e.__pvWs) by[e.__pvWs] = e; return ids.map((id) => { const e = by[id]; return e && e.isConnected && e.parentElement ? [...e.parentElement.children].filter((x) => x !== e && x.tagName === e.tagName).map((x) => x.__pvWs || 0) : []; }); }, wall.map((x) => x[0])).catch(() => []);
    const got = wall.map(([, p], i) => { const k = kin[i] || []; return k.length >= 4 && k.filter((x) => tables[x]?.[p]).length > k.length / 2; });
    // Between two widths a photo that changed rows steps, it does not drift across the wall: a place that changes by
    // more than the window did (half as much again, and 10 px) is another row's.
    const steps = (T) => T.map((r, i) => { const q = T[i + 1]; if (!q || r[2]) return r; const x = wsNums(r[1]), y = wsNums(q[1]); return wsShape(r[1]) !== wsShape(q[1]) || x.some((v, k) => Math.abs(y[k] - v) > 1.5 * (q[0] / r[0] - 1) * Math.max(Math.abs(v), Math.abs(y[k])) + 10) ? [r[0], r[1], 1] : r; });
    wall.forEach(([id, p, T], i) => { if (!got[i]) return; (tables[id] ||= {})[p] = steps(T); n++; notBack--; for (const x of kin[i]) if (tables[x]?.[p]) tables[x][p] = steps(tables[x][p]); });
  }
  // A size the page wrote in per cent at only a width or two and in pixels at the rest, in no order, was left as
  // saved: a wall of pictures whose boxes follow the window kept some pictures at the 425 px they were given at the
  // capture width, in boxes 302 to 754 px wide (60-site test, Jeremy's review, 2026-12-27). The per cent form is
  // tried on the part as it stands: where the part keeps its size to within 2.5 px (the page's own two forms differ by
  // a pixel or two of rounding) and 2 per cent, the two forms say the same
  // thing, and the saved page gets the one that is right at any width. PRESERVE_OFF=wsFullMeasured
  if (tryFull.length && !ruleOff('wsFullMeasured')) {
    const same = await page.evaluate((L) => { const by = {}; for (const e of document.body.getElementsByTagName('*')) if (e.__pvWs) by[e.__pvWs] = e; return L.map(([id, p, v]) => { const e = by[id]; if (!e || !e.isConnected) return false; const was = e.style.getPropertyValue(p), pr = e.style.getPropertyPriority(p), a = e.getBoundingClientRect(); if (a.width < 2 || a.height < 2) return false; e.style.setProperty(p, v, pr); const b = e.getBoundingClientRect(); e.style.setProperty(p, was, pr); const near = (x, y) => Math.abs(x - y) <= 2.5 && Math.abs(x - y) <= Math.max(x, y) * 0.02; return near(a.width, b.width) && near(a.height, b.height); }); }, tryFull).catch(() => []);
    tryFull.forEach(([id, p, v], i) => { if (same[i]) { (fixed[id] ||= {})[p] = v; notBack--; } });
  }
  // The tour leaves no trace: a size that is not as it stood before it, and got no table, is put back (a slideshow
  // sizes its hidden slides only when it shows them, so they kept the last width's size: 565 px pictures saved for a
  // 513 px box). Sizes only: what a slideshow changes when it moves on by itself (which slide shows) is its own.
  const SIZE = /^(width|height|left|top|right|bottom|inset|min-|max-|margin|padding|font-size|line-height|flex-basis|gap$)/;
  let putBack = 0;
  for (const id in seen) for (const p of seen[id]) {
    if (!SIZE.test(p) || tables[id]?.[p] || (fixed[id] && p in fixed[id])) continue;
    const base = at0(s0, id, p), back = at0(s1, id, p);
    if (base == null || back == null || at0(s0b, id, p) !== base || wsSame(back, base)) continue;
    (fixed[id] ||= {})[p] = base; putBack++;
  }
  const parts = await page.evaluate(([T, F, W]) => { let k = 0; for (const e of [document.body, ...document.body.getElementsByTagName('*')]) { const id = e.__pvWs; if (!id) continue; if (T[id]) { e.setAttribute('data-pv-ws', JSON.stringify({ '~': W, ...T[id] })); k++; for (const q of ['font-size', 'line-height', 'letter-spacing']) if (T[id][q] && !e.style.getPropertyValue(q)) e.style.setProperty(q, getComputedStyle(e).getPropertyValue(q)); } for (const p in F[id] || {}) { const v = F[id][p]; if (p[0] === '@') { if (v === '') e.removeAttribute(p.slice(1)); else e.setAttribute(p.slice(1), v); } else if (v === '') e.style.removeProperty(p); else e.style.setProperty(p, v, e.style.getPropertyPriority(p)); } } return k; }, [tables, fixed, W]).catch(() => 0);
  // A row that grew on the way: a reel that keeps copies of its pictures to fill the window makes more of them in a
  // wide window and leaves them where it last put them when the window narrows again. One lay over the slide at the
  // left edge, so the copy showed the same picture twice at rest (Spartan Seal's reel, gap row 223). A part that
  // came into being during the tour, beside two or more of its kind that were there before it, was not on the page
  // as it stood: it is saved hidden.
  const born = await page.evaluate((ids) => { const was = new Set(ids); let k = 0;
    for (const e of document.body.getElementsByTagName('*')) { const id = e.__pvWs, p = e.parentElement; if (!id || was.has(id) || !p) continue;
      if ([...p.children].filter((c) => c !== e && c.tagName === e.tagName && c.__pvWs && was.has(c.__pvWs)).length < 2) continue;
      e.style.setProperty('display', 'none', 'important'); e.setAttribute('data-pv-ws-born', ''); k++;
      // Made as a copy of a part that was there, it carries that part's own marks (its number in a recorded gallery,
      // its name as a recorded press or hover): they are the original's alone, or the players take the hidden copy
      // for the part.
      for (const x of [e, ...e.querySelectorAll('[data-pv-gi],[data-pv-at]')]) { x.removeAttribute('data-pv-gi'); x.removeAttribute('data-pv-at'); } }
    return k; }, Object.keys(s0)).catch(() => 0);
  return parts || putBack || born ? { parts, values: n, ...(moving ? { moving } : {}), ...(notBack ? { notBack } : {}), ...(putBack ? { putBack } : {}), ...(born ? { born } : {}), ...(classes ? { classes } : {}) } : 0;
}

// The header's height for HEADER_PAD_SCRIPT, once it has settled: the page has just been scrolled back, and a header
// that shrinks as the page scrolls is still growing back for a moment. Ryan Matthew Cohn's was caught mid-way (77 of its
// 90 pixels), so the copy took the other 13 for padding of the section's own; when the header shrank on scroll the
// section kept them, and the page below moved up 7 pixels instead of the live 20 (Nov 29 showcase re-run, phone).
export const MARK_HEADER_H0 = async () => {
  const h = document.querySelector('header#header') || document.querySelector('header');
  if (!h) return;
  let last = -1, same = 0;
  for (let t = 0; t < 30 && same < 3; t++) {
    const v = Math.round(h.getBoundingClientRect().height * 100) / 100;
    same = v === last ? same + 1 : 0; last = v;
    await new Promise((r) => setTimeout(r, 100));
  }
  h.setAttribute('data-pv-h0', String(last));
  // The padding Squarespace gave the first section (and the menu panel) for that header height, read at the same moment:
  // the page is saved a little later, by when a header that shrinks as the page scrolls may have changed, and the pair
  // drifted apart. Elaine Tunnat's phone page was saved with the full header's padding (82) but measured with the shrunk
  // header (69), so the copy kept the full padding as the page scrolled while the live page drops to the shrunk one, and
  // the scroll check called the first section's change lost (Nov 29 showcase re-run).
  // The first section outside the header (Field Theory's mega-menu panels are page sections inside it).
  const first = [...document.querySelectorAll('section.page-section')].find((e) => !e.closest('header'));
  for (const e of [...document.querySelectorAll('.header-menu'), first]) {
    if (e && /padding-top:\s*[\d.]+px/.test(e.getAttribute('style') || '')) e.setAttribute('data-pv-p0h', String(parseFloat(e.style.paddingTop)));
  }
};

// A response's file as bytes. A file answered with no content type comes back from the browser read as words, not
// bytes: every byte past the first 128 turns into two or three (New York Cares' headline font, 2026-12-23: 41,984
// bytes saved as 66,095, the copy's font was broken and its headline fell back to the browser's own serif). Such a
// file, and one whose length is not what its server said with nothing compressed, is fetched again as bytes.
export async function asBytes(page, r, body) {
  const h = r.headers(), cl = +h['content-length'] || 0;
  // A file the page only asked for ahead of time (<link rel=prefetch>) reaches us with nothing in it, and the real
  // request for it later is not saved again: Almada's theme prefetches the stylesheet of its header menus and puts it in
  // the page when the pointer first gets there, so it was saved as 0 bytes and both menus opened as bare blue links
  // (Shopify working set, 2027-01-02). Other platforms. PRESERVE_OFF=prefetchedEmpty
  if (!body.length && r.status() === 200 && otherPlatform() && !ruleOff('prefetchedEmpty') && r.request().method() === 'GET' && r.request().resourceType() === 'other' && /css|script|font|image/.test(h['content-type'] || '')) {
    try { const a = await page.context().request.get(r.url(), { headers: { referer: page.url() }, timeout: 20000 }); if (a.ok()) return await a.body(); } catch {}
    return body;
  }
  if (r.status() >= 300 || !((!h['content-type'] && /^(font|image|media|other)$/.test(r.request().resourceType())) || (cl && !h['content-encoding'] && body.length !== cl))) return body;
  try { const a = await page.context().request.get(r.url(), { headers: { referer: page.url() }, timeout: 20000 }); if (a.ok()) { const b2 = await a.body(); if (!cl || b2.length === cl) return b2; } } catch {}
  return body;
}

export async function canvasStills(page, outDir, prof, info) {
  // The canvas's own pixels (not a screenshot of the spot, which would take in text laid over it).
  const shots = await page.evaluate(() => {
    const out = [];
    for (const c of document.querySelectorAll('canvas')) {
      // Squarespace hides a section's background drawing (its own display:none) while the section is off screen, and
      // the page sits wherever the header's look is saved, so a drawing above it was skipped and the copy showed a plain
      // band (The Garret Group's top section, 2026-11-28). Its last picture is still in it: show it for a moment to
      // measure it, then put it back (the export drops that display:none).
      const slept = c.style.display === 'none' && c.parentElement && c.parentElement.getClientRects().length > 0;
      if (slept) c.style.display = 'block';
      const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
      const back = () => { if (slept) c.style.display = 'none'; };
      if (r.width < 40 || r.height < 40 || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) { back(); continue; }
      if (c.closest('[data-preserve-still]')) { back(); continue; }
      let url = null; try { url = c.toDataURL('image/png'); } catch {}  // a canvas drawn from another site can't be read
      if (!url || url.length < 200) { back(); continue; }
      c.setAttribute('data-preserve-canvas', String(out.length));
      // What it showed just now, very small: canvasFilms looks longer at one that has changed since.
      try { const k = document.createElement('canvas'); k.width = k.height = 24; const x = k.getContext('2d'); x.drawImage(c, 0, 0, 24, 24); c.__pvSig = x.getImageData(0, 0, 24, 24).data.slice(); } catch {}
      // Where it sits in the box it's placed against, in percent, so the copy can keep that at any width (field theory's
      // film-grain picture stops above the strip at the foot of its section, 2026-11-13).
      const op = c.offsetParent;
      if (op && cs.position === 'absolute') {
        const q = op.getBoundingClientRect();
        if (q.width > 0 && q.height > 0) c.setAttribute('data-preserve-cbox', [r.left - q.left, r.top - q.top].map((v, i) => (100 * v / (i ? q.height : q.width)).toFixed(3)).concat([(100 * r.width / q.width).toFixed(3), (100 * r.height / q.height).toFixed(3)]).join(','));
      }
      back();
      out.push({ url, w: Math.round(r.width), h: Math.round(r.height) });
      const last = out[out.length - 1];
      // Squarespace's radial gradient background that follows the pointer: its settings, with colours resolved, so
      // our stand-in (build.mjs FOLLOW_SCRIPT) can move the glow the way the site does.
      try {
        const sec = c.closest('[data-current-styles]');
        const g = sec && JSON.parse(sec.getAttribute('data-current-styles')).generative;
        if (g && g.gradientType === 'radial' && g.radialGradientFollowCursor) {
          const col = (v) => {
            if (!v) return null;
            const a = v.sitePaletteColor ? v.sitePaletteColor.alpha : (v.alpha ?? 1);
            let hsl = null;
            if (v.sitePaletteColor) hsl = getComputedStyle(sec).getPropertyValue(`--${v.sitePaletteColor.id}-hsl`).trim();
            // A colour the owner picked by hand is written as a hex name on newer pages ("#030891"), as hue,
            // saturation and lightness on older ones. Read as the latter, a hex name gave no colour at all and both
            // ends of the glow came out as the section's text colour (gap rows 233, 235).
            else if (typeof v.customColor === 'string' && v.customColor.trim()) hsl = '';
            else if (v.customColor || v.hsl) { const h = v.customColor || v.hsl; hsl = `${h.hue},${h.saturation}%,${h.lightness}%`; }
            if (hsl == null || (hsl === '' && typeof v.customColor !== 'string')) return null;
            const t = document.createElement('i'); t.style.color = hsl === '' ? v.customColor.trim() : `hsla(${hsl},${a})`;
            if (!t.style.color) return null; document.body.appendChild(t);
            const rgb = getComputedStyle(t).color; t.remove(); return rgb;
          };
          const c0 = col(g.startColor), c1 = col(g.endColor);
          if (c0 && c1) c.setAttribute('data-preserve-follow', JSON.stringify({ c0, c1, r: g.radialGradientRadius ?? 30, x: g.radialGradientPositionX ?? 50, y: g.radialGradientPositionY ?? 50, s: g.radialGradientFollowSpeed ?? 100, inv: !!g.invertColors }));
        }
        // Squarespace's gradient background that slowly churns ("distortion": The Garret Group, 2026-11-28). The photo
        // of one moment stays, and our own liquid stand-in (build.mjs LIQUID_SCRIPT) keeps it churning from the
        // section's own distortion settings: how much, which way, how fast it drifts and changes shape.
        const num = (v) => (Number.isFinite(+v) ? +v : 0);
        if (g && g.type === 'gradient' && !(g.gradientType === 'radial' && g.radialGradientFollowCursor) && num(g.distortionIntensity) > 0 && (num(g.distortionSpeed) > 0 || num(g.distortionMorphSpeed) > 0)) {
          c.setAttribute('data-preserve-liquid', JSON.stringify({ i: num(g.distortionIntensity), s: num(g.distortionComplexity) / 2, r: num(g.distortionDirection), v: num(g.distortionSpeed), m: num(g.distortionMorphSpeed), sh: 0, sm: g.distortionSmoothness == null ? 100 : num(g.distortionSmoothness), sd: num(g.distortionSeed), fx: 0.5, fy: 0.5 }));
          last.liquid = true;
        }
      } catch {}
      // Squarespace's image effects (film grain, liquid, refracted...): the effect's name, for a stand-in where we have one.
      const fx = c.closest('[data-controller^="BackgroundImageFX"]');
      if (fx) c.setAttribute('data-preserve-fx', fx.getAttribute('data-controller').replace('BackgroundImageFX', '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase());
    }
    return out;
  });
  if (!shots.length) return;
  fs.mkdirSync(path.join(outDir, 'stills'), { recursive: true });
  info.canvasStills = info.canvasStills || {};
  for (let i = 0; i < shots.length; i++) {
    let buf = Buffer.from(shots[i].url.split(',')[1], 'base64');
    // A canvas that drew nothing (or one flat colour) is left as it is.
    let ok = false; try { const st = await sharp(buf).stats(); ok = st.channels.some((c) => c.max - c.min > 6); } catch {}
    // A churning gradient background can be caught at a moment when it is one flat colour (The Garret Group's top
    // section, 2026-11-28: the copy showed a plain grey band where the live page shows the gradient most of the time).
    // Our stand-in churns the photo it is given, so look again for a moment with the gradient in it, with the section
    // on screen (off screen the drawing stops on whatever it showed last), then put the page back where it was.
    const y0 = !ok && shots[i].liquid ? await page.evaluate((i) => { const y = scrollY; const c = document.querySelector(`[data-preserve-canvas="${i}"]`); (c && !c.getClientRects().length ? c.parentElement : c)?.scrollIntoView({ block: 'center' }); return y; }, i).catch(() => null) : null;
    for (let k = 0; !ok && k < 10 && shots[i].liquid; k++) {
      await sleep(400);
      const url = await page.evaluate((i) => { try { return document.querySelector(`[data-preserve-canvas="${i}"]`).toDataURL('image/png'); } catch { return null; } }, i).catch(() => null);
      if (!url) break;
      const b2 = Buffer.from(url.split(',')[1], 'base64');
      try { const st = await sharp(b2).stats(); if (st.channels.some((c) => c.max - c.min > 6)) { buf = b2; ok = true; } } catch {}
    }
    if (y0 != null) await page.evaluate((y) => scrollTo(0, y), y0).catch(() => {});
    const file = `${prof}-canvas-${i}.png`;
    if (ok) { fs.writeFileSync(path.join(outDir, 'stills', file), buf); info.canvasStills[file] = { w: shots[i].w, h: shots[i].h }; }
    await page.evaluate(([i, f]) => { const c = document.querySelector(`[data-preserve-canvas="${i}"]`); if (!c) return; if (f) c.setAttribute('data-preserve-canvas', f); else c.removeAttribute('data-preserve-canvas'); }, [i, ok ? file : null]);
  }
}

// From the page's start: when each element had elements put into it or taken out of it (window.__pvChurn, the last
// twelve times per parent). scenes() reads it for parents this happens to at a steady pace, the mark of a timer
// trading their content; a look of a few seconds at each screen is too short to see a swap every five seconds.
const CHURN_INIT = () => {
  try {
    const C = window.__pvChurn = new Map();
    const go = () => new MutationObserver((ms) => { const t = performance.now(); for (const m of ms) {
      let any = false; for (const n of m.addedNodes) if (n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK|IFRAME)$/.test(n.tagName)) { any = true; break; }
      if (!any) for (const n of m.removedNodes) if (n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK|IFRAME)$/.test(n.tagName)) { any = true; break; }
      if (!any) continue;
      let L = C.get(m.target); if (!L) { if (C.size > 3000) continue; L = []; C.set(m.target, L); }
      if (!L.length || t - L[L.length - 1] > 500) { L.push(t); if (L.length > 12) L.shift(); } } }).observe(document.documentElement, { subtree: true, childList: true });
    if (document.documentElement) go(); else document.addEventListener('readystatechange', go, { once: true });
  } catch {}
};
export { CHURN_INIT };

// Parts that trade their content on a timer (ramp.com's customer stories, 2026-12-13: every five seconds the site's
// code takes three tiles' pictures, logos and figures out of the page and puts the next three customers' in, fading
// them up; the code is dropped, so the copy showed whichever set was there, sometimes caught half way). Found by what
// the box does, whatever built it: scenes() hands over the boxes it saw adding and removing elements by themselves.
// Each is watched until a set of contents comes round again: every element put in or taken out is kept, with the
// written styles of the fade that brought it in. The sets then go in the page together, hidden, as recorded states
// of the kind a hover or a press opens (script#preserve-acts-data, interact.mjs), so every later step treats them as
// part of the page and our stylesheet writes each one's look; these are opened in turn by a timer (k:'t', g = the
// box, ms = how long each stays; build.mjs ACT_SCRIPT). The box is then replaced by a copy of itself, which the
// site's code no longer reaches: left in the page it would have swapped once more before the page was saved.
// Left as they are, and named in the report: a box with a film, a frame or a canvas in it, and one that does not
// swap twice while watched. One that changes pictures or texts in place is handed on to plays() (plays.mjs).
export async function swaps(page, { watchMs = 46000, maxBoxes = 2, budgetMs = 110000 } = {}) {
  const t00 = Date.now(), out = { boxes: 0, kept: 0, sets: [], left: [] };
  out.boxes = await page.evaluate(() => { const L = [...document.querySelectorAll('[data-preserve-swapbox]')]; L.forEach((e, i) => e.setAttribute('data-preserve-swapbox', String(i))); return L.length; }).catch(() => 0);
  if (!out.boxes) return out;
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  await page.mouse.move(2, 300).catch(() => {});
  for (let i = 0; i < out.boxes && out.kept < maxBoxes; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    const sel = `[data-preserve-swapbox="${i}"]`;
    const start = await page.evaluate((sel) => {
      const g = document.querySelector(sel); if (!g) return null;
      const r = g.getBoundingClientRect(), at = { y: Math.round(r.top + scrollY), h: Math.round(r.height) };
      if (g.querySelector('canvas,video,iframe')) return { ...at, why: 'holds a film, a frame or a drawing' };
      scrollTo(0, Math.max(0, r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2)));
      const W = window.__pvSw = { t0: performance.now(), g, nodes: [], by: new Map(), sw: [], st: new Map(), inPlace: 0 };
      const el = (n) => n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(n.tagName);
      W.sig = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300) + '|' + [...(n.matches('img,source') ? [n] : []), ...n.querySelectorAll('img,source')].map((x) => x.getAttribute('src') || x.getAttribute('srcset') || '').join(',');
      // Inside something already kept whole (an element put in or taken out during the watch)?
      W.inside = (p) => { for (let a = p; a; a = a.parentElement) if (W.by.has(a)) return true; return false; };
      const mark = (t) => { const l = W.sw[W.sw.length - 1]; if (l === undefined || t - l > 700) W.sw.push(t); };
      W.mo = new MutationObserver((ms) => { const t = performance.now() - W.t0; for (const m of ms) {
        if (m.type === 'childList') {
          if (W.inside(m.target)) continue;
          let any = false;
          for (const n of m.removedNodes) { if (!el(n)) { if (n.nodeType === 3 && n.textContent.trim()) W.inPlace++; continue; } let o = W.by.get(n); if (!o) { o = { n, parent: m.target, next: m.nextSibling, tIn: -1 }; W.by.set(n, o); W.nodes.push(o); } o.tOut = t; o.sig = W.sig(n); any = true; }
          for (const n of m.addedNodes) { if (!el(n)) { if (n.nodeType === 3 && n.textContent.trim()) W.inPlace++; continue; } const o = W.by.get(n); if (o) { delete o.tOut; continue; } const q = { n, parent: m.target, next: m.nextSibling, tIn: t }; W.by.set(n, q); W.nodes.push(q); any = true; }
          if (any) mark(t);
        } else if (m.type === 'characterData') { if (!W.inside(m.target.parentElement)) W.inPlace++; }
        else if (m.attributeName === 'style') { const e = m.target; let L = W.st.get(e); if (!L) { L = [[-1, m.oldValue || '']]; W.st.set(e, L); } const v = e.getAttribute('style') || ''; if (L[L.length - 1][1] !== v) L.push([t, v]); }
        else if (!W.inside(m.target) && m.target.getAttribute(m.attributeName) !== m.oldValue) W.inPlace++;
      } });
      W.mo.observe(g, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'src', 'srcset'] });
      // The sets so far: set k is what stood between swap k-1 and swap k. Has the set showing now been seen before?
      W.alive = (k) => { const a = k ? W.sw[k - 1] : -1e9, b = k < W.sw.length ? W.sw[k] : 1e12; return W.nodes.filter((o) => (k ? o.tIn >= 0 && o.tIn <= a + 700 || o.tIn < a : o.tIn < 0) && (o.tOut === undefined || o.tOut >= b)); };
      W.cycle = () => { const now = performance.now() - W.t0, n = W.sw.length; if (!n || now - W.sw[n - 1] < 1200) return null;
        const sigs = []; for (let k = 0; k <= n; k++) sigs.push(W.alive(k).map((o) => (o.tOut === undefined ? W.sig(o.n) : o.sig)).join('§'));
        if (!sigs[n]) return null;
        for (let j = 0; j < n; j++) if (sigs[j] === sigs[n]) return { j, k: n };
        return null; };
      W.iv = setInterval(() => { if (!W.found) W.found = W.cycle(); }, 150);
      return at;
    }, sel).catch(() => null);
    if (!start) continue;
    if (start.why) { out.left.push(start); continue; }
    let cyc = null; const w0 = Date.now();
    while (Date.now() - w0 < watchMs) {
      await sleep(1500);
      const st = await page.evaluate(() => { const W = window.__pvSw; return { c: W.found || null, n: W.sw.length, inPlace: W.inPlace }; }).catch(() => null);
      if (!st) break;
      if (st.c) { cyc = st.c; break; }
      // Texts or pictures changed where they stand: not a swap of sets (plays() looks at it next), no need to watch on.
      if (st.inPlace > 2) break;
      if (!st.n && Date.now() - w0 > 16000) break;
    }
    const res = await page.evaluate(([sel, cyc]) => {
      const W = window.__pvSw, g = W.g; W.mo.disconnect(); clearInterval(W.iv);
      const n = W.sw.length, why = (w) => ({ why: w, swaps: n, inPlace: W.inPlace });
      if (W.inPlace > 2) { g.setAttribute('data-preserve-playbox', ''); return why('changes pictures or texts in place'); }
      if (n < 2) return why(n ? 'swapped once only' : 'did not swap');
      // No set came round while we watched: the whole sets seen are played round as they are.
      const looped = !!cyc; if (!cyc) cyc = { j: 1, k: n };
      if (cyc.k - cyc.j < 2) return why('one set only');
      const start = (s) => (s ? W.sw[s - 1] : -1e9), dw = []; for (let s = Math.max(1, cyc.j); s < cyc.k; s++) dw.push(W.sw[s] - W.sw[s - 1]);
      const mid = [...dw].sort((a, b) => a - b)[dw.length >> 1], dwell = (s) => (s ? W.sw[s] - W.sw[s - 1] : mid);
      const sets = []; for (let s = cyc.j; s < cyc.k; s++) sets.push({ s, nodes: W.alive(s) });
      if (sets.some((x) => !x.nodes.length)) return why('a set with nothing in it');
      const all = [...new Set(sets.flatMap((x) => x.nodes))];
      if (all.length > 150) return why('too many parts');
      const probe = document.createElement('i');
      const decl = (txt) => { probe.style.cssText = txt || ''; const o = {}; for (const k of probe.style) o[k] = probe.style.getPropertyValue(k); return o; };
      const at = (L, t) => { let v = L[0][1]; for (const x of L) { if (x[0] <= t) v = x[1]; else break; } return v; };
      // The box as the site's code last left it, so that it can be put back so once our copy of it is made: a
      // framework that keeps its own record of what it put in the box (React) breaks when it next changes the box and
      // finds it changed under it, and then draws the whole page again from nothing, taking every mark the capture had
      // put on it so far (Harvey's logo wall, 2026-12-22: all 22 scroll entrances lost). Taken out of the page whole,
      // as the site's code left it, the box can go on being worked by that code unseen.
      const was = new Map(), attrs = new Map();
      for (const e of [g, ...g.querySelectorAll('*')]) { was.set(e, [...e.childNodes]); attrs.set(e, ['style', 'data-pv-at', 'data-pv-hide'].map((a) => [a, e.getAttribute(a)])); }
      // Each kept element back in the page where it was, with the written styles it had while its set stood.
      const first = new Map(); for (const x of sets) for (const o of x.nodes) if (!first.has(o)) first.set(o, x.s);
      for (const o of all) {
        if (!o.n.isConnected) { if (!o.parent.isConnected) return why('a part’s place is gone'); o.parent.insertBefore(o.n, o.next && o.next.parentNode === o.parent ? o.next : null); }
        const s = first.get(o), q = start(s) + Math.max(dwell(s) * 0.7, dwell(s) - 400);
        for (const [e, L] of W.st) if (o.n === e || o.n.contains(e)) { const v = at(L, s ? q : -1); if (v) e.setAttribute('style', v); else e.removeAttribute('style'); }
      }
      // What the site's code put in after the last set kept (the first set again, in new elements) is not ours.
      for (const o of W.nodes) if (!all.includes(o) && o.n.isConnected && g.contains(o.n)) o.n.remove();
      let N = 0; for (const e of document.querySelectorAll('[data-pv-at]')) { const v = +e.getAttribute('data-pv-at'); if (v >= N) N = v + 1; }
      if (window.__pvActs && window.__pvActs.n > N) N = window.__pvActs.n;
      const id = (e) => { if (!e.hasAttribute('data-pv-at')) e.setAttribute('data-pv-at', String(N++)); return e.getAttribute('data-pv-at'); };
      const box = id(g), acts = [];
      for (const x of sets) {
        const ch = {}, a = start(x.s), end = a + Math.min(1800, dwell(x.s) - 300);
        // The fade that brings the set in: written styles from the swap until they rest, on what came in with it
        // and on what stays in the box throughout.
        if (x.s) { let k = 0; for (const [e, L] of W.st) {
          if (k >= 40) break;
          const own = x.nodes.find((o) => o.n === e || o.n.contains(e)); if (own ? first.get(own) !== x.s && own.tIn < a : W.inside(e)) continue;
          const F = L.filter(([t]) => t >= a && t <= end); if (F.length < 4) continue;
          const fr = F.map(([t, v]) => [Math.round(t - a), decl(v)]), last = fr[fr.length - 1][1];
          const names = [...new Set(fr.flatMap((f) => Object.keys(f[1])))].filter((p) => !/^(transition|animation|will-change|pointer-events|display|visibility|z-index)/.test(p) && fr.some((f) => (f[1][p] || '') !== (last[p] || '')) && !fr.some((f) => /url\(/.test(f[1][p] || ''))).slice(0, 12);
          if (!names.length) continue;
          let f = fr.map(([t, d]) => [t, names.map((p) => (d[p] || '').replace(/-?\d+\.\d{3,}/g, (m) => String(+(+m).toFixed(2))))]);
          if (f.length > 24) f = Array.from({ length: 24 }, (_, q) => f[Math.round(q * (f.length - 1) / 23)]);
          const d = f[f.length - 1][0]; if (d < 80) continue;
          ch[id(e)] = { m: [null, { d, k: names, f }] }; k++; } }
        acts.push({ k: 't', g: box, ms: Math.round(dwell(x.s)), t: [], ch, add: x.nodes.map((o) => id(o.n)), u: {} });
      }
      for (const o of all) { const e = o.n; e.setAttribute('data-pv-hide', e.style.getPropertyValue('display') + (e.style.getPropertyPriority('display') ? '!' : '')); e.style.setProperty('display', 'none', 'important'); }
      if (window.__pvActs) window.__pvActs.n = N;
      // The box as it now stands takes the box's place; the site's code goes on working the one taken out.
      g.removeAttribute('data-preserve-swapbox'); const c = g.cloneNode(true);
      for (const [e, kids] of was) if (kids.length !== e.childNodes.length || kids.some((k, j) => k !== e.childNodes[j])) e.replaceChildren(...kids);
      for (const [e, L] of attrs) for (const [a, v] of L) { if (v === null) e.removeAttribute(a); else if (e.getAttribute(a) !== v) e.setAttribute(a, v); }
      g.replaceWith(c);
      let el = document.getElementById('preserve-acts-data');
      if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-acts-data'; document.body.appendChild(el); }
      let D = []; try { D = JSON.parse(el.textContent || '[]'); } catch {}
      el.textContent = JSON.stringify(D.concat(acts));
      return { sets: acts.length, looped, ms: acts.map((x) => x.ms), parts: all.length, moves: acts.map((x) => Object.keys(x.ch).length) };
    }, [sel, cyc]).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (res && res.sets) { out.kept++; out.sets.push({ y: start.y, h: start.h, ...res }); } else if (res) out.left.push({ y: start.y, h: start.h, ...res });
  }
  await page.evaluate((y) => { document.querySelectorAll('[data-preserve-swapbox]').forEach((e) => e.removeAttribute('data-preserve-swapbox')); delete window.__pvSw; scrollTo(0, y); }, y0).catch(() => {});
  await sleep(300);
  return out;
}

// A canvas that keeps drawing by itself (ramp.com's product walk-through, 2026-12-13: a Lottie animation painted on a
// canvas; the copy showed one frozen frame of it) is kept as a short silent film of its own pixels, played round where
// the picture of it would stand. Found by what the canvas does, whatever draws it: its pixels keep changing with nothing
// touching the page. It is watched until what it shows comes round again (the film is then one period, so the loop has
// no seam), or failing that for the 15 s every looping film is cut to. A see-through drawing is filmed on the plain
// colour behind it; over a picture or a gradient it keeps its still. Drawings that have a stand-in of their own
// (Squarespace's glow that follows the pointer, its churning gradient, its picture effects) are left to those.
// The film is made in the page (MediaRecorder, WebM) and, where ffmpeg is at hand, also saved as H.264 for Safari.
export async function canvasFilms(page, outDir, prof, info, { maxFilms = 3, maxSeconds = 15, budgetMs = 200000, stepMs = 60000 } = {}) {
  const t00 = Date.now(), out = { seen: 0, kept: 0, films: [], left: [] };
  // Filming picture by picture (below) needs ffmpeg to put the pictures together; without it the film is made as before.
  const canStep = await ffmpeg(['-version'], true).then(() => true, () => false);
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  out.seen = await page.evaluate(() => { let k = 0; for (const c of document.querySelectorAll('canvas[data-preserve-canvas]')) {
    if (c.hasAttribute('data-preserve-follow') || c.hasAttribute('data-preserve-liquid') || c.hasAttribute('data-preserve-fx') || c.hasAttribute('data-pv-pointer')) continue;
    if (!/\.png$/.test(c.getAttribute('data-preserve-canvas') || '')) continue;
    c.setAttribute('data-preserve-cf', String(k++)); } return k; }).catch(() => 0);
  for (let i = 0; i < out.seen && i < 8 && out.kept < maxFilms; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    const res = await page.evaluate(async ([i, maxS, canStep, stepMs, clipOn]) => {
      const mark = document.querySelector(`[data-preserve-cf="${i}"]`); if (!mark) return null;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // A drawing some sites keep as a still while it is off screen and swap for a live one when it comes into view:
      // Squarespace's moving section backgrounds stand as a plain canvas holding the last picture, and in view that
      // one is hidden and a new canvas beside it draws the motion. The photograph was taken of the still one, off
      // screen; brought into view here it was hidden (read as too small) or had not been swapped yet (read as not
      // moving), so the copy's background stood still (a template's footer of drifting cubes, spot check 4, 2026-12-19).
      // The live one beside it is what gets filmed; the film stands where the photograph does.
      (mark.getClientRects().length ? mark : mark.parentElement || mark).scrollIntoView({ block: 'center' }); await wait(900);
      const big = (k) => { const r = k.getBoundingClientRect(); return r.width >= 80 && r.height >= 60 && k.width > 0 && k.height > 0; };
      const beside = () => [...(mark.parentElement ? mark.parentElement.children : [])].find((k) => k !== mark && k.tagName === 'CANVAS' && !k.hasAttribute('data-preserve-canvas') && big(k)) || null;
      let c = mark;
      if (!big(mark)) { for (let t = 0; t < 8 && !beside(); t++) await wait(250); c = beside() || mark; }
      const r0 = c.getBoundingClientRect(); if (r0.width < 80 || r0.height < 60 || !c.width || !c.height) return { why: 'small', box: [Math.round(r0.width), Math.round(r0.height), c.width, c.height], shown: getComputedStyle(c).display + '/' + (c.closest('[style*="display: none"], [hidden]') ? 'inside hidden' : 'open') };
      const N = 24, k = document.createElement('canvas'); k.width = N; k.height = N; const x = k.getContext('2d', { willReadFrequently: true });
      const sig = () => { try { x.clearRect(0, 0, N, N); x.drawImage(c, 0, 0, N, N); return x.getImageData(0, 0, N, N).data.slice(); } catch { return null; } };
      const diff = (a, b) => { let d = 0; for (let j = 0; j < a.length; j++) d += Math.abs(a[j] - b[j]); return d / a.length; };
      let p = sig(); if (!p) return { why: 'cannot be read' };
      // Does it move by itself? A look every 100 ms for three seconds; for eight where it no longer shows what its
      // photograph did (a drawing that rests between moves: ramp.com's walk-through holds each page for seconds).
      // A drawing that drifts slowly changes too little from one look to the next to count, so it also counts when
      // it has moved well away from its first look and stayed away (the same footer of cubes: a third of a shade
      // between looks, seven shades over four seconds).
      let S, moved, drifted;
      for (let pass = 0; pass < 2; pass++) {
        S = [[performance.now(), p]]; moved = 0; const look = c.__pvSig && diff(p, c.__pvSig) > 0.25 ? 8000 : 3000;
        while (performance.now() - S[0][0] < look && moved < 3) { await wait(100); const s = sig(); if (diff(s, p) > 0.25) moved++; p = s; S.push([performance.now(), s]); }
        drifted = S.filter((q) => diff(q[1], S[0][1]) > 1.5).length;
        if (moved >= 3 || drifted >= 5) break;
        // Still, and by now swapped for a live one beside it? Look at that one instead, once.
        const live = c === mark ? beside() : null; if (!live) break;
        c = live; p = sig(); if (!p) return { why: 'cannot be read' };
      }
      if (moved < 3 && drifted < 5) return { why: 'still', moved, looks: S.length, drift: +diff(p, S[0][1]).toFixed(2) };
      // When does it come round? The shortest time after which every moment looks like the one that far before.
      const at = (t) => { let lo = 0, hi = S.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m][0] < t) lo = m + 1; else hi = m; } return lo > 0 && t - S[lo - 1][0] < S[lo][0] - t ? S[lo - 1][1] : S[lo][1]; };
      const period = () => {
        const a = S[0][0], b = S[S.length - 1][0], span = b - a;
        // Judged by its worst moments (the 90th percentile), so that a drawing which rests most of the time is not
        // taken to repeat at every short step.
        const p90 = (D) => { if (!D.length) return 1e9; D.sort((u, v) => u - v); return D[Math.min(D.length - 1, Math.floor(D.length * 0.9))]; };
        const score = (L) => { const D = []; for (let t = a; t + L <= b; t += 150) D.push(diff(at(t), at(t + L))); return p90(D); };
        const base = score(700);
        let best = null;
        for (let L = 1000; L <= Math.min(maxS * 1000, (span - 400) / 2); L += 100) { const sc = score(L); if (sc < Math.max(0.5, base * 0.3) && (!best || sc < best[1] * 0.8)) { if (!best) best = [L, sc]; else if (L - best[0] < 400) best = [L, sc]; } if (best && L - best[0] > 600) break; }
        if (!best) return 0;
        let T = best[0], sc = best[1]; for (let L = T - 90; L <= T + 90; L += 10) { const q = score(L); if (q < sc) { sc = q; T = L; } }
        return T;
      };
      let T = 0;
      while (performance.now() - S[0][0] < maxS * 2000 + 1500) { await wait(50); S.push([performance.now(), sig()]); if (S.length % 30 === 0 && (T = period())) break; }
      const looped = !!T; if (!T) T = maxS * 1000;
      // See-through? Then it is filmed on the plain colour behind it, when there is one.
      let bg = null;
      if (S[S.length - 1][1].some((v, j) => j % 4 === 3 && v < 250)) {
        // The colours behind it, nearest first, down to the first solid one (the page itself is white), laid over
        // one another. (Each is read by painting it: a colour may be written in any notation, oklch() on ramp.com.)
        const tints = []; let solid = [255, 255, 255];
        for (let e = c.parentElement; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return { why: 'see-through over a picture' };
          x.clearRect(0, 0, 1, 1); x.fillStyle = '#000'; x.fillStyle = cs.backgroundColor; x.fillRect(0, 0, 1, 1); const q = x.getImageData(0, 0, 1, 1).data;
          if (q[3] >= 252) { solid = [q[0], q[1], q[2]]; break; } if (q[3] > 3) tints.push([q[0], q[1], q[2], q[3] / 255]); }
        for (const t of tints.reverse()) solid = solid.map((v, j) => Math.round(t[j] * t[3] + v * (1 - t[3])));
        bg = `rgb(${solid.join(', ')})`;
      }
      const sc = Math.min(1, 1280 / Math.max(c.width, c.height)), W = Math.max(2, Math.round(c.width * sc / 2) * 2), H = Math.max(2, Math.round(c.height * sc / 2) * 2);
      const K = document.createElement('canvas'); K.width = W; K.height = H; const kx = K.getContext('2d');
      // A see-through drawing is filmed on a colour, so its film is solid where the drawing was clear, and what the
      // page shows through those clear parts is hidden in the copy: a row of pictures drawn over their own captions,
      // arrows and progress line, all gone under the film (Brandworks' hero, Webflow working set, 2026-12-23). The
      // edges where nothing was drawn in any picture of the film are noted, and the copy trims the film to the rest
      // (export-static.mjs, clip-path). One cell of room is left, and a thin edge is not worth a trim.
      // PRESERVE_OFF=filmClip
      const CN = 64, ck = document.createElement('canvas'); ck.width = CN; ck.height = CN; const cx = ck.getContext('2d', { willReadFrequently: true }), cov = new Uint8Array(CN * CN);
      const seenAt = () => { if (!bg || !clipOn) return; try { cx.clearRect(0, 0, CN, CN); cx.drawImage(c, 0, 0, CN, CN); const d = cx.getImageData(0, 0, CN, CN).data; for (let j = 0; j < CN * CN; j++) if (d[j * 4 + 3] > cov[j]) cov[j] = d[j * 4 + 3]; } catch {} };
      const clipOf = () => { if (!bg || !clipOn) return null; const row = (y) => { for (let q = 0; q < CN; q++) if (cov[y * CN + q] > 12) return true; return false; }, col = (q) => { for (let y = 0; y < CN; y++) if (cov[y * CN + q] > 12) return true; return false; };
        let t = 0, b = 0, l = 0, r = 0; while (t < CN && !row(t)) t++; if (t === CN) return null; while (!row(CN - 1 - b)) b++; while (!col(l)) l++; while (!col(CN - 1 - r)) r++;
        const out = [t, r, b, l].map((n) => { const f = Math.max(0, n - 1) / CN; return f >= 0.05 ? Math.round(f * 1000) / 10 : 0; }); return out.some(Boolean) ? out : null; };
      const once = () => { try { if (bg) { kx.fillStyle = bg; kx.fillRect(0, 0, W, H); } else kx.clearRect(0, 0, W, H); kx.drawImage(c, 0, 0, W, H); seenAt(); } catch {} };
      // Filmed picture by picture where the drawing lets us: a film made as time passes holds only the pictures the
      // machine managed to draw, and a machine with no graphics card draws a heavy one about ten times a second, so
      // the film showed each picture three times over and the copy's background moved in jerks where live is smooth
      // (a template's swirling hero background, spot check 4, 2026-12-19). Here the page's clock is ours for the length
      // of the film: its frame callbacks are held and called one thirtieth of a second apart by the clock we hand
      // them, however long each drawing takes, and each picture drawn is kept. A drawing that does not go by frame
      // callbacks (the first twelve steps leave it mostly unchanged) is filmed as time passes, as before. Afterwards
      // the page's clock carries on from where ours stopped, never backwards.
      if (canStep) {
        const P = performance, oRAF = window.requestAnimationFrame, oCAF = window.cancelAnimationFrame, oNow = P.now, OD = Date, oDate = OD.now, hadNow = Object.prototype.hasOwnProperty.call(P, 'now');
        const real = () => oNow.call(P), tick = () => new Promise((r) => setTimeout(r, 0));
        const q = new Map(); let id = 1e9, vt = real(); const t0 = vt, d0 = oDate.call(OD), dt = 1000 / 30, N = Math.max(1, Math.round(T / dt));
        window.requestAnimationFrame = (cb) => { q.set(++id, cb); return id; };
        window.cancelAnimationFrame = (h) => { if (!q.delete(h)) oCAF.call(window, h); };
        // Each reading of our clock moves it on by a hair, so code that waits by reading the clock over and over still gets
        // there (it would wait for ever on a clock that stands still between steps).
        let off = null; const ours = () => (off === null ? Math.round(d0 + (vt += 0.002) - t0) : Math.round(oDate.call(OD) + off));
        // "new Date()" tells our time too (a drawing may read the time that way), for as long as our clock is ahead.
        class PvDate extends OD { constructor(...a) { if (a.length) super(...a); else super(ours()); } static now() { return ours(); } }
        P.now = () => (vt += 0.002); window.Date = PvDate;
        // Callbacks already asked for by the real clock come in first and ask again through ours.
        await new Promise((r) => oRAF.call(window, () => oRAF.call(window, r)));
        const frames = [], r0 = real(); let prev = null, changed = 0, ok = true;
        for (let k = 0; k < N; k++) {
          vt = Math.max(vt, t0 + (k + 1) * dt); const cbs = [...q.values()]; q.clear(); for (const cb of cbs) { try { cb(vt); } catch {} }
          if (k < 12) { const g = sig(); if (prev && g && g.some((v, j) => v !== prev[j])) changed++; prev = g; if (k === 11 && changed < 8) { ok = false; break; } }
          once(); frames.push(K.toDataURL('image/jpeg', 0.92));
          if (k % 4 === 3) await tick();
          if (real() - r0 > stepMs) break;
        }
        off = vt - real();
        if (off > 0) { P.now = () => oNow.call(P) + off; window.requestAnimationFrame = (cb) => oRAF.call(window, (t) => cb(t + off)); }
        else { if (hadNow) P.now = oNow; else delete P.now; window.Date = OD; window.requestAnimationFrame = oRAF; }
        window.cancelAnimationFrame = oCAF;
        for (const cb of q.values()) window.requestAnimationFrame(cb);
        if (ok && frames.length >= 30) { window.__pvFilmFrames = frames; return { T: Math.round(frames.length * dt), looped: looped && frames.length === N, w: W, h: H, bg, clip: clipOf(), stepped: frames.length }; }
      }
      let on = true; const paint = () => { if (!on) return; once(); requestAnimationFrame(paint); }; paint();
      let url = null;
      try {
        const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
        const mr = new MediaRecorder(K.captureStream(30), { mimeType: type, videoBitsPerSecond: Math.round(Math.max(1e6, 8e6 * (W * H) / (1280 * 720))) }), ch = [];
        mr.ondataavailable = (e) => { if (e.data && e.data.size) ch.push(e.data); };
        const done = new Promise((r) => { mr.onstop = r; }); mr.start(); await wait(T); mr.stop(); await done; on = false;
        const blob = new Blob(ch, { type: 'video/webm' });
        url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(blob); });
      } catch (e) { on = false; return { why: 'cannot be filmed: ' + String(e.message).slice(0, 80) }; }
      if (!url || url.length < 2000) return { why: 'nothing filmed' };
      return { T: Math.round(T), looped, w: W, h: H, bg, clip: clipOf(), url };
    }, [i, maxSeconds, canStep, stepMs, !ruleOff('filmClip')]).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (!res) continue;
    if (!res.url && !res.stepped) { out.left.push(res); continue; }
    const still = await page.evaluate((i) => document.querySelector(`[data-preserve-cf="${i}"]`)?.getAttribute('data-preserve-canvas'), i).catch(() => null);
    if (!still) continue;
    const file = still.replace(/\.png$/, '.webm'), full = path.join(outDir, 'stills', file);
    if (res.stepped) {
      // The pictures come over a few at a time and are put together at thirty a second.
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvfilm-')); let n = 0, made = false;
      try {
        for (let a = 0; a < res.stepped; a += 30) { const part = await page.evaluate(([a, b]) => (window.__pvFilmFrames || []).slice(a, b), [a, a + 30]); for (const u of part) fs.writeFileSync(path.join(dir, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')); }
        if (n === res.stepped) {
          const src = ['-framerate', '30', '-i', path.join(dir, 'f%05d.jpg'), '-an'], even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
          await ffmpeg([...src, '-vf', even, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'medium', '-movflags', '+faststart', full.replace(/\.webm$/, '.mp4')]);
          // Thirty different pictures a second cost more to keep than ten shown three times each: a detailed drawing came
          // out at twelve megabytes. The WebM is held to about the size of the H.264 beside it.
          const cap = String(Math.round(Math.max(6e5, 3.5e6 * (res.w * res.h) / (1280 * 720))));
          await ffmpeg([...src, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', cap, '-crf', '36', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', full]);
          made = true;
        }
      } catch {}
      await page.evaluate(() => { delete window.__pvFilmFrames; }).catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
      if (!made) { for (const f of [full, full.replace(/\.webm$/, '.mp4')]) fs.rmSync(f, { force: true }); out.left.push({ why: 'pictures could not be put together' }); continue; }
      await page.evaluate(([i, f, clip]) => { const e = document.querySelector(`[data-preserve-cf="${i}"]`); if (!e) return; e.setAttribute('data-preserve-film', f); if (clip) e.setAttribute('data-preserve-film-clip', clip.join(' ')); }, [i, file, res.clip || null]).catch(() => {});
      out.kept++; out.films.push({ T: res.T, looped: res.looped, w: res.w, h: res.h, bytes: fs.statSync(full).size, mp4: true, stepped: res.stepped, ...(res.bg ? { on: res.bg } : {}), ...(res.clip ? { clip: res.clip } : {}) });
      continue;
    }
    fs.writeFileSync(full, Buffer.from(res.url.split(',')[1], 'base64'));
    // A tidy pair of files where ffmpeg is at hand (the runner has it): H.264 for Safari, and the WebM made anew so
    // that it knows its own length and loops cleanly. Without it the film from the page is used as it is.
    let both = false;
    try {
      const mp4 = full.replace(/\.webm$/, '.mp4'), tmp = full.replace(/\.webm$/, '.tmp.webm'), even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
      await ffmpeg(['-i', full, '-an', '-vf', 'fps=30,' + even, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'medium', '-movflags', '+faststart', mp4]);
      await ffmpeg(['-i', full, '-an', '-vf', 'fps=30', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', tmp]);
      fs.renameSync(tmp, full); both = true;
    } catch { for (const f of [full.replace(/\.webm$/, '.mp4'), full.replace(/\.webm$/, '.tmp.webm')]) if (!both) fs.rmSync(f, { force: true }); }
    await page.evaluate(([i, f, clip]) => { const e = document.querySelector(`[data-preserve-cf="${i}"]`); if (!e) return; e.setAttribute('data-preserve-film', f); if (clip) e.setAttribute('data-preserve-film-clip', clip.join(' ')); }, [i, file, res.clip || null]).catch(() => {});
    out.kept++; out.films.push({ T: res.T, looped: res.looped, w: res.w, h: res.h, bytes: fs.statSync(full).size, mp4: both, ...(res.bg ? { on: res.bg } : {}), ...(res.clip ? { clip: res.clip } : {}) });
  }
  await page.evaluate((y) => { document.querySelectorAll('[data-preserve-cf]').forEach((e) => e.removeAttribute('data-preserve-cf')); scrollTo(0, y); }, y0).catch(() => {});
  if (out.seen) await sleep(300);
  return out;
}
// A film that plays as the visitor scrolls: a drawing (canvas) pinned to the window inside a tall part of the page,
// showing another picture of a film for every place along that part (ScrollyVideo and its like: a film's pictures
// drawn by scroll progress). It stands still while the page does, so canvasFilms leaves it as a still, and the copy
// showed that one picture all the way down: mobilitylab.ch's map hero, its last hold besides an entrance (Webflow
// held-back set, 2026-12-26). Here the page is taken through the tall part in even steps, the drawing photographed
// at each once it has settled, and the pictures put together as a short film, one picture a step; the copy shows the
// picture for the place the page is scrolled to (build.mjs SFILM_SCRIPT, data-pv-sfilm on the film, data-pv-sfilm-a
// on the tall part). Other platforms until a Squarespace check. PRESERVE_OFF=scrollFilms
export async function scrollFilms(page, outDir, prof, { maxFilms = 2, steps = 61, budgetMs = 150000 } = {}) {
  const t00 = Date.now(), out = { seen: 0, kept: 0, films: [], left: [] };
  if (!(await ffmpeg(['-version'], true).then(() => true, () => false))) return { ...out, left: [{ why: 'no ffmpeg' }] };
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  out.seen = await page.evaluate(() => { let k = 0; for (const c of document.querySelectorAll('canvas[data-preserve-canvas]')) {
    if (c.hasAttribute('data-preserve-film') || c.hasAttribute('data-preserve-follow') || c.hasAttribute('data-preserve-liquid') || c.hasAttribute('data-preserve-fx') || c.hasAttribute('data-pv-pointer')) continue;
    if (!/\.png$/.test(c.getAttribute('data-preserve-canvas') || '')) continue;
    c.setAttribute('data-preserve-sf', String(k++)); } return k; }).catch(() => 0);
  for (let i = 0; i < out.seen && i < 6 && out.kept < maxFilms; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    const res = await page.evaluate(async ([i, steps]) => {
      const c = document.querySelector(`[data-preserve-sf="${i}"]`); if (!c || !c.width || !c.height) return null;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), vh = innerHeight;
      // The tall part it is pinned inside: the nearest one at least a window and a half tall, with something pinned
      // (sticky or fixed) between it and the drawing, or the drawing itself pinned.
      let A = null, pinned = false;
      for (let e = c; e && e !== document.body; e = e.parentElement) {
        if (/^(sticky|fixed)$/.test(getComputedStyle(e).position)) pinned = true;
        const par = e.parentElement; if (par && par !== document.body && par !== document.documentElement && pinned && par.offsetHeight >= vh * 1.5) { A = par; break; }
      }
      if (!A) return { why: 'not pinned inside a tall part' };
      const top = A.getBoundingClientRect().top + scrollY, span = A.offsetHeight - vh; if (!(span > vh / 2)) return { why: 'short' };
      const N = 24, k = document.createElement('canvas'); k.width = N; k.height = N; const x = k.getContext('2d', { willReadFrequently: true });
      const look = () => new Promise((r) => requestAnimationFrame(() => { try { x.clearRect(0, 0, N, N); x.drawImage(c, 0, 0, N, N); r(x.getImageData(0, 0, N, N).data); } catch { r(null); } }));
      const far = (a, b) => { if (!a || !b) return 1; let n = 0; for (let j = 0; j < a.length; j += 4) if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 36) n++; return n / (N * N); };
      // Settled: three looks 90 ms apart that are alike (a player eases towards the place it was sent).
      const settle = async (cap) => { let a = await look(), same = 0; for (let t = 0; t < cap && same < 2; t += 90) { await wait(90); const b = await look(); same = far(a, b) < 0.004 ? same + 1 : 0; a = b; } return a; };
      const go = async (p, cap = 1500) => { scrollTo(0, Math.round(top + p * span)); await wait(60); return settle(cap); };
      const r0 = c.getBoundingClientRect();
      const a = await go(0.1, 2500), b = await go(0.5, 2500), d = await go(0.9, 2500);
      const r1 = c.getBoundingClientRect(); if (r1.width < 80 || r1.height < 60 || r1.bottom < 0 || r1.top > vh) return { why: 'not in view along the part', box: [Math.round(r0.width), Math.round(r1.width)] };
      if (!a || !b || !d) return { why: 'cannot be read' };
      const moved = Math.max(far(a, b), far(b, d)); if (moved < 0.02) return { why: 'does not follow the scroll', moved: +moved.toFixed(3) };
      // By itself it stands still (one that moves by itself is canvasFilms' kind, or follows the clock as well).
      await wait(500); if (far(d, await look()) > 0.01) return { why: 'moves by itself too' };
      const sc = Math.min(1, 1280 / c.width), W = Math.max(2, Math.round(c.width * sc / 2) * 2), H = Math.max(2, Math.round(c.height * sc / 2) * 2);
      const K = document.createElement('canvas'); K.width = W; K.height = H; const g = K.getContext('2d');
      const bg = (() => { for (let e = c; e; e = e.parentElement) { const v = getComputedStyle(e).backgroundColor; if (v && !/rgba?\([^)]*,\s*0\)|transparent/.test(v)) return v; } return '#fff'; })();
      // A picture every dozen points of scrolling or so, sixteen at the least.
      steps = Math.max(16, Math.min(steps, Math.round(span / 12) + 1));
      const frames = [];
      for (let j = 0; j < steps; j++) {
        await go(j / (steps - 1));
        await new Promise((r) => requestAnimationFrame(r));
        try { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.drawImage(c, 0, 0, W, H); frames.push(K.toDataURL('image/jpeg', 0.92)); } catch (e) { return { why: 'cannot be photographed: ' + String(e.message).slice(0, 60) }; }
      }
      window.__pvFilmFrames = frames;
      const id = String(document.querySelectorAll('[data-pv-sfilm-a]').length); A.setAttribute('data-pv-sfilm-a', id);
      return { n: frames.length, w: W, h: H, a: id, span: Math.round(span), moved: +moved.toFixed(3) };
    }, [i, steps]).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (!res) continue;
    if (!res.n) { out.left.push(res); continue; }
    const still = await page.evaluate((i) => document.querySelector(`[data-preserve-sf="${i}"]`)?.getAttribute('data-preserve-canvas'), i).catch(() => null);
    const file = still && still.replace(/\.png$/, '-scroll.webm'), full = file && path.join(outDir, 'stills', file);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsfilm-')); let n = 0, made = false;
    try {
      for (let a = 0; a < res.n; a += 20) { const part = await page.evaluate(([a, b]) => (window.__pvFilmFrames || []).slice(a, b), [a, a + 20]); for (const u of part) fs.writeFileSync(path.join(dir, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')); }
      if (full && n === res.n) {
        // A whole picture every fourth one, so the copy can show any of them at once as the page is scrolled.
        const src = ['-framerate', '30', '-i', path.join(dir, 'f%05d.jpg'), '-an'];
        await ffmpeg([...src, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'medium', '-g', '4', '-keyint_min', '4', '-sc_threshold', '0', '-movflags', '+faststart', full.replace(/\.webm$/, '.mp4')]);
        await ffmpeg([...src, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '0', '-crf', '42', '-g', '4', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', full]);
        made = true;
      }
    } catch {}
    await page.evaluate(() => { delete window.__pvFilmFrames; }).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
    if (!made) { if (full) for (const f of [full, full.replace(/\.webm$/, '.mp4')]) fs.rmSync(f, { force: true }); await page.evaluate((a) => document.querySelector(`[data-pv-sfilm-a="${a}"]`)?.removeAttribute('data-pv-sfilm-a'), res.a).catch(() => {}); out.left.push({ why: 'pictures could not be put together' }); continue; }
    await page.evaluate(([i, f, n, a]) => { const e = document.querySelector(`[data-preserve-sf="${i}"]`); if (!e) return; e.setAttribute('data-preserve-film', f); e.setAttribute('data-preserve-sfilm', JSON.stringify({ n, a })); }, [i, file, res.n, res.a]).catch(() => {});
    out.kept++; out.films.push({ n: res.n, w: res.w, h: res.h, span: res.span, moved: res.moved, bytes: fs.statSync(full).size + fs.statSync(full.replace(/\.webm$/, '.mp4')).size });
  }
  await page.evaluate((y) => { document.querySelectorAll('[data-preserve-sf]').forEach((e) => e.removeAttribute('data-preserve-sf')); scrollTo(0, y); }, y0).catch(() => {});
  if (out.seen) await sleep(300);
  out.ms = Date.now() - t00;
  return out;
}
const ffmpeg = (args, bare) => new Promise((resolve, reject) => execFile('nice', ['-n', '10', 'ffmpeg', ...(bare ? [] : ['-hide_banner', '-loglevel', 'error', '-y']), ...args], { timeout: 180000, maxBuffer: 1 << 20 }, (e) => (e ? reject(e) : resolve())));

// Pictures of each font as the live site draws it, for the review's Fonts step (Adobe files can't be shipped; pictures
// can). For each font face the page loaded:
// - "The quick brown fox" set in that font on a plain background (FOX_TEXT), drawn by the live page itself, which the
//   app sets beside the same words in the lookalike, so the two compare like for like (Jeremy, 2026-11-16).
// - the first text drawn in it that a visitor can actually see, photographed tight, and the block it sits in (for "Show
//   on page"). Text hidden off-screen or under other content (a "Skip to Content" link) is passed over: its photo was
//   of whatever covered it (margaretrajic.com, 2026-11-16).
export const FOX_TEXT = 'The quick brown fox';
async function fontSamples(page, outDir, info) {
  // Desktop first; the phone layout adds fonts only it shows.
  const done = Object.keys(info.fontSamples || {});
  const found = await page.evaluate((done) => {
    const unq = (s) => s.trim().replace(/^["']|["']$/g, '').toLowerCase();
    const fams = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => unq(f.family)));
    const out = [], count = {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    // Hidden by an ancestor: see-through, or clipped to a sliver (the usual "visually hidden" pattern).
    const hidden = (el) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (+cs.opacity === 0 || cs.display === 'none') return true;
        if (cs.clip && cs.clip !== 'auto' || cs.clipPath && /inset\(50%|circle\(0/.test(cs.clipPath)) return true;
        if (cs.overflow !== 'visible') { const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return true; }
      }
      return false;
    };
    const docW = document.documentElement.scrollWidth;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.replace(/\s+/g, ' ').trim();
      const el = n.parentElement;
      if (t.length < 2 || !el || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      const cs = getComputedStyle(el);
      const fam = unq(cs.fontFamily.split(',')[0]);
      if (!fams.has(fam) || done.includes(fam) || (count[fam] || 0) >= 6 || cs.visibility === 'hidden') continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const box = r.getBoundingClientRect();
      if (box.width < 8 || box.height < 6 || box.right < 0 || box.left > docW || box.bottom + scrollY < 0 || hidden(el)) continue;
      count[fam] = (count[fam] || 0) + 1;
      const b = el.closest('[id^="block-"],[data-block-id],section[data-section-id],.shopify-section[id]') || el.closest('header,footer');
      const block = !b ? 'el:body' : /^(HEADER|FOOTER)$/.test(b.tagName) && !b.id ? 'el:' + b.tagName.toLowerCase() : b.id || b.getAttribute('data-block-id') || 'section:' + b.getAttribute('data-section-id');
      el.setAttribute('data-pv-fsample', String(out.length));
      out.push({ family: fam, text: t.slice(0, 60), block, weight: cs.fontWeight, style: cs.fontStyle, upper: cs.textTransform === 'uppercase' || /[A-Z]/.test(t) && t === t.toUpperCase() });
    }
    return out;
  }, done).catch(() => []);
  if (!found.length) return;
  fs.mkdirSync(path.join(outDir, 'font-samples'), { recursive: true });
  info.fontSamples ||= {};
  const unhide = () => page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-hid]')) { e.style.visibility = e.dataset.preserveHid === '-' ? '' : e.dataset.preserveHid; delete e.dataset.preserveHid; } }).catch(() => {});
  for (const [i, f] of found.entries()) {
    const el = await page.$(`[data-pv-fsample="${i}"]`);
    if (!el) continue;
    await el.evaluate((e) => e.removeAttribute('data-pv-fsample')).catch(() => {});
    if (info.fontSamples[f.family]) continue;   // an earlier candidate for this font already worked
    await intoView(el); await sleep(300);
    // A fixed header that doesn't hold the words would otherwise land in the picture.
    await el.evaluate((w) => { for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position === 'fixed' && !e.contains(w)) { e.dataset.preserveHid = e.style.visibility || '-'; e.style.visibility = 'hidden'; } }).catch(() => {});
    // The words' box, if a visitor sees them there: the page's topmost element at their middle is theirs (or inside them).
    const box = await el.evaluate((e) => {
      const n = [...e.childNodes].find((x) => x.nodeType === 3 && x.textContent.trim());
      const r = document.createRange(); r.selectNodeContents(n || e);
      const b = r.getBoundingClientRect();
      const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!top || !(e.contains(top) || top.contains(e) && top.textContent.trim() === e.textContent.trim())) return null;
      return { x: b.left, y: b.top, width: b.width, height: b.height };
    }).catch(() => null);
    if (!box) { await unhide(); continue; }
    const pad = 6, vp = page.viewportSize();
    const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(640, box.width + 2 * pad), height: Math.min(160, box.height + 2 * pad) };
    clip.width = Math.min(clip.width, vp.width - clip.x); clip.height = Math.min(clip.height, vp.height - clip.y);
    if (clip.width < 8 || clip.height < 6) { await unhide(); continue; }
    const file = `${hash(f.family)}.png`;
    const ok = await page.screenshot({ path: path.join(outDir, 'font-samples', file), clip }).then(() => true, () => false);
    await unhide();
    if (!ok) continue;
    info.fontSamples[f.family] = { file, text: f.upper ? f.text.toUpperCase() : f.text, block: f.block, weight: f.weight, style: f.style, caps: f.upper };
    const fox = await foxPicture(page, outDir, f);
    if (fox) info.fontSamples[f.family].fox = fox;
  }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(300);
}

// FOX_TEXT in one font, in the weight and style the page uses it in, black on white at 34px (twice the size the app
// shows it, so it stays sharp), with nothing of the page's own styling. The app sets the lookalike at the same size.
async function foxPicture(page, outDir, f) {
  // Text the site shows in capitals is compared in capitals (Jeremy, 2026-11-17).
  const box = await page.evaluate(async ([fam, weight, style, text]) => {
    // The font has to be the one drawing every letter. A subset that lacks one (a font sliced by language, or an Adobe
    // kit cut down to the letters the page uses) would let a fallback font draw it unseen: a letter it lacks measures
    // differently behind two different fallbacks.
    const spec = (fb) => `${style} ${weight} 34px "${fam}", ${fb}`;
    await document.fonts.load(spec('serif'), text).catch(() => {});
    const cx = document.createElement('canvas').getContext('2d');
    const w = (ch, fb) => { cx.font = spec(fb); return cx.measureText(ch).width; };
    if ([...new Set(text.replace(/ /g, ''))].some((ch) => Math.abs(w(ch, 'monospace') - w(ch, 'serif')) > 0.01)) return null;
    const el = document.createElement('pv-fox');
    el.setAttribute('style', `all:initial;position:fixed;left:0;top:0;z-index:2147483647;display:block;box-sizing:content-box;background:#fff;color:#111;padding:0 8px;font:${style} ${weight} 34px/44px "${fam}";white-space:nowrap;letter-spacing:normal;text-transform:none;font-feature-settings:normal`);
    el.textContent = text;
    document.documentElement.appendChild(el);
    const r = el.getBoundingClientRect();
    return { x: Math.ceil(r.left), y: Math.ceil(r.top), width: Math.floor(r.width), height: Math.floor(r.height) };
  }, [f.family, f.weight, f.style, f.upper ? FOX_TEXT.toUpperCase() : FOX_TEXT]).catch(() => null);
  if (!box) return null;
  await sleep(100);
  const file = `${hash(f.family)}-fox.png`;
  const vp = page.viewportSize();
  const ok = await page.screenshot({ path: path.join(outDir, 'font-samples', file), clip: { ...box, width: Math.min(box.width, vp.width) } }).then(() => true, () => false);
  await page.evaluate(() => document.querySelectorAll('pv-fox').forEach((e) => e.remove())).catch(() => {});
  return ok ? file : null;
}

// Shape blocks (Minaa B's rounded box behind a quote, 2026-11-28): Squarespace's script draws the shape in pixels for
// the size its block had, with no viewBox, and redraws it when the block changes size. The copy has no such script, so
// at another window width the block changed size but the shape didn't: it ran past the photo beside it and stopped
// short of the words it sits behind. Given the size it was drawn at as its viewBox, the shape stretches with its block,
// as the live one is redrawn to. Run in the page before it is saved.
export function fitShapes() {
  let n = 0;
  for (const s of document.querySelectorAll('svg.ps-shape, svg.sqs-shape')) {
    if (s.hasAttribute('viewBox')) continue;
    const r = s.getBoundingClientRect(), w = s.clientWidth || r.width, h = s.clientHeight || r.height;
    if (w < 1 || h < 1) continue;
    s.setAttribute('viewBox', `0 0 ${Math.round(w * 100) / 100} ${Math.round(h * 100) / 100}`);
    if (!s.hasAttribute('preserveAspectRatio')) s.setAttribute('preserveAspectRatio', 'none');
    n++;
  }
  return n;
}

// Text highlights drawn as shapes (a white marker behind a slideshow's captions, Ontario Lacrosse, 2026-12-10):
// Squarespace's script draws one shape per highlighted phrase from the block's settings (a script tag listing each
// highlight's shape, colour and thickness), and redraws a block's shapes when it changes size, taking the old ones out
// first. A block caught mid-redraw, or hidden in a slideshow at that moment, was saved with no shapes, so two of the
// three captions lost their white box. Each highlighted phrase with no shape in its block gets one here, copied from a
// shape the page drew for the same highlight elsewhere, or else made from the block's settings as Squarespace does;
// the copy then places it on the words' lines (build.mjs SHAPES_SCRIPT). Run in the page before it is saved.
export function restoreTextShapes() {
  let n = 0;
  const drawn = new Map();
  for (const s of document.querySelectorAll('.TextShape-node[data-text-attribute-id]')) if (!drawn.has(s.dataset.textAttributeId)) drawn.set(s.dataset.textAttributeId, s);
  for (const props of document.querySelectorAll('script.TextAttributes-props')) {
    // Squarespace puts the shapes beside the text box or one level up (Sisu Bar's waves sit in the block's content box):
    // a block with any shape drawn is left alone.
    const box = props.parentElement, blk = props.closest('.sqs-block, [id^="block-"]') || box;
    if (!box || blk.querySelector('.TextShape-node')) continue;
    let defs; try { defs = JSON.parse(props.textContent); } catch { continue; }
    if (!Array.isArray(defs)) continue;
    const byId = new Map(defs.filter((d) => d && d.id && d.shape).map((d) => [d.id, d]));
    for (const sp of box.querySelectorAll('[class*="text-highlight"][data-text-attribute-id]')) {
      const id = sp.getAttribute('data-text-attribute-id'), d = byId.get(id);
      if (!d) continue;
      let node;
      const like = drawn.get(id);
      if (like) {
        node = like.cloneNode(true);
        for (const x of [...node.querySelectorAll('.TextShape-node')]) x.remove();
      } else {
        const c = d.color || {}, pc = c.sitePaletteColor;
        const stroke = c.type === 'SITE_PALETTE_COLOR' && pc && pc.colorName ? `hsla(var(--${pc.colorName}-hsl),${pc.alphaModifier ?? 1})` : '';
        if (!stroke) continue;
        const fs = parseFloat(getComputedStyle(sp).fontSize) || 16, th = d.thickness || { unit: 'px', value: 1 }, cap = d.linecap || 'square';
        node = document.createElement('div');
        node.className = 'TextShape-node';
        Object.assign(node.dataset, { textAttributeId: id, shape: d.shape, fontSize: String(Math.round(fs)), isFront: String(!!d.isFront) });
        node.setAttribute('style', `font-size: ${fs}px; --stroke: ${stroke}; --stroke-width: ${th.value}${th.unit}; --stroke-linecap: ${cap}; --stroke-linejoin: ${cap === 'round' ? 'round' : 'bevel'}; --blend: none; opacity: 1; transform: scale(1);`);
        node.innerHTML = '<svg><path d="M 0,0"></path></svg>';
      }
      node.setAttribute('data-index', '0');
      node.style.display = '';
      const r = sp.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (r.width > 0) Object.assign(node.style, { left: `${r.left - br.left}px`, top: `${r.top - br.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      box.appendChild(node);
      n++;
    }
  }
  return n;
}

// Other addresses that are this same page. Squarespace serves the home page at "/" and at its own address ("/home"), and
// a link into the page is often written with the second: reBuild Workshop's down arrow over the hero points at
// /home#Video. In the copy every other address shows the "snapshot" notice, so the arrow did nothing (2026-12-01). Each
// same-site address that carries a #part this page has is asked for once; it is the same page when its canonical address
// (or, with none, where it lands) is this page's. The build points those links at the part (build.mjs).
const pageKey = (u) => { const x = new URL(u); return x.hostname.replace(/^www\./, '').toLowerCase() + (x.pathname.replace(/\/+$/, '') || '/'); };
export async function samePageAliases(page, request) {
  const { here, canon, paths } = await page.evaluate(() => {
    const c = document.querySelector('link[rel=canonical]');
    const out = new Set();
    for (const a of document.querySelectorAll('a[href*="#"]')) {
      let u; try { u = new URL(a.getAttribute('href'), location.href); } catch { continue; }
      if (u.host !== location.host || u.pathname === location.pathname || u.hash.length < 2) continue;
      const id = decodeURIComponent(u.hash.slice(1));
      if (!document.getElementById(id) && !document.getElementsByName(id).length) continue;
      out.add(u.pathname);
    }
    return { here: location.href, canon: c ? c.href : '', paths: [...out].slice(0, 8) };
  });
  const mine = new Set([pageKey(here), ...(canon ? [pageKey(canon)] : [])]);
  const same = [];
  for (const p of paths) {
    const u = new URL(p, here).href;
    const r = await request.get(u, { timeout: 15000, maxRedirects: 5 }).catch(() => null);
    if (!r || !r.ok() || !/html/.test(r.headers()['content-type'] || '')) continue;
    const m = (await r.text()).match(/<link[^>]+rel=["']?canonical["']?[^>]*>/i);
    const h = m && m[0].match(/href=["']([^"']+)["']/i);
    let theirs = r.url(); try { if (h) theirs = new URL(h[1], r.url()).href; } catch {}
    if (mine.has(pageKey(theirs))) same.push(p);
  }
  return same;
}

// opts.onStuck(prof, ms): called when a page has stopped answering for good (page-watch.mjs).
export async function capture(url, outDir, opts = {}) {
  fs.mkdirSync(path.join(outDir, 'raw'), { recursive: true });
  const manifest = {}; // url -> { status, ct, file, size, type }
  const browser = await launch();
  const info = { url, finalUrl: null, inlineScripts: [], scripts: [], errors: [] };
  // When each recorder's result arrived, in seconds from the start (stepAt in capture-info.json): where a slow capture
  // spends its time. Written out as it goes too (capture-steps.json), so a capture stopped at its time limit still says.
  const stepAt = {}, stepT0 = Date.now();
  const stepTick = setInterval(() => { let fresh = false; for (const k in info) { const v = info[k]; if (!v || typeof v !== 'object' || Array.isArray(v)) continue; for (const p of ['desktop', 'mobile']) if (p in v && !(`${k}:${p}` in stepAt)) { stepAt[`${k}:${p}`] = Math.round((Date.now() - stepT0) / 1000); fresh = true; } } if (fresh) try { fs.writeFileSync(path.join(outDir, 'capture-steps.json'), JSON.stringify(stepAt)); } catch {} }, 500);
  stepTick.unref();
  // Fetches made outside the page (original images, videos). Made up front so videos can start converting early.
  const fetchCtx = await browser.newContext({ ignoreHTTPSErrors: true });
  const videos = new Map();

  // Answers of "busy, try later" (429, 502, 503, 504) to what a page's own scripts ask their own site for, per page:
  // see "loaded again" below.
  const busy = new Map(), stayedBusy = new Set(), emptied = new Set();
  const record = (page) => page.on('response', async (r) => {
    const u = r.url();
    try { const st = r.status(), q = r.request(); if ((st === 429 || (st >= 502 && st <= 504)) && /^(xhr|fetch)$/.test(q.resourceType()) && q.method() === 'GET' && new URL(u).host === new URL(page.url()).host) { if (!busy.has(page)) busy.set(page, new Set()); busy.get(page).add(u); } } catch { /* a page mid-navigation */ }
    if (u.startsWith('data:')) return;
    const status = r.status();
    // (A "busy" answer saved earlier gives way to a real one.)
    if (manifest[u] && !manifest[u].unread && !((manifest[u].status === 429 || (manifest[u].status >= 502 && manifest[u].status <= 504)) && status < 300)) return;
    if (status >= 300 && status < 400) return;
    let body;
    try { body = await r.body(); } catch {
      // A film file the browser will not hand over is noted and fetched whole at the end (video.mjs noteUnreadMedia).
      try { if (!ruleOff('mediaUnread')) noteUnreadMedia(outDir, manifest, u, { status, headers: r.headers(), type: r.request().resourceType() }, hash); } catch { /* the page went away */ }
      return;
    }
    // A file answered with no content type comes back from the browser read as words, not bytes: every byte past the
    // first 128 turns into two or three (New York Cares' headline font, 2026-12-23: 41,984 bytes saved as 66,095, the
    // copy's font was broken and its headline fell back to the browser's own serif). Such a file, and one whose
    // length is not what its server said with nothing compressed, is fetched again as bytes.
    body = await asBytes(page, r, body);
    const file = hash(u);
    fs.writeFileSync(path.join(outDir, 'raw', file), body);
    manifest[u] = { status, ct: r.headers()['content-type'] || '', file, size: body.length, type: r.request().resourceType() };
    // A browser asks for video and sound a piece at a time, and stops once it has enough to play ahead: what was
    // recorded can be the first slice of the file. Marked, so the whole file is fetched at the end (video.mjs wholeFiles).
    const total = +((/\/(\d+)\s*$/.exec(r.headers()['content-range'] || '') || [])[1] || 0);
    if (status === 206 && total > body.length) manifest[u].partial = total;
    // The addresses that sent the browser here, too: the page asks for those, and the copy is served by address. A site's
    // own uploads at /s/... answer with a redirect to Squarespace's file store, so Naughty Nancy's SquareKicker stylesheet
    // (/s/sk_styles_...css) was saved under the store's address only, the copy's link found nothing, and the rules it
    // held (a section's background turned off, among others) were lost (Nov 28 re-run).
    if (r.request().resourceType() !== 'document') for (let q = r.request().redirectedFrom(); q; q = q.redirectedFrom()) if (!manifest[q.url()]) manifest[q.url()] = { ...manifest[u] };
  });

  // A page that leaves itself while we work on it (Xanadu's signup widget sent the computer layout to /newsletter in two
  // of three captures, 2026-11-27) would be saved as the wrong page: that layout is captured again, once.
  const profs = ['desktop', 'mobile'], again = new Set(), noPress = new Set(), skipPress = {};
  const promoNames = new Set();   // (ids of the pop-ups left out of the layouts saved so far)
  for (const prof of profs) {
    const ctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true });
    // WebGL canvases clear their pixels after each frame unless asked to keep them; keep them so canvasStills can read
    // what the canvas shows (only drawing is affected, not what the visitor sees).
    await ctx.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, opts) {
        if (/webgl/i.test(String(type))) opts = { ...(opts || {}), preserveDrawingBuffer: true };
        return get.call(this, type, opts);
      };
    });
    if (otherPlatform() && !ruleOff('filmControlsRest')) await ctx.addInitScript(FILM_BAR_INIT);
    // Which elements plugins listen on for clicks and the pointer (interact.mjs), noted before the page's scripts run.
    if (process.env.PRESERVE_INTERACT !== '0') await ctx.addInitScript(LISTEN_INIT);
    // PV_DEBUG_CLS=<selector>: every class change on that part, with the seconds since the capture began.
    if (process.env.PV_DEBUG_CLS) {
      const t0 = Date.now();
      ctx.on('console', (m) => { if (m.text().startsWith('PVCLS ')) console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s ${prof}] ${m.text()}`); });
      await ctx.addInitScript(([sel, all]) => { window.__pvDbgAll = all; addEventListener('DOMContentLoaded', () => { const e = document.querySelector(sel); if (!e) return; let was = e.className; let nev = 0; const ev = (t) => (x) => { if (nev++ < 500) console.log('PVCLS ev ' + t + ' ' + (x.target.tagName || 'doc') + '.' + String(x.target.className || '').slice(0, 40) + ' in' + (e.contains(x.target) ? 1 : 0) + ' trusted' + (x.isTrusted ? 1 : 0) + ' w' + innerWidth); }; for (const t of ['focusin', 'focusout']) document.addEventListener(t, ev(t), true); for (const t of ['mouseenter', 'mouseleave']) e.addEventListener(t, ev(t)); addEventListener('resize', () => { if (nev++ < 500) console.log('PVCLS ev resize w' + innerWidth + ' h' + innerHeight); });
        let nst = 0; { const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { if (this === e && n === 'class' && window.__pvDbgAll && performance.now() > window.__pvDbgAll && nst < 400) { nst++; console.log('PVCLS stack setAttribute ' + v + ' :: ' + new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().slice(0, 140)).join(' < ')); } return sa.apply(this, arguments); }; }
        for (const k of ['add', 'remove', 'toggle']) { const f = DOMTokenList.prototype[k]; DOMTokenList.prototype[k] = function (...a) { if (this === e.classList && (window.__pvDbgAll ? nst < 400 && performance.now() > window.__pvDbgAll : innerWidth !== 1440 && innerWidth > 800 && nst < 6)) { nst++; console.log('PVCLS stack ' + k + ' ' + a.join(',') + ' :: ' + new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().slice(0, 140)).join(' < ')); } return f.apply(this, a); }; }
        new MutationObserver(() => { if (e.className === was) return; const a = new Set(was.split(/\s+/)), b = new Set(e.className.split(/\s+/)); console.log('PVCLS +' + [...b].filter((c) => !a.has(c)).join(',') + ' -' + [...a].filter((c) => !b.has(c)).join(',') + ' y' + Math.round(scrollY) + ' w' + innerWidth + ' hov' + (e.matches(':hover') ? 1 : 0)); was = e.className; }).observe(e, { attributes: true, attributeFilter: ['class'] }); }); }, [process.env.PV_DEBUG_CLS, +process.env.PV_DEBUG_CLS_STACKS || 0]);
    }
    // PV_DEBUG_OPEN=1: every time a fold-out (details) is opened or shut, with who wrote it and where the pointer is.
    if (process.env.PV_DEBUG_OPEN) {
      const t0 = Date.now();
      ctx.on('console', (m) => { if (m.text().startsWith('PVOPEN ')) console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s ${prof}] ${m.text()}`); });
      await ctx.addInitScript(() => { let n = 0; const say = (e, how, v) => { if (e.tagName !== 'DETAILS' || n++ > 300) return; console.log('PVOPEN ' + how + ' ' + v + ' "' + ((e.querySelector('summary') || {}).innerText || '').trim().slice(0, 16) + '" hov' + (e.matches(':hover') ? 1 : 0) + ' pm' + (window.__pvPm ? window.__pvPm.on : '-') + ' y' + Math.round(scrollY) + ' w' + innerWidth + ' :: ' + (new Error().stack || '').split('\n').slice(3, 7).map((l) => l.trim().slice(0, 110)).join(' < ')); };
        const sa = Element.prototype.setAttribute, ra = Element.prototype.removeAttribute, ta = Element.prototype.toggleAttribute;
        Element.prototype.setAttribute = function (k) { if (k === 'open') say(this, 'set', 1); return sa.apply(this, arguments); };
        Element.prototype.removeAttribute = function (k) { if (k === 'open') say(this, 'remove', 0); return ra.apply(this, arguments); };
        Element.prototype.toggleAttribute = function (k, f) { if (k === 'open') say(this, 'toggle', f); return ta.apply(this, arguments); };
        const d = Object.getOwnPropertyDescriptor(HTMLDetailsElement.prototype, 'open'); Object.defineProperty(HTMLDetailsElement.prototype, 'open', { get: d.get, set(v) { say(this, 'prop', v ? 1 : 0); return d.set.call(this, v); }, configurable: true }); });
    }
    // PV_DEBUG_SCR=<selector>: every move of that box's own scrolling (once it rests 120 ms), with the seconds since
    // the capture began and whether the pointer is on it.
    if (process.env.PV_DEBUG_SCR) {
      const t0 = Date.now();
      ctx.on('console', (m) => { if (m.text().startsWith('PVSCR ')) console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s ${prof}] ${m.text()}`); });
      await ctx.addInitScript((sel) => { addEventListener('load', () => setTimeout(() => { const e = document.querySelector(sel); if (!e) { console.log('PVSCR no such part'); return; } let last = [Math.round(e.scrollLeft), Math.round(e.scrollTop)], tm = 0;
        console.log('PVSCR at ' + last); e.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(() => { const n = [Math.round(e.scrollLeft), Math.round(e.scrollTop)]; if (n + '' !== last + '') { console.log('PVSCR ' + last + ' -> ' + n + ' hover=' + e.matches(':hover') + ' y' + Math.round(scrollY)); last = n; } }, 120); }); }, 3000)); }, process.env.PV_DEBUG_SCR);
    }
    // PV_DEBUG_PROMO=1 (with PV_DEBUG_CLS set, which prints the lines): each part marked as a pop-up, and from where.
    if (process.env.PV_DEBUG_PROMO) await ctx.addInitScript(() => { const o = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (k === 'data-preserve-promo') console.log('PVCLS promo ' + this.tagName + '#' + this.id + '.' + String(this.className).slice(0, 40) + ' y' + Math.round(scrollY) + ' ' + (new Error().stack || '').split('\n').slice(2, 4).join(' | ').slice(0, 200)); return o.call(this, k, v); }; });
    await ctx.addInitScript(VIEW_INIT);
    if (!ruleOff('timerPace')) await ctx.addInitScript(PACE_INIT);
    await ctx.addInitScript(JUMP_INIT);
    if (!ruleOff('ruleSource')) await ctx.addInitScript(RULE_INIT);
    if (!ruleOff('intros')) await ctx.addInitScript(INTRO_INIT, { poseFirst: otherPlatform() && !ruleOff('introPoseFirst'), early: otherPlatform() && !ruleOff('introEarly'), endOnly: otherPlatform() && !ruleOff('introEndOnly'), lost: otherPlatform() && !ruleOff('introLostFrames'), below: otherPlatform() && !ruleOff('introBelowFold') });
    if (!ruleOff('swaps')) await ctx.addInitScript(CHURN_INIT);
    if (!ruleOff('countUps')) await ctx.addInitScript(COUNT_INIT);
    const page = await ctx.newPage();
    record(page);
    page.on('pageerror', (e) => info.errors.push(`${prof}: ${e.message.slice(0, 200)}`));
    // Widgets that keep polling (chat, bot checks) can stop the network from ever going quiet: fall back to the load
    // event plus a bounded wait instead of giving up on the page.
    if (opts.onStuck) watchPage(page, (ms) => opts.onStuck(prof, ms));
    let resp = await page.goto(url, { waitUntil: 'load', timeout: 90000 }).catch((e) => { info.errors.push(String(e.message).split('\n')[0]); return null; });
    if (resp) await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => info.errors.push(`${prof}: network never went idle (continued after 20 s)`));
    if (!resp) { await ctx.close(); continue; }
    // Never a bot check saved as the page: waited out, tried again, and if it stays the capture stops with the reason.
    if (!(await pastBotWall(page, url))) { info.botWall = prof; await ctx.close(); await browser.close().catch(() => {}); throw new Error(BOT_WALL_MESSAGE); }
    // Loaded again, once, when the site answered "busy, try later" to something the page's own scripts asked it for:
    // a part a script fills from another address of the site (a plugin's row of panels kept on another page) stays
    // empty after such an answer, and was saved empty. Valesco's phone layout lost its five panels that way, the site
    // answering 503 to the second layout's request (2026-12-15). Not for an address that stayed busy the last time.
    { const was = [...(busy.get(page) || [])].filter((u) => !stayedBusy.has(u));
      if (was.length && !ruleOff('busyReload')) {
        busy.delete(page); await sleep(4000);
        const r2 = await page.goto(url, { waitUntil: 'load', timeout: 90000 }).catch(() => null);
        if (r2) { resp = r2; await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); }
        const still = [...(busy.get(page) || [])]; for (const u of still) stayedBusy.add(u);
        (info.busyReload ||= {})[prof] = { asked: was.length, still: still.length };
        if (!(await pastBotWall(page, url))) { info.botWall = prof; await ctx.close(); await browser.close().catch(() => {}); throw new Error(BOT_WALL_MESSAGE); }
      } }
    // Never a passing server error saved as the page: Squarespace answered one layout's request with its "503 Service
    // Unavailable" page for a moment, that page was saved as the copy, and the fixer then spent six tries on it (spot
    // check 4, 2026-12-18). An answer of 5xx or 429 to the page itself is asked for again after a wait, three times at
    // most; if the site still answers with an error the capture stops with the reason instead. So does an answer that is
    // no web page at all: a store's http:// address got one line of plain text from the network in between (405), that
    // line was saved as the store, and the check, which got the same line, passed it (littleampscoffee.com, 2026-12-30).
    { const kind = (r) => (r.headers()['content-type'] || '').split(';')[0].trim().toLowerCase();
      const noPage = (r) => !!kind(r) && !/html|xml/.test(kind(r));
      const bad = (r) => !!r && (r.status() >= 500 || r.status() === 429 || noPage(r));
      if (bad(resp) && !ruleOff('errorReload')) {
        const waits = process.env.PRESERVE_ERROR_WAITS ? process.env.PRESERVE_ERROR_WAITS.split(',').map(Number) : [5000, 15000, 30000];
        let n = 0;
        for (const w of waits) {
          await sleep(w); n++;
          const r2 = await page.goto(url, { waitUntil: 'load', timeout: 90000 }).catch(() => null);
          if (r2) { resp = r2; await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); }
          if (!bad(resp)) break;
        }
        (info.errorReload ||= {})[prof] = { tries: n, status: resp.status() };
        if (bad(resp)) { await ctx.close(); await browser.close().catch(() => {}); throw new Error(`the site answered with ${noPage(resp) ? `something that is not a web page (${kind(resp)}, ${resp.status()})` : `an error (${resp.status()})`} each of the ${n + 1} times its page was asked for; nothing was copied`); }
        if (!(await pastBotWall(page, url))) { info.botWall = prof; await ctx.close(); await browser.close().catch(() => {}); throw new Error(BOT_WALL_MESSAGE); }
      } }
    // (The page's address can read "about:blank" for a moment when the answer came through a redirect and the
    // document is not committed yet: the whole copy was then built around no address and the build stopped with
    // "Invalid URL"; thestonefly.com, 2026-12-22. A short wait, and failing that the address the answer came from.)
    for (let t = 0; t < 25 && !/^https?:/.test(page.url()); t++) await sleep(200);
    // Still at no address after that wait: the page emptied its own window as it opened (see "emptied itself" below).
    // Opened once more; if it does so again the capture stops with the reason, before anything is read from it.
    if (!/^https?:/.test(page.url())) {
      if (again.has(prof)) { await ctx.close(); await browser.close().catch(() => {}); throw new Error(`the page emptied itself in our browser each time it was opened (${prof}): the site sends automated browsers away; nothing was copied`); }
      info.errors.push(`${prof}: the page emptied itself as it opened; captured again`); again.add(prof); profs.push(prof); await ctx.close(); continue;
    }
    info.finalUrl = /^https?:/.test(page.url()) ? page.url() : resp.url();
    info.status = resp.status();
    if (prof !== 'mobile') await watchPointerMarks(page);
    const home = new URL(info.finalUrl), title0 = await page.title().catch(() => ''); let left = null;
    // A new document only (a gallery or quick view that rewrites the address in place stays on the page).
    page.on('domcontentloaded', () => { if (left) return; const u = new URL(page.url()); if (u.pathname !== home.pathname || u.host !== home.host) left = u.pathname; });
    if (prof === 'desktop') { fs.writeFileSync(path.join(outDir, 'server.html'), await resp.body()); startVideos(outDir, fs.readFileSync(path.join(outDir, 'server.html'), 'utf8'), fetchCtx.request, videos); }
    const serverHtml = otherPlatform() ? await resp.text().catch(() => '') : '';
    await sleep(2000);
    // The phone page in the window the copy will have (lib.mjs phoneRootClip).
    if (await phoneRootClip(page).catch(() => false)) (info.phoneRootClip ||= {})[prof] = true;
    if (!ruleOff('lateStarts')) { const ls = await lateStarts(page).catch(() => []); if (ls.length) { (info.lateStarts ||= {})[prof] = ls; await sleep(1000); } }
    if (!ruleOff('embedStandIns')) { const es = await embedStandIns(page).catch(() => []); if (es.length) (info.embedStandIns ||= {})[prof] = es; }
    // Where a visitor arrives: the top, unless the address points into the page. Not read off the page itself, since a
    // widget may already have scrolled it by now.
    const yStart = new URL(url).hash.length > 1 ? await page.evaluate(() => scrollY).catch(() => 0) : 0;
    // Reference shot of the first screen exactly as a visitor sees it (overlays included).
    await page.screenshot({ path: path.join(outDir, `orig-asis-${prof}.png`) });
    // Popups and notice bars set aside now, before anything is measured: a notice bar pressed closed gives back the
    // space it pushed the page down by (gap 158), and everything after sees the page as a visitor who closed it does.
    // An entry screen is answered first, as a visitor would (lib.mjs passEntryScreens).
    { const es = await passEntryScreens(page).catch(() => 0); if (es) (info.entryScreens ||= {})[prof] = es; }
    if (ruleOff('appButtons')) await page.evaluate(() => { window.__pvNoAppBtn = 1; }).catch(() => {});
    if (ruleOff('appButtonsUnseen')) await page.evaluate(() => { window.__pvNoAppBtnUnseen = 1; }).catch(() => {});   // …or only those still hidden   // PRESERVE_OFF=appButtons: the copy keeps add-ons' floating buttons
    // What each drop-down shows as the page opens, before any of our presses: noteSelects below, used by snapshotDom.
    if (ruleOff('selectShown')) await page.evaluate(() => { window.__pvNoSelects = 1; }).catch(() => {}); else await page.evaluate(noteSelects).catch(() => {});
    // …and every half second from here on: one that loops is running only until our own steps hold the page still.
    if (!ruleOff('scriptRunAnims')) await page.evaluate(`(${noteScriptRun})(); if (!window.__pvRunIv) window.__pvRunIv = setInterval(${noteScriptRun}, 500);`).catch(() => {});
    if (ruleOff('fitSqueezed')) await page.evaluate(() => { window.__pvNoFitSqueezed = 1; }).catch(() => {});
    if (ruleOff('fitSeen')) await page.evaluate(() => { window.__pvNoFitSeen = 1; }).catch(() => {});   // PRESERVE_OFF=fitSeen: a photo's cut on a side that matches its box is taken as centred
    if (ruleOff('promoHides')) await page.evaluate(() => { window.__pvNoPromoHides = 1; }).catch(() => {});
    if (ruleOff('promoInert')) await page.evaluate(() => { window.__pvNoPromoInert = 1; }).catch(() => {});
    if (ruleOff('chatWindow')) await page.evaluate(() => { window.__pvNoChatWin = 1; }).catch(() => {});
    if (ruleOff('chatBubble')) await page.evaluate(() => { window.__pvNoChat = 1; }).catch(() => {});   // PRESERVE_OFF=chatBubble: the copy keeps a chat bubble
    if (ruleOff('formSheets')) await page.evaluate(() => { window.__pvNoFormSheets = 1; }).catch(() => {});   // PRESERVE_OFF=formSheets: a closable sheet with a form needs seven spots, as before
    if (ruleOff('adCard')) await page.evaluate(() => { window.__pvNoAdCard = 1; }).catch(() => {});   // PRESERVE_OFF=adCard: a pinned advert that can be closed stays
    if (ruleOff('sisterStore')) await page.evaluate(() => { window.__pvNoSisterStore = 1; }).catch(() => {});   // PRESERVE_OFF=sisterStore: a "go to our other country's site" bar stays
    if (ruleOff('shadeBeside')) await page.evaluate(() => { window.__pvNoShadeBeside = 1; }).catch(() => {});   // PRESERVE_OFF=shadeBeside: only a veil named as the menu's is the menu's (lib.mjs menuVeil)
    if (ruleOff('dimDialog')) await page.evaluate(() => { window.__pvNoDimDialog = 1; }).catch(() => {});   // PRESERVE_OFF=dimDialog: a pop-up's dimmed layer goes alone, its dialog stays (lib.mjs dialogOver)
    info.promos = (info.promos || 0) + await page.evaluate(markPromos).catch(() => 0); await sleep(500);
    // A pop-up's lock on the page goes with the pop-up, now and whenever one opens later (lib.mjs unlockPromoLock).
    if (ruleOff('promoLockNamed')) await page.evaluate(() => { window.__pvNoNamedLock = 1; }).catch(() => {});
    if (otherPlatform() && !ruleOff('promoLock')) { const u = await page.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(',')).catch(() => 0); if (u) { (info.promoLock ||= {})[prof] = u; await sleep(300); } }
    // A page a smooth-scrolling library holds in place is let go, so it scrolls with the window (lib.mjs unholdPage).
    { const u = await unholdPage(page).catch(() => ''); if (u) (info.unheld ||= {})[prof] = u; }
    // A "load more" link that adds items to a list in place is pressed through now, its items marked by batch and put
    // out of view again, so every later step measures the page as a visitor first finds it (load-more.mjs).
    if (otherPlatform() && !ruleOff('loadMore')) { const lm = await loadMore(page); if (lm && (lm.error || lm.length)) { (info.loadMore ||= {})[prof] = lm; await sleep(500); } }
    { const n = await noteRowPlaces(page); if (n) (info.rowPlaces ||= {})[prof] = { noted: n }; }
    if (!otherPlatform() || ruleOff('styleUnlock')) await page.evaluate(() => { window.__pvNoStyleUnlock = true; }).catch(() => {});
    if (ruleOff('spacersHeld')) await page.evaluate(() => { window.__pvNoSpHeld = 1; }).catch(() => {});
    if (!otherPlatform() || ruleOff('restSpacers')) await page.evaluate(() => { window.__pvNoSpacers = 1; }).catch(() => {});
    if (!ruleOff('restClasses')) await page.evaluate(noteRest).catch(() => {});
    if (otherPlatform() && !ruleOff('currentFirst')) await page.evaluate(noteCurrent).catch(() => {});
    if (!ruleOff('classCycles')) await page.evaluate(classCyclesArm).catch(() => {});
    if (!ruleOff('timedParts')) await page.evaluate(timedPartsArm, tpSkip()).catch(() => {});
    if (otherPlatform() && !ruleOff('selfSteppingRows')) await page.evaluate(SELF_ROWS_ARM).catch(() => {});
    if (otherPlatform() && !ruleOff('lateFilmsPlay')) await page.evaluate(noteFilmsAtRest).catch(() => {});
    // Before entrances are recorded the page is given a real change of width (one pixel wider and back), as the check
    // gives the live page (lib.mjs hideOverlays): a reveal library works out where each part comes in when it starts
    // and again at every resize, and Landmark Project's footer pictures, placed before the page had its height, were
    // recorded fading in half a screen below the window, so the copy had them shown before a visitor got there and
    // was held for entrances it lost (2026-12-21). Every platform but Squarespace.
    // (Taller by a pixel, not wider: a change of width is a change of breakpoint to a site whose animations are set up
    // per width, and Webflow's newer interactions, torn down at the change, never played again; Element451's footer
    // came in on the live page and was simply there in the copy, custom-built sites, 2026-12-23. lib.mjs nudgeSize)
    if (otherPlatform() && !ruleOff('scrollReveals') && !ruleOff('revealNudge')) { const vp = page.viewportSize(); if (vp) { await page.setViewportSize(nudgeSize(vp)).catch(() => {}); await sleep(200); await page.setViewportSize(vp).catch(() => {}); await sleep(250); } }
    // PV_DEBUG_RV=<selector>: for each matching part that got an entrance, where the recorder placed its start (f, from
    // l to u, shares of the window up from its foot) and where the part stood when its class list first changed.
    if (process.env.PV_DEBUG_RV) await page.evaluate(() => { const lt = (e) => { let y = 0, n = e; while (n) { y += n.offsetTop; n = n.offsetParent; } return y - scrollY; }; new MutationObserver((ms) => { for (const m of ms) { const e = m.target; (e.__pvDbgCls ||= []).length < 6 && e.__pvDbgCls.push(((innerHeight - lt(e)) / innerHeight).toFixed(3) + '@' + Math.round(scrollY) + '/' + innerHeight + ' ' + String(e.className).replace(m.oldValue || '', '+').slice(0, 40)); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true }); }).catch(() => {});
    if (!ruleOff('scrollReveals')) (info.scrollReveals ||= {})[prof] = await scrollReveals(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (process.env.PV_DEBUG_RV) for (const l of await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.hasAttribute('data-pv-reveal')).map((e) => { const o = e.__pvRv || {}; return `${e.tagName}.${String(e.className).slice(0, 30)} f=${JSON.parse(e.getAttribute('data-pv-reveal')).f} l=${(+o.l).toFixed(3)} u=${(+o.u).toFixed(3)} st=${o.st} tt=${o.tt} cls=${JSON.stringify(e.__pvDbgCls || [])}`; }), process.env.PV_DEBUG_RV).catch(() => [])) console.log('RVDBG', prof, l);
    // Our marks so far are noted here and put back below, before the presses note them again: a site that splits its
    // headings again whenever the window changes size throws the words away with their entrance marks at the next of
    // our size nudges (Sapporo's .skew-up headings, Webflow: 39 entrances recorded, 16 saved; the words rose in on
    // the live page and simply stood in the copy, 2026-12-25). Other platforms only. PRESERVE_OFF=revealMarksKept
    const revealMarksKept = otherPlatform() && !ruleOff('keepMarks') && !ruleOff('revealMarksKept');
    if (revealMarksKept) await page.evaluate(noteMarks).catch(() => {});
    await scrollThrough(page);
    // A refinement: give the blocks the person pinned time to load and play, and load what they brought in.
    const pins = loadPins();
    if (pins.length && !ruleOff('pinsFocused')) (info.pinsFocused ||= {})[prof] = await focusPins(page, prof, pins);
    if (!ruleOff('placeholders')) (info.placeholders ||= {})[prof] = await loadPlaceholders(page);
    if (otherPlatform()) await page.evaluate(noteSwipers, { timed: !ruleOff('swiperSelfTimed') }).catch(() => {});
    if (otherPlatform() && !ruleOff('fitText')) (info.fitText ||= {})[prof] = await markFitText(page);
    if (otherPlatform() && !ruleOff('measuredVars')) (info.measuredVars ||= {})[prof] = await markMeasuredVars(page);
    if (otherPlatform() && !ruleOff('widthVars')) { const wv = await markWidthVars(page); if (wv) (info.widthVars ||= {})[prof] = wv; }
    if (otherPlatform() && !ruleOff('shownInView')) (info.shownInView ||= {})[prof] = await markShownInView(page);
    if (otherPlatform() && !ruleOff('inViewStates')) (info.inViewStates ||= {})[prof] = await markInViewStates(page);
    if (!ruleOff('lazyImages')) (info.lazyImages ||= {})[prof] = await loadLazyImages(page);
    // Back to where the page was scrolled: the header's look (shrunk or not) is saved with the page.
    const y0 = await page.evaluate(() => scrollY);
    // Rows the browser itself scrolls sideways, whose arrows, mouse drag and timer were the site's own code
    // (scrollers.mjs). Every platform but Squarespace for now: turned on for every platform once a Squarespace site check is run.
    if (otherPlatform() && !ruleOff('hoverVideos')) { const hv = await hoverVideos(page).catch(() => 0); if (hv) (info.hoverVideos ||= {})[prof] = hv; }
    if (otherPlatform() && !ruleOff('playedVideos')) { await visitSilentVideos(page); (info.playedVideos ||= {})[prof] = await page.evaluate(markPlayedVideos).catch(() => 0); }
    if (!ruleOff('restartedVideos')) (info.restartedVideos ||= {})[prof] = await markRestartedVideos(page);
    // A film fed to the page in pieces is marked with its stream (video.mjs markStreamVideos; saved further down).
    if (!ruleOff('streamVideos')) { const n = await page.evaluate(markStreamVideos, streamsSeen(outDir, manifest)).catch(() => 0); if (n) (info.streamMarked ||= {})[prof] = n; }
    // On every platform: a hand-built strip on a Squarespace page followed a mouse pull on the live site and not in
    // the copy (spot check 2, 2026-12-16, gap row 240). Nothing in it knows a platform.
    if (!ruleOff('scrollers')) (info.scrollers ||= {})[prof] = await recordScrollers(page, { drag: prof !== 'mobile', cur: otherPlatform() && !ruleOff('rowHere') ? (ruleOff('rowHereAttrs') ? true : 2) : false });
    if (!ruleOff('classCycles')) (info.classCycles ||= {})[prof] = await classCycles(page);
    // The same round where the classes sit on parts inside the page, and words are rewritten (timed-parts.mjs).
    if (!ruleOff('timedParts')) (info.timedParts ||= {})[prof] = await timedParts(page);
    if (prof !== 'mobile') await watchPointerMarks(page);
    // Pop-ups that came up since they were set aside are set aside too, before the steps that press and drag: a
    // cookie notice that shows five seconds after load covered the whole phone window while Teale's slideshow was
    // tried ("not under the pointer"), so the copy's could not be dragged (Webflow, 2026-12-23). Other platforms only
    // for now. PRESERVE_OFF=promosLate
    const latePromos = async () => { if (!otherPlatform() || ruleOff('promosLate')) return; const n = await page.evaluate(markPromos).catch(() => 0); if (n) { info.promos = (info.promos || 0) + n; (info.promosLate ||= {})[prof] = ((info.promosLate || {})[prof] || 0) + n; await sleep(300); } };
    // A site's own arrows for a Swiper row are tied to their row before any recorder presses them (swiper-arrows.mjs).
    if (otherPlatform() && !ruleOff('swiperOwnArrows')) { const sa = await swiperOwnArrows(page); if (sa && (sa.error || sa.length)) (info.swiperArrows ||= {})[prof] = sa; }
    await latePromos();
    // (Every platform but Squarespace: room for a second round. A slideshow whose slides wear their entrance marks
    // only once shown goes round again from a later state, so fourteen slides need thirty states to see the round
    // close; at the old limit of thirty SoccerMaxx's hero came one short on desktop, the round was never found, and its
    // fourteen dots did nothing in the copy while the phone copy's worked (Shopify working set, 2026-12-23).
    // PRESERVE_OFF=galleryRoundRoom)
    // Looks a site's own style knows by a slide's exact style attribute, as attributes of their own (style-states.mjs).
    if (!ruleOff('styleStates')) { const ss = await styleStates(page, outDir, manifest).catch((e) => ({ error: String(e.message).split('\n')[0] })); if (ss) (info.styleStates ||= {})[prof] = ss; }
    // A row that only draws the cards near the one in front: every card's content, for the saved page (lazy-slides.mjs).
    { const ls = await lazySlides(page).catch((e) => ({ error: String(e.message).split('\n')[0] })); if (ls) (info.lazySlides ||= {})[prof] = ls; }
    if (!ruleOff('galleries')) (info.galleries ||= {})[prof] = await recordGalleries(page, galleryRoom(recordLonger(pins)));
    if (!ruleOff('galleryMarkCopies')) await page.evaluate(stampGalleryParts).catch(() => {});
    // A refinement's targeted fixes for how slideshows move (fix-menu.mjs): drag, or playing by themselves.
    if (pins.length && !ruleOff('galleryFixes')) (info.galleryFixes ||= {})[prof] = await applyGalleryFixes(page, prof, pins);
    await page.evaluate((y) => scrollTo(0, y), y0); await sleep(500);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    if (pins.length && !ruleOff('pinStills')) (info.pinStills ||= {})[prof] = await markPinStills(page, prof, pins);
    if (!ruleOff('scrollShown')) (info.scrollShown ||= {})[prof] = await scrollShown(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // What the browser itself ties to the scroll, read exactly (build.mjs VIEW_FX_SCRIPT); before the sampled kind, which leaves these alone.
    if (!ruleOff('viewTimelines')) (info.viewTimelines ||= {})[prof] = await page.evaluate(markViewTimelines).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('scrollDirection')) (info.scrollDirection ||= {})[prof] = await scrollDirection(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('scrollLinked')) (info.scrollLinked ||= {})[prof] = await scrollLinked(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('settingsScroll')) (info.settingsScroll ||= {})[prof] = await page.evaluate(markSettingsScroll).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('headerScroll')) (info.headerScroll ||= {})[prof] = await headerScroll(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (otherPlatform() && !ruleOff('headerScroll') && !ruleOff('headerFreshDepth')) (info.headerFreshDepth ||= {})[prof] = await headerFreshDepth(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('scrollSpy')) (info.scrollSpy ||= {})[prof] = await scrollSpy(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (otherPlatform() && !ruleOff('pageDirection')) (info.pageDirection ||= {})[prof] = await pageDirection(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('timedMotion')) (info.timedMotion ||= {})[prof] = await timedMotion(page, { hover: prof === 'desktop' }).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (ruleOff('cycleUnit')) await page.evaluate(() => { window.__pvNoCycleUnit = 1; }).catch(() => {});
    if (!ruleOff('steppingSets')) (info.steppingSets ||= {})[prof] = await steppingSets(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('scenes')) (info.scenes ||= {})[prof] = await scenes(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('intros')) (info.intros ||= {})[prof] = await markIntros(page);
    if (process.env.PV_DEBUG_IN) console.log('intros dbg ' + JSON.stringify(await page.evaluate(() => window.__pvIntroDbg).catch(() => null)));
    if (prof === 'desktop' && !ruleOff('pointers')) (info.pointers ||= {})[prof] = await pointerFollowers(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (prof === 'desktop' && !ruleOff('pointerFields')) (info.pointerFields ||= {})[prof] = await pointerFields(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // Clicks and hovers that plugins drive, recorded for our stand-in (interact.mjs, build.mjs ACT_SCRIPT).
    // A press can make the site's own framework draw a whole part of the page again from nothing (Harvey's header
    // button: React took out the part holding all of the page's content and put a new one in), and every mark the
    // capture had put on it so far went with it: all of Harvey's scroll entrances were lost (custom-site round 0,
    // 2026-12-22). Our marks are noted before the presses and put back on the part drawn in the same place after.
    if (revealMarksKept) (info.keepMarks ||= {})[prof + 'Early'] = await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('keepMarks')) await page.evaluate(noteMarks).catch(() => {});
    // The presses take the page as they find it for "how it was", and put that back before the save. A choice our own
    // pointer left behind in an earlier step is therefore undone first: Tenn Travel's hero keeps the last column
    // pointed at, the step before had crossed the middle one, and the copy opened on the second column's picture
    // however the end of the capture set it, a third of the first screen at other widths (Shopify working set,
    // 2026-12-23; see also interact.mjs, which begins with the pointer on nothing). PRESERVE_OFF=pressesFromRest
    if (prof !== 'mobile' && otherPlatform() && !ruleOff('pressesFromRest') && process.env.PRESERVE_INTERACT !== '0' && !ruleOff('interactions') && !noPress.has(prof)) { await parkPointer(page); await sleep(400); const un = await unstickPointerMarks(page); if (un) (info.pointerMarks ||= {})[prof + 'BeforePresses'] = un; }
    await latePromos();
    // Cards whose photo follows the pointer (hover-scrub.mjs): crossed once each, before the presses.
    if (prof === 'desktop' && otherPlatform() && !ruleOff('hoverScrub')) (info.hoverScrub ||= {})[prof] = await recordHoverScrub(page);
    if (otherPlatform() && !ruleOff('revealAside')) { const n = await page.evaluate(revealAside).catch(() => 0); if (n) (info.revealAside ||= {})[prof] = n; }
    // The slide number and the filling line beside a Swiper slideshow (swiper-count.mjs).
    if (otherPlatform() && !ruleOff('swiperCounts')) { const n = await recordSwiperCounts(page); if (n.numbers || n.lines || n.dots || n.error) (info.swiperCounts ||= {})[prof] = n; }
    // The dots under rows the browser scrolls (row-dots.mjs).
    if (otherPlatform() && !ruleOff('rowDots')) (info.rowDots ||= {})[prof] = await recordRowDots(page, { touch: prof === 'mobile' });
    // The colours on product cards (card-colours.mjs), before the presses, which then pass them over.
    if (otherPlatform() && !ruleOff('cardColours')) (info.cardColours ||= {})[prof] = await recordCardColours(page, { touch: prof === 'mobile' });
    // Before-and-after pictures (compare-drag.mjs): the line dragged across once.
    if (otherPlatform() && !ruleOff('compareDrag')) (info.compareDrag ||= {})[prof] = await recordCompareDrag(page, { touch: prof === 'mobile' });
    if (process.env.PRESERVE_INTERACT !== '0' && !ruleOff('interactions') && !noPress.has(prof)) (info.interactions ||= {})[prof] = await recordInteractions(page, prof, skipPress[prof] ? { skipSigs: skipPress[prof] } : {}).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // The rows inside the menus those presses open (menu-levels.mjs): "Women >" in a phone menu shows only once it is open.
    if (otherPlatform() && !ruleOff('menuLevels') && info.interactions?.[prof] && !info.interactions[prof].error) (info.menuLevels ||= {})[prof] = await recordMenuLevels(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (otherPlatform() && !ruleOff('actsVars')) { const n = await page.evaluate(actsVars).catch(() => 0); if (n) (info.actsVars ||= {})[prof] = n; }
    // (A window those presses opened and shut may have left the page drawn further up: dropLockTop.)
    const lockTop = async () => { if (!otherPlatform() || ruleOff('lockTopLeft')) return; const n = await page.evaluate(dropLockTop).catch(() => 0); if (n) { (info.lockTopLeft ||= {})[prof] = ((info.lockTopLeft || {})[prof] || 0) + n; await sleep(200); } };
    await lockTop();
    // A page that stopped answering while we pressed (interact.mjs FROZEN) can't be saved: that layout is taken again
    // from the start, without presses.
    // (So too one where the presses ran far past their time: the page was left wherever a press that never ended put it.)
    const gaveUp = [FROZEN, STALLED].find((x) => info.interactions?.[prof]?.error === x);
    if (gaveUp && !noPress.has(prof)) {
      info.errors.push(`${prof}: ${gaveUp}; captured again without presses`);
      noPress.add(prof); profs.push(prof); await Promise.race([ctx.close().catch(() => {}), sleep(20000)]); continue;
    }
    if (!ruleOff('keepMarks')) (info.keepMarks ||= {})[prof] = await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('swaps')) (info.swaps ||= {})[prof] = await swaps(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('plays')) (info.plays ||= {})[prof] = await plays(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('drawnAnimations')) (info.drawnAnimations ||= {})[prof] = await drawnAnimations(page).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    await shadowStills(page, outDir, prof, info);
    if (prof === 'desktop') info.samePage = await samePageAliases(page, ctx.request).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('videoPlayers')) (info.videoPlayers ||= {})[prof] = await finishVideoPlayers(page, ctx.request, outDir, manifest).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('mediaBackgrounds')) (info.mediaBackgrounds ||= {})[prof] = await mediaBackgrounds(page, ctx.request, outDir, manifest).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('stateImages')) (info.stateImages ||= {})[prof] = await stateImages(page, ctx.request, outDir, manifest).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    await canvasStills(page, outDir, prof, info);
    if (!ruleOff('fxPictures')) (info.fxPictures ||= {})[prof] = await page.evaluate(afterCanvasStills).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('canvasFilms')) (info.canvasFilms ||= {})[prof] = await canvasFilms(page, outDir, prof, info).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (otherPlatform() && !ruleOff('scrollFilms')) (info.scrollFilms ||= {})[prof] = await scrollFilms(page, outDir, prof).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('boxFilms')) (info.boxFilms ||= {})[prof] = await boxFilms(page, outDir, prof).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // Widgets from other sites in frames, saved as real content with each of their views (frames.mjs).
    await saveFrames(page, outDir, prof, info, manifest, ctx.request).catch((e) => info.errors.push(`${prof}: frames: ${String(e.message).split('\n')[0]}`));
    // (With what the layout before this one left out, by name: promosBothLayouts below.)
    const shared = otherPlatform() && !ruleOff('promosBothLayouts');
    if (shared && promoNames.size) { const n = await page.evaluate(promosOfOther, [...promoNames]).catch(() => 0); if (n) { info.promos = (info.promos || 0) + n; (info.promosOther ||= {})[prof] = n; } }
    info.promos = (info.promos || 0) + await page.evaluate(markPromos).catch(() => 0);
    if (shared) for (const id of await page.evaluate(() => [...document.querySelectorAll('[data-preserve-promo][id]')].map((e) => e.id).filter(Boolean)).catch(() => [])) promoNames.add(id);
    if (ruleOff('restBreakpoints')) await page.evaluate(() => { window.__pvNoRestBreakpoints = 1; }).catch(() => {});
    if (!ruleOff('blockHovers')) (info.blockHovers ||= {})[prof] = await page.evaluate(markBlockHovers).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (!ruleOff('blockAppears')) (info.blockAppears ||= {})[prof] = await page.evaluate(markBlockAppears).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // Squarespace pads the first section (and the menu overlay) by the header's height, in pixels, for the width it
    // saw. The copy redoes that sum at other widths (build.mjs HEADER_PAD_SCRIPT), so it needs the header's height that
    // the padding was worked out from: measured here as Squarespace saw it, announcement bar included.
    await page.evaluate(MARK_HEADER_H0).catch(() => {});
    // The site's own layers pinned over most of the window (a full-screen background, a frame, a closed menu panel)
    // are part of its design, not a popup: marked so the quality check doesn't count them as a popup left on the page
    // (check.mjs; six of seven such holds in the Nov 16 showcase re-run). Looked for with the marketing overlays
    // hidden, and never anything with an email box or popup wording, so a signup popup is still caught.
    // A page whose own router moved it to another page in place (no new document) left it too.
    // Its title changed with it: a picture viewer left showing its own address (a gallery's lightbox) keeps the page's.
    // A page that is at no address at all has emptied itself, whatever its title reads: a store's "no inspecting"
    // script took our browser for a developer's tools and blanked the window a moment after the page loaded, before
    // the title was first read, so "the title changed" never held, an empty page was saved, the check compared blank
    // with blank, and the copy came out "ready" (thestonefly.com, Shopify held-back stores, 2026-12-22).
    if (!left && !/^https?:/.test(page.url())) left = 'blank';
    if (!left) { try { const u = new URL(page.url()); if ((u.pathname !== home.pathname || u.host !== home.host) && (await page.title()) !== title0) left = u.pathname; } catch {} }
    if (left) {
      // Left a second time while our presses could not bring it back: the layout is made once more without presses, as
      // where the presses stall (gaveUp above). Anduril's home page went to an article while we pressed (desktop) and to
      // its newsroom (phone) both times, and the newsroom was saved as the phone copy: its pictures empty, its menu shut,
      // every control the check pressed doing nothing (custom-built sites, round 7, 2026-12-24). Other platforms only.
      // PRESERVE_OFF=leftRedoNoPress
      const pressLeft = /another page while we clicked/.test(String(info.interactions?.[prof]?.error || ''));
      // Where the press that led away is known, the layout is made again with every other press first: made without
      // presses, Anduril's copies came back on the right page but with the phone menu shut and the news tabs still
      // (custom-built sites, round 8, 2026-12-24). Up to three such presses; then without presses, as below.
      // PRESERVE_OFF=leftSkipPress
      const by = info.interactions?.[prof]?.leftBy, tried = skipPress[prof] || [];
      if (pressLeft && by && !tried.includes(by) && tried.length < 3 && left !== 'blank' && otherPlatform() && !ruleOff('leftSkipPress')) {
        info.errors.push(`${prof}: the page went to ${left} during capture when we pressed ${JSON.stringify(by.split('|').slice(1).join(' ').slice(0, 60))}; captured again without that press`);
        skipPress[prof] = [...tried, by]; again.add(prof); profs.push(prof); await ctx.close(); continue;
      }
      if (again.has(prof) && pressLeft && !noPress.has(prof) && left !== 'blank' && otherPlatform() && !ruleOff('leftRedoNoPress')) {
        info.errors.push(`${prof}: the page went to ${left} during capture again while we pressed; captured again without presses`);
        noPress.add(prof); profs.push(prof); await ctx.close(); continue;
      }
      info.errors.push(`${prof}: the page went to ${left} during capture${again.has(prof) ? '; saved as it was' : '; captured again'}`);
      // Never an empty page saved as the copy.
      if (again.has(prof) && left === 'blank') { await ctx.close(); await browser.close().catch(() => {}); throw new Error(`the page emptied itself in our browser each time it was opened (${prof}): the site sends automated browsers away; nothing was copied`); }
      if (!again.has(prof)) { again.add(prof); profs.push(prof); await ctx.close(); continue; }
    }
    // A refusal that arrived after the page did (a blocking app's "Access Denied" layer laid over the loaded store,
    // seconds in) is never saved as the copy either: one fresh try, then the capture stops with the reason.
    if (!ruleOff('lateWall') && (await page.evaluate(isBotWall).catch(() => false))) {
      if (again.has(prof)) { info.botWall = prof; await ctx.close(); await browser.close().catch(() => {}); throw new Error(BOT_WALL_MESSAGE); }
      info.errors.push(`${prof}: the site laid a refusal over its page during capture; captured again`); again.add(prof); profs.push(prof); await ctx.close(); continue;
    }
    // A page held in place late is let go too, just before it is saved: a site that changes pages by script freezes
    // its page as a change starts, pinning the whole page box to the window and shifting it up by how far the window
    // was scrolled (Anduril's PageView: position fixed, translate3d(0, -4330px, 0), after one of our presses on a
    // link), and nothing sets it back when the change is stopped. The desktop copy was saved so: it opened on its
    // footer and could not be scrolled, and the check found eight parts empty (round 11, 2026-12-26). Other platforms
    // only, as unholdPage. PRESERVE_OFF=heldLate.
    if (!ruleOff('heldLate')) { const u = await unholdPage(page).catch(() => ''); if (u) (info.unheldLate ||= {})[prof] = u; }
    if (!ruleOff('fixedLayers')) (info.fixedLayers ||= {})[prof] = await page.evaluate((sels) => {
      const st = document.createElement('style'); st.textContent = sels.join(',') + '{display:none!important}'; document.head.appendChild(st);
      const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
      let n = 0;
      for (const e of document.querySelectorAll('body *')) {
        if (getComputedStyle(e).position !== 'fixed' || !vis(e)) continue;
        const r = e.getBoundingClientRect(); if (r.width * r.height <= innerWidth * innerHeight * 0.3) continue;
        if (/popup|modal|klaviyo|newsletter|signup|subscribe|cookie|promo/i.test(e.className.toString() + ' ' + e.id) || e.querySelector('input[type=email]')) continue;
        e.setAttribute('data-pv-fixed', ''); n++;
      }
      st.remove(); return n;
    }, OVERLAY_SELECTORS).catch(() => 0);
    // Every recorded gallery back on its first slide, as recorded, just before the page is saved. Putting it back once
    // after the swipe test is not enough: a carousel still gliding after the drag (Flickity) keeps writing its own
    // position on the next frames, so Ela House's blog carousel was saved scrolled to its last slide (-3600 px) with
    // the first one still marked as shown.
    // Back where a visitor arrives before the page is saved and photographed. A widget that puts the cursor in its own
    // box (Xanadu's signup form, in the footer) scrolls the page to itself, which left the reference pictures of the
    // live page showing the footer, so every comparison of the first screen failed.
    // The tour of other window widths can make the site draw parts again too: a Framer site builds each part anew for
    // the width it is shown at, so back at this width they are new elements without our marks (billow.so's clouds
    // film lost what plays it, 2026-12-22). Marks are put back the same way as after the presses.
    if (!ruleOff('keepMarks')) await page.evaluate(noteMarks).catch(() => {});
    const galNoted = !ruleOff('keepMarks') && !ruleOff('galleryRebuilt') && await page.evaluate(noteGalleries).catch(() => 0);
    // Rows our recorders have moved go back to their first slide before the tour too, not only before the page is
    // saved: where a row stands at each width is part of what the tour writes down, and Murs du Temps' collection row,
    // left at its far end by a press on its arrow, was saved at its start with "-638px at 1024, -242px at 1488" beside
    // it, so the copy opened two items along at every width and a drag had nowhere to go (Shopify held-back set,
    // 2026-12-27). Other platforms. PRESERVE_OFF=swiperFirstBeforeWidths
    if (otherPlatform() && !ruleOff('swiperFirstSlide') && !ruleOff('swiperFirstBeforeWidths')) await page.evaluate((off) => { window.__pvNoSwMarks = off; }, ruleOff('swiperMarksAgree')).then(() => page.evaluate(swipersToFirst)).catch(() => 0);
    if (otherPlatform() && !ruleOff('widthWaiters')) (info.widthWaiters ||= {})[prof] = await widthWaiters(page, prof).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (otherPlatform() && !ruleOff('quietCaptchas')) await page.evaluate(quietCaptchas).catch(() => 0);   // (so the widths are read without it too)
    if (!ruleOff('widthSizes')) (info.widthSizes ||= {})[prof] = await widthSizes(page, prof).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    if (galNoted) { const k = await page.evaluate(dropRebuiltGalleries).catch(() => 0); if (k) (info.galleriesRebuilt ||= {})[prof] = k; }
    if (!ruleOff('keepMarks')) (info.keepMarks ||= {})[prof + 'Widths'] = await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // Last, as the tour of widths above redraws such a site's parts again: what it put in would be gone. Our marks are
    // put back before the other widths' parts go in, as these change where the page's parts sit among their siblings.
    if (!ruleOff('widthVariants') && prof !== 'mobile') {
      if (!ruleOff('keepMarks')) await page.evaluate(noteMarks).catch(() => {});
      (info.widthVariants ||= {})[prof] = await widthVariants(page, prof, { beforePut: async () => { if (!ruleOff('keepMarks')) (info.keepMarks ||= {})[prof + 'Variants'] = await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch((e) => ({ error: String(e.message).split('\n')[0] })); } }).catch((e) => ({ error: String(e.message).split('\n')[0] }));
      // (The other-widths pass changes the window's width too, and puts the marks back itself only when it has
      // something to write. Where it found nothing they stayed off whatever the site had drawn again meanwhile:
      // Little Cup Coffee's Instagram row is thrown away and drawn afresh a tenth of a second after every change of
      // width, so its scroll marks and its films' marks, put back once after the pass before, were lost for good,
      // and the copy's arrows did nothing and its films stood still (Shopify working set, 2026-12-23). Put back here
      // whenever they have not been. Not Squarespace until a site check there. PRESERVE_OFF=keepMarksAfterVariants)
      if (otherPlatform() && !ruleOff('keepMarks') && !ruleOff('keepMarksAfterVariants')) { await sleep(300); const km = (await page.evaluate(() => !!window.__pvMarks).catch(() => false)) ? await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch(() => null) : null; if (km && km.gone) (info.keepMarks ||= {})[prof + 'AfterVariants'] = km; }
    }
    // The site can draw its own parts again after this too (Framer, once more at the last change of width), taking a
    // part's "other widths" mark with it: Billow's copy then showed its 1440 picture label beside the 1024 one. Noted
    // here, put back just before the page is saved.
    if (otherPlatform() && !ruleOff('posterFilms') && process.env.PRESERVE_INTERACT !== '0' && !ruleOff('interactions')) { const pf = await posterFilms(page, prof).catch(() => null); if (pf && pf.tried) { (info.posterFilms ||= {})[prof] = { tried: pf.tried, kept: pf.n }; for (const u of pf.urls) emptied.add(u); } }
    { const sp = await page.evaluate(putSpacers).catch(() => 0); if (sp) (info.restSpacers ||= {})[prof] = sp; }
    const keepVariantMarks = !ruleOff('widthVariants') && !ruleOff('keepMarks') && prof !== 'mobile' && info.widthVariants?.[prof] > 0;
    if (keepVariantMarks) await page.evaluate(noteMarks).catch(() => {});
    if (!ruleOff('embedStandIns')) await embedStandIns(page).catch(() => []);
    await page.evaluate(fitShapes).catch(() => 0);
    if (!ruleOff('textShapes')) { const ts = await page.evaluate(restoreTextShapes).catch(() => 0); if (ts) (info.textShapes ||= {})[prof] = ts; }
    if (!ruleOff('selfHeightOffsets')) { const sh = await page.evaluate(markSelfHeight).catch(() => 0); if (sh) (info.selfHeight ||= {})[prof] = sh; }
    if (!ruleOff('wsFullMeasured')) { const wf = await page.evaluate(wsFullAtSave).catch(() => 0); if (wf) (info.wsFull ||= {})[prof] = wf; }
    if (otherPlatform() && !ruleOff('waitingPictures')) { const wp = await loadWaitingPictures(page); if (wp.asked || wp.error) (info.waitingPictures ||= {})[prof] = wp; }
    const yEnd = await page.evaluate((y) => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); const was = scrollY; if (Math.abs(was - y) > 2) scrollTo(0, y); return was; }, yStart).catch(() => yStart);
    if (Math.abs(yEnd - yStart) > 2) { info.errors.push(`${prof}: the page had scrolled itself to ${Math.round(yEnd)} during capture; put back`); await sleep(800); }
    // After every change of the window's width above, and as late as can be: a carousel makes its copies a moment
    // after the window has settled (see dropMarkCopies).
    if (!ruleOff('galleryMarkCopies')) { const mc = await page.evaluate(dropMarkCopies).catch(() => 0); if (mc) (info.galleryMarkCopies ||= {})[prof] = mc; }
    // (A window one of our presses asked for can come up long after it: Hikeep's fourth "shop the look" window waits for
    // its product to load, opened once the recorder had ended, and the phone copy was saved with it over the whole page,
    // locked. Shopify working set, 2027-01-02. PRESERVE_OFF=leftDialogsAtSave)
    if (otherPlatform() && !ruleOff('leftDialogs') && !ruleOff('leftDialogsAtSave')) { const ld = await shutLeftDialogs(page).catch(() => 0) + await page.evaluate(restDialogs).catch(() => 0); if (ld) (info.leftDialogsAtSave ||= {})[prof] = ld; }
    if (!ruleOff('restClasses')) (info.restClasses ||= {})[prof] = await page.evaluate(putRest).catch(() => 0);
    await page.evaluate(putSpacers).catch(() => 0);
    if (otherPlatform() && !ruleOff('playButtons')) { const pb = await page.evaluate(putPlayButtons).catch(() => 0); if (pb) (info.playButtons ||= {})[prof] = pb; }
    if (otherPlatform() && !ruleOff('currentAtSave')) { const pc = await page.evaluate(putCurrent).catch(() => 0); if (pc) (info.currentAtSave ||= {})[prof] = pc; }
    if (!ruleOff('galleryArrowsRest')) { if (ruleOff('galleryArrowsStart')) await page.evaluate(() => { window.__pvNoArrow0 = 1; }).catch(() => {}); const ar = await page.evaluate(putArrowsRest).catch(() => 0); if (ar) (info.galleryArrowsRest ||= {})[prof] = ar; }
    if (!ruleOff('unlockRoot')) { const u = await page.evaluate(unlockRoot).catch(() => 0); if (u) (info.unlockRoot ||= {})[prof] = u; }
    await lockTop();
    // (After any lock is off: a locked page has its own settings on the root. Phone copies. PRESERVE_OFF=bodyFlow.
    // Every platform since 2026-12-23: a Squarespace page with body{overflow-x:hidden;overflow-y:auto} in its custom
    // CSS had its scroll-driven block animations frozen in the phone copy, the body having become a box that never
    // scrolls; PRESERVE_OFF=bodyFlowAll puts it back to other platforms only.)
    if (marksBodyFlow(prof)) { const bf = await page.evaluate(noteBodyFlow).catch(() => false); if (bf) (info.bodyFlow ||= {})[prof] = 1; }
    // Put back and saved in one go: a slideshow still playing on the site's own timer (Ela House's) could otherwise move
    // on, or have a slide out of the page, in the moment between the two.
    if (otherPlatform() && !ruleOff('widthVars')) await page.evaluate(putWidthVars).catch(() => 0);
    if (otherPlatform() && !ruleOff('barRoom')) { const r = await barRoom(page).catch(() => 0); if (r) (info.barRoom ||= {})[prof] = r; }
    // Names a scroll switch leaves out that the part carries only at the very top (scrollSpy, spyTopOnlyNames): off as the page is saved.
    // A window of the site's own that a recorded press of ours opens is not dropped as a marketing pop-up (see
    // keepOwnLayers). Not on Squarespace until a site check. PRESERVE_OFF=ownLayersKept
    if (otherPlatform() && !ruleOff('ownLayersKept')) { const kept = await page.evaluate(keepOwnLayers, [true, false, !ruleOff('ownLayerByPress'), !ruleOff('promoAtRestStays'), !ruleOff('frameWindowsOut')]).catch(() => 0); if (kept) (info.ownLayersKept ||= {})[prof] = kept; }
    await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-spyoff]')) { if (scrollY <= 2) for (const t of e.getAttribute('data-preserve-spyoff').split(' ')) e.classList.remove(t); e.removeAttribute('data-preserve-spyoff'); } }).catch(() => {});
    // Saved with the pointer on nothing (see widthSizes): no part is saved as it looks while pointed at.
    if (prof !== 'mobile' && otherPlatform() && !ruleOff('pointerOffPage')) { await parkPointer(page); await sleep(400); const un = await unstickPointerMarks(page); if (un) (info.pointerMarks ||= {})[prof] = un; }
    if (otherPlatform() && !ruleOff('autoRowsHome')) { const wh = await rowsHome(page); if (wh) (info.rowsHome ||= {})[prof] = wh; }
    // Where the direction recorder found that a jump to the top leaves a part away (walkTop, above), the top is come
    // to as a visitor comes to it before the page is saved and photographed: the steps since have jumped there again.
    if (info.scrollDirection?.[prof]?.walkTop) await page.evaluate(async () => { const f = () => new Promise((r) => requestAnimationFrame(r)); const y1 = Math.min(600, Math.max(0, document.documentElement.scrollHeight - innerHeight)); for (let y = 100; y <= y1; y += 100) { scrollTo(0, y); await f(); await f(); } await new Promise((r) => setTimeout(r, 300)); for (let y = y1 - 50; y >= 0; y -= 50) { scrollTo(0, y); await f(); await f(); } scrollTo(0, 0); await new Promise((r) => setTimeout(r, 700)); }).catch(() => {});
    if (otherPlatform() && !ruleOff('emptiedVideos')) { const ev = await page.evaluate(fillEmptiedVideos, [!ruleOff('likePlayedFilms'), otherPlatform() && !ruleOff('playedAddressFirst')]).catch(() => []); if (ev.length) { (info.emptiedVideos ||= {})[prof] = ev.length; for (const u of ev) emptied.add(u); } }
    if (otherPlatform() && !ruleOff('hoverVideos')) await page.evaluate(settleHoverVideos, [!ruleOff('playedSrcKept'), !ruleOff('playedSrcRefill'), !ruleOff('lateFilmsPlay')]).catch(() => 0);
    // (After the line above: a film the site's code holds still on a phone loses its "autoplay" there, and a film that
    // still carried it was passed over here. Mini Mad Things' nine phone play buttons stayed dead for that, 2026-12-24.)
    if (ruleOff('playButtonShown')) await page.evaluate(() => { window.__pvNoPlayShown = 1; }).catch(() => {});
    if (ruleOff('playButtonKin')) await page.evaluate(() => { window.__pvNoPlayKin = 1; }).catch(() => {});
    if (ruleOff('playButtonOther')) await page.evaluate(() => { window.__pvNoPlayOther = 1; }).catch(() => {});
    if (otherPlatform() && !ruleOff('playButtonFilms')) { const pb = await page.evaluate(markPlayButtons).catch(() => []); if (pb.length) { (info.playButtons ||= {})[prof] = pb.length; for (const u of pb) emptied.add(u); } }
    if (serverHtml) await page.evaluate(noteCountedNumbers, serverHtml).catch(() => {});
    if (!ruleOff('countUps')) { const cu = await page.evaluate(noteCountUps, otherPlatform() && !ruleOff('countNotPager')).catch(() => 0); if (cu) (info.countUps ||= {})[prof] = cu; }
    if (serverHtml && otherPlatform()) { const sp = await page.evaluate(noteSplitText, serverHtml).catch(() => 0); if (sp) (info.splitText ||= {})[prof] = sp; }
    if (keepVariantMarks) (info.keepMarks ||= {})[prof + 'Saved'] = await page.evaluate(restoreMarks, [!ruleOff('redrawKeepsNew'), !ruleOff('marksOverCopies')]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
    // A film that starts itself with no sound has that written in the page (React sets "muted" as a setting only, and
    // a framework drawing the film again after we marked it leaves it so): without it the copy's browser won't start it,
    // and Hadrian's hero film stood blank (round 4, 2026-12-23). PRESERVE_OFF=mutedWritten
    if (otherPlatform() && !ruleOff('mutedWritten')) { const mw = await page.evaluate(writeMuted).catch(() => 0); if (mw) (info.mutedWritten ||= {})[prof] = mw; }
    // (And once more as the page is saved: putting pressed parts back home can write a part's look from before its
    // opening ended, as Petra Labs' Framer headline was, at 0.001, on a full capture though not on the step alone.)
    if (otherPlatform() && !ruleOff('openingsAtEnd')) { await page.evaluate(([off, each]) => { window.__pvNoOpenSameDepth = off; window.__pvNoOpenOneEach = each; }, [ruleOff('openingsSameDepth'), ruleOff('openingsOneEach')]).catch(() => {}); const oe = await page.evaluate(openingsAtEnd, [ruleOff('introJsMove'), !ruleOff('openingsInlineEnd'), !ruleOff('openingsNotTimed')]).catch(() => 0); if (oe) (info.openingsAtEnd ||= {})[prof] = oe; }
    if (otherPlatform() && !ruleOff('swiperFirstSlide')) { const sf = await page.evaluate(swipersToFirst).catch(() => 0); if (sf) (info.swipersToFirst ||= {})[prof] = sf; }
    if (info.rowPlaces?.[prof]) info.rowPlaces[prof].kept = await markRowPlaces(page);
    if (otherPlatform() && !ruleOff('hoverMarksOff')) { const hm = await hoverMarksOff(page).catch(() => 0); if (hm) (info.hoverMarksOff ||= {})[prof] = hm; }
    if (info.lazySlides?.[prof]?.length) (info.lazySlidesFilled ||= {})[prof] = await fillSlides(page);
    if (otherPlatform() && !ruleOff('quietCaptchas')) { const qc = await page.evaluate(quietCaptchas).catch(() => 0); if (qc) (info.quietCaptchas ||= {})[prof] = qc; }
    // (A lock on the page that is back is taken off in the same instant as the page is saved, so that nothing comes
    // after it. Rosie Ray's review app, whose photo window a press had opened, wrote its "window open" class on <body>
    // again after unlockRoot above, and neither copy could be scrolled; 2027-01-02. PRESERVE_OFF=unlockAtSave)
    fs.writeFileSync(path.join(outDir, `rendered-${prof}.html`), await page.evaluate(`(() => { try { (${PUT_BACK_TAPS})(); } catch {} ${!ruleOff('scriptRunAnims') ? `try { (${noteScriptRun})(); } catch {}` : ''} for (const h of Object.values(window.__pvHome || {})) { try { h(); } catch {} } ${otherPlatform() && !ruleOff('unlockRoot') && !ruleOff('unlockAtSave') ? `try { if ((window.__pvLockedAgain = (${unlockRoot})())) (${dropLockTop})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('filmControlsRest') ? `try { (${filmBarsRest})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('loadMarksAgain') ? `try { (${loadMarksAgain})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('frameLoadMarks') ? `try { (${frameLoadMarks})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('swiperFirstSlide') && !ruleOff('swiperMarksAgree') ? `try { (${swiperMarksAtStart})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('galleryOneMark') ? `try { (${galleryOneMark})(); } catch {}` : ''} ${!ruleOff('galleryArrowsRest') && !ruleOff('galleryArrowsLate') ? `try { (${putArrowsRest})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('openingsAtEnd') && !ruleOff('openingsInlineEnd') ? `try { (${openingsAtEnd})(${JSON.stringify([ruleOff('introJsMove'), true, !ruleOff('openingsNotTimed')])}); } catch {}` : ''} ${otherPlatform() ? `try { (${keepInParagraphs})(); } catch {}` : ''} ${otherPlatform() && !ruleOff('swiperSeenArrow') ? 'window.__pvSeenArrow = 1;' : ''}${otherPlatform() && !ruleOff('nativeSwiperRow') ? ' window.__pvNativeRow = 1;' : ''}${otherPlatform() && !ruleOff('swiperTogether') ? ' window.__pvSwTogether = 1;' : ''}${otherPlatform() && !ruleOff('swiperInsides') ? ' window.__pvSwInsides = 1;' : ''}${!ruleOff('swiperSharedArrows') ? ' window.__pvSharedArrows = 1;' : ''}${!ruleOff('swiperGroups') ? ' window.__pvSwGroup = 1;' : ''}${otherPlatform() && !ruleOff('swiperGapText') ? ' window.__pvSwGapText = 1;' : ''}${otherPlatform() && !ruleOff('swiperFits') ? ' window.__pvSwFits = 1;' : ''}${otherPlatform() && !ruleOff('swiperPairs') ? ' window.__pvSwPairs = 1;' : ''} try { (${HOVER_MARKS_OFF})(); } catch {} return (${snapshotDom})(); })()`));
    // Reference shots with marketing overlays hidden, to compare copies against.
    { const u = await page.evaluate(() => window.__pvLockedAgain || 0).catch(() => 0); if (u) (info.unlockAtSave ||= {})[prof] = u; }
    await addStyle(page, OVERLAY_HIDE_CSS);
    await sleep(300);
    await page.screenshot({ path: path.join(outDir, `ref-${prof}.png`) });
    await fullPageShot(page, { path: path.join(outDir, `ref-full-${prof}.png`), still: true }).catch(() => {});
    await fontSamples(page, outDir, info);
    if (prof === 'desktop') {
      Object.assign(info, await page.evaluate(() => ({
        scripts: [...document.scripts].filter((s) => s.src).map((s) => s.src),
        inlineScripts: [...document.scripts].filter((s) => !s.src).map((s) => (s.type || '') + ' | ' + s.textContent.trim().slice(0, 160)),
        generator: document.querySelector('meta[name=generator]')?.content || '',
        overlaysFound: [...document.querySelectorAll('.sqs-announcement-bar-dropzone *, .sqs-popup-overlay, .sqs-cookie-banner-v2, #sqs-cookie-banner, .sqs-announcement-bar')].map((e) => e.className).slice(0, 10),
        templateHints: [...document.body.classList].slice(0, 40),
      })));
    }
    await ctx.close();
  }

  // Fetch the largest version of every Squarespace CDN image so copies can make their own sizes.
  const ctx = fetchCtx;
  const imgBases = new Set(Object.keys(manifest).filter((u) => /images\.squarespace-cdn\.com|static1\.squarespace\.com\/static\/.+\.(jpe?g|png|webp|gif)/i.test(u)).map((u) => u.split('?')[0]));
  // Also images referenced in the HTML but never requested (lazy or responsive variants).
  for (const f of ['server.html', 'rendered-desktop.html', 'rendered-mobile.html']) {
    const p = path.join(outDir, f);
    if (!fs.existsSync(p)) continue;
    for (const m of fs.readFileSync(p, 'utf8').matchAll(/https?:\/\/images\.squarespace-cdn\.com\/[^"'\s?)&,]+/g)) imgBases.add(m[0]);
  }
  for (const base of imgBases) {
    const key = 'orig:' + base;
    if (manifest[key]) continue;
    try {
      const r = await ctx.request.get(base + '?format=2500w', { timeout: 30000 });
      if (!r.ok()) continue;
      const body = await r.body();
      const file = hash(key);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[key] = { status: 200, ct: r.headers()['content-type'] || '', file, size: body.length, type: 'image-original' };
    } catch {}
  }
  // Squarespace video blocks and background videos, as plain files (see video.mjs).
  info.videos = await captureVideos(outDir, manifest, ctx.request, videos);
  // Films streamed in pieces, as plain files (video.mjs streamVideos).
  if (!ruleOff('streamVideos')) { const sv = await streamVideos(outDir, manifest, ctx.request).catch((e) => [{ ok: false, error: String(e.message || e).slice(0, 200) }]); if (sv.length) info.streamVideos = sv; }
  // Films whose address was put back (fillEmptiedVideos) and that the page never asked for while it was captured:
  // fetched now, so the copy has them. At most twelve, and none over the size a whole file may have; the rest keep
  // their address and stay empty boxes of the same size.
  { let n = 0;
    for (const u of emptied) {
      if (manifest[u] || n >= 12) continue; n++;
      try {
        const r = await ctx.request.get(u, { timeout: 120000 }); if (r.status() !== 200) continue;
        const body = await r.body(); if (!body.length || body.length > WHOLE_MAX_BYTES) continue;
        const file = hash(u); fs.writeFileSync(path.join(outDir, 'raw', file), body);
        manifest[u] = { status: 200, ct: r.headers()['content-type'] || 'video/mp4', file, size: body.length, type: 'media' };
      } catch { /* left as it is */ }
    }
    if (emptied.size) info.emptiedVideosFetched = n; }
  info.wholeFiles = await wholeFiles(outDir, manifest, ctx.request);
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  clearInterval(stepTick); info.stepAt = stepAt;
  fs.writeFileSync(path.join(outDir, 'capture-info.json'), JSON.stringify(info, null, 1));
  return { manifest, info };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [url, out] = process.argv.slice(2);
  const { manifest, info } = await capture(url, out);
  console.log(Object.keys(manifest).length, 'resources;', info.status, info.finalUrl, info.errors.slice(0, 3));
}
