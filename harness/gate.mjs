// Quality check for a finished copy. Decides one of three outcomes (rules confirmed by Jeremy 2026-10-07):
//   pass            nothing wrong found
//   ship-with-note  only known limitations that known-limitations.md marks "Ship with note" (the note names them)
//   fail            any failed visual/content check, any "Fail" limitation, or anything we can't account for
// There is no "close enough" score: every threshold below guards one specific kind of breakage.
import { probeFoldRows, foldRowFaults } from './fold-rows.mjs';
import { deadRows, stuckRows, menuStays, menuDownFault } from './menu-levels.mjs';
import { bareBehind } from './header-menus.mjs';
import { topButtonFault } from './top-button.mjs';
import { searchDead, filmBarShows } from './search-button.mjs';
import { deadColours } from './card-colours.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { check, diffPct, firstScreenInTurn, probeGalleries, probeMotion, screensOf, movesByItself, textFlickers, opensInView, probeStuck, probePhoneMenu, probeMenuRow, menuLostLinks, menuMisplaced, menuFootOff, countBrokenImages } from './check.mjs';
import { loadPins, shootPins, comparePins } from './pins.mjs';
import { MOVE_FAMILY, codeOf } from './fix-menu.mjs';
import { PROFILES, launch, sleep, OVERLAY_SELECTORS, markPromos, fullPageShot, fontSwapsFor, routeFontSwaps, OVERLAY_HIDE_CSS, hideOverlays, pastBotWall, gotoSteady, otherPlatform } from './lib.mjs';
import { timeCopy, TARGET_MS } from './loadtime.mjs';
import { resizeCheck, widthNoise } from './resize.mjs';
import { probeBehavior, compareBehavior, hoverAgain } from './behavior.mjs';
import { currentReplica } from '../platform/worker/src/index.js';
import { probeControls, compareControls, liveGapsOver, roundTrips } from './controls.mjs';
import { inventory } from './inventory.mjs';
import { probeLayout, compareLayout, LAYOUT_WIDTHS } from './layout.mjs';
import { policyHeaders } from './policy.mjs';
import { rulesRecord, ruleOff } from './rules.mjs';

// Parts that move by themselves on the live page and stay still in the copy, from one look at each (check.mjs
// probeMotion). Still means still: a part that moves in the copy, only less between the look's two pictures than on
// the live page, is not held as frozen. A drawing that plays the same file at the same pace changed 2.2% of its cell
// on the live page and 1.4% in the copy, where it starts as it comes into view and so is at another point of its
// round when looked at (Advalo, phone, 2026-12-22). Half of what counts as moving is enough here.
// PRESERVE_OFF=stillMeansStill: only what counts as moving.
// Nor the edge of something that moves in the copy too: a square of the window that barely moves on the live page
// (under twice what counts as moving, and not under a film) is not held when the copy moves in a square touching it.
// A slow shape drifting over Kelly Agency's first screen moved in the same squares on both, and its rim reached one
// square more in the live page's look (2.7% of it) than in the copy's, then the other way round on the next look
// (Webflow working set, 2026-12-23). PRESERVE_OFF=edgeOfMotion
export const heldStill = (liveM, copyM) => {
  const stirs = (m) => !!m && (m.moving || (!ruleOff('stillMeansStill') && m.frac >= 0.01));
  const edge = (k, m) => {
    const c = /^cell:(\d+):(\d+)$/.exec(k); if (!c || ruleOff('edgeOfMotion') || m.overVideo || !(m.frac < 0.04)) return false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && stirs((copyM || {})[`cell:${+c[1] + dr}:${+c[2] + dc}`])) return true;
    return false;
  };
  // Nor a square under a film on the live page that the same film, playing, reaches into in the copy: with the strip
  // above the header left out of the copy the film sat 49 px higher there and filled 47% of the square in place of
  // 64%, so the square did not count as "under a film", and the corner of the frame in it happened to be still
  // between the look's pictures (Mackage, phone, Shopify working set, 2026-12-23). PRESERVE_OFF=filmReachesIn
  // (On the live page the film may itself only reach into the square: both are then partly under one playing film.)
  const film = (k, m) => !ruleOff('filmReachesIn') && !!(m.overVideo || m.byVideo) && !!(copyM[k].byVideo || copyM[k].overVideo);
  // Nor a square that a third-party frame reaches into which the copy keeps as a still picture, as every copy does
  // (a visible add-on is frozen as it looked): the name of an episode sliding along a Spotify player was "a part
  // that moves by itself on the live page and stays still", the one such part on Branchspace's phone page, in four
  // rounds running (Webflow held-back set, 2026-12-26). A film playing there on the live page is still held: that
  // is a film the capture should have saved as one. PRESERVE_OFF=frozenFrameMoves
  const still = (k, m) => !ruleOff('frozenFrameMoves') && !m.overVideo && !!copyM[k].byStill;
  // Nor the square beside one, when it barely moves: the film in Guests on Earth's add-on row reaches a few lines into
  // the square above, 2.4% of it, too little for its still picture to count as reaching in, and the quiet section
  // above was held as frozen in both rounds (Shopify working set, 2027-01-02). The square touching it has to move on
  // the live page and be that still picture in the copy. Other platforms. PRESERVE_OFF=besideStill
  const beside = (k, m) => {
    const c = /^cell:(\d+):(\d+)$/.exec(k); if (!c || !otherPlatform() || ruleOff('besideStill') || m.overVideo || !(m.frac < 0.04)) return false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const n = `cell:${+c[1] + dr}:${+c[2] + dc}`; if ((dr || dc) && liveM[n]?.moving && copyM[n]?.byStill) return true; }
    return false;
  };
  return Object.entries(liveM || {}).filter(([k, m]) => m?.moving && (copyM || {})[k] && !stirs(copyM[k]) && !edge(k, m) && !film(k, m) && !still(k, m) && !beside(k, m));
};

// Thresholds, calibrated on the five hand-checked copies (see gate-calibration in the write-up).
// The cells that do not move by themselves on both pages.
export const notSelfOnBoth = (keys, at, live, copy) => keys.filter((k) => !(live.has(at(k)) && copy.has(at(k))));
// Lost entrances that sit in a cell next to one found moving by itself on the live page (keys in:<row>:<col>), taken
// to be the same moving thing (see the call). -> the lost ones left.
export const besideSelf = (lost, self) => {
  const rc = (k) => { const m = /^in:(\d+):(\d+)$/.exec(k); return m ? [+m[1], +m[2]] : null; };
  const near = (a, b) => !!(a && b && Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1);
  return lost.filter((k) => ![...self].some((x) => near(rc(k), rc(x))));
};

export const LIMITS = {
  // Re-calibrated 2026-10-17 after the comparison started lining rows up (check.mjs diffPct): good copies of the six
  // test sites now differ by at most 3% (first screen) and 5% (whole page); kosa's misplaced stickers by 8-10% and 13-23%.
  firstScreenDiffPct: 6,    // first screen vs the live site with overlays hidden
  fullPageDiffPct: 8,       // whole page, scrolled through
  heightRatio: [0.85, 1.15],// copy page height / live page height: content missing or blown up
  stuckInvisible: 0,        // blocks still invisible after scrolling past them (animations that never ran)
  brokenImages: 0,
  blankImages: 0,           // images with no file, or lazy ones too small to ever load (check.mjs blankImages)
};

// How much the live page differs from itself between two visits (random sticker layouts, autoplaying slideshows,
// clocks, video frames). The copy is held to the same pixel limits plus that amount, so a page that is never the same
// twice isn't failed for it, while a still page keeps the strict limits.
// Behavior check (behavior.mjs): moving pictures, videos under a still, hover, drag and scroll effects. On by default;
// PRESERVE_BEHAVIOR_CHECK=0 turns it off.
const BEHAVIOR_CHECK = process.env.PRESERVE_BEHAVIOR_CHECK !== '0';
// Every arrow, dot and buy button pressed on both pages (controls.mjs). Off switch: PRESERVE_CONTROLS_CHECK=0.
const CONTROLS_CHECK = process.env.PRESERVE_CONTROLS_CHECK !== '0';
// Part-by-part check (layout.mjs): each block's size, place, text wrapping, pictures and embedded widgets against the
// same block on the live page, at desktop, tablet and phone widths. On by default; PRESERVE_LAYOUT_CHECK=0 turns it off.
const LAYOUT_CHECK = process.env.PRESERVE_LAYOUT_CHECK !== '0';
const LAYOUT_TEXT = {
  'part-size-differs': 'a part of the page is a different size than on the live page',
  'part-moved': 'a part of the page sits in a different place than on the live page',
  'row-starts-elsewhere': 'a row of items starts at a different item than on the live page',
  'left-over-part': 'something shows that is not on the live page',
  'picture-size-differs': 'a picture shows at a different size than on the live page',
  'text-wraps-differently': 'text breaks onto a different number of lines than on the live page',
  'parts-overlap-differently': 'parts of the page overlap differently than on the live page',
  'part-cut-off': 'a part of the page runs off the edge of the window',
  'frame-missing': 'an embedded widget (a form, booking or map) is missing',
  'frame-size-differs': 'an embedded widget is cropped or a different size than on the live page',
};
const BEHAVIOR_TEXT = {
  'animation-flattened': 'a moving picture on the live page shows one still frame',
  'video-hidden': 'a video plays behind a still picture',
  'video-not-playing': 'a video that plays on the live page doesn\u2019t play',
  'hover-effect-lost': 'something that reacts to the mouse on the live page doesn\u2019t',
  'arrows-lost': 'the arrows beside a row of items scroll it on the live page and do nothing here',
  'drag-lost': 'something that can be dragged or swiped on the live page doesn\u2019t move',
  'scroll-effect-lost': 'an effect that plays as you scroll on the live page doesn\u2019t',
  'section-backdrop-differs': 'a section has a different background colour than on the live page',
  'top-bar-not-held': 'a bar that stays at the top of the window as the live page scrolls goes away with the page here',
  'dropdown-broken': 'a header menu that opens on the live page doesn\u2019t open',
  'menu-misplaced': 'a header menu opens in another place than on the live page',
  'menu-height-off': 'the opened phone menu ends at another height than on the live page',
  'row-dead': 'a fold-out row of the phone page opens on the live page, and nothing here',
  'row-stays-open': 'a fold-out row of the phone page shuts on a second tap on the live page, and stays open here',
  'menu-row-dead': 'a row of the opened phone menu opens more on the live page, and nothing here',
  'menu-stays-open': 'the close button of the opened phone menu shuts it on the live page, and does nothing here',
  'card-colours': 'pressing a colour on a product card changes its photo on the live page and does nothing here',
  'film-bar': 'a film shows its player bar from the start, which it does not on the live page',
  'search-dead': 'the search button in the header opens nothing, which it does on the live page',
  'top-button': 'the button that goes back to the top is missing, does nothing or stands elsewhere than on the live page',
  'menu-backdrop': 'an open menu darkens or blurs the page behind it on the live page and not here',
  'menu-down-page': 'the phone menu opened part way down the page is off the screen, or closing it loses the visitor\u2019s place',
  'top-bar-missing': 'the header shows as the live page opens, and not here',
  'top-bar-not-back': 'a bar that goes away as the page scrolls down comes back on the live page when it is scrolled up again, and not here',
  'top-bar-stays': 'a bar stays at the top of the window as the page scrolls down here, and goes away on the live page',
  'control-does-nothing': 'pressing an arrow, dot or button moves its part on the live page and does nothing here',
  'control-moves-differently': 'a part moved by its arrows or dots shows gaps while it moves',
  'control-missing': 'arrows or dots a part has on the live page are missing',
  'control-looks-different': 'arrows or dots are drawn differently (thinner, another colour or size)',
  'buy-button-no-note': 'a buy button does nothing instead of showing the preview note',
};
// The pinned parts, which the motion check watches wherever they sit on the page.
const pinIds = () => [...new Set(loadPins().map((p) => p.block_id).filter(Boolean))];
const withBrowser = async (f) => { const b = await launch(); try { return await f(b); } finally { await b.close(); } };

