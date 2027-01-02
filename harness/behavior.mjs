// What a page DOES, block by block, so the check can hold the copy to the live page on behavior and not only on how it
// looks while idle (plan "A more robust Preserve quality check", step 2; Jeremy approved 2026-11-11). Every miss in his
// spot-checks was behavior: a drag gallery (Sunnie), animated GIF letters flattened (Potted Plant), a glow following the
// mouse (Backbipoc), film grain, hero videos playing behind their still (Gather, Colorize), scroll-linked effects
// (Naughty Nancy, State of Sage, Andamiro's header). probeMotion only watches parts that move by themselves with the
// mouse parked; this probe also hovers, drags and scrolls, the same gestures on the live page and on the copy, and asks
// "did this block change?" rather than "how many pixels differ?".
//
// Returned per page (keys are block ids from __preserveAnchor, sections as section:<id>, the header as el:header):
//   animated  { block: n }      pictures with more than one frame (GIF, WebP, AVIF), read from the files themselves
//   videos    [{ at, playing, hiddenBy }]   a playing video that a picture sits over (copy only; live can't play H.264)
//   hover     { block: frac }   largest share of the block that changed while the mouse swept over the screen (desktop)
//   drag      { block: { idle, dragged } }  carousels/strips: change from a drag vs. change from waiting as long
//   followers n                small things that follow the mouse (desktop), left out of the hover pictures
//   back      { key: [r, g, b, height] }    sections: the plain backdrop colour while the section is in view, and how tall the section is
//   scroll    { key: { idle, scrolled } }   sections and the header: change after scrolling, lined up on the section
import sharp from 'sharp';
import { PNG } from 'pngjs';
import { PROFILES, sleep, OVERLAY_SELECTORS, markPromos, OVERLAY_HIDE_CSS, hideOverlays, copyOnly, otherPlatform, addStyle, gotoSteady } from './lib.mjs';
import { ruleOff } from './rules.mjs';
import { probeScrollArrows } from './scrollers.mjs';
import { ANCHOR } from './check.mjs';
import { recordCompareDrag } from './compare-drag.mjs';
import { probeHeaderMenus, lostHeaderMenus, strayHeaderMenus, mixedHeaderMenus, shiftedHeaderMenus, bareBehind } from './header-menus.mjs';

// Video players and Squarespace's video backgrounds (the resize check leaves the same ones out).
export const VIDEO_SELECTOR = 'video, .video-player, .sqs-video-background, .sqs-video-background-native, .ps-video-background, .ps-video-background-native, [data-config-video], [data-config-native-video], [data-config-video-background]';
export const SCREENS = 3;             // screens hovered (desktop), as probeMotion watches
const HOVER_AGAIN = 8;                // parts pointed at again in the copy (hoverAgain)
const HOVER_GRID = [4, 6];            // rows x columns the mouse visits on each screen
const MAX_IMAGES = 80, MAX_DRAG = 5, MAX_SECTIONS = 14, MAX_BACKS = 16;
const PX = 48;                        // a pixel counts as changed past this sum of channel differences (probeMotion's)

// Share of a rectangle (in a screenshot's pixels) that changed between two screenshots; b may be offset by (dx, dy).
function changed(a, b, r, dx = 0, dy = 0) {
  let n = 0, c = 0;
  for (let y = Math.max(0, r.y); y < Math.min(a.height, r.y + r.h); y += 2) {
    const yb = y + dy; if (yb < 0 || yb >= b.height) continue;
    for (let x = Math.max(0, r.x); x < Math.min(a.width, r.x + r.w); x += 2) {
      const xb = x + dx; if (xb < 0 || xb >= b.width) continue;
      const i = (y * a.width + x) * 4, j = (yb * b.width + xb) * 4;
      n++; if (Math.abs(a.data[i] - b.data[j]) + Math.abs(a.data[i + 1] - b.data[j + 1]) + Math.abs(a.data[i + 2] - b.data[j + 2]) > PX) c++;
    }
  }
  return n ? c / n : 0;
}
// In the window's own units, as every box measured here is: a phone's picture is otherwise three times as wide as the
// window (its screen's pixel density), so on phones each block's box picked out the wrong part of the picture and a
// scroll moved the picture three times further than the box allowed for (Colorize, 2026-11-28: a still sign-up section
// read as 56% changed by the scroll).
const shot = async (page) => PNG.sync.read(await page.screenshot({ scale: 'css' }));
// The plain colour behind a rectangle of a screenshot, read down its two side edges where a section shows its backdrop
// and little else: [r, g, b] when nearly every point there is one colour, null when the edges show a picture, a
// gradient or anything else that is not one colour. Exported for its test.
export function flatColour(png, r) {
  const pts = [];
  for (const x of [r.x + 4, r.x + r.w - 5]) for (let y = r.y + 4; y < r.y + r.h - 4; y += 6) {
    if (x < 0 || x >= png.width || y < 0 || y >= png.height) continue;
    const i = (y * png.width + x) * 4; pts.push([png.data[i], png.data[i + 1], png.data[i + 2]]);
  }
  if (pts.length < 12) return null;
  const mid = [0, 1, 2].map((c) => pts.map((p) => p[c]).sort((m, n) => m - n)[pts.length >> 1]);
  const near = pts.filter((p) => Math.abs(p[0] - mid[0]) + Math.abs(p[1] - mid[1]) + Math.abs(p[2] - mid[2]) <= 24).length;
  return near >= pts.length * 0.92 ? mid : null;
}
const colourGap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const r3 = (v) => +v.toFixed(3);

// Leaf blocks on screen (as probeMotion picks them), in viewport pixels.
const blocksOnScreen = (page) => page.evaluate(() => {
  const sel = '[id^="block-"],[data-block-id]';
  const els = [], nth = {}; // some builders give several parts the same name: which of them this is
  const out = [...document.querySelectorAll(sel)].filter((b) => !b.querySelector(sel)).map((b) => {
    const nm = b.id || b.getAttribute('data-block-id'), n = nth[nm] = (nth[nm] ?? -1) + 1;
    const r = b.getBoundingClientRect();
    const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
    if (x1 - x0 < 24 || y1 - y0 < 24) return null;
    els.push(b);
    return { id: window.__preserveAnchor(b).blockId, at: window.__preserveAnchor(b), x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0), l: r.left, t: r.top, n };
  }).filter(Boolean);
  window.__pvBlocksSeen = els;
  return out;
});
// Where each of those blocks sits in the page's layout, in window pixels: by the boxes it is laid out in, so a block
// a hover lifts or tilts (a transform) stays where it was, and only a block the page itself moved reads as moved.
const blockTops = (page) => page.evaluate(() => (window.__pvBlocksSeen || []).map((e) => { let y = 0; for (let a = e; a; a = a.offsetParent) y += a.offsetTop; return y - scrollY; }));

// One playing film's state, read in the page (probeBehavior's film pass): where it is, whether it plays, and the
// picture that sits over it, if one does.
export async function videoState([i, own]) {
  const el = document.querySelector(`video[data-pv-vid="${i}"]`);
  const t0 = +el.dataset.pvT0;
  const r = el.getBoundingClientRect(), area = r.width * r.height;
  let hiddenBy = null;
  // Elements over the video's middle, topmost first: a picture (img, or a box with a background picture) that
  // covers at least half the video and is drawn hides it. Text over a hero video does not.
  // A film that lets presses through (pointer-events none) is not in that list, so what lies UNDER it would read
  // as over it: Premiata's hero film sits above its stand-in picture and was called hidden (Shopify working set,
  // 2026-12-23). It takes the pointer while the list is read. PRESERVE_OFF=filmTakesPointer
  const pe = own ? el.style.getPropertyValue('pointer-events') : null, pp = own ? el.style.getPropertyPriority('pointer-events') : '';
  if (own) el.style.setProperty('pointer-events', 'auto', 'important');
  const over = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (own) { if (pe) el.style.setProperty('pointer-events', pe, pp); else el.style.removeProperty('pointer-events'); }
  for (const e of over) {
    if (e === el || e.contains(el)) break;
    const s = getComputedStyle(e), er = e.getBoundingClientRect();
    let o = 1; for (let a = e; a; a = a.parentElement) o *= +getComputedStyle(a).opacity;
    const pic = e.tagName === 'IMG' || e.tagName === 'PICTURE' || (s.backgroundImage && s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage));
    if (pic && o > 0.5 && s.visibility !== 'hidden' && er.width * er.height >= area * 0.5) { hiddenBy = (e.className?.toString() || e.tagName).slice(0, 60); break; }
  }
  // An address that only ever worked in the tab that made it (blob:), with no file beside it: this video can never
  // play in the copy, whatever the live page does. (One the page made itself in this tab has loaded something.)
  const dead = /^blob:/.test(el.getAttribute("src") || "") && el.readyState === 0 && (el.networkState === 3 || !!el.error) && !el.querySelector('source[src]:not([src^="blob:"]),source[data-pv-src]');
  // Paused beside the window, on a slide that is not the one shown, after it has played: its slideshow has moved on.
  const aside = el.paused && (r.right <= 2 || r.left >= innerWidth - 2) && el.currentTime > 0.3 && el.played.length > 0 && el.readyState >= 2;
  return { at: window.__preserveAnchor(el), playing: !el.paused && el.currentTime > t0 + 0.3, hiddenBy, ...(dead ? { dead: 1 } : {}), ...(aside ? { aside: 1 } : {}) };
}

