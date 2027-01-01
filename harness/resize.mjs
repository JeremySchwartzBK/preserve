// Size check: parts sized once for one width (Squarespace's scripts measure the window and write fixed sizes into the
// page; a copy keeps those numbers, so they're only right at the width the capture saw). Ontario Lacrosse's slider and
// highlight marks were this family (2026-10-21). Three looks per extra width, each layout:
//   1. the copy opened at that width, compared with the live page opened at that width;
//   2. the copy opened at its capture width and then resized to that width, compared with (1): a resize-only fault;
//   3. a fixed-size detector: elements with sizes written into the page that kept them while their container changed
//      size, listed so new widget types turn up even before they look wrong.
// Usage: node resize.mjs <liveUrl> <copyBase e.g. http://127.0.0.1:8080/<id>> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { diffPct } from './check.mjs';
import { PROFILES, launch, sleep, OVERLAY_SELECTORS, markPromos, FREEZE_ANIMATED_IMAGES, PAUSE_LOOPS, BOT_CHECK_RE, routeFontSwaps, OVERLAY_HIDE_CSS, copyOnly, otherPlatform, unlockPromoLock, unholdPage, addStyle, ENDLESS_MOTION_RECTS, phoneRootClip, gotoSteady } from './lib.mjs';
import { ruleOff } from './rules.mjs';
import { TIMED_PART_RECTS } from './timed-parts.mjs';

// One extra width per layout in the quality check (each costs two live loads and three copy loads); tests can pass more.
// 1728: a window wider than the capture's. Sizes a site's script writes from the window stood at the capture width in
// the copy and nothing looked above it (a gallery with an empty band beside it; Dec 15 spot check).
export const WIDTHS = { desktop: [1024, 1728], mobile: [360] };
const BASE = { desktop: 1440, mobile: 390 };

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y < h + vh; y += Math.round(vh * 0.6)) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(250); }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(1200);
}

// Elements carrying written-in pixel sizes or offsets, with their size and their container's, keyed by position in
// the document so the same element can be found at another width.
const sizedElements = () => [...document.querySelectorAll('body *')].map((el, i) => {
  const st = el.getAttribute('style') || '';
  if (!/(^|;)\s*(width|height|left|top|transform|font-size)\s*:[^;]*\d(\.\d+)?px/.test(st)) return null;
  const p = el.parentElement; if (!p) return null;
  const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
  if (r.width < 40 || pr.width < 40) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  return { i, w: r.width, pw: pr.width, left: r.left - pr.left, cls: (el.className && typeof el.className === 'string' ? el.className.split(' ').filter((c) => c && !/^z[a-z0-9]{1,3}$/.test(c)).slice(0, 2).join('.') : '') || el.tagName.toLowerCase(), label: (el.closest('[id^="block-"],section') || el).id || '' };
}).filter(Boolean);

// fontSwaps: the live site's font files that the copy shows a substitute for, each with the substitute's file. The live
// page is shown with the same substitutes here, so a font the owner hasn't supplied yet (it is asked about in the Fonts
// step) doesn't read as the page differing at another width: Myrtle Village Green's Adobe headline font, drawn in its
// substitute, read as 13% of the first screen differing (Nov 28 showcase re-run). This check is about how the page
// fits other widths; the font itself is compared at the capture width.
// The whole page as a visitor scrolling down it sees it: one window-sized picture per screen, put together. A browser's
// own whole-page picture doesn't scroll the page, so backgrounds the page's script lays in as a section scrolls into
// view (Squarespace's moving backgrounds) are missing: One Mag's "Responsibility" section came out as a black block in
// the copy's picture (and in the live page's at another width) although both show it normally when scrolled to
// (other-widths audit, 2026-11-28).
// How much of the live page at another width is allowed to differ: the live page's own variation there (two live
// visits at that width), and also how far the live page had moved from what was captured at the layout's own width
// (the check's second live visit against the capture). A site that shows each visit one of two heroes (Mercury, an
// experiment: the capture got the landscape hero, both later visits the dark one) was held for 52% of its first screen
// at 1024 although its copy was the page as captured, since the two visits at 1024 agreed with each other
// (custom-built sites, held-back set, 2026-12-25). PRESERVE_OFF=widthsSelfNoise
export function widthNoise(r, self) {
  const own = ruleOff('widthsSelfNoise') ? {} : self || {};
  return {
    firstScreen: Math.max(r?.liveNoise?.firstScreen?.pct || 0, own.firstScreen?.pct || 0),
    fullPage: Math.max(r?.liveNoise?.fullPage?.pct || 0, own.fullPage?.pct || 0),
  };
}