const SUB_MAX_APART = 25;
export async function liveSelfDiff(url, siteDir, lap = () => {}, addTime = null) {
  const out = {};
  // The two layouts are looked at side by side, each in a browser of its own: one after the other they were a third
  // of the whole check (seven and a half minutes of twenty-four a page, live runner, four days to 2026-12-23), and
  // neither needs the other. Each keeps its own clock for the timings. PRESERVE_OFF=liveLooksTogether: one after the
  // other in one browser, as before.
  const together = !!addTime && !ruleOff('liveLooksTogether');
  const browsers = [await launch()]; if (together) browsers.push(await launch());
  // The page as the first-screen and whole-page pictures show it: scrolled through once, back at the top, promotions off.
  const settle = async (page) => {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    // The copy is never held to a bot check: this layout's live look is reported as missing instead.
    if (!(await pastBotWall(page, url, { waits: [8000, 20000] }))) throw new Error('the live page showed a bot check instead of the site');
    await sleep(2000);
    const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    for (let y = 0; y < h + vh; y += Math.round(vh * 0.6)) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(350); }
    await page.evaluate(() => scrollTo(0, 0)); await sleep(1500);
    await page.evaluate(markPromos).catch(() => 0);
    await hideOverlays(page); await sleep(300);
  };
  // Fonts the copy shows a substitute for (an Adobe or licensed font the owner hasn't supplied yet): the copy is held to
  // a picture of the live page in those same substitutes (live-sub-*), since which font shows is the owner's choice in
  // the Fonts step. Not Work Related's and Mei Wen See's Adobe fonts, drawn in their substitutes, read as 12-13% of the
  // phone's first screen differing (Nov 29 showcase re-run). The live page's own variation (live2 against ref) is
  // measured without them, as before.
  const swaps = fontSwapsFor(siteDir);
  for (const f of ['desktop', 'mobile'].flatMap((p) => [`live-sub-${p}.png`, `live-sub-full-${p}.png`])) fs.rmSync(path.join(siteDir, f), { force: true });
  const one = async (prof, browser, lap) => {
    {
      const ctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true });
      const page = await ctx.newPage();
      try {
        lap(null); await settle(page); lap(`live ${prof}: open and settle`);
        await page.screenshot({ path: path.join(siteDir, `live2-${prof}.png`) });
        await fullPageShot(page, { path: path.join(siteDir, `live2-full-${prof}.png`), still: true });
        if (loadPins().length) await shootPins(page, prof, siteDir, 'live');
        out[prof] = { firstScreen: await diffPct(path.join(siteDir, `ref-${prof}.png`), path.join(siteDir, `live2-${prof}.png`)), fullPage: await diffPct(path.join(siteDir, `ref-full-${prof}.png`), path.join(siteDir, `live2-full-${prof}.png`)) };
        // Pictures the live page itself cannot show (an address the owner's site no longer has a file for): the copy
        // cannot show them either, and is not held for them (gate: broken-images counts what the copy lost).
        out[prof].brokenImages = await page.evaluate(countBrokenImages).catch(() => 0);
        lap(`live ${prof}: pictures`);
        out[prof].galleries = await probeGalleries(browser, url, prof); lap(`live ${prof}: galleries`); // what the copy's galleries are held to
        out[prof].motion = await probeMotion(browser, url, prof, { focus: pinIds() }); lap(`live ${prof}: motion`); // and the parts that move by themselves
        if (BEHAVIOR_CHECK) { out[prof].behavior = await probeBehavior(browser, url, prof); lap(`live ${prof}: behavior`); } // and what reacts to hover, drag, scroll
      } catch (e) { out[prof] = { error: String(e.message).split('\n')[0] }; }
      await ctx.close();
      if (Object.keys(swaps).length && !out[prof].error) {
        lap(null);
        const sctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true });
        await routeFontSwaps(sctx, swaps);
        const sp = await sctx.newPage();
        try {
          await settle(sp);
          await sp.screenshot({ path: path.join(siteDir, `live-sub-${prof}.png`) });
          await fullPageShot(sp, { path: path.join(siteDir, `live-sub-full-${prof}.png`), still: true });
          out[prof].substitutes = Object.keys(swaps).length;
          // Fonts alone change a modest share of the page (12% of Not Work Related's phone first screen). Far more means
          // the page itself changed between the two visits (a late pop-up, a slideshow on another slide): the copy is then
          // held to the capture's own picture, as before.
          const apart = (await diffPct(path.join(siteDir, `live2-${prof}.png`), path.join(siteDir, `live-sub-${prof}.png`)))?.pct ?? 100;
          if (apart > SUB_MAX_APART) {
            for (const f of [`live-sub-${prof}.png`, `live-sub-full-${prof}.png`]) fs.rmSync(path.join(siteDir, f), { force: true });
            out[prof].substitutesError = `the live page in substitute fonts is ${apart}% unlike the live page, more than fonts make`;
          }
        } catch (e) { out[prof].substitutesError = String(e.message).split('\n')[0]; }
        await sctx.close(); lap(`live ${prof}: in substitute fonts`);
      }
    }
  };
  const ownLap = () => { let at = Date.now(); return (name) => { const now = Date.now(); if (name) addTime(name, (now - at) / 1000); at = now; }; };
  try {
    if (together) await Promise.all(['desktop', 'mobile'].map((prof, i) => one(prof, browsers[i], ownLap())));
    else for (const prof of ['desktop', 'mobile']) await one(prof, browsers[0], lap);
  } finally { for (const b of browsers) await b.close().catch(() => {}); }
  if (together) lap(null);
  return out;
}

// Known limitations the check can detect, by number in /mnt/project-files/known-limitations.md.
const NOTE = {
  1: 'Videos hosted on YouTube or Vimeo show their still image.',
  3: 'Videos play muted and on a loop.',
  5: 'Some custom animations on the original site are shown frozen.',
  10: 'Embedded widgets (such as maps, feeds or signup forms) are shown as pictures.',
};

// Each gallery in the copy against the same one on the live page (by block): an arrow that moves it there must move it
// here, one that plays by itself there must play here, and every slide shown must draw its picture. Returns
// { code: [{ key, spot }] }.
export function judgeGalleries(live, copy) {
  const liveG = new Map((live || []).map((g) => [g.key, g]));
  const out = { 'gallery-does-not-advance': [], 'gallery-does-not-autoplay': [], 'gallery-blank-slide': [], 'gallery-dots-broken': [], 'gallery-drag-broken': [] };
  for (const g of copy || []) {
    const lv = liveG.get(g.key), put = (code, spot) => out[code].push({ key: g.key, spot });
    if (g.next === 'fail' && lv?.next !== 'fail') put('gallery-does-not-advance', g.arrow || g.anchor);
    if (lv?.autoplay && !g.autoplay) put('gallery-does-not-autoplay', g.anchor);
    if (g.blankSlides > (lv?.blankSlides || 0)) put('gallery-blank-slide', g.anchor);
    // Its dots and dragging it (Studiomama, 2026-11-23): what changes the picture live must change it here.
    if (lv?.dots === 'pass' && g.dots === 'fail') put('gallery-dots-broken', g.dot || g.anchor);
    if (lv?.drag === 'pass' && g.drag === 'fail') put('gallery-drag-broken', g.anchor);
  }
  return out;
}
// Only what a second look found again, gallery by gallery.
export const keepRepeated = (first, second) => Object.fromEntries(Object.entries(first).map(([code, l]) => [code, l.filter((x) => (second[code] || []).some((y) => y.key === x.key))]));

// Entrances the live page plays and the copy does not (check.mjs probeMotion's __entrances, keyed in:<row>:<col>).
// One near the same place answers for it: the next cell over counts, since the copy's page can sit a little higher or
// lower. So does the same row band holding at least as many of the same kind in the copy as on the live page, whatever
// the column: a row of logos that fade in turn by themselves is caught on whichever logo is fading at that moment, a
// different one on each side (girlfriend.com's press logos, 2026-12-13).
export const entranceNear = (E, key) => { const [, r, k] = key.split(':').map(Number); for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) if (E[`in:${r + dr}:${k + dk}`]) return true; return false; };
// Pictures that do not load in the copy, less those that do not load on the live page either.
// A copy most of whose links and buttons take no clicks, with nothing clickable in the middle of the screen: the mark
// a dropped full-page window left on the page behind it (gap row 210). A window that is still open keeps `top`.
export function pageTakesNoClicks(d) { return !!d && d.controls >= 3 && d.dead > d.controls / 2 && !d.top; }

export function brokenLost(copy, live) { return Math.max(0, (copy || 0) - (live || 0)); }
export function lostEntrances(liveE, copyE) {
  const band = (E, r, how) => Object.entries(E).filter(([k, v]) => Math.abs(+k.split(':')[1] - r) <= 1 && v.how === how).length;
  return Object.keys(liveE).filter((k) => { if (entranceNear(copyE, k)) return false; const r = +k.split(':')[1], how = liveE[k].how, c = band(copyE, r, how); return !(c > 0 && c >= band(liveE, r, how)); });
}

export function serve(root) {
  const CT = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'application/javascript', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', ico: 'image/x-icon' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!fs.existsSync(p) && fs.existsSync(p + '.html')) p += '.html';
      if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('nf'); }
      // A part of a file when a part is asked for, as the viewer's storage answers: a film asks for its next stretch
      // when it has played what it holds, and with only whole files on offer it stopped dead there, so a looping film
      // that plays for visitors read as frozen after its first seconds (The Landmark Project, 2026-12-13).
      const size = fs.statSync(p).size, rg = !p.endsWith('.html') && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (rg && (rg[1] || rg[2])) {
        const start = rg[1] ? +rg[1] : Math.max(0, size - +rg[2]), end = rg[1] && rg[2] ? Math.min(+rg[2], size - 1) : size - 1;
        if (start >= size || start > end) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
        res.writeHead(206, { 'content-type': CT[p.split('.').pop()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1, ...policyHeaders(p.split('.').pop()) });
        return fs.createReadStream(p, { start, end }).pipe(res);
      }
      // With the rules visitors get (policy.mjs), so the check sees what they see.
      // A page goes out as the viewer sends it: with today's preview-note script in place of the one the copy was
      // made with, so the check presses what visitors press (Add to cart passed the check and did nothing for visitors,
      // BLS, 2026-12-11), and sealed or not as the viewer seals it.
      const page = p.endsWith('.html') ? currentReplica(fs.readFileSync(p, 'utf8')) : null;
      res.writeHead(200, { 'content-type': CT[p.split('.').pop()] || 'application/octet-stream', ...(page != null ? {} : { 'accept-ranges': 'bytes', 'content-length': size }), ...policyHeaders(p.split('.').pop(), page) });
      if (page != null) return res.end(page);
      fs.createReadStream(p).pipe(res);
    }).listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// What the original page contains that maps to a known limitation (read from the captured, rendered page).