export async function probeBehavior(browser, url, profileName, { isCopy = false } = {}) {
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true });
  if (isCopy) await copyOnly(ctx);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  const out = { animated: {}, videos: [], hover: {}, drag: {}, arrows: {}, scroll: {}, back: {}, at: {} };
  const remember = (at) => { if (at?.blockId && !out.at[at.blockId]) out.at[at.blockId] = at; };
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (!isCopy) {
      await page.evaluate(markPromos).catch(() => 0);
      await hideOverlays(page).catch(() => {});
    }
    // Jumps, not smooth scrolling (some sites set it), so a section is measured where the page says it is; and no text
    // selection, which a mouse drag would otherwise paint blue.
    await addStyle(page, 'html,body{scroll-behavior:auto!important} *{user-select:none!important;-webkit-user-select:none!important}');
    await page.mouse.move(0, 0);
    // The header as the page opens: how many of its links, buttons and marks are drawn in the window. Contourkin's phone
    // copy opened with its header slid away, menu and all, and passed: the pictures differ by one thin white band, and
    // a menu button that is out of the window is not one the copy fails to open (Shopify working set, 2026-12-28).
    // Read before the page has moved at all: brought back up in one jump, the live header stays away too.
    // Not Squarespace until a site check there. PRESERVE_OFF=topBarMissing
    // And when none is drawn yet, read again once the header's own opening has played (up to five seconds, the page
    // still unmoved): Oscar Health fades its header in 1.3 s after it opens, on the live page and in the copy alike, and
    // the copy, served in an instant, was read before it had begun (custom-built sites, held back, 2026-12-30).
    // PRESERVE_OFF=topBarOpening
    const topNow = () => page.evaluate(() => {
      let n = 0, best = null; const seen = new Set();
      for (const h of document.querySelectorAll('header,#header,.header,[role="banner"]')) for (const e of h.querySelectorAll('a,button,summary,[role="button"],img,svg')) {
        if (seen.has(e)) continue; seen.add(e); const b = e.getBoundingClientRect();
        if (b.width < 8 || b.height < 8 || b.bottom < 8 || b.top > 240 || b.right < 4 || b.left > innerWidth - 4 || e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false) continue;
        n++; best ||= h;
      }
      return { n, at: best && window.__preserveAnchor ? window.__preserveAnchor(best) : null };
    }).catch(() => null);
    if (otherPlatform() && !ruleOff('topBarMissing')) {
      out.atTop = await topNow();
      if (out.atTop && !out.atTop.n && !ruleOff('topBarOpening')) {
        const until = await page.evaluate(() => { let end = 0; for (const h of document.querySelectorAll('header,#header,.header,[role="banner"]')) for (const e of [h, ...h.querySelectorAll('*')]) for (const a of e.getAnimations?.() || []) { const t = a.effect?.getComputedTiming?.(); if (t && Number.isFinite(t.endTime) && a.playState !== 'finished') end = Math.max(end, t.endTime - (a.currentTime || 0)); } return end; }).catch(() => 0);
        if (until > 0) { await sleep(Math.min(5000, until + 200)); out.atTop = (await topNow()) || out.atTop; }
      }
    }
    const vh = await page.evaluate(() => innerHeight), vw = await page.evaluate(() => innerWidth);
    // Through the page once, so lazy pictures load and entrance animations have run before anything is compared.
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await sleep(300); }
    await page.evaluate(() => scrollTo(0, 0)); await sleep(1200);
    // Whether a layer pinned to the window covers its middle (a window opened over the page), read now and again before
    // the scroll test below.
    const covered = () => page.evaluate(() => {
      let n = 0;
      for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.4], [0.7, 0.4], [0.3, 0.7], [0.7, 0.7]]) {
        for (let e = document.elementFromPoint(innerWidth * fx, innerHeight * fy); e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
          if (e.matches('header,#header,.header')) break;
          if (getComputedStyle(e).position === 'fixed') { const r = e.getBoundingClientRect(); if (r.width * r.height > innerWidth * innerHeight * 0.15) n++; break; }
        }
      }
      return n >= 3;
    }).catch(() => false);
    const covered0 = await covered();

    // 1. Pictures with more than one frame, counted from the files (a flattened GIF has the same picture, one frame).
    const imgs = await page.evaluate((max) => [...document.querySelectorAll('img')].filter((i) => { const r = i.getBoundingClientRect(); return r.width >= 24 && r.height >= 24 && (i.currentSrc || i.src); })
      .slice(0, max).map((i) => ({ src: i.currentSrc || i.src, at: window.__preserveAnchor(i) })), MAX_IMAGES);
    const frames = new Map();
    for (const { src } of imgs) {
      if (frames.has(src) || !/^https?:/.test(src)) continue;
      frames.set(src, 1);
      try {
        const res = await ctx.request.get(src, { timeout: 15000 });
        const ct = res.headers()['content-type'] || '';
        if (res.ok() && /gif|webp|avif|png/.test(ct + src)) frames.set(src, (await sharp(await res.body(), { animated: true }).metadata()).pages || 1);
      } catch { /* unreadable: counted as one frame */ }
    }
    for (const { src, at } of imgs) if ((frames.get(src) || 1) > 1) { out.animated[at.blockId] = (out.animated[at.blockId] || 0) + 1; remember(at); }

    // 2. Videos: playing, and whether a picture sits over the middle of one (a fallback still never hidden).
    // (Six films are looked at. Taken in page order, a part with many films used every look: Mini Mad Things' copy
    // holds seven films in its row of shoppable cards, the live page fewer there (it builds each on a press), so the
    // live look reached the collage further down and the copy's never did: "a video plays in the collage on the live
    // page, not in the copy" on four copies running, while all five collage films play in the copy (Shopify round 5,
    // 2026-12-26). The first film of each part of the page is looked at before any part's second. Other platforms.
    // PRESERVE_OFF=filmsPerPart)
    const vids = await page.evaluate((spread) => { const all = [...document.querySelectorAll('video')].map((v, i) => { const r = v.getBoundingClientRect(); v.dataset.pvVid = i; return r.width >= 50 && r.height >= 50 ? i : null; }).filter((i) => i != null);
      if (!spread || !window.__preserveAnchor) return all;
      const n = new Map(), rank = new Map();
      for (const i of all) { let k = ''; try { k = window.__preserveAnchor(document.querySelector(`video[data-pv-vid="${i}"]`)).blockId || ''; } catch { /* no anchor: its own part */ } const c = n.get(k) || 0; n.set(k, c + 1); rank.set(i, c); }
      return all.slice().sort((x, y) => rank.get(x) - rank.get(y) || x - y); }, otherPlatform() && !ruleOff('filmsPerPart'));
    for (const i of vids.slice(0, 6)) {
      const box = await page.evaluate(async (i) => {
        const el = document.querySelector(`video[data-pv-vid="${i}"]`); el.scrollIntoView({ block: 'center' });
        await new Promise((s) => setTimeout(s, 600));
        el.dataset.pvT0 = el.currentTime;
        const r = el.getBoundingClientRect();
        return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), w: Math.round(Math.min(r.width, innerWidth)), h: Math.round(Math.min(r.height, innerHeight)) };
      }, i).catch(() => null);
      if (!box) continue;
      const s0 = await shot(page); await sleep(1200); const s1 = await shot(page);
      const v = await page.evaluate(videoState, [i, !ruleOff('filmTakesPointer')]).catch(() => null);
      if (!v) continue;
      // A film the page starts only once it comes into view (a theme's own watcher, the file fetched then) can need
      // longer than this look gives it, and how long differs from one visit to the next: Yellowbox's four phone films
      // read playing/not playing differently on the live page and the copy while all of them play on both (Shopify
      // working set, 2026-12-25). One that has not moved yet is given up to four more seconds, on both sides alike.
      // PRESERVE_OFF=filmSlowStart
      if (!v.playing && !v.dead && !ruleOff('filmSlowStart')) {
        for (let k = 0; k < 8 && !v.playing; k++) {
          await sleep(500);
          v.playing = await page.evaluate((i) => { const el = document.querySelector(`video[data-pv-vid="${i}"]`); return !!el && !el.paused && !el.ended && el.currentTime > +el.dataset.pvT0 + 0.3; }, i).catch(() => false);
        }
        if (v.playing) v.slow = 1;
      }
      // A video that plays while nothing in its place on screen changes is covered, whatever covers it (a still with
      // pointer-events:none doesn't show up under the pointer).
      v.screenChanged = r3(changed(s0, v.slow ? await shot(page) : s1, box));
      if (v.playing && !v.hiddenBy && v.screenChanged < 0.003) v.hiddenBy = 'something drawn over it';
      out.videos.push(v); remember(v.at);
    }
    await page.evaluate(() => scrollTo(0, 0)); await sleep(800);

    // 3. Hover (desktop only: phones have no pointer). The mouse visits a grid on each screen; a block that changes
    // while it does, and not while waiting as long, reacts to the pointer (hover pictures, follow-cursor glows).
    if (profileName === 'desktop') {
      // Small things that follow the mouse (a custom cursor: Fils de Graphiste's is a button drawn under the pointer, Nov 28
      // re-run) are left out of the hover pictures on both sides: wherever the pointer is, they are, so every block the
      // mouse crosses reads as reacting, by a different amount on each side depending on where the cursor was caught.
      // Whether something follows the mouse at all is still compared (out.followers).
      const small = () => page.evaluate(() => [...document.querySelectorAll('body *')].map((e, i) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.width < 200 && r.height < 200 ? [i, r.left + r.width / 2, r.top + r.height / 2] : null; }).filter(Boolean));
      await page.mouse.move(Math.round(vw * 0.3), Math.round(vh * 0.3), { steps: 6 }); await sleep(700);
      const p1 = new Map((await small()).map(([i, x, y]) => [i, [x, y]]));
      const dx = Math.round(vw * 0.3), dy = Math.round(vh * 0.3);
      await page.mouse.move(Math.round(vw * 0.6), Math.round(vh * 0.6), { steps: 6 }); await sleep(700);
      const fol = (await small()).filter(([i, x, y]) => p1.has(i) && Math.abs(x - p1.get(i)[0] - dx) < 40 && Math.abs(y - p1.get(i)[1] - dy) < 40).map(([i]) => i);
      // The two looks are matched by the part itself, not by its place in the page's list of parts: a page that adds or
      // drops a part between the looks (a slideshow moving on, a late add-on) shifts every later place, and among a few
      // thousand small parts one always sits about as far from another as the mouse moved. SoccerMaxx's live page was
      // read as having something that follows the mouse, its copy was not, and nothing on either follows it (Shopify
      // working set, 2026-12-25). PRESERVE_OFF=followersBySelf
      if (!ruleOff('followersBySelf')) {
        await page.mouse.move(Math.round(vw * 0.3), Math.round(vh * 0.3), { steps: 6 }); await sleep(700);
        await page.evaluate(() => { const M = window.__pvFol = new Map(); for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2 && r.width < 200 && r.height < 200) M.set(e, [r.left + r.width / 2, r.top + r.height / 2]); } });
        await page.mouse.move(Math.round(vw * 0.6), Math.round(vh * 0.6), { steps: 6 }); await sleep(700);
        out.followers = await page.evaluate(([dx, dy]) => { const M = window.__pvFol || new Map(); delete window.__pvFol; const F = [];
          for (const [e, [x0, y0]] of M) { if (!e.isConnected) continue; const r = e.getBoundingClientRect(); if (!(r.width > 2 && r.height > 2 && r.width < 200 && r.height < 200)) continue; if (Math.abs(r.left + r.width / 2 - x0 - dx) < 40 && Math.abs(r.top + r.height / 2 - y0 - dy) < 40) F.push(e); }
          let n = 0; for (const e of F) { if (F.some((o) => o !== e && o.contains(e))) continue; e.style.setProperty('visibility', 'hidden', 'important'); n++; } return n; }, [dx, dy]).catch(() => 0);
      } else
      out.followers = await page.evaluate((ids) => { const all = document.querySelectorAll('body *'); let n = 0; for (const i of ids) { const e = all[i]; if (!e || ids.some((j) => j !== i && all[j] && all[j].contains(e))) continue; e.style.setProperty('visibility', 'hidden', 'important'); n++; } return n; }, fol);
      await page.mouse.move(0, 0);
      // Videos hidden while the mouse sweeps, as for the scroll pictures below: a video that held still while the probe
      // waited and moved on while the mouse was over the text laid on it read as that text reacting to the mouse (State
      // of Sage's hero collage, 96% on the live page, 58-site run m8 2026-11-30).
      // So are drawings that take up a good part of the window (a quarter or more): what an owner's script draws there
      // answers the mouse in its own time, wherever the mouse has been. Fils de Graphiste's 3D bird chases the pointer
      // across the whole page; where it happened to be when each picture was taken read as the links under it reacting
      // (7-20% on the live page, 0-1% in the copy, 58-site run m8 2026-11-30).
      await page.evaluate(() => { for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); if (r.width * r.height >= innerWidth * innerHeight / 4) c.setAttribute('data-pv-hover-hide', ''); } }).catch(() => 0);
      await page.evaluate((sel) => { const st = document.createElement('style'); st.id = 'pv-vid-hide-hover'; st.textContent = sel.split(',').map((x) => x.trim() + ', ' + x.trim() + ' *').join(', ') + ', [data-pv-hover-hide]{visibility:hidden!important}'; document.head.appendChild(st); }, VIDEO_SELECTOR).catch(() => 0);
      for (let s = 0; s < SCREENS && s * vh < H; s++) {
        await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), s * vh); await page.mouse.move(0, 0); await sleep(1500);
        // The picture everything is compared with is one taken while nothing on the page was moving.
        let blocks, t0, base;
        for (let k = 0; k < 3; k++) {
          blocks = await blocksOnScreen(page); t0 = await blockTops(page); base = await shot(page);
          const t1 = await blockTops(page); if (!t1.some((t, i) => Math.abs(t - t0[i]) > 0.5)) break; await sleep(700);
        }
        // The waiting picture is read the same way as the pointer's: a block the page carried while we waited (the same
        // slideshow above it changing height) is compared where it went, and a picture taken while the page was still
        // moving is taken again. Compared in place, every block under such a slideshow read as "moves by itself" on a
        // screen where the change fell inside the wait and was dropped from the hover results; where it fell so on
        // every screen the pass came back empty (test-behavior-page-shift on the slow test machines, twice running,
        // 2026-12-25). PRESERVE_OFF=idleFollowsShift
        await sleep(600); let idleShot, ti = null;
        if (ruleOff('idleFollowsShift')) idleShot = await shot(page);
        else for (let k = 0; k < 3; k++) {
          const ta = await blockTops(page); idleShot = await shot(page);
          const tz = await blockTops(page); if (!tz.some((t, i) => Math.abs(t - ta[i]) > 0.5)) { ti = tz; break; } await sleep(500);
        }
        const best = {}, where = {};
        const [rows, cols] = HOVER_GRID;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const cc = r % 2 ? cols - 1 - c : c; // back and forth, as a hand would
          const mx = Math.round(vw * (cc + 0.5) / cols), my = Math.round(vh * (r + 0.5) / rows);
          await page.mouse.move(mx, my, { steps: 4 });
          await sleep(350);
          // A block the page moved while the mouse was about (a self-playing slideshow above it changing height: Minnie
          // Bird's hero carried the whole "get the app" section 8 px down every few seconds, and its pictures and
          // shapes read as reacting to the mouse on the live page only, 2026-12-21) is compared where it went, not
          // where it was. A picture taken while the page was still moving tells nothing and is passed over.
          // Such a picture is taken again, twice at most, with the mouse where it is: on a page that shifts often one
          // place of the grid may be the only one over a part that answers the mouse, and passing it over lost the
          // hover altogether (the test for the waiting picture read 0 on the slow test machines, 2026-12-25).
          // PRESERVE_OFF=idleFollowsShift
          let tb = await blockTops(page);
          let sh = await shot(page);
          let ta = await blockTops(page);
          for (let k = 0; k < 2 && !ruleOff('idleFollowsShift') && ta.some((t, i) => Math.abs(t - tb[i]) > 0.5); k++) { await sleep(450); tb = await blockTops(page); sh = await shot(page); ta = await blockTops(page); }
          if (ta.some((t, i) => Math.abs(t - tb[i]) > 0.5)) continue;
          blocks.forEach((b, i) => { const dy = Math.round((ta[i] ?? t0[i]) - (t0[i] ?? 0)); const ch = changed(base, sh, b, 0, Math.abs(dy) > 1 ? dy : 0);
            // Where the mouse was, from the part's own corner, when it changed most: hoverAgain points there in the copy.
            if (ch > (best[b.id] || 0)) where[b.id] = { dx: mx - b.l, dy: my - (b.t + (ta[i] ?? t0[i]) - (t0[i] ?? 0)), top: b.t, n: b.n };
            best[b.id] = Math.max(best[b.id] || 0, ch); });
        }
        for (const [bi, b] of blocks.entries()) {
          const dyI = ti ? Math.round((ti[bi] ?? t0[bi]) - (t0[bi] ?? 0)) : 0;
          const idle = changed(base, idleShot, b, 0, Math.abs(dyI) > 1 ? dyI : 0);
          if (idle > 0.01) continue; // moves by itself: probeMotion's job
          if (out.hover[b.id] == null || best[b.id] > out.hover[b.id]) { out.hover[b.id] = r3(best[b.id]); if (where[b.id]) (out.hoverAt ||= {})[b.id] = where[b.id]; remember(b.at); }
        }
        await page.mouse.move(0, 0);
      }
      await page.evaluate(() => { document.getElementById('pv-vid-hide-hover')?.remove(); for (const c of document.querySelectorAll('[data-pv-hover-hide]')) c.removeAttribute('data-pv-hover-hide'); }).catch(() => 0);
    }

    // 4. Drag: strips and carousels, dragged from right to left across their middle. Clicks after the drag are
    // swallowed, so a drag that ends on a link doesn't leave the page.
    const strips = await page.evaluate(([max, filmBox]) => {
      const re = /carousel|slider|swiper|slick|flickity|splide|glide|user-items-list|reel|marquee|gallery-strip/i;
      const MAPS = '.gm-style,.sqs-block-map,.ps-block-map,.leaflet-container,.mapboxgl-map,iframe[src*="google.com/maps"]';
      const seen = new Set(), list = [];
      for (const e of document.querySelectorAll('body *')) {
        const r = e.getBoundingClientRect(); if (r.width < 200 || r.height < 80) continue;
        const s = getComputedStyle(e);
        const scrolls = e.scrollWidth > e.clientWidth + 40 && /hidden|auto|scroll|clip/.test(s.overflowX);
        if (!scrolls && !re.test(e.className?.toString() || '')) continue;
        // Not a box that only holds a film or a picture cut to fit it: the copy's stand-in for a background film (a
        // poster and a video where the live page has the player's frame) is a little wider than its box, so the box
        // "scrolled" in the copy alone, came first in its block and was dragged there in place of the slideshow
        // further down that the live page's drag had moved: onboard.nl held as drag-lost on both layouts with a
        // slideshow that drags (third Webflow clean test, 2026-12-26). PRESERVE_OFF=dragFilmBox
        if (filmBox && scrolls && !re.test(e.className?.toString() || '') && e.children.length && [...e.children].every((c) => /^(IMG|VIDEO|IFRAME|PICTURE|CANVAS)$/.test(c.tagName))) continue;
        // Not one that is hidden or lies off to the side of the window (a closed menu drawer's list of links): the
        // drag would land on whatever part of the page is there instead, and be counted for the drawer's block
        // (a Horizon store's header "moves when dragged", Shopify measuring K6).
        if (s.visibility === 'hidden' || r.right <= 0 || r.left >= innerWidth) continue;
        // Maps are saved as still pictures on purpose (a live map would call Google), so panning one is not a drag
        // the copy lost (Little Ripper's Google map, Nov 18 showcase re-run).
        if (e.closest(MAPS) || e.querySelector(MAPS)) continue;
        const at = window.__preserveAnchor(e); if (seen.has(at.blockId)) continue;
        seen.add(at.blockId); e.dataset.pvStrip = list.length; list.push(at);
        if (list.length >= max) break;
      }
      return list;
    }, [MAX_DRAG, !ruleOff('dragFilmBox')]);
    for (let i = 0; i < strips.length; i++) {
      const box = await page.evaluate(async (i) => { const e = document.querySelector(`[data-pv-strip="${i}"]`); e.scrollIntoView({ block: 'center' }); await new Promise((s) => setTimeout(s, 900)); const r = e.getBoundingClientRect(); return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), w: Math.round(Math.min(r.width, innerWidth - Math.max(0, r.left))), h: Math.round(Math.min(r.height, innerHeight - Math.max(0, r.top))) }; }, i).catch(() => null);
      if (!box || box.w < 100 || box.h < 50) continue;
      const cy = box.y + box.h / 2;
      // With a mouse the pointer is still on the part when the drag ends, and what the part does under a resting
      // pointer (a product card showing its second picture and a "quick view" button) is its hover, not a drag.
      // SoccerMaxx's product grid, which takes no drag on the live page either, read as "moves when dragged" for that
      // and its copy was held as drag-lost (Shopify working set, 2026-12-25). The pointer rests where the drag will
      // end before the pictures it is compared with are taken, so only what the drag itself moves is left.
      // PRESERVE_OFF=dragRestsFirst
      if (profileName !== 'mobile' && !ruleOff('dragRestsFirst')) { await page.mouse.move(box.x + box.w * 0.25, cy, { steps: 4 }); await sleep(900); }
      const a = await shot(page); await sleep(1300); const b = await shot(page);
      const idle = changed(a, b, box);
      // A page a little wider than the phone's screen (Detour Coffee's is 6 px too wide, Shopify round 1) slides
      // sideways as a whole under a swipe. That is the page moving, not the strip, and says nothing about the copy.
      const left = () => page.evaluate(() => Math.round((window.visualViewport ? visualViewport.pageLeft : 0) || scrollX)).catch(() => 0);
      const swipe = async () => {
      await page.evaluate(() => { const stop = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener('click', stop, { capture: true }); window.__pvPullEnd = () => removeEventListener('click', stop, { capture: true }); }); // (Until the pull is over, however slow the machine: see scrollers.mjs.)
      if (profileName === 'mobile') {
        // A swipe on a phone: touch events through the browser's own input, as a finger would.
        const cdp = await ctx.newCDPSession(page);
        const pt = (x) => [{ x, y: cy }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(box.x + box.w * 0.8) });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(box.x + box.w * (0.8 - 0.06 * k)) }); await sleep(25); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(box.x + box.w * 0.75, cy); await page.mouse.down();
        await page.mouse.move(box.x + box.w * 0.25, cy, { steps: 12 }); await page.mouse.up();
      }
      await sleep(1000); await page.evaluate(() => window.__pvPullEnd?.()).catch(() => {});
      };
      const x0 = await left();
      await swipe();
      const c = await shot(page);
      out.drag[strips[i].blockId] = { idle: r3(idle), dragged: r3(changed(b, c, box)) }; remember(strips[i]);
      // A part that changes by itself every few seconds (a slideshow fading to its next picture every 6.5 s) can
      // do so during the swipe and be taken for one that follows the finger: De Bildung Academie's hero slideshow,
      // which takes no swipes on the live page, was held as "drag-lost" on a phone (working set, 2026-12-23).
      // A part that seemed to follow is watched for up to nine seconds more with nothing touching it; if it
      // changes by itself, the swipe is made again just after such a change, while it is quiet, and that
      // measure stands. PRESERVE_OFF=dragSelfPlays
      if (idle < 0.01 && out.drag[strips[i].blockId].dragged >= DRAG_REACT && !ruleOff('dragSelfPlays')) {
        for (let k = 0; k < 6; k++) {
          const s1 = await shot(page); await sleep(1300); const s2 = await shot(page);
          if (changed(s1, s2, box) < DRAG_REACT / 2) continue;
          await sleep(1300); const b2 = await shot(page); await swipe(); const c2 = await shot(page);
          Object.assign(out.drag[strips[i].blockId], { dragged: r3(changed(b2, c2, box)), self: true }); break;
        }
      }
      if (await left() !== x0) { out.drag[strips[i].blockId].pan = true; await page.evaluate((x) => scrollTo(x, scrollY), x0).catch(() => {}); }
      await page.mouse.move(0, 0);
    }

    // 4b. Arrows beside a row the browser scrolls sideways (most Shopify product rows): each likely arrow is pressed
    // and the rows it moves are counted (scrollers.mjs). On every platform, like the capture's side of it.
    {
      const ar = await probeScrollArrows(page);
      for (const [k, v] of Object.entries(ar)) { out.arrows[k] = v.n; remember(v.at); }
    }

    // Something an earlier test opened over the page is closed first: a hover or a drag that lands on a button can
    // open a window (Lindsay Letters' "Frame styles" stayed open on the live page, so every section read as changing as
    // the page scrolled, and the copy, where the button does nothing, as having lost it; first Shopify round,
    // 2026-12-09). Escape; if a layer still covers the window that did not at the start, the page is loaded afresh.
    await page.keyboard.press('Escape').catch(() => {}); await sleep(400);
    if (!covered0 && await covered()) {
      out.reloaded = true;
      await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      if (!isCopy) { await page.evaluate(markPromos).catch(() => 0); await hideOverlays(page).catch(() => {}); }
      await addStyle(page, 'html,body{scroll-behavior:auto!important} *{user-select:none!important;-webkit-user-select:none!important}');
      await page.mouse.move(0, 0);
      const H2 = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H2; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await sleep(300); }
    }

    // 5. Scroll: each section (and the header) pictured at two scroll positions a quarter screen apart, lined up on
    // where the section itself went. A section that scrolls plainly looks the same once lined up; parallax, scroll-
    // driven sideways galleries, backgrounds that change as you scroll and shrinking headers don't.
    await page.evaluate(() => scrollTo(0, 0)); await sleep(600);
    // Video is left out of the scroll pictures, on the live page and in the copy alike, keeping its space: each side shows
    // its own frame (or a dark first frame, or a still that hasn't come off yet), so a header over a hero video read as
    // turning solid on the live page and not in the copy (Xanadu, Nov 28 showcase re-run). What's behind the video is the
    // same on both sides, so a header or section that changes as you scroll still shows it.
    // By a style sheet rather than on each element: Xanadu's video player rewrites its video's own style as it plays, which
    // put the live hero video back in the pictures, so the header over it read as turning solid on the live page only
    // (Nov 29 showcase re-run). A sheet also covers a player that swaps in a new video element.
    await page.evaluate((sel) => { const st = document.createElement('style'); st.id = 'pv-vid-hide'; st.textContent = sel.split(',').map((x) => x.trim() + ', ' + x.trim() + ' *').join(', ') + '{visibility:hidden!important}'; document.head.appendChild(st); }, VIDEO_SELECTOR).catch(() => 0);
    const units = await page.evaluate((max) => {
      const list = [];
      const head = document.querySelector('header,#header,.header');
      if (head) { head.dataset.pvUnit = 'el:header'; list.push('el:header'); }
      for (const s of document.querySelectorAll('section[data-section-id],.shopify-section[id]')) {
        if (list.length > max) break;
        const r = s.getBoundingClientRect(); if (r.height < 120) continue;
        const k = s.getAttribute('data-section-id') ? 'section:' + s.getAttribute('data-section-id') : s.id; s.dataset.pvUnit = k; list.push(k);
      }
      return list;
    }, MAX_SECTIONS);
    // Each section's backdrop while it is in view, before anything is hidden (a site can draw every section's backdrop
    // on one layer pinned to the window, and choose which by the section in view): one plain colour, the same in two
    // pictures taken a moment apart, so a backdrop that is still fading in is left out. One section per place down
    // the page (slides and panels that share a place count once), none inside a pinned layer. compareBehavior holds
    // the copy's to the live page's.
    const backs = await page.evaluate((max) => {
      const list = [], tops = [], seen = {};
      for (const s of document.querySelectorAll('section[data-section-id],.shopify-section[id],main > section,[data-pv-part]')) {
        const r = s.getBoundingClientRect();
        let pinned = false; for (let a = s; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') { pinned = true; break; }
        const top = Math.round(r.top + scrollY); if (pinned) continue;
        const k = s.getAttribute('data-section-id') ? 'section:' + s.getAttribute('data-section-id') : s.id || s.getAttribute('data-pv-part'); if (!k) continue;
        // A name the page uses for two sections says nothing about which is which: neither is read.
        seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) { const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); continue; }
        if (list.length >= max || r.height < 120 || r.width < innerWidth * 0.6 || tops.some((t) => Math.abs(t - top) < 60)) continue;
        tops.push(top); s.dataset.pvBackUnit = k; list.push(k);
      }
      return list;
    }, MAX_BACKS).catch(() => []);
    const tBack = Date.now();
    const box = (k) => page.evaluate((k) => { const r = document.querySelector(`[data-pv-back-unit="${k}"]`).getBoundingClientRect(); const y = Math.max(0, Math.round(r.top)); return { x: Math.max(0, Math.round(r.left)), y, w: Math.min(innerWidth, Math.round(r.width)), h: Math.min(innerHeight, Math.round(r.bottom)) - y, top: Math.round(r.top + scrollY), full: Math.round(r.height) }; }, k);
    for (const k of backs) {
      const q0 = await box(k);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.max(0, q0.top - Math.round(vh * 0.1))); await sleep(700);
      const q1 = await box(k), p1 = await shot(page); await sleep(300); const q2 = await box(k), p2 = await shot(page);
      if (q1.h < 120 || q1.w < 60 || q1.y !== q2.y || q1.h !== q2.h) continue;
      const c1 = flatColour(p1, q1), c2 = flatColour(p2, q2);
      if (c1 && c2 && colourGap(c1, c2) <= 12) out.back[k] = [...c2, q1.full];
    }
    // A second visit to each, some seconds on: a backdrop that changes colour on a timer (a set of colour themes taking
    // turns) is at a different point of its round on the live page and in the copy, and is left out.
    const wait2 = 5000 - (Date.now() - tBack); if (Object.keys(out.back).length && wait2 > 0) await sleep(wait2);
    for (const k of Object.keys(out.back)) {
      const q0 = await box(k);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.max(0, q0.top - Math.round(vh * 0.1))); await sleep(500);
      const c3 = flatColour(await shot(page), await box(k));
      if (!c3 || colourGap(c3, out.back[k]) > 12) delete out.back[k];
    }
    const d = Math.round(vh * 0.25);
    // Parts pinned to the window or sticking to its top (found once, a little way down the page, where they show).
    await page.evaluate(() => scrollTo({ top: Math.round(innerHeight * 0.8), behavior: 'instant' })); await sleep(400);
    await page.evaluate(() => {
      let n = 0;
      for (const e of document.body.querySelectorAll('*')) {
        if (n >= 40) break;
        const p = getComputedStyle(e).position; if (p !== 'fixed' && p !== 'sticky') continue;
        const r = e.getBoundingClientRect(); if (r.width < 40 || r.height < 10 || r.bottom <= 0 || r.top >= innerHeight) continue;
        if (p === 'sticky' && r.top > 4) continue; // sticking somewhere, but not held at the top now
        e.setAttribute('data-pv-pinned', ''); n++;
      }
    }).catch(() => 0);
    // A bar the window holds across its top down the page (a header that follows the scroll): looked for here and one
    // screen further down, and counted only where it is held at both. No picture comparison sees one that scrolls
    // away in the copy, since every picture here is lined up on the part itself: Escale Designs' copy lost the mark
    // its header takes on the first scroll, the header left with the page, and the copy read as matching (Shopify
    // working set, seen by eye 2026-12-22). Every platform but Squarespace until a site check there.
    // PRESERVE_OFF=topBarHeld
    if (otherPlatform() && !ruleOff('topBarHeld')) {
      // (Further down every part is looked at, not only those held at the first depth, and once more a screen on: Bezier
      // Games' bar takes hold 810 px down and the first look is at 720, so the live page read as having none and the
      // copy, whose bar left with the page, passed, 2026-12-27. PRESERVE_OFF=topBarLate)
      const late = !ruleOff('topBarLate');
      const bar = (all = false) => page.evaluate(([all, empty]) => {
        let best = null;
        for (const e of document.querySelectorAll(all ? 'body *' : '[data-pv-pinned]')) {
          const p = getComputedStyle(e).position; if (p !== 'fixed' && p !== 'sticky') continue;
          const r = e.getBoundingClientRect(), s = getComputedStyle(e);
          if (r.top > 4 || r.bottom < 20 || r.width < innerWidth * 0.6 || r.height < 20 || r.height > innerHeight * 0.4) continue;
          if (s.visibility === 'hidden' || +s.opacity < 0.5 || (s.pointerEvents === 'none' && !empty)) continue;
          // (A holder left standing with everything in it gone from the window is no bar: Glacier's theme pins the holder
          // and slides the header out of it, so the live page read as holding its bar all the way down and the copy, whose
          // header never left, passed, 2026-12-28. Only parts that are drawn count, not a shut menu's; and a holder that
          // lets the pointer through is a bar while it holds parts that take it. PRESERVE_OFF=topBarEmpty)
          if (empty) {
            const parts = [...e.querySelectorAll('a,button,img,svg,input,summary')].filter((x) => x.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false).map((x) => [x, x.getBoundingClientRect()]).filter(([, b]) => b.width > 4 && b.height > 4);
            const here = parts.filter(([, b]) => b.bottom > 6 && b.top < r.bottom && b.right > 0 && b.left < innerWidth);
            if (parts.length && !here.length) continue;
            if (s.pointerEvents === 'none' && !here.some(([x]) => getComputedStyle(x).pointerEvents !== 'none')) continue;
          }
          if (!best || r.height > best[1]) best = [e, r.height];
        }
        return best ? { h: Math.round(best[1]), at: window.__preserveAnchor ? window.__preserveAnchor(best[0]) : null } : null;
      }, [all, !ruleOff('topBarEmpty')]).catch(() => null);
      const b1 = await bar();
      await page.evaluate(() => scrollTo({ top: Math.round(innerHeight * 1.8), behavior: 'instant' })); await sleep(400);
      const b2 = await bar(late); let b3 = null;
      if (late && b2 && !b1) { await page.evaluate(() => scrollTo({ top: Math.round(innerHeight * 2.2), behavior: 'instant' })); await sleep(400); b3 = await bar(true); }
      // And a few steps back up, the way a visitor scrolls: a header that is gone going down and comes back going up was
      // looked for by nothing here, and five stores whose copy never brought it back passed (Tote Label, Lobie,
      // Contourkin, Mycurestore, Little Cup; 2026-12-28). PRESERVE_OFF=topBarBack
      // A copy that turns its bar with the scroll's direction is asked again after a few steps further down, the way a
      // visitor scrolls: after the one jump its bar can still show where the live one has gone, but not after these.
      // Mycurestore's copy, whose header never left, was excused for having such a bar (2026-12-28). PRESERVE_OFF=topBarStepped
      let stepped = false; if (isCopy && b2 && otherPlatform() && !ruleOff('topBarStepped') && await page.evaluate(() => !!document.querySelector('[data-pv-dir]')).catch(() => false)) {
        for (let k = 0; k < 5; k++) { await page.evaluate(() => scrollBy({ top: 100, behavior: 'instant' })); await sleep(80); } await sleep(900); stepped = !!(await bar(true)); }
      let up = null; if (!b2 && !ruleOff('topBarBack')) { for (let k = 0; k < 4; k++) { await page.evaluate(() => scrollBy({ top: -100, behavior: 'instant' })); await sleep(80); } await sleep(900); up = await bar(true); }
      const tall = await page.evaluate(() => document.documentElement.scrollHeight >= innerHeight * 3.2).catch(() => false);
      // (Whether the page holds a bar the capture saw turn with the scroll's direction: see compareBehavior.)
      const dir = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].some((e) => /fixed|sticky/.test(getComputedStyle(e).position) && e.getBoundingClientRect().width >= innerWidth * 0.6)).catch(() => false);
      // (And whether it holds any part recorded as turning with the scroll's direction, wherever it sits.)
      const dirAny = await page.evaluate(() => !!document.querySelector('[data-pv-dir]')).catch(() => false);
      out.top = { held: !!(b2 && (b1 || b3)), any: !!(b1 || b2), down: !!b2, tall, h: (b2 || b1 || up)?.h || 0, at: (b2 || b1 || up)?.at || null, dir, dirAny, ...(stepped ? { stepped } : {}), back: !!up };
      await page.evaluate(() => scrollTo({ top: Math.round(innerHeight * 0.8), behavior: 'instant' })); await sleep(300);
    }
    for (const k of units) {
      const isHead = k === 'el:header';
      // Start with the section's top a little below the top of the screen (the header from the top of the page).
      const y1 = isHead ? 0 : await page.evaluate((k) => { const e = document.querySelector(`[data-pv-unit="${k}"]`); return Math.max(0, Math.round(e.getBoundingClientRect().top + scrollY - innerHeight * 0.1)); }, k);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y1); await sleep(700);
      // The header is pictured over a plain backdrop, the rest of the page hidden: what shows through a see-through header
      // differs between the two sides (with the video left out, Xanadu's live hero shows a sky picture under it and the
      // copy shows dark), so the live header read as turning solid and the copy's, which does too, as not changing.
      // A header that turns solid, changes colour or shrinks still shows against the backdrop.
      // (The parts inside too: a slideshow's slide that says "visible" for itself stayed in sight behind Premiata's header,
      // turned see-through for this picture, and the header read as changing 98% with the scroll, on the live page only, as
      // the slides fell; 2027-01-02. Other platforms only. PRESERVE_OFF=headBackDeep)
      if (isHead) await page.evaluate((deep) => {
        const head = document.querySelector('[data-pv-unit="el:header"]');
        for (let a = head; a && a !== document.documentElement; a = a.parentElement) for (const sib of a.parentElement?.children || []) {
          if (sib === a || sib.tagName === 'HEAD') continue;
          sib.dataset.pvBack = sib.style.visibility || '-'; sib.style.setProperty('visibility', 'hidden', 'important');
        }
        const st = document.createElement('style'); st.id = 'pv-head-back'; st.textContent = 'html,body{background:#f0f!important;background-image:none!important}' + (deep ? '[data-pv-back],[data-pv-back] *{visibility:hidden!important;transition:none!important}' : ''); document.head.appendChild(st);
        // Written on the elements themselves as well: a copy's own stylesheet can state the page's background with
        // more weight than that rule (a class name on the body, marked important), and the backdrop then stayed white
        // on the copy only; a see-through header that turns white on scroll read as changing on the live page and not
        // in the copy (a false "scroll effect lost", gap row 237). The boxes around the header are made see-through.
        const paint = (e, v) => { e.dataset.pvBg = e.style.getPropertyValue('background') + '|' + e.style.getPropertyPriority('background'); e.style.setProperty('background', v, 'important'); };
        paint(document.documentElement, '#f0f'); paint(document.body, '#f0f');
        for (let a = head.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) paint(a, 'transparent');
      }, otherPlatform() && !ruleOff('headBackDeep'));
      // Fixed and sticky things (the header over every section) hidden while a section is pictured.
      // By how they are placed as well as by name: Goondiwindi Cotton's header is a "page-header" in a pinned box, so it
      // stayed, slid over the top of each section between the two pictures, and a 257 px strip of Instagram pictures
      // read as changing with the scroll on one side and not the other (Shopify round 2). Pinned parts inside the
      // section itself are part of what is pictured and stay.
      if (!isHead) await page.evaluate((k) => {
        const unit = document.querySelector(`[data-pv-unit="${k}"]`);
        const pinned = [...document.querySelectorAll('[data-pv-pinned]')].filter((e) => !e.contains(unit) && !unit.contains(e));
        // By a style sheet that reaches every part inside too: a menu that says "visible" for itself stays in sight
        // when only the header around it is hidden (the copy of that same header: our stylesheet spells it out).
        if (!document.getElementById('pv-pin-hide')) { const st = document.createElement('style'); st.id = 'pv-pin-hide'; st.textContent = '[data-pv-hid],[data-pv-hid] *{visibility:hidden!important;transition:none!important}'; document.head.appendChild(st); }
        for (const e of new Set([...document.querySelectorAll('header,#header,.header'), ...pinned])) e.setAttribute('data-pv-hid', '');
      }, k);
      const at1 = () => page.evaluate((k) => { const r = document.querySelector(`[data-pv-unit="${k}"]`).getBoundingClientRect(); return { top: r.top, left: r.left, w: r.width, h: r.height }; }, k);
      let r1 = await at1(), a = await shot(page);
      for (let k1 = 0; k1 < 2; k1++) { const q = await at1(); if (Math.abs(q.top - r1.top) <= 0.5 && Math.abs(q.left - r1.left) <= 0.5) break; await sleep(700); r1 = await at1(); a = await shot(page); }
      await sleep(500); const a2 = await shot(page);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y1 + (isHead ? Math.round(vh * 0.6) : d)); await sleep(800);
      // The second picture is taken again (twice at most) when the section moved while it was taken: a slideshow above
      // it changing height carried it down part-way through, and a plain section read as changing with the scroll on
      // the live page only (Minnie Bird's "get the app" section, 2026-12-21).
      const where = () => page.evaluate((k) => { const r = document.querySelector(`[data-pv-unit="${k}"]`).getBoundingClientRect(); return { top: r.top, left: r.left }; }, k);
      let r2 = await where(), b = await shot(page);
      for (let k2 = 0; k2 < 2; k2++) { const r3b = await where(); if (Math.abs(r3b.top - r2.top) <= 0.5 && Math.abs(r3b.left - r2.left) <= 0.5) break; await sleep(700); r2 = await where(); b = await shot(page); }
      // A section that changed is looked at once more with the page scrolled back to where the first picture was
      // taken. What plays with the scroll looks as it did there again; what changes by itself, slower than the half
      // second "idle" look catches, does not: a row of photos that slides on every three seconds changed between the
      // two pictures on the live page in about half of all looks, read as "changes as the page scrolls on the live
      // page, not in the copy", and three copies of one site were held for it in one evening, each right
      // (2026-12-22). "back" is how far the section is from its first look once scrolled back. PRESERVE_OFF=scrollBack
      let back = null;
      if (!ruleOff('scrollBack')) {
        const dy0 = Math.round(r2.top - r1.top), dx0 = Math.round(r2.left - r1.left), t0 = Math.max(0, Math.round(r1.top), -dy0), b0 = Math.min(vh, Math.round(r1.top + r1.h), vh - dy0);
        const rc = { x: Math.max(0, Math.round(r1.left)), y: t0, w: Math.min(vw, Math.round(r1.w)), h: b0 - t0 };
        if (rc.h >= 60 && rc.w >= 60 && changed(a, b, rc, dx0, dy0) >= SCROLL_REACT) {
          await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y1); await sleep(800);
          let r3c = await where(), a3 = await shot(page);
          for (let k3 = 0; k3 < 2; k3++) { const q = await where(); if (Math.abs(q.top - r3c.top) <= 0.5 && Math.abs(q.left - r3c.left) <= 0.5) break; await sleep(700); r3c = await where(); a3 = await shot(page); }
          const ddy = Math.round(r3c.top - r1.top), ddx = Math.round(r3c.left - r1.left), t3 = Math.max(0, Math.round(r1.top), -ddy), b3 = Math.min(vh, Math.round(r1.top + r1.h), vh - ddy);
          if (b3 - t3 >= 60) back = r3(changed(a, a3, { x: rc.x, y: t3, w: rc.w, h: b3 - t3 }, ddx, ddy));
        }
      }
      await page.evaluate(() => { for (const e of document.querySelectorAll('[data-pv-hid]')) e.removeAttribute('data-pv-hid'); });
      if (isHead) await page.evaluate(() => { document.getElementById('pv-head-back')?.remove(); for (const e of document.querySelectorAll('[data-pv-bg]')) { const [v, pr] = e.dataset.pvBg.split('|'); e.style.removeProperty('background'); if (v) e.style.setProperty('background', v, pr); delete e.dataset.pvBg; } for (const e of document.querySelectorAll('[data-pv-back]')) { if (e.dataset.pvBack === '-') e.style.removeProperty('visibility'); else e.style.visibility = e.dataset.pvBack; delete e.dataset.pvBack; } });
      // The part of the section on screen both times, in the first screenshot's pixels.
      const dy = Math.round(r2.top - r1.top), dx = Math.round(r2.left - r1.left);
      const top = Math.max(0, Math.round(r1.top), -dy), bottom = Math.min(vh, Math.round(r1.top + r1.h), vh - dy);
      const rect = { x: Math.max(0, Math.round(r1.left)), y: top, w: Math.min(vw, Math.round(r1.w)), h: bottom - top };
      if (rect.h < 60 || rect.w < 60) continue;
      // (PV_DEBUG_SCROLL=<part of the section's key>: the pictures compared, to /tmp.)
      if (process.env.PV_DEBUG_SCROLL && k.includes(process.env.PV_DEBUG_SCROLL)) { const { writeFileSync } = await import('node:fs'); [a, a2, b].forEach((x, i) => writeFileSync(`/tmp/pvscroll-${isCopy ? 'copy' : 'live'}-${i}.png`, PNG.sync.write(x))); console.log('PVSCROLL', JSON.stringify({ k, r1, r2, y1, d, rect, dx, dy, back })); }
      out.scroll[k] = { idle: r3(changed(a, a2, rect)), scrolled: r3(changed(a, b, rect, dx, dy)), ...(back != null ? { back } : {}) };
    }
    // A big picture the page uncovers as it scrolls (a box over half the window, cut down by a rectangle that opens): how
    // far the cut runs between nothing and all as the page passes. My Cure Store's split screen kept its second picture
    // cut to a sliver in the copy, the first lay over both screens, and the copy passed: a section taller than the
    // window is pictured at its start only (Shopify working set, 2026-12-28). Not Squarespace until a site check there.
    // PRESERVE_OFF=scrollCutCheck
    if (otherPlatform() && !ruleOff('scrollCutCheck')) out.cuts = await page.evaluate(async () => {
      const shown = (e) => { const c = getComputedStyle(e).clipPath, w = e.offsetWidth, h = e.offsetHeight, px = (v, whole) => (v.endsWith('%') ? parseFloat(v) / 100 * whole : parseFloat(v)); if (!w || !h) return null;
        let m = /^inset\(([^)]*?)( round .*)?\)$/.exec(c), t, r, b, l;
        if (m) { const v = m[1].trim().split(/\s+/); if (v.some((x) => !/^-?[\d.e-]+(px|%)?$/.test(x))) return null; t = px(v[0], h); r = px(v[1] ?? v[0], w); b = px(v[2] ?? v[0], h); l = px(v[3] ?? v[1] ?? v[0], w); }
        else if ((m = /^polygon\(([^)]*)\)$/.exec(c))) { const q = m[1].split(',').map((x) => x.trim().split(/\s+/)); if (q.length !== 4 || q.some((x) => x.length !== 2 || x.some((v) => !/^-?[\d.e-]+(px|%)?$/.test(v)))) return null; const xs = q.map((x) => px(x[0], w)), ys = q.map((x) => px(x[1], h)); t = Math.min(...ys); b = h - Math.max(...ys); l = Math.min(...xs); r = w - Math.max(...xs); }
        else return null;
        const k = (v) => Math.max(0, v); return Math.max(0, w - k(l) - k(r)) * Math.max(0, h - k(t) - k(b)) / (w * h); };
      const seen = new Map(), H = document.documentElement.scrollHeight - innerHeight, step = Math.max(150, Math.round(innerHeight / 3));
      for (let y = 0, n = 0; y <= H && n < 90; y += step, n++) {
        scrollTo({ top: Math.max(0, y - 4), behavior: 'instant' }); await new Promise((r) => setTimeout(r, 40)); scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 160));
        for (const e of document.querySelectorAll('main *, section *, [id*="section"] *')) { if (e.offsetWidth < innerWidth * 0.6 || e.offsetHeight < innerHeight * 0.6) continue; const q = e.getBoundingClientRect(); if (q.bottom < 0 || q.top > innerHeight) continue;
          const v = shown(e), was = seen.get(e); if (v == null && !was) continue; const x = v ?? 1; seen.set(e, was ? [Math.min(was[0], x), Math.max(was[1], x), was[2]] : [x, x, window.__preserveAnchor ? window.__preserveAnchor(e) : null]); }
      }
      scrollTo({ top: 0, behavior: 'instant' }); const by = {};
      for (const [e, [lo, hi, at]] of seen) { const u = e.closest('[data-pv-unit]')?.getAttribute('data-pv-unit') || at?.blockId; if (u && !(by[u]?.run > hi - lo)) by[u] = { run: Math.round((hi - lo) * 100) / 100, hi: Math.round(hi * 100) / 100, at }; }
      return by;
    }).catch(() => null);
    // A before-and-after picture, dragged on both sides with the recorder's own gesture: Little Big Bikes' stood still in
    // a copy that passed, its section being mostly still when dragged from side to side (Shopify working set,
    // 2026-12-27). Platforms other than Squarespace. PRESERVE_OFF=compareDragCheck
    if (otherPlatform() && !ruleOff('compareDragCheck')) out.compare = (await recordCompareDrag(page, { touch: profileName === 'mobile' })).units;
    if (otherPlatform() && profileName === 'desktop' && !ruleOff('headerMenuCheck')) { const places = {}, lists = {}, behind = {}, spots = {}; out.menus = await probeHeaderMenus(page, places, lists, behind, spots).catch(() => null); out.menuSpots = spots; out.menuLists = lists; out.menuBehind = behind; if (!ruleOff('headerMenuPlace')) out.menuPlaces = places; }
    await page.evaluate(() => document.getElementById('pv-vid-hide')?.remove()).catch(() => 0);
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  finally { await ctx.close(); }
  return out;
}