// A phone page a little wider than its window opens at its natural size, but a browser zooms it out when the window is
// then resized, so the whole picture shrinks though nothing on the page moved: SoccerMaxx's row of fourteen slideshow
// dots makes its page 376 wide at 360, on the live store as in the copy, and the copy was held for breaking on
// resize (2026-12-27). The zoom is put back before the picture is taken. PRESERVE_OFF=resizeZoomBack
export async function zoomBack(page) {
  if (ruleOff('resizeZoomBack')) return;
  if (!(await page.evaluate(() => visualViewport.scale < 0.999).catch(() => false))) return;
  const cdp = await page.context().newCDPSession(page).catch(() => null); if (!cdp) return;
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }).catch(() => {}); await sleep(200);
  await page.evaluate(() => scrollTo(0, 0)).catch(() => {}); await cdp.detach().catch(() => {});
}

// (See open() below: parts the site eases back after the scroll, given up to three seconds to come to rest.)
export const SETTLE_BACK = async () => {
  const look = () => [...document.body.querySelectorAll('[style*="transform"],[style*="translate"],[style*="opacity"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).slice(0, 400).map((e) => e.style.transform + e.style.translate + e.style.opacity).join('|').replace(/-?\d*\.\d+/g, (n) => (+n).toFixed(2));
  let last = look(), still = 0; const t0 = performance.now();
  while (performance.now() - t0 < 3000 && still < 2) { await new Promise((o) => setTimeout(o, 250)); const now = look(); still = now === last ? still + 1 : 0; last = now; }
};
export async function stitchedShot(page, file) {
  const { w, h, vh } = await page.evaluate(() => ({ w: document.documentElement.clientWidth, h: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0), vh: innerHeight }));
  const tiles = [];
  for (let y = 0; ; y += vh) {
    // Jumps, and reads where the page landed only after it settles: a page that scrolls smoothly (Colorize) was still at
    // its old place when asked, so each screen was pasted where the last one had been and the picture repeated parts.
    await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.min(y, Math.max(0, h - vh)));
    await sleep(350);
    // An entrance the site plays each time a part comes into the window (a theme that fades its text in again at
    // every arrival) is given time to end, up to a second and a half: at 350 ms the live page's headings were
    // photographed half faded where the copy, whose entrances play once, showed them whole, and the two pages read
    // as different down the page (Little Big Bikes, 12.5% at 1024 wide; Shopify working set, 2026-12-23). The copy
    // is photographed the same way. Not Squarespace until a site check there. PRESERVE_OFF=stitchWaitsEntrances
    if (otherPlatform() && !ruleOff('stitchWaitsEntrances')) await page.evaluate(() => { const run = document.getAnimations().filter((a) => { try { const t = a.effect && a.effect.getComputedTiming(), e = a.effect && a.effect.target, r = e && e.getBoundingClientRect(); return a.playState === 'running' && t && isFinite(t.endTime) && t.endTime - (t.localTime || 0) < 4000 && r && r.bottom > 0 && r.top < innerHeight; } catch { return false; } }); return run.length ? Promise.race([Promise.all(run.map((a) => a.finished.catch(() => 0))), new Promise((r) => setTimeout(r, 1500))]).then(() => new Promise((r) => requestAnimationFrame(() => r(run.length)))) : 0; }).catch(() => 0);
    // A picture that has only just come into the window is given up to two seconds to arrive: at 350 ms a lazy picture
    // can still be on its way, and the screen is photographed with a bare place where a visitor sees the picture a
    // moment later. The live page is photographed the same way. Not Squarespace until a site check there.
    // PRESERVE_OFF=stitchWaitsPictures
    if (otherPlatform() && !ruleOff('stitchWaitsPictures')) await page.evaluate(() => { const ims = [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.width > 20 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && (i.currentSrc || i.getAttribute('src')); }); return Promise.race([Promise.all(ims.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })).then(() => i.decode().catch(() => 0)))), new Promise((r) => setTimeout(r, 2000))]).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); }).catch(() => 0);
    const at = await page.evaluate(() => scrollY);
    tiles.push({ at, buf: await page.screenshot() });
    if (at + vh >= h || y >= h) break;
    // A header pinned to the window is drawn once, at the top, as on the page itself: a header that hides as the page
    // scrolls down and comes back on the way up was in some screens and not others, depending on how the page had last
    // scrolled, and read as the copy differing from itself after a resize (We Are Sunnie, Nov 29 showcase re-run).
    // Other pinned layers stay: Squarespace's moving backgrounds are pinned to the window too.
    if (tiles.length === 1) await page.evaluate(() => document.querySelectorAll('body *').forEach((e) => { if (e.closest('header,#header,.header') && getComputedStyle(e).position === 'fixed' && getComputedStyle(e).visibility !== 'hidden') { e.setAttribute('data-pv-stitch-hid', ''); e.style.setProperty('visibility', 'hidden', 'important'); } })).catch(() => 0);
    // So is a header that sticks (Almada's theme keeps its header in a sticky section named for it): hidden on the way
    // down on one side and not yet on the other, it was drawn again at the top of every screen of the copy (2027-01-01).
    // PRESERVE_OFF=stitchStuckHeader
    if (tiles.length === 1 && otherPlatform() && !ruleOff('stitchStuckHeader')) await page.evaluate(() => document.querySelectorAll('body *').forEach((e) => {
      if (getComputedStyle(e).position !== 'sticky' || e.hasAttribute('data-pv-stitch-hid')) return;
      const r = e.getBoundingClientRect(); if (r.height < 10 || r.height > 250 || r.width < innerWidth / 2 || r.top > 250) return;
      if (!/header/i.test(`${e.tagName} ${e.id} ${e.getAttribute('class') || ''}`) && !e.querySelector('header,#header,.header')) return;
      for (const x of [e, ...e.querySelectorAll('*')]) { if (getComputedStyle(x).visibility === 'hidden') continue; x.setAttribute('data-pv-stitch-hid', ''); x.style.setProperty('visibility', 'hidden', 'important'); }
    })).catch(() => 0);
  }
  await page.evaluate(() => { document.querySelectorAll('[data-pv-stitch-hid]').forEach((e) => { e.removeAttribute('data-pv-stitch-hid'); e.style.removeProperty('visibility'); }); scrollTo(0, 0); }).catch(() => 0);
  const first = await sharp(tiles[0].buf).metadata(), k = first.width / w;
  await sharp({ create: { width: first.width, height: Math.round(Math.max(h, vh) * k), channels: 4, background: '#ffffff' }, limitInputPixels: false })
    .composite(tiles.map((t) => ({ input: t.buf, top: Math.round(t.at * k), left: 0 })))
    .png().toFile(file);
}