export function detect(siteDir, exportReport) {
  const html = ['rendered-desktop.html', 'rendered-mobile.html'].map((f) => { try { return fs.readFileSync(path.join(siteDir, f), 'utf8'); } catch { return ''; } }).join('\n');
  const body = html.replace(/[\s\S]*?<body/i, '<body');
  const found = {};
  // Section background videos on Vimeo/YouTube play through the provider's player (capture.mjs mediaBackgrounds), so only
  // the other ones (video blocks, embeds) still show a still.
  // Video blocks wrapping a Vimeo/YouTube player play it when tapped (build.mjs EMBED_SCRIPT), so they don't count either.
  // So do Vimeo/YouTube players pasted in as code (build.mjs embedFilms): they play by themselves or on a tap.
  const noBgVideo = body.replace(/\sdata-(config-url|pv-bgvideo)="[^"]*"/gi, '').replace(/(<div[^>]*class="[^"]*sqs-video-wrapper[^"]*"[^>]*?)\sdata-html="[^"]*"/gi, '$1')
    .replace(/<iframe\b[^>]*\s(?:data-)?src=["'][^"']*(?:player\.vimeo\.com\/video\/\d|youtube(?:-nocookie)?\.com\/embed\/[\w-]{11})[^>]*>/gi, '');
  if (/(youtube(-nocookie)?\.com\/(embed|watch)|youtu\.be\/|player\.vimeo\.com|vimeo\.com\/\d)/i.test(noBgVideo)) found[1] = 'YouTube/Vimeo video';
  // Squarespace video blocks meant to be watched (not section backgrounds) lose sound and controls.
  if (/class="[^"]*sqs-block-video|data-block-type="32"|video-player-container/i.test(body)) found[3] = 'video block';
  // Owner code in the page body that relies on jQuery or Squarespace's scripts: dropped from the script-free copy.
  // Site-wide code (footer injection) often targets things that only exist on other pages; it only matters here if the
  // ids, section ids or plugin markers it looks for are on this page.
  const markup = body.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const targetsHere = (t) => {
    const ids = [...t.matchAll(/['"]#([\w-]+)/g)].map((m) => m[1]);
    const secs = [...t.matchAll(/data-section-id=\\?"([\w-]+)/g)].map((m) => m[1]);
    if (!ids.length && !secs.length) return true; // can't tell what it acts on: assume it matters
    return ids.some((x) => markup.includes(`id="${x}"`)) || secs.some((x) => markup.includes(`data-section-id="${x}"`));
  };
  const owner = [...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, a, t]) => !/src=|type="application\/(ld\+)?json"|type="text\/template"/i.test(a) && t.trim()
    && !/SQUARESPACE_CONTEXT|Static\.|Squarespace\.|Y\.use|SQUARESPACE_ROLLUPS|__templateVersion|window\.dataLayer|gtag\(|fbq\(|_satellite|squarespace-cdn\.com\/content\/v1\/.*\.js/.test(t)
    && /(^|[^\w.$])\$\s*\(|jQuery|(^|[^\w.])Y\s*\./.test(t) && targetsHere(t));
  // Plugin code loaded from code CDNs (Squarespace plugin sellers publish there). Widgets such as chat, email signup or
  // ticketing are not counted: their frames become pictures (#10) and the rest of them draws nothing. Will Myers plugins
  // mark the blocks they act on with data-wm-plugin; one with no marker on this page has nothing to do here, and a
  // secondary nav bar ("subnav") is plain links once drawn, which the capture keeps.
  const wmPlugins = [...markup.matchAll(/data-wm-plugin="([\w-]+)"/g)].map((m) => m[1]).filter((p) => !['subnav'].includes(p));
  const ownerSrc = [...body.matchAll(/<script\b[^>]*src="([^"]+)"/gi)].map((m) => m[1]).filter((s) => /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|assets\.codepen\.io|githack|github\.io|squarewebsites|sqspthemes|squarespacewebsites|ghost-plugins|will-myers|willmyers|kerbco|schwartz-edmisten|spark-plugin|static1\.squarespace\.com\/static\/[0-9a-f]{24}\/t\/.*\.js|storage\.googleapis\.com\/squarestylist/i.test(s) && !/jquery[.-]?[0-9.]*(\.min)?\.js|recaptcha/i.test(s))
    .filter((s) => !/codepen\.io\/3198845|willmyer|willmyethewebsiteguy/i.test(s) || wmPlugins.length)
    // A carousel library whose carousels the copy plays with its own player (capture.mjs data-pv-swiper, build.mjs
    // SLIDER_SCRIPT) leaves nothing frozen: Beachapalooza's gliding photo strip carried this note for the Swiper file
    // (2026-12-15). It still counts where the page has a carousel the capture did not record.
    .filter((s) => !/\/swiper(@[\d.]+)?\/|swiper-bundle|swiper(\.min)?\.js/i.test(s) || !/data-pv-swiper=/.test(markup) || [...markup.matchAll(/<[^>]*class="[^"]*\bswiper-initialized\b[^>]*>/g)].some((m) => !/data-pv-swiper=/.test(m[0])));
  if (owner.length || ownerSrc.length) found[5] = `owner code needing jQuery/Squarespace: ${owner.length} inline, ${ownerSrc.length} external (${ownerSrc.slice(0, 3).join(', ').slice(0, 160)})`;
  // Frames saved as real content (frames.mjs) are not pictures: no note for them.
  const stills = (exportReport?.stills || []).filter((s) => s.src !== 'saved frame');
  if (stills.length) found[10] = `${stills.length} embed(s) shown as still: ` + [...new Set(stills.map((s) => (s.src || '').replace(/^https?:\/\//, '').split('/')[0] + (s.replaced ? '' : ' (blank)')))].join(', ');
  if (/sqs-block-map|data-block-type="4"|class="[^"]*map-block/i.test(body)) found[18] = 'map block';
  if (/position:\s*sticky|data-sticky|sticky-/i.test(body)) found[8] = 'sticky element';
  return found;
}

// Counts in notes people read: numbers under 10 written out (Jeremy's style rule, 2026-10-26).
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const count = (n, noun) => `${n < 10 ? WORDS.at(n) : n} ${noun}${n === 1 ? '' : 's'}`;

// How much of a full-page screenshot may differ after the stylesheet swap (antialiasing, a frame of a slideshow).
const OWN_CSS_MAX_DIFF = 1;
// A copy resized to a width should look as it does opened at that width (the scripts re-measure on resize).
const RESIZE_MAX_DIFF = 2;

// The page's height before and after our own stylesheet: whole pixels, each rounded from a sum of parts that are
// not. A stock Dawn page measured 4282.53 before and 4282.48 after (three sections a sixtieth of a pixel shorter,
// from a line height worked out a hair differently) and was held for "4283 -> 4282px" with 0.2% of its picture
// changed. One pixel either way is that rounding; what a visitor could see is caught by the picture comparison.
export const ownCssHeightOff = (h) => !!h && Math.abs(h[0] - h[1]) > 1;

export async function runGate({ id, url, siteDir, copyDir, exportReport, scrubOutput = '', ownCssReport = null, steadyReport = null }) {
  const reasons = [], notes = [], warnings = [], info = {};
  // Where the check's time goes: each part is marked as it starts, and the seconds per part are kept with the verdict
  // (info.timings) and printed to the job's log, so a slow check can be traced to the part that was slow.
  const marks = [];
  // Inside the long parts, how the time splits (info.timingParts, seconds): each visit to the live site and each load of
  // the copy by what it was for, so "fewer visits" can be aimed at the visits that cost the most.
  const timingParts = {}; let lapAt = Date.now();
  const lap = (name) => { const now = Date.now(); if (name) timingParts[name] = +((timingParts[name] || 0) + (now - lapAt) / 1000).toFixed(1); lapAt = now; };
  const mark = (name) => { marks.push([name, Date.now()]); console.error(`  check: ${name}`); };
  mark('files');
  // Each finding keeps where it was seen (spots: block + position, per layout) so the app can show it as a pin.
  let layoutSpots = null, layoutName = null;
  // quiet: seen only where the review can't show it (window sizes between the two layouts), so it is kept for our
  // triage but not shown to the person (runner.mjs). A finding also seen in a layout the review shows is not quiet.
  const fail = (code, detail, limitation = null, { quiet = false } = {}) => {
    // A marker's place inside its block always lies between 0 and 1: the database refuses anything else, and a refused
    // marker ends the whole job as an error, so a place outside that range is pulled to the nearest edge here.
    const unit = (v) => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : v);
    const spots = layoutSpots?.[code]?.map((p) => ({ ...p, ...('x' in p ? { x: unit(p.x) } : {}), ...('y' in p ? { y: unit(p.y) } : {}), layout: layoutName })) || [];
    const same = reasons.find((r) => r.code === code);
    if (same) { if (spots.length) same.spots = [...(same.spots || []), ...spots]; same.detail += ' / ' + detail; if (!quiet) delete same.quiet; return; }
    reasons.push({ code, detail, limitation, ...(spots.length ? { spots } : {}), ...(quiet ? { quiet: true } : {}) });
  };

  // Severed from Squarespace and the original: no remaining addresses in any text file of the copy.
  const left = [];
  for (const f of fs.readdirSync(copyDir, { recursive: true })) {
    if (!/\.(html|css|js|svg)$/.test(f)) continue;
    const t = fs.readFileSync(path.join(copyDir, f), 'utf8');
    for (const m of t.matchAll(/[\w.-]*(squarespace(-cdn)?\.com|sqspcdn\.com|typekit\.net|googleapis\.com|gstatic\.com)/gi)) left.push(`${f}: ${m[0]}`);
    if (process.env.PRESERVE_PLATFORM === 'shopify') for (const m of t.matchAll(/[\w.-]*(cdn\.shopify\.com|myshopify\.com|shopifycloud|shopifycdn\.net)/gi)) left.push(`${f}: ${m[0]}`);
  }
  // Our own capture machine's addresses must never reach a copy (they point at nothing for visitors).
  const ours = [];
  for (const f of fs.readdirSync(copyDir, { recursive: true })) {
    if (!/\.(html|css|js|svg)$/.test(f)) continue;
    for (const m of fs.readFileSync(path.join(copyDir, f), 'utf8').matchAll(/(?:https?:)?\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?[^\s"')]*/g)) ours.push(`${f}: ${m[0].slice(0, 80)}`);
  }
  if (ours.length) fail('capture-addresses-left', [...new Set(ours)].slice(0, 5).join('; '));
  if (left.length) fail('squarespace-addresses-left', [...new Set(left)].slice(0, 5).join('; '));
  // With our own stylesheet (own-css.mjs): none of Squarespace's stylesheet code or naming is left in the copy, and the
  // copy looks the same as before the swap, at rest, with the phone menu open and at other widths the layout serves.
  if (ownCssReport) {
    const names = [];
    for (const f of fs.readdirSync(copyDir, { recursive: true })) {
      if (/\.css$/.test(f)) { names.push(`${f}: stylesheet file`); continue; }
      if (!/\.(html|js|svg)$/.test(f)) continue;
      const t = fs.readFileSync(path.join(copyDir, f), 'utf8');
      for (const m of t.matchAll(/(?<![\w-])(sqsp?-[\w-]+|sqsrte-[\w-]+|tweak-[\w-]+|--tweak-[\w-]+|data-definition-name|squarespace-ui-font|preserve-critical)/g)) names.push(`${f}: ${m[1]}`);
      for (const m of t.matchAll(/<link\b[^>]*rel="?stylesheet[^>]*>/gi)) names.push(`${f}: ${m[0].slice(0, 80)}`);
    }
    if (names.length) fail('squarespace-styles-left', [...new Set(names)].slice(0, 6).join('; '));
    const off = [];
    for (const [layout, r] of Object.entries(ownCssReport.layouts || {})) {
      if (r.error) { off.push(`${layout}: ${r.error}`); continue; }
      if (ownCssHeightOff(r.height)) off.push(`${layout}: page height ${r.height[0]} -> ${r.height[1]}px`);
      if (r.diffPct > OWN_CSS_MAX_DIFF) off.push(`${layout}: ${r.diffPct}% of the page looks different`);
      if (r.menuDiffPct > OWN_CSS_MAX_DIFF) off.push(`${layout}: open menu ${r.menuDiffPct}% different`);
      for (const [w, d] of Object.entries(r.widthDiffPct || {})) if (d > OWN_CSS_MAX_DIFF) off.push(`${layout} at ${w}px wide: ${d}% different`);
      for (const [name, st] of Object.entries(r.states || {})) if (st.orphans) off.push(`${layout}: ${st.orphans} ${name} change(s) not reproduced`);
      if (r.icons?.blank?.length) off.push(`${layout}: icons not redrawn ${r.icons.blank.join(',')}`);
    }
    info.ownCss = Object.fromEntries(Object.entries(ownCssReport.layouts || {}).map(([l, r]) => [l, { kb: Math.round((r.cssBytes || 0) / 1024), was: Math.round((r.origCssBytes || 0) / 1024), diffPct: r.diffPct, menuDiffPct: r.menuDiffPct, widthDiffPct: r.widthDiffPct, formulas: r.formulas, motionsKept: r.motions?.kept }]));
    if (off.length) fail('own-stylesheet-mismatch', off.slice(0, 6).join('; '));
  }
  // Contact details in a shape we can't rewrite (known limitation #17: hold the copy rather than publish them).
  const unhandled = [...scrubOutput.matchAll(/UNHANDLED address \(not rewritten\): (.*)/g)].map((m) => m[1]);
  if (unhandled.length) fail('unhandled-address', unhandled.slice(0, 3).join(' | '), 17);
  // Squarespace library fonts come from Google Fonts (google-fonts.py). A face Google doesn't have gets a lookalike,
  // which the copy notes; only a face with neither is left out (its text shows in the next font the site's styles list).
  const gfFile = path.join(siteDir, 'fonts-google.json');
  let fontRecord = [];
  if (fs.existsSync(gfFile)) {
    const gf = JSON.parse(fs.readFileSync(gfFile, 'utf8'));
    const gone = [...new Set((gf.missing || []).map((m) => [m.family || 'unknown font', m.weight, m.style !== 'normal' && m.style, '(' + m.reason + ')'].filter(Boolean).join(' ')))];
    if (gone.length) fail('font-not-on-google-fonts', gone.slice(0, 5).join('; '));
    const swapped = [...new Set(Object.values(gf.fonts || {}).filter((f) => f.lookalike_for && !f.adobe).map((f) => f.lookalike_for))];
    if (swapped.length) notes.push({ limitation: null, text: `We used a substitute for ${count(swapped.length, 'font')} we couldn’t get (${swapped.join(', ')}).`, detail: Object.values(gf.fonts).filter((f) => f.lookalike_for && !f.adobe).map((f) => `${f.lookalike_for} -> ${f.family} ${f.weight} ${f.style}`).join('; ') });
    fontRecord = gf.record || [];
    const lacking = Object.values(gf.fonts || {}).filter((f) => f.lacks && !f.lookalike_for);
    if (lacking.length) warnings.push(`Google Fonts versions lack characters Squarespace's had: ${lacking.map((f) => `${f.family} ${f.weight} ${f.subset} (${f.lacks})`).join(', ')}`);
  }
  if (exportReport?.misses?.length) warnings.push(`export: ${exportReport.misses.length} files the copy server didn't have, e.g. ${exportReport.misses.slice(0, 3).join(', ')}`);

  // Load each layout like a visitor, blocking anything outside the copy, and compare with the live page.
  const srv = await serve(path.dirname(copyDir));
  const base = `http://127.0.0.1:${srv.address().port}`;
  info.layouts = {};
  mark('live-page');
  const addTime = (name, secs) => { timingParts[name] = +((timingParts[name] || 0) + secs).toFixed(1); };
  info.liveSelfDiff = await liveSelfDiff(url, siteDir, lap, addTime);
  for (const prof of ['desktop', 'mobile']) if (info.liveSelfDiff[prof]?.error) warnings.push(`second look at the live page (${prof}): ${info.liveSelfDiff[prof].error}`);
  try {
    for (const prof of ['desktop', 'mobile']) {
      mark(`${prof}-page`);
      const c = await check(`${base}/${id}/${prof}`, prof, { refDir: siteDir, shotPrefix: path.join(siteDir, 'gate'), isCopy: true });
      info.layouts[prof] = c;
      layoutSpots = c.spots; layoutName = prof;
      const L = (s) => `${prof}: ${s}`;
      if (c.loadError) fail('copy-did-not-load', L(c.loadError));
      if (c.externalRequests.length) fail('outside-requests', L(c.externalRequests.join(', ')));
      // A picture that does not load on the live page either is the page as it stands, not a miss of ours (BLS Child
      // Development Center: one picture's address answers "not found" on the owner's own site; gap row 213).
      { const liveBroken = info.liveSelfDiff?.[prof]?.brokenImages || 0, lost = brokenLost(c.brokenImages, liveBroken);
        if (lost > LIMITS.brokenImages) fail('broken-images', L(`${lost} images don't load`));
        if (liveBroken) info.liveBrokenImages = { ...(info.liveBrokenImages || {}), [prof]: liveBroken }; }
      if (pageTakesNoClicks(c.deadControls)) fail('page-takes-no-clicks', L(`${c.deadControls.dead} of ${c.deadControls.controls} links and buttons take no clicks`));
      if (c.blankImages > LIMITS.blankImages) fail('blank-images', L(`${c.blankImages} images never draw (no file, or too small to load)`));
      if (c.stuckInvisible > LIMITS.stuckInvisible) {
        // Only what is visible on the live page: blocks that stay invisible there too (titles shown on hover, buttons
        // Squarespace never fades in) are left out, block by block (check.mjs probeStuck).
        const live = await withBrowser((b) => probeStuck(b, url, prof));
        let left = c.stuckAt || [];
        if (Array.isArray(live)) {
          const there = new Set(live.map((a) => a.blockId));
          left = left.filter((a) => !there.has(a.blockId));
        } else warnings.push(L(`invisible-blocks check on the live page: ${live.error}`));
        info.stuck = { ...(info.stuck || {}), [prof]: { copy: c.stuckInvisible, live: Array.isArray(live) ? live.length : null, left: left.length } };
        if (left.length > LIMITS.stuckInvisible) { layoutSpots['blocks-stay-invisible'] = left.slice(0, 3); fail('blocks-stay-invisible', L(`${left.length} blocks never appear when scrolled to`)); }
        else if (c.spots) delete c.spots['blocks-stay-invisible'];
      }
      if (c.overlaysVisible?.length) fail('overlay-left', L(c.overlaysVisible.join(', ')));
      if (c.picturedLinks?.length) fail('links-saved-as-picture', L(`a part holding ${c.picturedLinks[0]} of the site\u2019s page links was saved as a picture`));
      if (c.mobileMenu === 'fail') {
        // Only when the same tap opens a menu on the live page: a button named for a menu that shows nothing there
        // either is the page as it stands (check.mjs probePhoneMenu). Anything but a plain "does not open" from the
        // live page (an error, no button found) leaves the hold standing. PRESERVE_OFF=menuLiveToo
        const live = ruleOff('menuLiveToo') ? null : await withBrowser((b) => probePhoneMenu(b, url));
        info.phoneMenu = { copy: 'fail', live };
        if (live === 'fail') { if (c.spots) delete c.spots['phone-menu-broken']; }
        else fail('phone-menu-broken', L('burger menu does not open'));
      }
      // The menu opens: it must hold the links the live one shows (other platforms). PRESERVE_OFF=menuHoldsItsLinks
      if (c.menuItems) {
        const live = await withBrowser((b) => probePhoneMenu(b, url, { list: true })).catch(() => null);
        const lost = menuLostLinks(live?.items, c.menuItems);
        info.phoneMenu = { copy: 'pass', live: live?.state ?? null, items: [live?.items?.length ?? null, c.menuItems.length], lost: lost.slice(0, 6) };
        if (lost.length) fail('phone-menu-broken', L(`the menu opens without its links (${lost.slice(0, 3).join(', ')})`));
        // …laid out as there. Seen twice before it holds: a menu caught sliding in stands elsewhere. PRESERVE_OFF=menuLaidOut
        else if (!ruleOff('menuLaidOut') && menuMisplaced(live?.at, c.menuAt).length) {
          const again = await withBrowser((b) => Promise.all([probePhoneMenu(b, `${base}/${id}/mobile`, { list: true }), probePhoneMenu(b, url, { list: true })])).catch(() => []);
          const off = menuMisplaced(again[1]?.at, again[0]?.at);
          if (off.length) { info.phoneMenu.misplaced = off.slice(0, 6); fail('phone-menu-broken', L(`the menu opens with its links out of place (${off.slice(0, 3).join(', ')})`)); }
        }
        // …and ending where the live one ends. Also seen twice. PRESERVE_OFF=menuEndsThere
        else if (!ruleOff('menuEndsThere') && menuFootOff(live?.foot, c.menuFoot)) {
          const again = await withBrowser((b) => Promise.all([probePhoneMenu(b, `${base}/${id}/mobile`, { list: true }), probePhoneMenu(b, url, { list: true })])).catch(() => []);
          const off = menuFootOff(again[1]?.foot, again[0]?.foot);
          if (off) { info.phoneMenu.foot = [again[1].foot, off]; fail('menu-height-off', L(off > 0 ? 'the opened menu runs past the foot of the screen, which it does not on the live page' : 'the opened menu ends above the foot of the screen, which it does not on the live page')); }
        }
      }
      // …and its rows open what they open there: two of those that hold more are pressed on the live page, then the same
      // ones here. No copy of 11 Shopify stores opened them, and the check passed every one (2026-12-28). A row that
      // opens nothing here is pressed a second time before it holds. PRESERVE_OFF=menuRowsOpen
      // (On desktop too, where a button opens a drawer: Aglaiaco's rows opened no second panel there, and the check passed it;
      // 2027-01-01. PRESERVE_OFF=menuRowsDesktop)
      if ((prof === 'mobile' || !ruleOff('menuRowsDesktop')) && otherPlatform() && !ruleOff('menuRowsOpen') && (prof !== 'mobile' || info.phoneMenu?.copy !== 'fail')) {
        const side = (u, rows) => withBrowser((b) => Promise.all(rows.map((r) => (typeof r === 'number' ? probeMenuRow(b, u, r, null, prof) : probeMenuRow(b, u, r.name, r.inner?.name ?? false, prof))))).catch(() => []);
        const live = await side(url, [0, 1]), want = live.filter((r) => r.state === 'pressed' && r.opened >= 2);
        if (want.length) {
          const copy = await side(`${base}/${id}/${prof}`, want); let dead = deadRows(live, copy), stuck = stuckRows(live, copy);
          if (dead.length) { const l2 = want.filter((r) => dead.some((d) => d === r.name || d.startsWith(r.name + ' \u203a '))); dead = deadRows(l2, await side(`${base}/${id}/${prof}`, l2)); }
          if (stuck.length) { const l3 = want.filter((r) => stuck.includes(r.name)); stuck = stuckRows(l3, await side(`${base}/${id}/${prof}`, l3)); }
          info[prof === 'mobile' ? 'menuRows' : 'menuRowsDesktop'] = { live, copy, dead, stuck };
          if (dead.length) fail('menu-row-dead', L(`in the opened menu, \u201c${dead[0]}\u201d opens more on the live page and nothing here`));
          if (stuck.length) fail('row-stays-open', L(`in the opened menu, \u201c${stuck[0]}\u201d opens, and a second tap shuts it on the live page, not here`));
        } else info.menuRows = { live };
      }
      // …and shuts by what shuts it there, on a screen with no Escape key. Seen twice before it holds. PRESERVE_OFF=menuShutsThere
      if (prof === 'mobile' && otherPlatform() && !ruleOff('menuShutsThere') && info.phoneMenu?.copy !== 'fail') {
        const look = async () => { const [live, copy] = await withBrowser((b) => Promise.all([probeMenuRow(b, url, 'shut'), probeMenuRow(b, `${base}/${id}/mobile`, 'shut')])).catch(() => []); return { live, copy, stays: menuStays(live, copy) }; };
        let m = await look(); if (m.stays) m = await look();
        info.menuShut = m; if (m.stays) fail('menu-stays-open', L('the opened menu\u2019s own close button shuts it on the live page, not here'));
        let bare = bareBehind(m.live?.behind, m.copy?.behind); if (bare) { m = await look(); bare = bareBehind(m.live?.behind, m.copy?.behind); }
        if (bare) fail('menu-backdrop', L(`the open menu ${bare === 'blur' ? 'blurs' : 'darkens'} the page behind it on the live page, not here`));
      }
      // …and part way down the page it comes on the screen, and the page stays where it was once it is shut, as there
      // (pressMenuDown). Seen twice before it holds. PRESERVE_OFF=menuDownPage
      if (prof === 'mobile' && otherPlatform() && !ruleOff('menuDownPage') && info.phoneMenu?.copy !== 'fail') {
        const look = async () => { const [live, copy] = await withBrowser((b) => Promise.all([probeMenuRow(b, url, 'down'), probeMenuRow(b, `${base}/${id}/mobile`, 'down')])).catch(() => []); return { live, copy, fault: menuDownFault(live, copy) }; };
        let m = await look(); if (m.fault) m = await look();
        info.menuDown = m; if (m.fault) fail('menu-down-page', L(m.fault === 'gone' ? 'opened part way down the page, the menu does not come on the screen, which it does on the live page' : 'closing the menu part way down the page moves the visitor, which it does not on the live page'));
      }
      // The button back to the top, half way down both pages (top-button.mjs): there, in its place, and it works. Seen twice
      // before it holds. PRESERVE_OFF=topButtonCheck
      if (otherPlatform() && !ruleOff('topButtonCheck')) {
        const look = async () => { const [live, copy] = await withBrowser((b) => Promise.all([probeMenuRow(b, url, 'top', null, prof), probeMenuRow(b, `${base}/${id}/${prof}`, 'top', null, prof)])).catch(() => []); return { live, copy, fault: topButtonFault(live, copy) }; };
        let t = await look(); if (t.fault) t = await look();
        (info.topButton ||= {})[prof] = t; if (t.fault) fail('top-button', L({ gone: 'the button that goes back to the top does not show, which it does on the live page', dead: 'the button that goes back to the top does nothing when pressed', misplaced: 'the button that goes back to the top stands in another place than on the live page' }[t.fault]));
      }
      // The header's search button pressed on both pages (search-button.mjs): a box to search in comes into view here where it
      // does there. Seen twice before it holds. PRESERVE_OFF=searchButtonCheck
      if (otherPlatform() && !ruleOff('searchButtonCheck')) {
        const look = async () => { const [live, copy] = await withBrowser((b) => Promise.all([probeMenuRow(b, url, 'search', null, prof), probeMenuRow(b, `${base}/${id}/${prof}`, 'search', null, prof)])).catch(() => []); return { live, copy, dead: searchDead(live, copy), bar: !ruleOff('filmBarCheck') && filmBarShows(live?.films, copy?.films) }; };
        let t = await look(); if (t.dead || t.bar) t = await look();
        (info.searchButton ||= {})[prof] = t; if (t.bar) fail('film-bar', L('a film shows its player bar from the start, which it does not on the live page')); if (t.dead) fail('search-dead', L('the search button in the header opens its search box on the live page and does nothing here'));
      }
      // A colour pressed on up to three product cards of both pages (card-colours.mjs): the photo changes here where it does
      // there. Seen twice before it holds. PRESERVE_OFF=cardColoursCheck
      if (otherPlatform() && !ruleOff('cardColoursCheck')) {
        const look = async () => { const [live, copy] = await withBrowser((b) => Promise.all([probeMenuRow(b, url, 'colours', null, prof), probeMenuRow(b, `${base}/${id}/${prof}`, 'colours', null, prof)])).catch(() => []); return { live, copy, dead: deadColours(live, copy) }; };
        let t = await look(); if (t.dead.length) t = await look();
        (info.cardColours ||= {})[prof] = t; if (t.dead.length) fail('card-colours', L('pressing a colour on a product card changes its photo on the live page and does nothing here'));
      }
      // The page's fold-out rows, tapped twice on both pages (fold-rows.mjs): what opens and shuts there does so here. A
      // fault is looked at a second time before it holds. PRESERVE_OFF=foldRowsCheck
      if (prof === 'mobile' && otherPlatform() && !ruleOff('foldRowsCheck')) {
        const side = (u) => withBrowser((b) => probeFoldRows(b, u)).catch(() => []);
        const look = async () => { const [live, copy] = await Promise.all([side(url), side(`${base}/${id}/mobile`)]); return { live, copy, ...foldRowFaults(live, copy) }; };
        let f = await look();
        if (f.dead.length || f.stays.length) { const g = await look(); f = { ...g, dead: g.dead.filter((n) => f.dead.includes(n)), stays: g.stays.filter((n) => f.stays.includes(n)) }; }
        info.foldRows = f;
        if (f.dead.length) fail('row-dead', L(`\u201c${f.dead[0]}\u201d opens on the live page and does nothing here`));
        if (f.stays.length) fail('row-stays-open', L(`\u201c${f.stays[0]}\u201d opens, and a second tap shuts it on the live page, not here`));
      }
      if (c.dropdown === 'fail') fail('dropdown-broken', L('folder dropdown does not open'));
      if (c.replicaNotice === 'fail') fail('replica-notice-missing', L('a link navigated away instead of showing the preview notice'));
      // Each gallery against the same one on the live page (by block): an arrow that moves it there must move it here,
      // one that plays by itself there must play here, and every slide shown must draw its picture.
      const liveGal = info.liveSelfDiff[prof]?.galleries || [];
      let galFound = judgeGalleries(liveGal, c.galleries);
      // Confirmed by a second look at the copy before it holds, as for moving parts and hover, drag and scroll below:
      // Helen Keeble's row of webinars dragged in the copy on one look and not the next (audit 2026-12-07, a false hold;
      // five drags by hand all moved it).
      if (Object.values(galFound).some((l) => l.length)) {
        const again = await withBrowser((b) => probeGalleries(b, `${base}/${id}/${prof}`, prof, { isCopy: true })).catch(() => null);
        if (Array.isArray(again)) {
          galFound = keepRepeated(galFound, judgeGalleries(liveGal, again));
        }
      }
      const gal = Object.fromEntries(Object.entries(galFound).map(([code, l]) => [code, l.map((x) => x.spot)]));
      for (const [code, list] of Object.entries(gal)) if (list.length) layoutSpots[code] = list.slice(0, 3);
      const n = (k) => (gal[k].length > 1 ? `${gal[k].length} galleries: ` : '');
      if (gal['gallery-does-not-advance'].length) fail('gallery-does-not-advance', L(n('gallery-does-not-advance') + 'gallery/slideshow "next" does nothing'), 9);
      if (gal['gallery-does-not-autoplay'].length) fail('gallery-does-not-autoplay', L(n('gallery-does-not-autoplay') + 'a slideshow that plays by itself on the live page stays still'), 9);
      if (gal['gallery-blank-slide'].length) fail('gallery-blank-slide', L(n('gallery-blank-slide') + 'a gallery shows a slide whose picture never draws'));
      if (gal['gallery-dots-broken'].length) fail('gallery-dots-broken', L(n('gallery-dots-broken') + 'a slideshow dot that changes the picture on the live page does nothing'), 9);
      if (gal['gallery-drag-broken'].length) fail('gallery-drag-broken', L(n('gallery-drag-broken') + 'dragging a slideshow that moves on the live page does nothing'), 9);
      if (c.pointer === 'fail') fail('pointer-missing', L('the pointer is hidden and nothing follows the mouse'), 9);
      // A part that moves by itself on the live page must move in the copy too (galleries have their own check above).
      {
        mark(`${prof}-motion`);
        const liveM = info.liveSelfDiff[prof]?.motion || {};
        const copyM = await withBrowser((b) => probeMotion(b, `${base}/${id}/${prof}`, prof, { isCopy: true, focus: pinIds() }));
        info.motion = { ...(info.motion || {}), [prof]: { live: Object.values(liveM).filter((m) => m?.moving).length, copy: Object.values(copyM).filter((m) => m?.moving).length } };
        let frozen = heldStill(liveM, copyM);
        // Confirm before holding: a second look at both pages. Small changes that come and go (a block caught mid
        // entrance, a blinking caret, a picture still loading) made this flaky: in the Nov 16 showcase re-run the same
        // seven sites flagged different blocks, or none, when looked at again (2026-11-18).
        // One second look at both pages serves every confirmation below (parts held still, entrances, parts left blank):
        // each used to take its own, up to six more looks, and on long pages (Joby, Zipline: custom-site round 0,
        // 2026-12-21) a look takes minutes, so the check ran past its hour and the copy failed.
        let second = null;
        // (Over only the screens where the first look found something to confirm: parts held still, entrances lost, parts
        // left blank. On a long page each look over the whole of it takes about five minutes, and Joby's check, with its
        // four or more looks to a layout, ran past its hour every round; custom-built sites, round 13, 2026-12-28.
        // Not when an entrance was lost: what reads as an entrance depends on how the page was scrolled to it, and a
        // look over some screens found Betterment's phone entrance one row higher and the copy's own nearby, so a real
        // finding dropped, however long it waited on the screens it passed over (2026-12-29). Those get the whole page.
        // PRESERVE_OFF=secondLookScreens)
        const toConfirm = ruleOff('secondLookScreens') || lostEntrances(liveM.__entrances || {}, copyM.__entrances || {}).length ? null : screensOf([...heldStill(liveM, copyM).map(([k]) => k), ...lostEntrances(liveM.__entrances || {}, copyM.__entrances || {}), ...Object.keys(liveM.__shown || {}).filter((k) => liveM.__shown[k] && copyM.__shown && copyM.__shown[k] === false)]);
        const secondLook = () => (second ||= (async () => ({ live: await withBrowser((b) => probeMotion(b, url, prof, { focus: pinIds(), screens: toConfirm })), copy: await withBrowser((b) => probeMotion(b, `${base}/${id}/${prof}`, prof, { isCopy: true, focus: pinIds(), screens: toConfirm })) }))());
        let copy2 = {};
        if (frozen.length) {
          const { live: live2, copy } = await secondLook(); copy2 = copy;
          const again = new Set(heldStill(live2, copy2).map(([k]) => k)); frozen = frozen.filter(([k]) => again.has(k));
        }
        // Words the site's own fitting code never stops resizing, by under a pixel or two, are not a movement (check.mjs textFlickers).
        if (frozen.length && frozen.length <= 6 && !ruleOff('textFlicker')) { const ids = frozen.map(([, m]) => m.at?.blockId).filter(Boolean), fl = ids.length ? await withBrowser((b) => textFlickers(b, url, prof, ids)).catch(() => new Set()) : new Set(); frozen = frozen.filter(([, m]) => !fl.has(m.at?.blockId)); }
        frozen = frozen.map(([, m]) => m.at);
        // For the person's pins about movement (judged at the end): what moves live, and what was seen moving here. A pin
        // only reads "looks fixed" when its part was actually seen moving in the copy.
        (info.pinMotion ||= {})[prof] = { moving: Object.keys(liveM).filter((k) => liveM[k]?.moving), copyMoving: Object.keys(copyM).filter((k) => copyM[k]?.moving || copy2[k]?.moving) };
        // Parts that slide, fade or draw themselves in as they are scrolled to on the live page must come in on the copy
        // too, near the same place (the next cell over counts: the copy's page can sit a little higher or lower).
        {
          const liveE = liveM.__entrances || {}, copyE = copyM.__entrances || {};
          let lost = lostEntrances(liveE, copyE);
          lost = lost.filter((k) => !entranceNear(copyM.__waited || {}, k));   // (held back where the check stopped, and in by the end: check.mjs waitedThenCame)
          if (lost.length) {
            const { live: live2, copy: copy3 } = await secondLook();
            const again = new Set(lostEntrances(live2.__entrances || {}, copy3.__entrances || {}));
            lost = lost.filter((k) => entranceNear(live2.__entrances || {}, k) && [...again].some((x) => entranceNear({ [x]: 1 }, k)));
            // What is left is asked once more whether it moves by itself on the live page (check.mjs movesByItself):
            // something on a timer is not an entrance, however the looks fell.
            // Only four are watched at a time (each look can take half a minute), and the rest used to stay as lost: a
            // looping drawing spread over seven cells had four found moving by itself and the other three held as
            // entrances (forghetti.com's phone, Webflow clean test, 2026-12-26). Now a lost part in a cell next to one
            // found moving by itself goes with it, and up to eight more are watched. PRESERVE_OFF=entranceSelfAll
            if (lost.length) { const self = await withBrowser((b) => movesByItself(b, url, prof, lost.slice(0, 4))); lost = lost.filter((k) => !self.has(k));
              if (lost.length && self.size && !ruleOff('entranceSelfAll')) {
                lost = besideSelf(lost, self);
                if (lost.length) { const more = await withBrowser((b) => movesByItself(b, url, prof, lost.slice(0, 8))); lost = lost.filter((k) => !more.has(k)); }
              } }
          }
          // Still lost: up to two more looks at the copy alone. An entrance the copy showed in any look is there: Guests
          // on Earth's logo fades in within the first second, and a busy machine began both looks at the copy after
          // that (Shopify working set, 2026-12-27). Other platforms. PRESERVE_OFF=entranceAsked
          for (let n = 0; n < 2 && lost.length && otherPlatform() && !ruleOff('entranceAsked'); n++) {
            const more = await withBrowser((b) => probeMotion(b, `${base}/${id}/${prof}`, prof, { isCopy: true })).catch(() => null);
            if (more?.__entrances) lost = lost.filter((k) => !entranceNear(more.__entrances, k));
          }
          // And what is left on the first screen is watched from inside the copy (check.mjs opensInView).
          // Other platforms. PRESERVE_OFF=entranceWatched
          if (lost.length && otherPlatform() && !ruleOff('entranceWatched')) { const seen = await withBrowser((b) => opensInView(b, `${base}/${id}/${prof}`, prof, lost)).catch(() => new Set()); lost = lost.filter((k) => !seen.has(k)); }
          info.motion[prof].entrances = { live: Object.keys(liveE).length, copy: Object.keys(copyE).length, lost: lost.length };
          // What shows on the live page as the visitor scrolls with the wheel and stays blank in the copy.
          const blank = (S, k) => S && S[k] === false;
          let empty = Object.keys(liveM.__shown || {}).filter((k) => liveM.__shown[k] && blank(copyM.__shown, k));
          if (empty.length) {
            const { live: live2, copy: copy3 } = await secondLook();
            empty = empty.filter((k) => live2.__shown?.[k] && blank(copy3.__shown, k));
            // A strip that runs across by itself on both (SoccerMaxx's brand logos, with wide gaps between them) shows a
            // logo or a gap in a cell by turns: which of the two each side had at that moment says nothing (Shopify
            // working set, 2026-12-27). Other platforms. PRESERVE_OFF=blankSelfRun
            if (empty.length && otherPlatform() && !ruleOff('blankSelfRun')) {
              const at = (k) => 'in:' + (liveM.__shownAt?.[k]?.cell || String(k).replace(/^in:/, '')), keys = empty.slice(0, 4).map(at);
              const [l, c] = [await withBrowser((b) => movesByItself(b, url, prof, keys)), await withBrowser((b) => movesByItself(b, `${base}/${id}/${prof}`, prof, keys))];
              empty = notSelfOnBoth(empty, at, l, c);
            }
          }
          info.motion[prof].blankOnScroll = empty.length;
          if (empty.length) { layoutSpots['missing-on-scroll'] = empty.slice(0, 3).map((k) => liveM.__shownAt?.[k] || { blockId: k }); fail('missing-on-scroll', L(`${empty.length} part(s) of the page show up as you scroll on the live page but stay empty in the copy`), 5); }
          if (lost.length) { const spots = lost.map((k) => liveE[k].at); layoutSpots['entrance-missing'] = spots.slice(0, 3); fail('entrance-missing', L(`${lost.length} part(s) ${[...new Set(lost.map((k) => liveE[k].how))].join(' / ')} in as you scroll on the live page but are simply there in the copy`), 5); }
        }
        if (frozen.length) { layoutSpots['widget-frozen'] = frozen.slice(0, 3); fail('widget-frozen', L(`${frozen.length} part(s) move by themselves on the live page but stay still: ${frozen.map((f) => f.blockId).slice(0, 3).join(', ')}`), 5); }
      }
      // What the live page does when hovered, dragged or scrolled, the copy must do too (behavior.mjs).
      if (BEHAVIOR_CHECK) {
        mark(`${prof}-behavior`);
        const copyB = await withBrowser((b) => probeBehavior(b, `${base}/${id}/${prof}`, prof, { isCopy: true }));
        const liveB = info.liveSelfDiff[prof]?.behavior;
        if (liveB?.error) warnings.push(L(`behavior check on the live page: ${liveB.error}`));
        if (copyB.error) warnings.push(L(`behavior check on the copy: ${copyB.error}`));
        info.behavior = { ...(info.behavior || {}), [prof]: { live: liveB, copy: copyB } };
        // A section holding a slideshow that plays by itself changes while the live page scrolls just from playing; the
        // gallery check above judges that (Arts & Parts, 2026-11-23: its hero showed up as a lost scroll effect).
        const playsLive = new Set((info.liveSelfDiff[prof]?.galleries || []).filter((g) => g.autoplay).map((g) => g.key));
        // Parts that answer the mouse on the live page only are pointed at once more in the copy (hoverAgain), before
        // the longer second look below.
        const compared = async (l, c) => {
          const f = compareBehavior(l, c, prof), ids = f['hover-effect-lost'].map((x) => x.at?.blockId).filter((k) => k && l?.hoverAt?.[k]);
          if (!ids.length) return f;
          const seen = await withBrowser((b) => hoverAgain(b, `${base}/${id}/${prof}`, l, ids));
          for (const [k, v] of Object.entries(seen)) c.hover[k] = Math.max(c.hover[k] || 0, v);
          return compareBehavior(l, c, prof);
        };
        let found = await compared(liveB, copyB);
        // Confirmed by a second look at both pages before it holds, as for frozen parts above: Back BIPOC's last section
        // read as changing 43% while the live page scrolled once (58-site run m8, 2026-11-30) and 0.1% on four looks
        // after, on the live page and in the copy alike.
        if (Object.values(found).some((l) => l.length) && !liveB?.error && !copyB.error) {
          const liveB2 = await withBrowser((b) => probeBehavior(b, url, prof));
          const copyB2 = await withBrowser((b) => probeBehavior(b, `${base}/${id}/${prof}`, prof, { isCopy: true }));
          if (!liveB2.error && !copyB2.error) {
            const again = await compared(liveB2, copyB2), key = (x) => x.at?.blockId ?? '';
            found = Object.fromEntries(Object.entries(found).map(([code, l]) => [code, l.filter((x) => (again[code] || []).some((y) => key(y) === key(x)))]));
          }
        }
        for (const [code, all] of Object.entries(found)) {
          const list = code === 'scroll-effect-lost' ? all.filter((x) => !playsLive.has(x.at?.blockId) && !(x.at?.comp && playsLive.size)) : all;
          if (!list.length) continue;
          layoutSpots[code] = list.slice(0, 3).map((x) => x.at);
          fail(code, L(`${list.length > 1 ? list.length + ' places: ' : ''}${BEHAVIOR_TEXT[code]} (${list.slice(0, 3).map((x) => x.detail).join('; ')})`));
        }
      }
      // Every control a visitor can press, pressed on both pages (controls.mjs): what behavior.mjs can't name in advance.
      // Confirmed by a second look, as above, before it holds.
      if (CONTROLS_CHECK) {
        mark(`${prof}-controls`);
        const look = async () => {
          const live = await withBrowser((b) => probeControls(b, url, prof));
          const copy = await withBrowser((b) => probeControls(b, `${base}/${id}/${prof}`, prof, { isCopy: true }));
          return { live, copy, found: compareControls(live, copy, prof) };
        };
        const first = await look();
        if (first.live.error) warnings.push(L(`controls check on the live page: ${first.live.error}`));
        if (first.copy.error) warnings.push(L(`controls check on the copy: ${first.copy.error}`));
        info.controls = { ...(info.controls || {}), [prof]: { live: first.live, copy: first.copy } };
        let found = first.found;
        if (Object.values(found).some((l) => l.length)) {
          // (Gaps mid-move are judged against the larger live reading of the two looks: controls.mjs liveGapsOver.)
          const second = await look(), key = (x) => x.detail;
          const again = { ...second.found, 'control-moves-differently': compareControls(liveGapsOver(first.live, second.live), second.copy, prof)['control-moves-differently'] };
          found = { ...found, 'control-moves-differently': compareControls(liveGapsOver(second.live, first.live), first.copy, prof)['control-moves-differently'] };
          // The same finding on the second look; a press is judged by the same control, so its words match.
          found = Object.fromEntries(Object.entries(found).map(([code, l]) => [code, l.filter((x) => (again[code] || []).some((y) => key(y) === key(x) || (y.at?.blockId && y.at.blockId === x.at?.blockId)))]));
        }
        // (And each slideshow all the way round, on the copy: controls.mjs roundTrips. Found twice before it holds.)
        if (otherPlatform() && !ruleOff('roundTrips')) {
          const round = () => withBrowser((b) => roundTrips(b, `${base}/${id}/${prof}`, prof)).catch(() => []);
          const r1 = await round(), r2 = r1.length ? await round() : [];
          const bare = r1.filter((x) => r2.some((y) => y.at.blockId === x.at.blockId));
          if (bare.length) found = { ...found, 'control-moves-differently': [...(found['control-moves-differently'] || []), ...bare] };
        }
        for (const [code, list] of Object.entries(found)) {
          if (!list.length) continue;
          layoutSpots[code] = list.slice(0, 3).map((x) => x.at);
          fail(code, L(`${list.length > 1 ? list.length + ' places: ' : ''}${BEHAVIOR_TEXT[code]} (${list.slice(0, 3).map((x) => x.detail).join('; ')})`));
        }
      }
      if (c.pageErrors) warnings.push(L(`${c.pageErrors} script errors: ${c.errorSamples.join(' | ').slice(0, 200)}`));
      let d1 = c.diffFirstScreen, d2 = c.diffFullPage; const self = info.liveSelfDiff[prof] || {};
      const allow1 = LIMITS.firstScreenDiffPct + (self.firstScreen?.pct || 0), allow2 = LIMITS.fullPageDiffPct + (self.fullPage?.pct || 0);
      // The slideshow at the top playing by itself on both sides, each caught on another slide (check.mjs
      // firstScreenInTurn). Other platforms. PRESERVE_OFF=firstScreenTurns
      if (d1 && d2 && (d1.pct > allow1 || d2.pct > allow2) && otherPlatform() && !ruleOff('firstScreenTurns')) {
        const vh = PROFILES[prof].context.viewport.height, turns = (l) => (l || []).filter((g) => g.autoplay === true && g.anchor?.blockId && g.anchor.pageY < vh);
        const g = turns(liveGal).find((x) => turns(c.galleries).some((y) => y.anchor.blockId === x.anchor.blockId));
        const refs = (f) => [`live-sub-${f}.png`, `ref-${f}.png`].map((x) => path.join(siteDir, x)).find((x) => fs.existsSync(x));
        const r = g && refs(prof) ? await withBrowser((b) => firstScreenInTurn(b, `${base}/${id}/${prof}`, prof, refs(prof), g.anchor.blockId, c.videoMask, { out: path.join(siteDir, `gate-${prof}`) })).catch(() => null) : null;
        if (r && Math.min(r.pct, d1.pct) <= allow1) {
          info.firstScreenTurns = { ...(info.firstScreenTurns || {}), [prof]: { was: d1.pct, now: r.pct } };
          d1 = { ...d1, pct: Math.min(r.pct, d1.pct) };
          // Seen right in turn, the slideshow is left out of the whole-page picture, taken at yet another moment.
          if (d2.pct > allow2) { const f = await diffPct(refs(`full-${prof}`), path.join(siteDir, `gate-full-${prof}.png`), null, [...(c.videoMask || []), r.box], PROFILES[prof].context.deviceScaleFactor || 1); if (f) d2 = { ...d2, pct: f.pct }; }
        }
      }
      if (!d1 || !d2) fail('no-reference', L('missing reference screenshot of the live page'));
      else {
        if (d1.pct > allow1) fail('first-screen-differs', L(`${d1.pct}% of first-screen pixels differ from the live page (allowed ${allow1}%, the live page varies ${self.firstScreen?.pct ?? '?'}% by itself)`));
        if (d2.pct > allow2) fail('page-differs', L(`${d2.pct}% of full-page pixels differ from the live page (allowed ${allow2}%, the live page varies ${self.fullPage?.pct ?? '?'}% by itself)`));
        if (d2.heightRatio < LIMITS.heightRatio[0] || d2.heightRatio > LIMITS.heightRatio[1]) fail('page-length-differs', L(`copy is ${Math.round(d2.heightRatio * 100)}% as long as the live page`));
      }
    }
    // A refinement: each pinned block in the copy against the same block on the live page (pins.mjs).
    if (loadPins().length) {
      mark('pins');
      const browser = await launch();
      try {
        for (const prof of ['desktop', 'mobile']) {
          const ctx = await browser.newContext({ ...PROFILES[prof].context });
          const page = await ctx.newPage();
          await page.goto(`${base}/${id}/${prof}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
          const h = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 0), vh = PROFILES[prof].context.viewport.height;
          for (let y = 0; y < h + vh; y += Math.round(vh * 0.6)) { await page.evaluate((y) => scrollTo(0, y), y).catch(() => {}); await sleep(250); }
          await shootPins(page, prof, siteDir, 'copy');
          await ctx.close();
        }
      } finally { await browser.close(); }
      info.pins = await comparePins(siteDir, LIMITS.fullPageDiffPct, info.liveSelfDiff);
    }
  } finally { srv.close(); layoutSpots = null; }

  // Load time on desktop and phone 4G (loadtime.mjs). Over the 2-second target ships with a note, never a block: some
  // pages can't reach it faithfully. An owner's intro animation doesn't count; one that hides the page over a second,
  // and heavy files loading before the first screen is ready, are noted for us.
  if (process.env.PRESERVE_LOAD_CHECK !== '0') {
    mark('load-time');
    try {
      info.loadTime = await timeCopy(path.dirname(copyDir), id, { runs: 3 });
      const slow = Object.entries(info.loadTime).filter(([, t]) => t.readyMs > TARGET_MS);
      if (slow.length) notes.push({ limitation: null, code: 'slow-first-screen', text: `This copy's first screen takes about ${(Math.max(...slow.map(([, t]) => t.readyMs)) / 1000).toFixed(1)} seconds to appear${slow.length === 1 ? (slow[0][0] === 'mobile' ? ' on phones' : ' on computers') : ''}, a little over our 2-second goal.`, detail: slow.map(([l, t]) => `${l} ${t.readyMs} ms (${t.kb} KB)`).join('; ') });
      for (const [l, t] of Object.entries(info.loadTime)) {
        if (t.introMs) warnings.push(`${l}: owner intro animation ${t.introMs} ms (not counted in the ${t.readyMs} ms)`);
        if (t.hiddenMs > 1000) warnings.push(`${l}: owner intro keeps the first screen hidden for ${t.hiddenMs} ms`);
        if (t.heavyEarly.length) warnings.push(`${l}: heavy files load before the first screen is ready: ${t.heavyEarly.map((h) => `${h.url} (${h.kb} KB)`).join(', ')}`);
      }
    } catch (e) { warnings.push(`load-time check failed: ${String(e.message).slice(0, 200)}`); }
  }

  // Sizes worked out once for one width (resize.mjs): the copy at another width against the live page at that width,
  // and the copy resized against itself opened at that width. Fixed-size elements are listed for us.
  if (process.env.PRESERVE_RESIZE_CHECK !== '0') {
    mark('other-widths');
    const srv2 = await serve(path.dirname(copyDir));
    try {
      const fontSwaps = fontSwapsFor(siteDir);
      info.resize = await resizeCheck(url, `http://127.0.0.1:${srv2.address().port}/${id}`, path.join(siteDir, 'resize'), { fontSwaps, lap, addTime });
      const off = [], resized = [];
      for (const [prof, rs] of Object.entries(info.resize)) for (const r of rs) {
        if (r.error) { warnings.push(`size check ${prof} ${r.width}px: ${r.error}`); continue; }
        const nz = widthNoise(r, info.liveSelfDiff?.[prof]), n1 = nz.firstScreen, n2 = nz.fullPage;
        if (r.firstScreen && r.firstScreen.pct > LIMITS.firstScreenDiffPct + n1) off.push(`${prof} at ${r.width}px: ${r.firstScreen.pct}% of the first screen differs from the live page (allowed ${+(LIMITS.firstScreenDiffPct + n1).toFixed(1)}%)`);
        if (r.fullPage && r.fullPage.pct > LIMITS.fullPageDiffPct + n2) off.push(`${prof} at ${r.width}px: ${r.fullPage.pct}% of the page differs from the live page (allowed ${+(LIMITS.fullPageDiffPct + n2).toFixed(1)}%)`);
        const n3 = r.liveNoise?.resized?.pct || 0;
        if (r.resized && r.resized.pct > RESIZE_MAX_DIFF + n3) resized.push(`${prof}: resized to ${r.width}px, ${r.resized.pct}% differs from opening at ${r.width}px (allowed ${+(RESIZE_MAX_DIFF + n3).toFixed(1)}%)`);
        if (r.fixedSize?.length) warnings.push(`${prof} at ${r.width}px: fixed sizes kept from the capture width: ${r.fixedSize.map((f) => `${f.what} ${f.widthPx}px in ${f.containerPx}px`).join(', ')}`);
      }
      if (off.length) fail('differs-at-other-widths', off.slice(0, 4).join('; '));
      if (resized.length) fail('breaks-on-resize', resized.slice(0, 4).join('; '));
    } catch (e) { warnings.push(`size check failed: ${String(e.message).slice(0, 200)}`); }
    finally { srv2.close(); }
  }

  if (LAYOUT_CHECK) {
    mark('parts');
    const srv3 = await serve(path.dirname(copyDir));
    try {
      info.layoutParts = {};
      const found = {};
      await withBrowser(async (b) => {
        for (const { prof, width, codes } of LAYOUT_WIDTHS) {
          lap(null);
          const live = await probeLayout(b, url, { prof, width, fontSwaps: fontSwapsFor(siteDir) }); lap(`parts ${width}: live`);
          const copy = await probeLayout(b, `http://127.0.0.1:${srv3.address().port}/${id}/${prof}`, { prof, width, isCopy: true }); lap(`parts ${width}: copy`);
          if (live.error) warnings.push(`part check ${width}px, live page: ${live.error}`);
          if (copy.error) warnings.push(`part check ${width}px, copy: ${copy.error}`);
          const diff = compareLayout(live, copy, { codes });
          info.layoutParts[width] = Object.fromEntries(Object.entries(diff).filter(([, l]) => l.length).map(([k, l]) => [k, l.length]));
          for (const [code, list] of Object.entries(diff)) for (const x of list) (found[code] ||= []).push({ ...x, width, prof });
        }
      });
      const name = (w) => (w === 390 ? 'phone' : w === 1440 ? 'desktop' : `smaller window (${w} px)`);
      // Markers only where the review shows the page: the desktop layout at 1440 and the phone layout at 390, each on
      // its own layout. What only showed at a width in between is kept quiet (Jeremy, 2026-11-20: the person can't see
      // it in review, and a message naming a window size raised questions).
      for (const [code, list] of Object.entries(found)) {
        const say = (l) => `${l.length > 1 ? l.length + ' places: ' : ''}${LAYOUT_TEXT[code]} (${l.slice(0, 3).map((x) => `${name(x.width)}: ${x.detail}`).join('; ')})`;
        const shown = (x) => (x.prof === 'desktop' && x.width === 1440) || (x.prof === 'mobile' && x.width === 390);
        for (const prof of ['desktop', 'mobile']) {
          const l = list.filter((x) => shown(x) && x.prof === prof);
          if (!l.length) continue;
          layoutSpots = { [code]: l.slice(0, 3).map((x) => x.at) }; layoutName = prof;
          fail(code, say(l));
        }
        layoutSpots = null;
        const between = list.filter((x) => !shown(x));
        if (between.length) fail(code, say(between), null, { quiet: !list.some(shown) });
      }
    } catch (e) { warnings.push(`part check failed: ${String(e.message).slice(0, 200)}`); }
    finally { srv3.close(); layoutSpots = null; }
  }

  // Fonts by who holds the license (google-fonts.py), each marked with the layouts that show it, for the review's Fonts
  // tab and the confirmation at Publish. Adobe fonts swapped for lookalikes get a note when a visitor would see them.
  if (fontRecord.length) {
    const w = (x) => String(x).replace('normal', '400').replace('bold', '700').split(' ')[0];
    const same = (r, u) => u.family.toLowerCase() === String(r.family).toLowerCase() && w(u.weight) === w(r.weight) && (u.style === 'normal') === (r.style === 'normal');
    // With each font's picture from the live site and its lookalike file, both in a/ (export-static.mjs).
    const fr = fs.existsSync(path.join(siteDir, 'fonts-review.json')) ? JSON.parse(fs.readFileSync(path.join(siteDir, 'fonts-review.json'), 'utf8')) : {};
    info.fonts = fontRecord.map((r) => ({ ...r, shown: Object.entries(info.layouts).filter(([, c]) => (c.fontsUsed || []).some((u) => same(r, u))).map(([l]) => l),
      sample: fr.samples?.[String(r.family).toLowerCase()] || null, alt: fr.alts?.[`${r.family}|${r.weight}|${r.style}`] || null }));
    const name = (f) => f.split(/[-_ ]+/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join(' ');
    const adobe = new Map();
    for (const r of info.fonts) if (r.holder === 'platform' && r.action === 'lookalike' && r.shown.length) adobe.set(name(r.family), r.served_as);
    // Wording from the sign-up plan (Jeremy, 2026-10-26). "Connect your own Adobe Fonts account" joins the choices once
    // that connection exists.
    if (adobe.size) notes.push({ limitation: null, text: `We found ${count(adobe.size, 'font')} in your Preserve that ${adobe.size === 1 ? 'needs' : 'need'} a license to be shown outside Squarespace (${[...adobe.keys()].join(', ')}), so for now we’re showing ${adobe.size === 1 ? 'a close free alternative' : 'close free alternatives'} (${[...new Set(adobe.values())].join(', ')}). When you review, you can upload font files you’ve licensed for the web, or keep the free ${adobe.size === 1 ? 'alternative' : 'alternatives'}.`, detail: 'adobe-fonts' });
  }

  // Known limitations present on the original page.
  info.detected = detect(siteDir, exportReport);
  // What the page is built from, read from its code (inventory.mjs): its add-ons by name, and each part's features. An
  // add-on we don't know yet is said in the warnings, so a new kind of site is reported rather than found by a person.
  try {
    const html = fs.readFileSync(path.join(siteDir, 'rendered-desktop.html'), 'utf8');
    info.inventory = inventory(html);
    const unknown = info.inventory.addons.filter((a) => a.startsWith('unknown '));
    if (unknown.length) warnings.push(`add-ons we haven't learned yet: ${unknown.map((a) => a.slice(8)).join(', ')}`);
  } catch { /* no rendered page saved: nothing to read */ }
  for (const [n, what] of Object.entries(info.detected)) {
    if (NOTE[n]) notes.push({ limitation: +n, text: NOTE[n], detail: what });
    else warnings.push(`known limitation #${n} (ships): ${what}`);
  }

  // A confirmed movement issue (a drag, a timer, dots) is rechecked by this round's own movement tests, which tried the
  // movement on the live page and the copy, not by comparing pictures: a drag doesn't show in a still picture (Jeremy,
  // 2026-11-24: the maria dubin carousel read "looks fixed" while it still didn't drag). Still there when any code of the
  // same family is reported on the same part this round, or on no part at all.
  if (info.pins) {
    const found = [...reasons, ...notes].filter((r) => MOVE_FAMILY[r.code]);
    info.pins = info.pins.map((p) => {
      const fam = MOVE_FAMILY[codeOf(p)];
      // The person's own pin on a part that moves by itself on the live page: judged by whether it moves here too, not by
      // a picture, which can't show movement (Xanadu, 2026-11-27: a photo of an undulating picture read "looks fixed").
      if (!fam) {
        const mv = info.pinMotion?.[p.layout || 'desktop'];
        if (codeOf(p) || !mv?.moving.includes(p.block_id)) return p;
        return { ...p, result: mv.copyMoving.includes(p.block_id) ? 'looks-fixed' : 'still-different', how: 'tried-movement' };
      }
      const still = found.some((r) => MOVE_FAMILY[r.code] === fam && (!r.spots?.length || r.spots.some((x) => x.blockId === p.block_id)));
      return { ...p, result: still ? 'still-different' : 'looks-fixed', how: 'tried-movement' };
    });
  }

  mark('end');
  info.timings = {};
  for (let i = 0; i + 1 < marks.length; i++) info.timings[marks[i][0]] = (info.timings[marks[i][0]] || 0) + Math.round((marks[i + 1][1] - marks[i][1]) / 1000);
  console.error(`  check timings (s): ${Object.entries(info.timings).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  const result = reasons.length ? 'fail' : notes.length ? 'ship-with-note' : 'pass';
  // What our rules did on this copy (rules.mjs), kept with the verdict.
  const verdict = { result, reasons, notes, warnings, info: { rules: rulesRecord(siteDir, copyDir), detected: info.detected, timings: info.timings, timingParts, liveSelfDiff: info.liveSelfDiff, ...(info.loadTime ? { loadTime: info.loadTime } : {}), ...(info.resize ? { resize: info.resize } : {}), ...(info.ownCss ? { ownCss: info.ownCss } : {}), ...(info.fonts ? { fonts: info.fonts } : {}), ...(info.motion ? { motion: info.motion } : {}), ...(info.behavior ? { behavior: info.behavior } : {}), ...(info.layoutParts ? { layoutParts: info.layoutParts } : {}), ...(steadyReport ? { steady: { frozen: steadyReport.frozen } } : {}), ...(info.pins ? { pins: info.pins } : {}), ...(otherPlatform() ? { presses: Object.fromEntries(['phoneMenu', 'menuShut', 'menuDown', 'topButton', 'cardColours'].filter((k) => info[k]).map((k) => [k, info[k]])) } : {}), ...(info.inventory ? { inventory: { addons: info.inventory.addons, site: info.inventory.site } } : {}), ...(info.controls ? { controls: Object.fromEntries(Object.entries(info.controls).map(([p, v]) => [p, { live: v.live?.counts, copy: v.copy?.counts }])) } : {}), layouts: Object.fromEntries(Object.entries(info.layouts).map(([k, c]) => [k, { diffFirstScreen: c.diffFirstScreen, diffFullPage: c.diffFullPage, stuckInvisible: c.stuckInvisible, stuckSamples: c.stuckSamples, replicaProbe: c.replicaProbe, brokenImages: c.brokenImages, blankImages: c.blankImages, mobileMenu: c.mobileMenu, dropdown: c.dropdown, gallery: c.gallery, galleries: c.galleries, replicaNotice: c.replicaNotice, pageErrors: c.pageErrors, externalRequests: c.externalRequests }])) } };
  fs.writeFileSync(path.join(siteDir, 'verdict.json'), JSON.stringify(verdict, null, 1));
  return verdict;
}

// Re-run the check on an existing job: node gate.mjs <work>/<id> <copyDir> <url>
// The copy job's own check: node gate.mjs --job <file holding runGate's arguments>. It runs here, on its own, so the job
// can stop it when it runs out of time (make-copy.mjs, capped.mjs). The verdict is written to the job's folder.
if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === '--job') {
  await runGate(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')));
  process.exit(0);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [siteDir, copyDir, url] = process.argv.slice(2);
  const opt = (f) => { try { return fs.readFileSync(path.join(siteDir, f), 'utf8'); } catch { return null; } };
  const v = await runGate({ id: path.basename(copyDir), url, siteDir, copyDir, exportReport: JSON.parse(opt('export-report.json') || 'null'), scrubOutput: opt('scrub-output.txt') || '' });
  console.log(JSON.stringify(v, null, 1)); process.exit(0);
}