// The mouse in the hover pass visits fixed places in the window, so a part that sits a little higher or lower in the
// copy can have the mouse on its button on one page and beside it on the other: a button that answers the mouse on both
// read as lost (two Squarespace sites of a 60-site test, 2026-12-28). Each part found lost is looked at once more in the
// copy, brought to the height in the window it had on the live page and pointed at in the same place on the part.
// Returns { part: share changed } for the parts it found; the caller keeps the larger reading.
// PRESERVE_OFF=hoverAgain
export async function hoverAgain(browser, url, live, ids) {
  const out = {}, todo = ids.filter((id) => live.hoverAt?.[id]).slice(0, HOVER_AGAIN);
  if (!todo.length || ruleOff('hoverAgain')) return out;
  const ctx = await browser.newContext({ ...PROFILES.desktop.context, ignoreHTTPSErrors: true });
  await copyOnly(ctx); await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await addStyle(page, 'html,body{scroll-behavior:auto!important}');
    // Videos hidden, as in the hover pass.
    await addStyle(page, VIDEO_SELECTOR.split(',').map((x) => x.trim() + ', ' + x.trim() + ' *').join(', ') + '{visibility:hidden!important}');
    const H = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    for (let y = 0; y < Math.min(H, vh * (SCREENS + 1)); y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await sleep(250); }
    for (const id of todo) {
      const w = live.hoverAt[id];
      await page.mouse.move(0, 0);
      const there = await page.evaluate(([id, top, n]) => {
        const sel = '[id^="block-"],[data-block-id]';
        const e = [...document.querySelectorAll(sel)].filter((b) => !b.querySelector(sel) && (b.id || b.getAttribute('data-block-id')) === id)[n];
        if (!e) return false;
        scrollTo({ top: scrollY + e.getBoundingClientRect().top - top, behavior: 'instant' }); return true;
      }, [id, w.top, w.n]).catch(() => false);
      if (!there) continue;
      await sleep(1500);
      const b = (await blocksOnScreen(page)).find((x) => x.id === id && x.n === w.n); if (!b) continue;
      const base = await shot(page); await sleep(600);
      if (changed(base, await shot(page), b) > 0.01) continue; // moves by itself
      await page.mouse.move(Math.round(b.l + w.dx), Math.round(b.t + w.dy), { steps: 4 }); await sleep(600);
      out[id] = r3(changed(base, await shot(page), b));
    }
  } catch { /* what was found so far */ } finally { await ctx.close().catch(() => {}); }
  return out;
}