// Blocks holding a frame whose host's bot check stopped our browser (its page asks to verify the browser).
export async function botCheckedBlocks(page) {
  const out = new Set();
  for (const f of await page.$$('iframe')) {
    try {
      const fr = await f.contentFrame(); if (!fr) continue;
      const text = await fr.evaluate(() => (document.body?.innerText || '').slice(0, 2000));
      if (!BOT_CHECK_RE.test(text)) continue;
      const id = await f.evaluate((e) => e.closest('[id^="block-"]')?.id || null);
      if (id) out.add(id);
    } catch {}
  }
  return [...out];
}

// How much taller one slide of a self-playing slideshow is than another, by the slideshow's own record (data-pv-gal
// steps), in page pixels: the live photo and the copy's catch different slides, and all that stands below moves by it.
// Dos Foxes' hero at 360 wide, 149 px between two slides, was more than the comparison lines up by itself, and an
// identical page read as 14.5% different (Shopify held-back stores, 2026-12-30). Runs in the page.
export const SLIDE_HEIGHTS = () => Math.max(0, ...[...document.querySelectorAll('[data-pv-gal]')].map((g) => { try {
  const j = JSON.parse(g.getAttribute('data-pv-gal')); if (!(j.auto > 0) || !Array.isArray(j.steps)) return 0; const seen = new Map();
  for (const st of j.steps) (st || []).forEach((x, k) => { const h = /(?:^|;)\s*height:\s*([\d.]+)px/.exec(x?.[1] || ''); if (h) { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(+h[1]); } });
  return Math.max(0, ...[...seen.values()].map((l) => Math.max(...l) - Math.min(...l)));
} catch { return 0; } }));