// The copy against the live page. Returns { code: [{ at, detail }] } for what the live page does and the copy doesn't.
// Thresholds: a live block "does" something when at least REACT of it changes; the copy keeps it when it changes at
// least a third as much (a stand-in effect needn't match frame for frame).
// Drag and scroll need more: a scroll moves a whole section's worth of pixels, and Jeremy didn't notice a parallax
// background that moved 14% of a section (Breathpod) or a strip that moved 5% when dragged (La Playa), 2026-11-11.
export const REACT = 0.04, DRAG_REACT = 0.1, SCROLL_REACT = 0.2;
// Two plain backdrops count as different past this sum of channel differences (white to a light grey is under it).
export const BACK_GAP = 120;
export function compareBehavior(live, copy, layout) {
  const lost = { 'animation-flattened': [], 'video-hidden': [], 'video-not-playing': [], 'hover-effect-lost': [], 'drag-lost': [], 'arrows-lost': [], 'scroll-effect-lost': [], 'section-backdrop-differs': [], 'top-bar-not-held': [], 'menu-misplaced': [], 'menu-backdrop': [], 'top-bar-stays': [], 'top-bar-not-back': [], 'top-bar-missing': [], 'dropdown-broken': [] };
  if (!live || !copy || live.error || copy.error) return lost;
  const at = (k) => copy.at[k] || live.at[k] || { blockId: k };
  for (const [k, n] of Object.entries(live.animated || {})) if ((copy.animated?.[k] || 0) < n) lost['animation-flattened'].push({ at: at(k), detail: `${n - (copy.animated?.[k] || 0)} moving picture(s) in ${k} show one still frame` });
  for (const v of copy.videos || []) if (v.playing && v.hiddenBy && !(live.videos || []).some((l) => l.at?.blockId === v.at?.blockId && l.hiddenBy)) lost['video-hidden'].push({ at: v.at, detail: `a video plays under a picture (${v.hiddenBy}) in ${v.at.blockId}` });
  // A video that plays in plain sight on the live page, where no video plays in the same part of the copy (Besame
  // Cosmetics' hero video was saved as an unplayable slice of its file and showed an empty banner, 2026-12-09).
  // (One that has played and waits on a slide out of the window counts as playing: Premiata's two-slide opening, looked at
  // 15 s apart on the two pages; Shopify working set, 2026-12-29. PRESERVE_OFF=filmAside)
  // Every platform but Squarespace for now: turned on for every platform once a Squarespace site check shows it raises no false alarms.
  if (otherPlatform()) for (const v of live.videos || []) if (v.playing && !v.hiddenBy && v.at?.blockId && v.at.blockId !== 'el:body' && !(copy.videos || []).some((c) => c.at?.blockId === v.at.blockId && (c.playing || (c.aside && !ruleOff('filmAside'))))
    && !lost['video-not-playing'].some((f) => f.at.blockId === v.at.blockId)) lost['video-not-playing'].push({ at: v.at, detail: `a video plays in ${v.at.blockId} on the live page, not in the copy` });
  // A video in the copy left with an address that died with the tab it was saved from: it shows an empty player
  // however the live page looked to the check. No comparison is needed, so every platform. (A Squarespace template's
  // first-screen video, 2026-12-23: the player was saved twice, one for each range of widths, and only one was given
  // the files. The check's browser could not play the live video either, so the live page looked just as still.)
  if (!ruleOff('deadVideo')) for (const v of copy.videos || []) if (v.dead && v.at?.blockId && !lost['video-not-playing'].some((f) => f.at.blockId === v.at.blockId)) lost['video-not-playing'].push({ at: v.at, detail: `the video in ${v.at.blockId} has no file to play in the copy` });
  if (layout === 'desktop' && live.followers > 0 && copy.followers === 0) lost['hover-effect-lost'].push({ at: { blockId: 'page' }, detail: 'something that follows the mouse on the live page doesn\u2019t in the copy' });
  if (layout === 'desktop') for (const [k, f] of Object.entries(live.hover || {})) {
    const c = copy.hover?.[k];
    if (f >= REACT && c != null && c < f / 3) lost['hover-effect-lost'].push({ at: at(k), detail: `${k} changes under the mouse on the live page (${Math.round(f * 100)}%), not in the copy (${Math.round(c * 100)}%)` });
  }
  for (const [k, g] of Object.entries(live.drag || {})) {
    const c = copy.drag?.[k];
    if (!g.pan && g.idle < 0.01 && g.dragged >= DRAG_REACT && c && c.dragged < g.dragged / 3) lost['drag-lost'].push({ at: at(k), detail: `${k} moves when dragged on the live page, not in the copy` });
  }
  { const shut = lostHeaderMenus(live.menus, copy.menus);
    if (shut.length) lost['dropdown-broken'].push({ at: { blockId: 'el:header' }, detail: `hovering ${shut.slice(0, 5).map((t) => `“${t}”`).join(', ')} opens a menu on the live page, not in the copy` }); }
  { const stray = strayHeaderMenus(live.menuPlaces, copy.menuPlaces);
    if (stray.length) lost['menu-misplaced'].push({ at: { blockId: 'el:header' }, detail: `the menu under ${stray.slice(0, 5).map((t) => `“${t}”`).join(', ')} opens in another place than on the live page` }); }
  { const bare = Object.entries(live.menuBehind || {}).map(([t, b]) => [t, copy.menuPlaces?.[t]?.length ? bareBehind(b, copy.menuBehind?.[t]) : null]).filter((x) => x[1]);
    if (bare.length) lost['menu-backdrop'].push({ at: { blockId: 'el:header' }, detail: `the menu under ${bare.slice(0, 5).map(([t]) => `\u201c${t}\u201d`).join(', ')} ${bare[0][1] === 'blur' ? 'blurs' : 'darkens'} the page behind it on the live page, not in the copy` }); }
  { const mixed = mixedHeaderMenus(live.menuLists, copy.menuLists);
    if (mixed.length) lost['dropdown-broken'].push({ at: { blockId: 'el:header' }, detail: `the menu under ${mixed.slice(0, 5).map((t) => `\u201c${t}\u201d`).join(', ')} shows another menu's links as well, on the live page only its own` }); }
  { const shifted = ruleOff('menuLaidOut') ? [] : shiftedHeaderMenus(live.menuSpots, copy.menuSpots);
    if (shifted.length) lost['menu-misplaced'].push({ at: { blockId: 'el:header' }, detail: `the links in the menu under ${shifted.slice(0, 5).map((t) => `\u201c${t}\u201d`).join(', ')} stand in other places than on the live page` }); }
  for (const [k, n] of Object.entries(live.compare || {})) if (n && copy.compare?.[k] < n && !lost['drag-lost'].some((x) => x.detail.startsWith(k + ' '))) lost['drag-lost'].push({ at: at(k), detail: `${k} has a before-and-after picture whose line can be dragged on the live page, not in the copy` });
  for (const [k, n] of Object.entries(live.arrows || {})) if (n > 0 && !(copy.arrows?.[k] > 0)) lost['arrows-lost'].push({ at: at(k), detail: `the arrows beside a row in ${k} scroll it on the live page, not in the copy` });
  for (const [k, s] of Object.entries(live.scroll || {})) {
    const c = copy.scroll?.[k];
    // (Not what did not go back to its first look with the page scrolled back: that changes by itself, see "back".)
    if (s.back != null && s.back >= s.scrolled / 2) continue;
    if (s.idle < 0.01 && s.scrolled >= SCROLL_REACT && c && c.idle < 0.01 && c.scrolled < s.scrolled / 3) lost['scroll-effect-lost'].push({ at: at(k), detail: `${k} changes as the page scrolls on the live page (${Math.round(s.scrolled * 100)}%), not in the copy (${Math.round(c.scrolled * 100)}%)` });
  }
  // A section whose backdrop is one plain colour on both sides, and a clearly different one in the copy: a site that
  // gives each section its backdrop while it is in view, where the copy chose the wrong section, showed a navy section
  // white with its white logos gone, and every other check passed it (2026-12-22). Pictures, films and gradients are
  // not plain and are left to the picture comparisons.
  for (const [k, l] of Object.entries(live.back || {})) {
    const c = copy.back?.[k];
    // Only where the two sections are about as tall: one far taller or shorter is not the same section, or is one whose
    // length the page-length check already speaks for.
    if (c && colourGap(l, c) > BACK_GAP && Math.min(l[3], c[3]) >= Math.max(l[3], c[3]) * 0.7) lost['section-backdrop-differs'].push({ at: at(k), detail: `${k} has a rgb(${l.slice(0, 3).join(', ')}) backdrop while it is in view on the live page, rgb(${c.slice(0, 3).join(', ')}) in the copy` });
  }
  // A bar held across the window's top down the live page (at both depths looked at) that the copy holds at neither.
  // Not where the copy's bar is one the capture saw slide away as the live page goes down and come back going up:
  // whether such a bar is caught at the top depends on how long after each jump the page is looked at, and Altos
  // Labs' phone header, which goes and comes back in the copy just as on live, was read held on live and away in the
  // copy (custom-built sites, rounds 6 and 8, 2026-12-24). The direction itself is the capture's to record.
  // PRESERVE_OFF=topBarDirection
  if (live.top?.held && live.top.tall && copy.top && copy.top.tall && !copy.top.any && !(copy.top.dir && !ruleOff('topBarDirection'))) lost['top-bar-not-held'].push({ at: live.top.at || { blockId: 'el:header' }, detail: `a bar ${live.top.h} px tall stays at the top of the window as the live page scrolls, none does in the copy` });
  // The other way round: no bar is across the top at either depth on the live page, and one is at both in the copy.
  // A header that slides away as the page goes down and comes back going up was never watched by the capture where
  // the window takes hold of it only after the first scroll, and the copy's header stayed over the page all the way
  // down; the check read the copy as matching (Lobie, seen by eye; Shopify working set, 2026-12-23). The check goes
  // down the page, so a header that turns with the direction is away at both depths. With topBarHeld's platforms.
  // PRESERVE_OFF=topBarStays
  // Gone two screens down on both, back after a few steps up on the live page alone.
  if (otherPlatform() && !ruleOff('topBarBack') && live.top?.tall && copy.top?.tall && live.top.back && !copy.top.down && copy.top.back === false) lost['top-bar-not-back'].push({ at: live.top.at || { blockId: 'el:header' }, detail: `a bar ${live.top.h} px tall comes back at the top of the window when the live page is scrolled up again, none does in the copy` });
  // Links and buttons in the live page's header as it opens, not one of them in the copy's.
  // (Only where the copy keeps the part cut down: one shown whole, or not cut at all there, is another matter.)
  if (otherPlatform() && !ruleOff('scrollCutCheck')) for (const k in live.cuts || {}) { const l = live.cuts[k], c = copy.cuts?.[k]; if (l.run >= 0.5 && c && c.run < l.run / 3 && c.hi < 0.5) lost['scroll-effect-lost'].push({ at: l.at || at(k), detail: `${k}: a big picture is uncovered as the page scrolls on the live page (${Math.round(l.run * 100)}% of it), not in the copy (${Math.round(c.run * 100)}%)` }); }
  if (otherPlatform() && !ruleOff('topBarMissing') && live.atTop && copy.atTop && live.atTop.n >= 2 && copy.atTop.n === 0) lost['top-bar-missing'].push({ at: live.atTop.at || { blockId: 'el:header' }, detail: `the header shows ${live.atTop.n} links, buttons and marks as the live page opens, none as the copy does` });
  if (otherPlatform() && !ruleOff('topBarStays') && live.top && live.top.tall && !live.top.any && copy.top?.held && copy.top.tall) lost['top-bar-stays'].push({ at: copy.top.at || { blockId: 'el:header' }, detail: `a bar ${copy.top.h} px tall stays at the top of the window as the copy scrolls down, none does on the live page` });
  // A bar the live page shows near its top and takes away further down (the stock Shopify bar: gone going down, back
  // going up) reads as "any" above, so a copy that keeps it showing all the way down passed: Tote Label's phone copy,
  // whose recorder had dropped the bar's turn, showed its logo and menu over every screen and nothing was found
  // (Shopify round 5, seen by eye 2026-12-25). Two screens down, after the same jump on both sides, the live page
  // holds no bar and the copy does. Not where the copy holds a part recorded as turning with the scroll's direction:
  // such a bar answers the way the page is scrolled, and after this one jump the copy's can still show where the live
  // one has gone, though under a wheel both hide alike (Hikeep, round 5). PRESERVE_OFF=topBarStaysDown
  else if (otherPlatform() && !ruleOff('topBarStays') && !ruleOff('topBarStaysDown') && live.top && live.top.tall && live.top.any && live.top.down === false && copy.top?.held && copy.top.down && copy.top.tall && (!copy.top.dirAny || copy.top.stepped)) lost['top-bar-stays'].push({ at: copy.top.at || { blockId: 'el:header' }, detail: `a bar ${copy.top.h} px tall stays at the top of the window two screens down the copy, where the live page has taken its bar away` });
  return lost;
}