// Where the page's films stand, in the page's own measure; one set by the scroll place stays in the picture.
export const FILM_RECTS = () => [...document.querySelectorAll('video:not([data-pv-sfilm])')].map((v) => {
  let r = v.getBoundingClientRect(), x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
  for (let p = v.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue; const q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom); }
  return { x: x0 + scrollX, y: y0 + scrollY, w: x1 - x0, h: y1 - y0 };
}).filter((m) => m.w > 20 && m.h > 20);
export async function resizeCheck(url, copyBase, outDir, { widths = WIDTHS, fontSwaps = {}, lap = () => {}, addTime = null } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await launch();
  // Each width is four openings: the live page twice, the copy, and the copy resized. They were made one after the
  // other, 183 to 304 seconds a page. Now two at a time, one of the live page beside one of the copy (which is
  // served from this machine), so the owner's site still gets one visitor at a time and the two live pictures are
  // still taken an opening apart: how much the live page differs from itself between them is what the comparison
  // allows, and two pictures taken at the same moment would understate it. The copy's openings get a browser of
  // their own. Only when the caller keeps the times per opening (addTime), since one stopwatch can't time two things.
  const together = !!addTime && !ruleOff('widthsTogether');
  const browser2 = together ? await launch() : null;
  const out = {};
  // The full page at the window's width: a few pixels sticking out sideways would otherwise widen the picture and
  // shift every row of the comparison.
  // On the live page the pop-ups are looked for once more just before the photo: one that opens some seconds in (a
  // theme's sign-up window, five seconds after the page) opened after the first look and before the photo, and both
  // live photos at 360 wide carried it over the first screen while the copy rightly lacks it: 52% "differs at other
  // widths" (Mackage's phone copy, 2026-12-22). Its pinned layer is drawn inside a component, so the pass that leaves
  // late pinned parts out of both pictures (in open, below) does not see it. Other platforms only until a Squarespace
  // site check.
  const shot = async (page, name, live = false) => {
    if (live && otherPlatform() && !ruleOff('promosBeforePhoto')) { const n = await page.evaluate(markPromos).catch(() => 0); if (n) { await page.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(',')).catch(() => 0); await sleep(300); } }
    const f = path.join(outDir, name); await page.screenshot({ path: f + '.png' });
    await stitchedShot(page, f + '-full.png'); return f;
  };
  const open = async (prof, w, target, { copy = false, startW } = {}) => {
    const c = PROFILES[prof].context;
    // The copy's page rules forbid it from fetching anything (connect-src 'none'), which also stopped the first-frame step
    // below from reading its own pictures, so copies kept moving pictures in these photos; the rules are set aside here.
    const ctx = await (copy && browser2 ? browser2 : browser).newContext({ ...c, viewport: { width: startW || w, height: c.viewport.height }, ignoreHTTPSErrors: true, bypassCSP: copy });
    if (!copy) await routeFontSwaps(ctx, fontSwaps);
    if (copy) {
      await copyOnly(ctx);
      // (__pvGalHeld: a slideshow that plays by itself stays on its first slide. The copy opened at a width and the copy
      // resized to it were photographed on different slides whenever the machine was busy: Rawls' hero, 15% "breaks on
      // resize" for a page that resizes well; Shopify working set, 2026-12-28. PRESERVE_OFF=widthsGalHeld)
      await ctx.addInitScript((held) => { window.__pvStill = true; if (held) window.__pvGalHeld = true; }, !ruleOff('widthsGalHeld'));
    }
    const page = await ctx.newPage();
    await gotoSteady(page, target, { waitUntil: 'load', timeout: 90000 });
    if (!copy) await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await sleep(2000);
    if (startW) { await page.setViewportSize({ width: w, height: c.viewport.height }); await sleep(1500); if (c.isMobile) await zoomBack(page); }
    await scrollThrough(page);
    // Back at the top, parts the site eases back to where the scroll puts them are given time to get there, up to three
    // seconds: apear.nl's hero wall, tilted at the top and flattened as the page scrolls, is eased back by the site's own
    // interactions over a second or two, and the photo caught it still flat in the copy, which reads the page at once
    // after the scroll, against a tilted wall on the live page (28.8% of the first screen at 1024; Webflow thread,
    // 2026-12-26). Both pages wait the same way: until what the first screen's parts have written on them holds still
    // for half a second. Other platforms only. PRESERVE_OFF=widthsSettleBack
    if (otherPlatform() && !ruleOff('widthsSettleBack')) await page.evaluate(SETTLE_BACK).catch(() => {});
    // Animated pictures on their first frame, in the copy and on the live page alike, so a moving GIF doesn't read as a
    // resize fault (Ken Edits, Nov 18 showcase re-run) or as the copy differing from the live page because each photo
    // caught a different frame (Jamesy World's hero, Nov 28 showcase re-run).
    await page.evaluate(FREEZE_ANIMATED_IMAGES).catch(() => 0);
    // Endless animations (Second Story's sliding strip of pictures) at their start, on the live page and in the copy:
    // otherwise each photo catches them at a different moment and the pages read as different (Nov 18 showcase re-run).
    await page.evaluate(PAUSE_LOOPS, 'start').catch(() => null);
    if (!copy) { await page.evaluate(markPromos).catch(() => 0); if (otherPlatform()) await page.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(',')).catch(() => 0); await unholdPage(page).catch(() => ''); await addStyle(page, OVERLAY_HIDE_CSS); await phoneRootClip(page).catch(() => false); await sleep(300); }
    // With its bars gone the live page is given what any visitor's window gives it sooner or later, a real change of
    // width (one pixel wider and back), as the capture does before it reads measured heights (markMeasuredVars):
    // Horizon answers the bar going with a header-group height of 0 and a real resize with the header's own height,
    // so the live photo's top band stood 60 px taller than the copy's at 360 wide and matched at the capture width
    // (My Cedar and Stone, held by this alone, 2026-12-11). Other platforms only.
    if (!copy && otherPlatform()) { const vp = page.viewportSize(); if (vp) { await page.setViewportSize({ width: vp.width + 1, height: vp.height }).catch(() => {}); await sleep(200); await page.setViewportSize(vp).catch(() => {}); await sleep(500); } }
    // Anything pinned to the window other than the header (chat bubbles, cookie and promo bars that came late) is left
    // out of both pictures: the width comparison is about the page.
    await page.evaluate(() => document.querySelectorAll('body *').forEach((e) => { if (getComputedStyle(e).position === 'fixed' && !e.closest('header,#header,.header')) e.style.setProperty('visibility', 'hidden', 'important'); })).catch(() => 0);
    // Video is left out of both pictures too, keeping its space: the live site's player can't play in our browser
    // ("Video is not available"), while the copy plays its own file, and a playing video differs from itself anyway.
    // A film the copy sets by the scroll place and never plays (build.mjs SFILM_SCRIPT) stands in for a drawing the live
    // page shows, so it stays in the picture. PRESERVE_OFF=scrollFilmSeen
    await page.evaluate((keep) => document.querySelectorAll('video, .video-player, .sqs-video-background, .sqs-video-background-native, .ps-video-background, .ps-video-background-native, [data-config-video], [data-config-native-video], [data-config-video-background]').forEach((e) => { if (keep && e.matches('video[data-pv-sfilm]')) return; e.style.setProperty('visibility', 'hidden', 'important'); }), !ruleOff('scrollFilmSeen')).catch(() => 0);
    // So are section backgrounds Squarespace draws with an effect (parallax, liquid...), keeping their space: live draws
    // them with its own script, which can size its drawing before the page has settled and leave it short (Frankly Good
    // Coffee's hero at 1024 wide, an orange band under the picture on every visit there), while the copy draws its own
    // stand-in. The width where the copy was made still compares them.
    // By a style sheet, which also covers the copy's picture inside (its own style says visible).
    await addStyle(page, '[data-controller^="BackgroundImageFX"],[data-controller^="BackgroundImageFX"] *{visibility:hidden!important}');
    return { ctx, page };
  };
  try {
    for (const [prof, ws] of Object.entries(widths)) {
      // Written-in sizes at the capture width, to compare against each extra width.
      let atBase = [];
      lap(null);
      try { const b = await open(prof, BASE[prof], `${copyBase}/${prof}`, { copy: true }); atBase = await b.page.evaluate(sizedElements); await b.ctx.close(); } catch {}
      lap(`widths ${prof}: copy at its own width`);
      for (const w of ws) {
        const r = { width: w };
        try {
          // The live page twice: how much it differs from itself (slideshows, animations) is allowed on top.
          const timedAs = async (name, fn) => { const t = Date.now(); const v = await fn(); if (together) addTime(name, (Date.now() - t) / 1000); else lap(name); return v; };
          const dpr = PROFILES[prof].context.deviceScaleFactor || 1;
          const doLive = () => timedAs(`widths ${prof} ${w}: live`, async () => { const live = await open(prof, w, url); const lf = await shot(live.page, `live-${w}`, true); const blocked = await botCheckedBlocks(live.page); await live.ctx.close(); return { lf, blocked }; });
          const doLive2 = () => timedAs(`widths ${prof} ${w}: live again`, async () => { const live2 = await open(prof, w, url); const lf2 = await shot(live2.page, `live2-${w}`, true); await live2.ctx.close(); return lf2; });
          const doMoved = () => timedAs(`widths ${prof} ${w}: copy resized`, async () => { const moved = await open(prof, w, `${copyBase}/${prof}`, { copy: true, startW: BASE[prof] }); const mf = await shot(moved.page, `resized-${w}`); await moved.ctx.close(); return mf; });
          const doFresh = (blocked) => timedAs(`widths ${prof} ${w}: copy`, async () => {
          const fresh = await open(prof, w, `${copyBase}/${prof}`, { copy: true }); const cf = await shot(fresh.page, `copy-${w}`);
          const atW = await fresh.page.evaluate(sizedElements);
          // Slideshows that play on their own timer are left out of the live-against-copy comparison: the copy holds its
          // first slide here while the live one has moved on, or is between slides (Ela House, 2026-11-28: a different
          // photo read as 14% of the first screen differing). Their place and size still count, as does everything else;
          // the slides themselves are compared at the capture width, where the live page is photographed on the same slide.
          // A Swiper that plays by itself is the same case, here with the copy keeping time with the live one and the two
          // pictures landing either side of a change (De Bildung Academie's fading hero, a slide every 6.5 s: copy and live
          // moved on within a second of each other, and the first screen read as 58% different; Webflow, 2026-12-11).
          // So is a row that slides along by itself all the time (data-pv-gal strip.drift): live and copy are never at
          // the same point of the loop (Green Mat Workshop's course cards at 1024: 12.6% of the first screen, 2026-12-11).
          const timed = await fresh.page.evaluate(() => [...document.querySelectorAll('[data-pv-gal]')].filter((g) => { try { const j = JSON.parse(g.getAttribute('data-pv-gal')); return j.auto > 0 || !!(j.strip && j.strip.drift); } catch { return false; } })
            .concat([...document.querySelectorAll('[data-pv-swiper]')].filter((g) => { try { return !!JSON.parse(g.getAttribute('data-pv-swiper')).autoplay; } catch { return false; } }))
            // And a row that steps along by itself on a timer (data-pv-scr auto: a theme's hero built as a row that
            // scrolls a slide every few seconds): Tilezone's hero showed another slide in the live picture and that
            // alone held the copy, 25% of the phone's first screen (Shopify held-back stores, 2026-12-22).
            .concat([...document.querySelectorAll('[data-pv-scr]')].filter((g) => { try { return JSON.parse(g.getAttribute('data-pv-scr')).auto > 0; } catch { return false; } }))
            .map((g) => { const r = g.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }).filter((m) => m.w > 0 && m.h > 0)).catch(() => []);
          // So is a drawing an animation player keeps redrawing (lottie.mjs): the styles' own loops are held at their
          // start above, but the player's code moves these, so each picture catches another frame. Advalo's first screen
          // is half such a drawing: two pictures of the live page were 12 to 17% apart, the copy, which plays the same
          // file, 25% from live, and that alone held it (Webflow, 2026-12-22). Left out of the copy-against-itself
          // comparison below as well.
          const drawn = ruleOff('widthsDrawn') ? [] : await fresh.page.evaluate(ENDLESS_MOTION_RECTS, 'drawn').catch(() => []);
          if (drawn.length) { timed.push(...drawn); r.drawnLeftOut = drawn.length; }
          // And parts the copy takes round on a timer as the site did (timed-parts.mjs): live is at another stop.
          { const round = await fresh.page.evaluate(TIMED_PART_RECTS).catch(() => []); if (round.length) { timed.push(...round); r.roundLeftOut = round.length; } }
          // And the place of a film: films are hidden in both pictures (above), and what lies under one is the player's
          // business, black on the live page and the film's still in the copy (Almada's second picture at 1024 wide, the
          // largest part of an 11.7% that held a copy that matched, 2027-01-01). Its size still counts.
          // PRESERVE_OFF=widthsFilms
          if (otherPlatform() && !ruleOff('widthsFilms')) {
            const films = await fresh.page.evaluate(FILM_RECTS).catch(() => []); if (films.length) { timed.push(...films); r.filmsLeftOut = films.length; }
          }
          // So are widgets the live page couldn't show us because their host's bot check stopped our browser (Colorize's
          // sign-up form, Nov 29 showcase re-run): the live picture has the "verify your browser" box where the copy
          // keeps the real form. The block's place and size still count.
          if (blocked.length) {
            const held = await fresh.page.evaluate((ids) => ids.map((id) => document.getElementById(id)).filter(Boolean).map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }).filter((m) => m.w > 0 && m.h > 0), blocked).catch(() => []);
            timed.push(...held); r.botCheckedLeftOut = held.length;
          }
          const slides = otherPlatform() && !ruleOff('widthsSlideHeights') ? await fresh.page.evaluate(SLIDE_HEIGHTS).catch(() => 0) : 0;
          await fresh.ctx.close();
          return { cf, atW, timed, drawn, slides };
          });
          let lf, blocked, lf2, cf, atW, timed, drawn, slides, mf;
          if (together) {
            [{ lf, blocked }, mf] = await Promise.all([doLive(), doMoved()]);
            [lf2, { cf, atW, timed, drawn, slides }] = await Promise.all([doLive2(), doFresh(blocked)]);
            lap(null);
          } else {
            ({ lf, blocked } = await doLive()); lf2 = await doLive2(); ({ cf, atW, timed, drawn, slides } = await doFresh(blocked)); mf = await doMoved();
          }
          r.firstScreen = await diffPct(lf + '.png', cf + '.png', null, timed, dpr);
          // (The slides' own heights are added to what the comparison lines up, 300 of 800 wide. PRESERVE_OFF=widthsSlideHeights)
          r.fullPage = await diffPct(lf + '-full.png', cf + '-full.png', null, timed, dpr, null, slides > 4 ? { shift: 300 + Math.min(400, Math.ceil(slides * 800 / w * 1.2)) } : {});
          // The whole-page photo begins with the same screen, photographed a moment later. Where the two first-screen photos
          // differ, the tops of the two whole-page photos are compared as well and the closer pair counts: a screen that
          // matches once it has settled is right, and its first photo caught one of the pages too early (three wrongly
          // held copies, 7 to 39% apart in the first photo and 0 to 0.1% over the whole page, 2026-12-29). The same
          // small shift is allowed as in the first photo, so a part standing in another place still counts.
          // PRESERVE_OFF=widthsTopAgain
          if (r.firstScreen?.pct > 1 && !ruleOff('widthsTopAgain')) {
            const top = await diffPct(lf + '-full.png', cf + '-full.png', PROFILES[prof].context.viewport.height * dpr, timed, dpr, null, { shift: 40 });
            if (top && top.pct < r.firstScreen.pct) { r.firstScreenEarly = r.firstScreen.pct; r.firstScreen = top; }
          }
          if (timed.length - drawn.length - (r.roundLeftOut || 0)) r.slideshowsLeftOut = timed.length - drawn.length - (r.roundLeftOut || 0);
          // (What is left out as a drawing is left out here too: its frames are not the page differing from itself.)
          r.liveNoise = { firstScreen: await diffPct(lf + '.png', lf2 + '.png', null, drawn, dpr), fullPage: await diffPct(lf + '-full.png', lf2 + '-full.png', null, drawn, dpr) };
          r.resized = await diffPct(cf + '-full.png', mf + '-full.png', null, drawn, drawn.length ? dpr : 1, null, { shift: 40 });
          // A copy that reads as breaking is opened and resized once more, one after the other, and the closer pair
          // counts: a contact page 9.7% apart in one pair of photos was 0% apart in every later one, and was held
          // (2026-12-29). A page that does break does so both times. PRESERVE_OFF=resizedAgain
          if (r.resized?.pct > 2 && !ruleOff('resizedAgain')) {
            const again = async (name, startW) => { const o = await open(prof, w, `${copyBase}/${prof}`, { copy: true, startW }); const f = await shot(o.page, name); await o.ctx.close(); return f; };
            const cf2 = await again(`copy2-${w}`), mf2 = await again(`resized2-${w}`, BASE[prof]);
            const second = await diffPct(cf2 + '-full.png', mf2 + '-full.png', null, drawn, drawn.length ? dpr : 1, null, { shift: 40 });
            if (second && second.pct < r.resized.pct) { r.resizedFirst = r.resized.pct; r.resized = second; }
          }
          // How much the live page moves between its own two openings, read the same way (slideshows left out): a page
          // whose parts settle a few lines apart from one load to the next (Minaa B.'s section under the portrait, 7 lines
          // between the two live pictures) settles the same way in the copy, opened fresh or resized.
          r.liveNoise.resized = await diffPct(lf + '-full.png', lf2 + '-full.png', null, timed, dpr, null, { shift: 40 });
          // Fixed-size detector: an element that kept its exact written-in size although its container changed size,
          // and so now sticks out of its container (narrower width) or no longer fills it (wider width). Elements sized
          // by their own content, such as a highlight around a short phrase, keep their size and still fit: not flagged.
          const base = new Map(atBase.map((e) => [e.i, e]));
          r.fixedSize = atW.filter((e) => {
            const b = base.get(e.i); if (!b || Math.abs(e.pw - b.pw) < 20 || Math.abs(e.w - b.w) >= 1) return false;
            const r0 = b.w / b.pw;
            return r0 > 0.3 && r0 < 1.05 && (e.w > e.pw + 2 || (r0 > 0.9 && e.w < e.pw * 0.9));
          }).slice(0, 8).map((e) => ({ what: e.cls, block: e.label, widthPx: Math.round(e.w), containerPx: Math.round(e.pw) }));
        } catch (e) { r.error = String(e.message).split('\n')[0].slice(0, 200); }
        lap(`widths ${prof} ${w}: comparing pictures`);
        (out[prof] ||= []).push(r);
      }
    }
  } finally { await browser.close(); if (browser2) await browser2.close(); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [url, copyBase, outDir] = process.argv.slice(2);
  console.log(JSON.stringify(await resizeCheck(url, copyBase, outDir), null, 1));
  process.exit(0);
}
