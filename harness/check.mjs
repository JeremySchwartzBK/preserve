// Checks what works and what breaks on a page: errors, overlays, images, scroll animations, menus,
// galleries, the replica notice, and pixel difference against the original.
import { readTopButton } from './top-button.mjs';
import { readSearchAndFilms } from './search-button.mjs';
import { readCardColours } from './card-colours.mjs';
import { pressMenuRow, pressMenuShut, pressMenuDown } from './menu-levels.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import sharp from 'sharp';
import { ruleOff } from './rules.mjs';
import { PROFILES, launch, sleep, OVERLAY_SELECTORS, NEXT_SEL, PREV_SEL, GALLERY_SEL, fullPageShot, ANIMATED_IMAGE_BLOCKS, ANIMATED_IMAGE_RECTS, ENDLESS_MOTION_RECTS, DRIFT_STRIP_RECTS, OVERLAY_HIDE_CSS, hideOverlays, markPromos, copyOnly, otherPlatform, VIDEO_AREAS, gotoSteady } from './lib.mjs';
import { TIMED_PART_RECTS } from './timed-parts.mjs';



// A slideshow that plays by itself stands on whichever slide its clock has reached when the picture is taken. The live
// page's two looks, taken the same time after opening, can agree on slide two while the copy is still on slide one:
// LeTAO's hero read as 44% of the first screen different (Shopify working set, 2026-12-28). The copy's first screen is
// filmed until it has been round, and the frame nearest the live picture is compared in full.
// -> { pct, box } : the smallest difference found, and where the slideshow stands (page pixels); null when it can't be told
export async function firstScreenInTurn(browser, url, profileName, refPath, block, mask, { ms = 30000, every = 600, out = null } = {}) {
  if (!fs.existsSync(refPath)) return null;
  const prof = PROFILES[profileName], ctx = await browser.newContext({ ...prof.context }), dpr = prof.context.deviceScaleFactor || 1;
  const small = async (x) => sharp(x, { limitInputPixels: false }).resize({ width: 64, height: 48, fit: 'fill' }).removeAlpha().raw().toBuffer();
  const far = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / a.length; };
  try {
    const page = await ctx.newPage(); await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    const box = await page.evaluate((id) => { const e = document.getElementById(id) || document.querySelector(`[data-block-id="${CSS.escape(id)}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }, block);
    if (!box) return null;
    const want = await small(refPath), best = [], t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const t = Date.now(), png = await page.screenshot(), d = far(want, await small(png));
      // (A slide's own words can come in after its picture: the nearest few frames are kept, not the first good one.)
      best.push({ d, png }); best.sort((a, b) => a.d - b.d); best.length = Math.min(best.length, 3);
      await sleep(Math.max(0, every - (Date.now() - t)));
    }
    let pct = Infinity;
    for (const [i, f] of best.entries()) { const file = `${out || refPath.replace(/\.png$/, '')}-turn${i}.png`; fs.writeFileSync(file, f.png); const r = await diffPct(refPath, file, null, mask, dpr); if (r) pct = Math.min(pct, r.pct); fs.unlinkSync(file); }
    return Number.isFinite(pct) ? { pct, box } : null;
  } finally { await ctx.close().catch(() => {}); }
}
const BLUR = 2.5;
export async function diffPct(aPath, bPath, maxH, mask = [], dpr = 1, debugOut = null, opts = {}) {
  if (!fs.existsSync(aPath) || !fs.existsSync(bPath)) return null;
  const a = sharp(aPath, { limitInputPixels: false }), b = sharp(bPath, { limitInputPixels: false });
  const [ma, mb] = await Promise.all([a.metadata(), b.metadata()]);
  const w = Math.min(ma.width, mb.width, 800);
  const ha = Math.round(ma.height * w / ma.width), hb = Math.round(mb.height * w / mb.width);
  const h = Math.min(hb, maxH ? Math.round(maxH * w / mb.width) : 1e9, 6000);   // compared height, in the copy
  // Rows may line up with live rows up to SHIFT px (of 800 wide) away: far on a full page, where one taller block moves
  // everything below it, but only a little on the first screen, where things moving around is what we look for.
  const SHIFT = typeof opts.shift === 'number' ? opts.shift : ha > 1.5 * (w * 0.75) ? 300 : 40;
  const hA = Math.min(ha, h + SHIFT);
  // A light blur so a photo cropped a pixel or two differently, or text drawn a hair apart, does not count as changed.
  const raw = async (p, full, hh) => (await sharp(p, { limitInputPixels: false }).resize({ width: w, height: full }).extract({ left: 0, top: 0, width: w, height: hh }).blur(BLUR).ensureAlpha().raw().toBuffer());
  const [ra0, rb] = await Promise.all([raw(aPath, ha, hA), raw(bPath, hb, h)]);
  // Line the live page up with the copy row by row (dynamic time warping on rows, within ±SHIFT): a block a few
  // pixels taller higher up, or wrapped text, shifts everything below it, which would otherwise count as the whole
  // rest of the page being different. Rows are matched in order, so a missing or extra block still shows as changed.
  const gw = Math.ceil(w / 4);
  const gray = (buf, hh) => { const g = new Uint8Array(gw * hh); for (let y = 0; y < hh; y++) for (let x = 0, c = 0; x < w; x += 4, c++) { const i = (y * w + x) * 4; g[y * gw + c] = (buf[i] * 3 + buf[i + 1] * 6 + buf[i + 2]) / 10; } return g; };
  const ga = gray(ra0, hA), gb = gray(rb, h);
  // Masked areas (page pixels, measured on the copy) don't count, so they don't steer the row matching either: a
  // left-out block that looks nothing alike on the two pages would otherwise pull the rows around it out of line.
  // Page pixels are CSS pixels; screenshots on phone are taken at 3x.
  const k = w / mb.width * dpr;
  const boxes = (mask || []).map((m) => ({ x0: Math.max(0, Math.floor(m.x * k)), x1: Math.min(w, Math.ceil((m.x + m.w) * k)), y0: Math.max(0, Math.floor(m.y * k)), y1: Math.min(h, Math.ceil((m.y + m.h) * k)) })).filter((m) => m.x1 > m.x0 && m.y1 > m.y0);
  const skip = boxes.length ? new Uint8Array(gw * h) : null;
  for (const m of boxes) for (let y = m.y0; y < m.y1; y++) for (let c = Math.ceil(m.x0 / 4); c * 4 < m.x1; c++) skip[y * gw + c] = 1;
  const rowCost = (i, j) => { let c = 0; const a_ = j * gw, b_ = i * gw; for (let x = 0; x < gw; x++) if (!skip || !skip[b_ + x]) c += Math.abs(ga[a_ + x] - gb[b_ + x]); return c; };
  const S = SHIFT, W2 = 2 * S + 1, GAP = gw * (opts.gap ?? 6), INF = 1e15;
  let prevRow = new Float64Array(W2).fill(INF), cur = new Float64Array(W2);
  const from = new Uint8Array(h * W2);   // 0 diagonal, 1 copy row repeats live row, 2 live row skipped
  for (let i = 0; i < h; i++) {
    cur.fill(INF);
    for (let k = 0; k < W2; k++) {
      const j = i + k - S; if (j < 0 || j >= hA) continue;
      const c = rowCost(i, j);
      // Standard DTW: from (i-1, j-1); from (i-1, j) = an extra copy row; from (i, j-1) = an extra live row.
      let best = i === 0 && j === 0 ? 0 : INF, dir = 0;
      if (i > 0 && prevRow[k] < best) { best = prevRow[k]; dir = 0; }
      if (i > 0 && k + 1 < W2 && prevRow[k + 1] + GAP < best) { best = prevRow[k + 1] + GAP; dir = 1; }
      if (k > 0 && cur[k - 1] + GAP < best) { best = cur[k - 1] + GAP; dir = 2; }
      if (i === 0 && j > 0 && k > 0) { best = cur[k - 1] + GAP; dir = 2; }
      cur[k] = best + c; from[i * W2 + k] = dir;
    }
    [prevRow, cur] = [cur, prevRow];
  }
  // Backtrack from the best end, recording the live row each copy row is matched to.
  const match = new Int32Array(h);
  let q = 0; for (let kk = 1; kk < W2; kk++) if (prevRow[kk] < prevRow[q]) q = kk;   // the copy may end before the live page
  for (let i = h - 1; i >= 0;) {
    match[i] = i + q - S;
    const dir = from[i * W2 + q];
    if (dir === 0) i--; else if (dir === 1) { i--; q++; } else { q--; if (q < 0) break; }
  }
  const ra = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) { const ya = match[y]; if (ya >= 0 && ya < hA) ra0.copy(ra, y * w * 4, ya * w * 4, (ya + 1) * w * 4); }
  // Masked areas are made identical in both images and not counted.
  // Each pixel counted once where masked areas overlap (a moving picture inside a video's box, say): counted twice, the
  // area left could fall below what differs (a trial that also left out Xanadu's moving hero read 141.8%, 2026-11-30).
  let masked = 0;
  const seen = boxes.length > 1 ? new Uint8Array(w * h) : null;
  for (const { x0, x1, y0, y1 } of boxes) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; ra[i] = rb[i]; ra[i + 1] = rb[i + 1]; ra[i + 2] = rb[i + 2]; ra[i + 3] = rb[i + 3]; if (!seen || !seen[y * w + x]) { masked++; if (seen) seen[y * w + x] = 1; } }
  }
  const diff = Buffer.alloc(w * h * 4);
  const n = pixelmatch(ra, rb, diff, w, h, { threshold: 0.15, diffMask: true });
  if (debugOut) { await sharp(diff, { raw: { width: w, height: h, channels: 4 } }).png().toFile(debugOut); await sharp(ra, { raw: { width: w, height: h, channels: 4 } }).png().toFile(debugOut.replace('.png', '-live.png')); }
  const area = Math.max(1, w * h - masked);
  // Where the difference is: the 100-px bands (of the 800-px-wide comparison) with the most changed pixels, as
  // points in the copy's page pixels, so the app can pin each one on the block it falls in.
  const band = 100, cells = [];
  for (let y0 = 0; y0 < h; y0 += band) {
    let cnt = 0, sx = 0;
    for (let y = y0; y < Math.min(h, y0 + band); y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (diff[i + 3] && diff[i] > 200 && diff[i + 1] < 100) { cnt++; sx += x; } }  // red = changed; yellow (anti-aliasing) is ignored
    if (cnt > band * w * 0.08) cells.push({ x: Math.round(sx / cnt / k), y: Math.round((y0 + band / 2) / k), share: cnt / (band * w) });
  }
  const hot = cells.sort((p, q) => q.share - p.share).filter((c, i, all) => all.slice(0, i).every((o) => Math.abs(o.y - c.y) > 300 / k)).slice(0, 3);
  return { pct: +(100 * n / area).toFixed(1), heightRatio: +(hb / ha).toFixed(2), hot, ...(masked ? { maskedPct: +(100 * masked / (w * h)).toFixed(1) } : {}) };
}

// Where a finding is, in the same terms the app's review pins use (block id + position inside it), so the app can
// show the finding as a pin. Keep in step with blk()/idOf() in platform/worker/src/index.js.
export const ANCHOR = () => {
  // A long Shopify section with no named parts inside (a theme, or a custom home page, built as one section: Element
  // Matcha's whole home page, 2026-12-09) is split into the parts its markup shows: down through wrappers that hold
  // one thing, then each child that draws something, and again inside a child that is itself long. Each part is named
  // by where it sits ("el:" + a selector from the section's id, by tag and position among its kind), the same on the
  // live page and in the copy, and the same form pins already use for parts with no id.
  window.__pvMarkParts = (force) => {
    const now = Date.now(); if (!force && window.__pvMarked && now - window.__pvMarked < 1500) return; window.__pvMarked = now;
    const NAMED = '[id^="block-"],.sqs-block,.ps-block,[data-block-id]';
    const kids = (e) => [...e.children].filter((c) => !/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT|META)$/.test(c.tagName) && (() => { const r = c.getBoundingClientRect(); return r.width >= 8 && r.height >= 8; })());
    const step = (path, c) => { let n = 1; for (let s = c.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === c.tagName) n++; return `${path} > ${c.tagName.toLowerCase()}:nth-of-type(${n})`; };
    const split = (e, sel, depth) => {
      if (depth > 3 || e.getBoundingClientRect().height <= innerHeight * 1.5) return;
      let host = e, path = sel, ks = kids(host);
      for (let hops = 0; ks.length === 1 && hops < 8; hops++) { path = step(path, ks[0]); host = ks[0]; ks = kids(host); }
      if (ks.length < 2) return;
      for (const c of ks) { const k = step(path, c); if (c.matches(NAMED) || c.querySelector(NAMED + ',.shopify-section[id]')) continue; c.setAttribute('data-pv-part', 'el:' + k); split(c, k, depth + 1); }
    };
    for (const s of document.querySelectorAll('.shopify-section[id]')) if (!s.querySelector(NAMED + ',.shopify-section[id]')) split(s, '#' + CSS.escape(s.id), 0);
  };
  window.__preserveAnchor = (e, px, py) => {
    try { window.__pvMarkParts(); } catch { /* never in the way of a measurement */ }
    const b = (e && e.closest && (e.closest('[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part]') || e.closest('header,footer'))) || document.body;
    const id = b === document.body ? 'el:body' : b.getAttribute('data-pv-part') || (/^(HEADER|FOOTER)$/.test(b.tagName) && !b.id ? 'el:' + b.tagName.toLowerCase() : b.id || b.getAttribute('data-block-id') || 'section:' + b.getAttribute('data-section-id'));
    const r = b.getBoundingClientRect(), er = e?.getBoundingClientRect?.() || r;
    // Centre of the part of the element inside its block: a wide strip (a gallery reel) marks its visible part.
    const mid = (a1, a2, b1, b2) => { const lo = Math.max(a1, b1), hi = Math.min(a2, b2); return hi > lo ? (lo + hi) / 2 : (a1 + a2) / 2; };
    const cx = px ?? mid(er.left, er.right, r.left, r.right), cy = py ?? mid(er.top, er.bottom, r.top, r.bottom);
    const f = (v) => +Math.min(1, Math.max(0, v)).toFixed(3);
    const out = { blockId: id, x: f((cx - r.left) / (r.width || 1)), y: f((cy - r.top) / (r.height || 1)), pageY: Math.round(cy + scrollY), label: (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) };
    // The slideshow or gallery it belongs to, if any (Jeremy, 2026-11-23: five findings on one hero slideshow are one
    // issue). comp.key names the slideshow on this page; comp.at is where its marker goes: the middle of what shows of
    // it, so a slide parked off to the side never holds the marker.
    const g = e && e.closest && e.closest(window.__pvCompSel);
    if (g && !(px != null)) {
      const gr = g.getBoundingClientRect(), mx = Math.min(innerWidth - 4, Math.max(4, gr.left + gr.width / 2)), my = Math.min(innerHeight - 4, Math.max(4, gr.top + Math.min(gr.height, innerHeight) / 2));
      const hit = gr.top < innerHeight && gr.bottom > 0 ? document.elementFromPoint(mx, my) : null;
      const at = hit && g.contains(hit) && hit !== e ? window.__preserveAnchor(hit, mx, my) : null;
      out.comp = { key: 'g' + Math.round(gr.top + scrollY) + ':' + Math.round(gr.height), at: at ? { blockId: at.blockId, x: at.x, y: at.y, pageY: at.pageY } : null };
    }
    return out;
  };
  window.__pvCompSel = '.swiper, [data-pv-gal], [data-pv-swiper], .gallery-fullscreen-slideshow, .gallery-slideshow, .gallery-reel, .user-items-list-carousel, .user-items-list-banner-slideshow, .sqs-gallery-block-slideshow, .sqs-gallery-block-carousel, .flickity-enabled, .slick-slider, .splide, .glide';
};


// Galleries, carousels and slideshows, each one on the page (2026-10-28; before, only the first "next" arrow was tried).
// Run in a page of its own, without __pvStill, so our slideshow scripts play the way a visitor sees them. For each:
// does it move by itself (watched for a few seconds once it holds still), does its "next" arrow move it, and does every slide it shows draw
// its picture. Galleries are keyed by block id so gate.mjs can hold the copy's to the live page's.
const SETTLE_MS = 5000, WATCH_MS = 7000, MAX_GALLERIES = 6;
// A slideshow's dots (Swiper, Squarespace's fullscreen slideshow and list sections, and generic names).
const DOT_SEL = '.swiper-pagination-bullet, .gallery-fullscreen-slideshow-bullet, .user-items-list-banner-slideshow__nav-button, .gallery-slideshow-bullet, .slick-dots button, .flickity-page-dot, .glide__bullet, .splide__pagination__page, button[aria-label^="Go to slide" i], button[aria-label^="slide " i]';
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');

// Two gallery pictures (PNG) count as different when over 0.3% of their pixels changed visibly. Unknown pictures fall
// back to an exact match. Exported for its test.
export function galleryMoved(pa, pb, ka = pa, kb = pb) {
  if (ka === kb) return false;
  if (!pa || !pb) return true;
  const a = PNG.sync.read(pa), b = PNG.sync.read(pb);
  if (a.width !== b.width || a.height !== b.height) return true;
  const n = pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.15 });
  return n > a.width * a.height * 0.003;
}

export async function probeGalleries(browser, url, profileName, { isCopy = false } = {}) {
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true });
  if (isCopy) await copyOnly(ctx);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  const out = [];
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (!isCopy) await hideOverlays(page).catch(() => {});
    const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    for (let y = 0; y < h; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(250); }
    await page.mouse.move(0, 0);
    const found = await page.evaluate(([gSel, nSel, max]) => {
      const shown = (e) => { for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
      const pics = (e) => e.querySelectorAll('img, .swiper-slide, [data-slide-index], .slide').length;
      const cand = new Set([...document.querySelectorAll(gSel)]);
      for (const b of document.querySelectorAll(nSel)) if (shown(b)) { const c = b.closest(gSel) || b.parentElement?.parentElement; if (c) cand.add(c); }
      // One per block: the outermost candidate that is on screen, big enough and holds more than one picture.
      const byBlock = new Map();
      for (const c of cand) {
        const r = c.getBoundingClientRect();
        if (r.width < 100 || r.height < 60 || !shown(c) || pics(c) < 2) continue;
        const a = window.__preserveAnchor(c);
        const prev = byBlock.get(a.blockId);
        if (!prev || c.contains(prev)) byBlock.set(a.blockId, c);
      }
      return [...byBlock.values()].slice(0, max).map((c, i) => {
        c.setAttribute('data-pv-g', i);
        const block = c.closest('[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part]') || c;
        const btn = [...c.querySelectorAll(nSel), ...block.querySelectorAll(nSel)].find(shown);
        if (btn) btn.setAttribute('data-pv-gn', i);
        return { i, key: window.__preserveAnchor(c).blockId, anchor: window.__preserveAnchor(c), arrow: btn ? window.__preserveAnchor(btn) : null };
      });
    }, [GALLERY_SEL, NEXT_SEL, MAX_GALLERIES]);

    // Pinned things outside the galleries (menus, badges) would sit in a gallery's picture: hide them while probing.
    await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { const p = getComputedStyle(e).position; if ((p === 'fixed' || p === 'sticky') && !e.querySelector('[data-pv-g]') && !e.closest('[data-pv-g]')) e.style.setProperty('visibility', 'hidden', 'important'); } });
    // A picture of the part of the gallery on screen (a reel can be far wider than the window).
    const pics = new Map();
    const shot = async (i) => {
      const box = await page.evaluate((i) => { const r = document.querySelector(`[data-pv-g="${i}"]`)?.getBoundingClientRect(); if (!r) return null; const x = Math.max(0, r.left), y = Math.max(0, r.top); return { x, y, width: Math.min(innerWidth, r.right) - x, height: Math.min(innerHeight, r.bottom) - y }; }, i);
      if (!box || box.width < 10 || box.height < 10) return null;
      try { const b = await page.screenshot({ clip: box, timeout: 5000 }); const k = sha(b); pics.set(k, b); if (pics.size > 40) pics.delete(pics.keys().next().value); return k; } catch { return null; }
    };
    // Whether two pictures differ by more than a repaint: an image finishing its decode or a soft fade redraws a few
    // pixels faintly, and an exact match read that as "the drag moved it" (Marine Federal's Instagram grid, 2026-12-03:
    // no pixel off by more than 24 of 255, yet flagged as a broken drag). A real step moves far more than this.
    const moved = (a, b) => galleryMoved(pics.get(a), pics.get(b), a, b);
    // Where its slides are, as the page's own state (positions, transforms, which slide is active, scroll offsets): it
    // sees the gallery alone, where a picture would also catch a spinning badge or a pinned menu drawn over it.
    const state = (i) => page.evaluate((i) => {
      const g = document.querySelector(`[data-pv-g="${i}"]`); if (!g) return null;
      let h = 0;
      for (const e of [g, ...g.querySelectorAll('*')].slice(0, 800)) {
        const c = getComputedStyle(e);
        const v = [e.className?.baseVal ?? e.className, c.transform, c.translate, c.left, c.top, c.marginLeft, c.opacity, c.visibility, e.scrollLeft, e.currentSrc || ''].join('|');
        for (let k = 0; k < v.length; k++) h = (h * 31 + v.charCodeAt(k)) | 0;
      }
      return h;
    }, i).catch(() => null);
    // Pictures in the visible part of the gallery that never drew (waits up to 2 s for ones still loading).
    const blank = async (i) => {
      for (let t = 0; t < 5; t++) {
        const n = await page.evaluate((i) => {
          const g = document.querySelector(`[data-pv-g="${i}"]`); if (!g) return 0;
          const gr = g.getBoundingClientRect();
          return [...g.querySelectorAll('img')].filter((im) => {
            const r = im.getBoundingClientRect();
            // What shows of it: inside the gallery, the window, and every box on the way up that cuts off what overflows.
            // A card's second picture waits beside the first, cut off by the card, and the browser rightly never loads
            // it until it slides in (Cranks & Coffee's product rows on a phone, Shopify round 2).
            let l = Math.max(r.left, gr.left, 0), t = Math.max(r.top, gr.top, 0), rt = Math.min(r.right, gr.right, innerWidth), b = Math.min(r.bottom, gr.bottom, innerHeight);
            for (let a = im.parentElement; a && a !== g; a = a.parentElement) {
              const s = getComputedStyle(a); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
              const c = a.getBoundingClientRect();
              if (s.overflowX !== 'visible') { l = Math.max(l, c.left); rt = Math.min(rt, c.right); }
              if (s.overflowY !== 'visible') { t = Math.max(t, c.top); b = Math.min(b, c.bottom); }
            }
            const w = rt - l, h = b - t;
            if (w < 40 || h < 40) return false;
            for (let a = im; a && a !== g.parentElement; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.1) return false; }
            return !(im.currentSrc || im.getAttribute('src')) || !im.complete || im.naturalWidth === 0;
          }).length;
        }, i);
        if (!n || t === 4) return n;
        await sleep(500);
      }
    };

    for (const g of found) {
      await page.evaluate((i) => document.querySelector(`[data-pv-g="${i}"]`)?.scrollIntoView({ block: 'center' }), g.i);
      await sleep(1500);
      const r = { key: g.key, anchor: g.anchor, arrow: g.arrow, autoplay: false, next: g.arrow ? 'unknown' : 'n/a', blankSlides: 0 };
      // Watch it: a change with nothing touched means it plays by itself. It first has to hold still for a second
      // (pictures fading in as they load are not autoplay); one that never holds still is moving all the time.
      let h0 = await state(g.i), still = false;
      for (let t = 0; t < SETTLE_MS && h0 != null; t += 1000) {
        await sleep(1000);
        const h1 = await state(g.i);
        if (h1 === h0) { still = true; break; }
        h0 = h1;
      }
      r.blankSlides = await blank(g.i);
      if (h0 != null && !still) r.autoplay = true;
      // A slideshow of ours in the copy is watched for as long as its own longest hold, up to 20 s: Lucid Motors' hero
      // shows each slide 15 s, live as in the copy; the live look caught a turn, the copy's seven seconds fell inside
      // one hold, and the copy was held as not playing by itself (custom-built sites, round 12, 2026-12-27).
      // PRESERVE_OFF=galWatchLongest
      const longest = isCopy && !ruleOff('galWatchLongest') ? await page.evaluate((i) => { const e = document.querySelector(`[data-pv-g="${i}"]`); const q = e && (e.closest('[data-pv-gal]') || e.querySelector('[data-pv-gal]')); if (!q) return 0; try { const c = JSON.parse(q.getAttribute('data-pv-gal')); return c.auto ? Math.max(c.auto, ...(Array.isArray(c.dt) ? c.dt : [])) : 0; } catch { return 0; } }, g.i).catch(() => 0) : 0;
      for (let t = 0; t < Math.max(WATCH_MS, Math.min(20000, longest + 1500)) && h0 != null && still; t += 500) {
        await sleep(500);
        const h1 = await state(g.i);
        if (h1 != null && h1 !== h0) { r.autoplay = true; break; }
      }
      if (r.autoplay) {
        const p0 = await shot(g.i); let seen = false;
        for (let t = 0; t < WATCH_MS + SETTLE_MS && p0; t += 1000) { await sleep(1000); const p1 = await shot(g.i); if (p1 && moved(p0, p1)) { seen = true; break; } }
        if (p0 && !seen) { r.autoplay = false; r.stateOnly = true; }
      }
      if (r.autoplay) { await sleep(1200); r.blankSlides = Math.max(r.blankSlides, await blank(g.i)); }
      // Its dots: a dot other than the current one must change the picture (right after a step, like the arrow below).
      const dot = await page.evaluate((i) => {
        const g = document.querySelector(`[data-pv-g="${i}"]`); if (!g) return null;
        const block = g.closest('[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part]') || g;
        const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e).visibility !== 'hidden'; };
        const all = [...new Set([...g.querySelectorAll(DOT_SEL), ...block.querySelectorAll(DOT_SEL)])].filter(shown);
        if (all.length < 2) return null;
        const on = (e) => /active|current|selected/i.test(e.className + ' ' + (e.getAttribute('aria-current') || '') + (e.getAttribute('aria-selected') === 'true' ? ' selected' : ''));
        const pick = all.find((e, k) => k > 0 && !on(e)) || all.find((e) => !on(e)) || all[all.length - 1];
        const r = pick.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, at: window.__preserveAnchor(pick) };
      }, g.i).catch(() => null);
      r.dots = 'n/a';
      if (dot) {
        const before = await shot(g.i);
        await page.mouse.click(dot.x, dot.y); await sleep(1200); await page.mouse.move(0, 0); await sleep(200);
        const after = await shot(g.i);
        r.dots = !before || !after ? 'unknown' : moved(before, after) ? 'pass' : 'fail'; r.dot = dot.at;
      }
      // Dragging it sideways (mouse; phones swipe the same way): the picture must change.
      {
        // The part is brought back before the drag if the page has moved meanwhile: Dos Foxes' row had gone up past the
        // window but for 60 px of its foot, where three prices are all there is, two of them the same, and a drag that
        // turned the row read as doing nothing (Shopify held-back stores, 2026-12-30). Other platforms. PRESERVE_OFF=dragInView
        if (otherPlatform() && !ruleOff('dragInView') && await page.evaluate((i) => { const e = document.querySelector(`[data-pv-g="${i}"]`); if (!e) return false; const r = e.getBoundingClientRect(), on = Math.min(innerHeight, r.bottom) - Math.max(0, r.top); if (on >= Math.min(r.height, innerHeight) * 0.6) return false; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return true; }, g.i).catch(() => false)) await sleep(1000);
        const box = await page.evaluate((i) => { const r = document.querySelector(`[data-pv-g="${i}"]`)?.getBoundingClientRect(); return r && r.width > 200 ? { x: r.left + r.width / 2, y: Math.max(20, Math.min(innerHeight - 20, r.top + r.height / 2)), w: Math.min(r.width, innerWidth) } : null; }, g.i);
        r.drag = 'n/a';
        if (box) {
          // A slideshow that plays by itself changes picture whether dragged or not, so a drag counted only when its
          // picture changed read as "drags" on the live page and could fail here on timing alone (Marine Federal,
          // 2026-12-03: flagged twice, both false). Drag right after it steps, so its next step can't be mistaken for it.
          let span = 0; // how long the last look lasted, from the step it began after to its second picture
          const drag = async (still = false, more = 0) => {
            if (r.autoplay) { const p0 = await shot(g.i); for (let t = 0; t < WATCH_MS && p0; t += 250) { await sleep(250); const p1 = await shot(g.i); if (p1 && moved(p0, p1)) { for (let k = 0, q = p1; k < 8; k++) { await sleep(250); const q1 = await shot(g.i); if (q1 === q) break; q = q1; } break; } } }
            // A still gallery is looked at once its picture has stopped changing, before the drag and after it: tiles
            // that fade a label in under the pointer were still fading out 200 ms after the pointer left, so a plain grid
            // read as "drags" on the live page and held a good copy (spot check 3, 2026-12-17, gap row 250).
            const rest = async () => { let q = await shot(g.i); for (let k = 0; k < 8 && q; k++) { await sleep(300); const q1 = await shot(g.i); if (!q1 || !moved(q, q1)) return q1 || q; q = q1; } return q; };
            const t0 = Date.now(), before = r.autoplay ? await shot(g.i) : await rest();
            // A page a little wider than the phone's screen slides sideways as a whole under a swipe (Detour Coffee's is
            // 6 px too wide): that is the page moving, not the gallery, and nothing can be said about the gallery
            // (behavior.mjs's drag test knows the same; here two plain grids read as "drags on the live page").
            const left = () => page.evaluate(() => Math.round((window.visualViewport ? visualViewport.pageLeft : 0) || scrollX)).catch(() => 0);
            const x0 = await left();
            if (still) await sleep(300 + more);
            // On a phone a visitor swipes with a finger: touch through the browser's own input, as behavior.mjs does. A
            // mouse drag there is nothing a visitor does: Spence's product row scrolls under a finger in the phone copy,
            // while the theme's own mouse dragging (kept for desktop) is what the mouse found on the live page (first
            // Shopify round, 2026-12-09). Shopify only until a Squarespace site check.
            else if (profileName === 'mobile' && otherPlatform()) {
              const cdp = await ctx.newCDPSession(page), pt = (x) => [{ x, y: box.y }];
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(box.x + box.w * 0.3) });
              for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(box.x + box.w * (0.3 - 0.06 * k)) }); await sleep(25); }
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach().catch(() => {});
            }
            else { await page.mouse.move(box.x + box.w * 0.2, box.y); await page.mouse.down(); await page.mouse.move(box.x - box.w * 0.2, box.y, { steps: 12 }); await page.mouse.up(); }
            // Pressing on a tile focuses it: its focus ring changed the picture and read as "drags" (Marine Federal's
            // Instagram grid, 2026-12-03), so focus and any selection are cleared first, as for the arrow below.
            await sleep(1200); await page.evaluate(() => { document.activeElement?.blur(); getSelection()?.removeAllRanges(); }).catch(() => {}); await page.mouse.move(0, 0); await sleep(200);
            if (await left() !== x0) { await page.evaluate((x) => scrollTo(x, scrollY), x0).catch(() => {}); return 'unknown'; }
            const after = r.autoplay ? await shot(g.i) : await rest();
            span = Date.now() - t0;
            return !before || !after ? 'unknown' : moved(before, after) ? 'pass' : 'fail';
          };
          // Even right after a step, a slideshow whose next step comes soon changes during the drag and reads as "drags"
          // (Takamo, Dec 8: a fade every five seconds that never drags on the live page held the copy). So a slideshow
          // that plays by itself is first timed the same way with no drag: if it changes then too, a drag can't be judged.
          // On the live page some part of a dragged gallery stands elsewhere or is marked otherwise afterwards. A picture
          // that changed with every part as it was changed for another reason (a pop-up coming in, the hero's progress
          // bar just above), and the drag can't be judged: LeTAO's row of two fits its box and takes no drag there, yet
          // read "drags" twice (Shopify working set, 2026-12-28). Other platforms. PRESERVE_OFF=dragMovesParts
          const parts = () => page.evaluate((i) => { const g = document.querySelector(`[data-pv-g="${i}"]`); return !g ? null : [g, ...g.querySelectorAll('*')].slice(0, 600).map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [Math.round(r.left / 3), c.opacity, c.visibility, e.getAttribute('class'), e.getAttribute('aria-hidden')].join(); }).join('|'); }, g.i).catch(() => null);
          const judge = !isCopy && otherPlatform() && !ruleOff('dragMovesParts');
          let was = null;
          const idle = r.autoplay && (await drag(true)) !== 'fail'; if (judge && !idle) was = await parts();
          const idleFor = span;
          r.drag = idle ? 'unknown' : await drag();
          // The look with no drag speaks only for as long as it lasted. Pressing and moving takes longer than it on a
          // busy machine or a heavy page, and the slideshow's own next step then fell into the drag alone and read as
          // "drags" (its own test, on GitHub, 2026-12-30). A drag that seemed to work is timed once more with no drag,
          // for longer than it lasted: a change then is the slideshow's own. PRESERVE_OFF=dragTimedLonger
          if (r.autoplay && r.drag === 'pass' && !ruleOff('dragTimedLonger') && (await drag(true, Math.max(0, span - idleFor) + 400)) !== 'fail') r.drag = 'unknown';
          const stood = was && r.drag === 'pass' && was === await parts();
          // A slideshow whose turns the state watch above does not see (a fade every six and a half seconds: nothing
          // moves, one picture goes see-through over another) reads as still, and a turn that falls into the drag
          // reads as "drags". De Bildung Academie's hero takes no swipe at all on the live page and read "drags" there,
          // twice, so the copy, which rightly stays put, was held (gallery-drag-broken; Webflow working set,
          // 2026-12-25). On the live page a drag that seemed to work on a gallery not seen playing is timed three
          // times more with no drag: a change then is the gallery's own, and the drag can't be judged.
          // PRESERVE_OFF=dragStillWatch
          if (!isCopy && r.drag === 'pass' && !r.autoplay && !ruleOff('dragStillWatch')) for (let k = 0; k < 3; k++) if ((await drag(true)) === 'pass') { r.drag = 'unknown'; r.selfTurns = true; break; }
          if (stood && r.drag === 'pass') { r.drag = 'unknown'; r.stood = true; }
        }
      }
      // Its arrow: right after an autoplay step (or any time, if it is still), so the next step can't be mistaken for it.
      // An earlier drag can leave the row at its end with "next" greyed out: in the copy of a shop row the drag paged
      // to the end (the live one doesn't page on a drag), so next did nothing and read as broken (hello-world-kosa,
      // gap 118). Step back with its "previous" first; a next still greyed out can't be judged.
      // Webflow's slider takes its "next" off the page at the last slide instead of greying it out: after the drag
      // ended there, nothing could be pressed and it read as broken (AI Fringe, 2026-12-10). Other platforms only for now.
      const off = () => page.evaluate(([i, gone]) => { const b = document.querySelector(`[data-pv-gn="${i}"]`); return !!b && (b.getAttribute('aria-disabled') === 'true' || b.disabled === true || /(^|[\s_-])disabled\b/.test(String(b.className)) || (gone && !b.getClientRects().length)); }, [g.i, otherPlatform()]).catch(() => false);
      let stuck = false;
      const stepBack = async () => {
        const back = await page.evaluate(([i, sel]) => {
          const n = document.querySelector(`[data-pv-gn="${i}"]`), blk = n && (n.closest('[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part]') || n.parentElement);
          const p = blk && [...blk.querySelectorAll(sel)].find((e) => e.getAttribute('aria-disabled') !== 'true' && !e.disabled && !/(^|[\s_-])disabled\b/.test(String(e.className)));
          if (p) p.setAttribute('data-pv-gp', i); return !!p;
        }, [g.i, PREV_SEL]).catch(() => false);
        if (!back) return false;
        await page.locator(`[data-pv-gp="${g.i}"]`).first().click({ timeout: 3000 }).catch(() => {}); await sleep(900);
        await page.evaluate((i) => document.querySelector(`[data-pv-gp="${i}"]`)?.removeAttribute('data-pv-gp'), g.i).catch(() => {});
        return true;
      };
      if (g.arrow) for (let k = 0; k < 6 && (stuck = await off()); k++) if (!(await stepBack())) break;
      if (g.arrow && stuck && (await off())) r.next = 'unknown';
      else if (g.arrow) {
        const press = async () => {
          const before = await shot(g.i);
          { const nb = page.locator(`[data-pv-gn="${g.i}"]`); await nb.click({ timeout: 3000 }).catch(async () => { const r = await nb.boundingBox().catch(() => null); if (r) await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }); }
          await sleep(1200);
          await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(0, 0); await sleep(200);
          const after = await shot(g.i);
          return !before || !after ? 'unknown' : moved(before, after) ? 'pass' : 'fail';
        };
        r.next = await press();
        // A blog row whose later pages show nothing, live as in the copy: the drag moves the copy on to the first empty
        // page (the live row takes no drag), "next" goes from there to another empty one, and the picture stays as it
        // was (60-site test, 2026-12-29). A "next" that changed nothing after a drag that did is stepped back until the
        // picture changes, and pressed once more from there. PRESERVE_OFF=galNextFromBack
        if (r.next === 'fail' && r.drag === 'pass' && !ruleOff('galNextFromBack')) for (let k = 0; k < 4; k++) {
          const p0 = await shot(g.i); if (!(await stepBack())) break;
          const p1 = await shot(g.i); if (!p0 || !p1 || !moved(p0, p1)) continue;
          r.next = await press(); break;
        }
        if (r.next === 'pass') r.blankSlides = Math.max(r.blankSlides, await blank(g.i));
      }
      out.push(r);
    }
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  await ctx.close();
  return out;
}

// Blocks whose only movement on the live page is words that flip between two sizes less than a pixel or two apart: code
// that fits a heading to its box can fail to settle and sizes it again many times a second (a restaurant's headings went
// 44.6, 44.9, 45.3 px and back). Nobody set that as a movement, and the copy, which fits them once, was held as
// "moves by itself on the live page but stays still" (cause list, 2027-01-01). Watched frame by frame: the size of some
// words changes back and forth by under 3 in 100, nothing in the block moves or grows by more than 3 px or 2 in 100 of its width, nothing fades, and
// there is no animation, film, drawing surface or frame in it. -> the blocks, of those asked, that only flicker.
// PRESERVE_OFF=textFlicker (gate.mjs)
export async function textFlickers(browser, url, profileName, ids, { ms = 3000, settle = 2500 } = {}) {
  const ctx = await browser.newContext({ ...PROFILES[profileName].context }), out = new Set();
  try {
    const page = await ctx.newPage(); await page.goto(url, { waitUntil: 'load', timeout: 60000 }).catch(() => {}); await sleep(settle); await hideOverlays(page).catch(() => {});
    for (const id of ids) {
      const only = await page.evaluate(async ([id, ms]) => {
        const e = document.getElementById(id) || document.querySelector(`[data-section-id="${CSS.escape(id)}"]`); if (!e) return false;
        e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 1200));
        if (e.querySelector('video,canvas,iframe') || e.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) return false;
        const L = [e, ...e.querySelectorAll('*')].slice(0, 400), look = () => { const y = e.getBoundingClientRect().top; return L.map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [r.left, r.top - y, r.width, r.height, +c.opacity * 100, parseFloat(c.fontSize)]; }); };
        const was = look(), lo = was.map((v) => [...v]), hi = was.map((v) => [...v]); let flips = 0, last = was;
        for (const t0 = performance.now(); performance.now() - t0 < ms;) { await new Promise((r) => requestAnimationFrame(r)); const now = look();
          if (now.some((v, i) => Math.abs(v[5] - last[i][5]) > 0.01)) flips++; last = now;
          now.forEach((v, i) => v.forEach((n, k) => { if (n < lo[i][k]) lo[i][k] = n; if (n > hi[i][k]) hi[i][k] = n; })); }
        return flips >= 4 && lo.every((v, i) => v.every((n, k) => hi[i][k] - n <= (k === 5 ? 0.03 * n : k === 4 ? 1 : Math.max(3, 0.02 * was[i][2]))));
      }, [id, ms]).catch(() => false);
      if (only) out.add(id);
    }
  } finally { await ctx.close().catch(() => {}); }
  return out;
}

// Which parts of the page move by themselves (custom code stage one, Jeremy 2026-10-29: a widget that moved or reacted
// on the live site but is still in the Preserve is a fidelity gap; one still in both needs no note). The first few
// screens are each watched for a couple of seconds with fixed and sticky parts hidden, and each block whose pixels
// change is "moving". Galleries are left to probeGalleries. Keyed by block id so gate.mjs can hold the copy to the
// live page. Run without __pvStill, as visitors see it.
// The whole page, and parts with no block too (Jeremy, 2026-12-12, "a robust check must include motion"): on ramp.com
// (no Squarespace blocks) this saw nothing move on either page while the copy had frozen its hero row, its review
// marquees and its product animations; on any site it never looked below the third screen. Every screen is now
// watched, and every screen is cut into cells (a quarter of the width by a third of the
// height, at fixed places down the page, so the live page and the copy name the same cell the same way).
// Whether two looks at a part have the same turn (its transform), whatever place its own top and left give it.
export const sameTurn = (x, y) => { const t = (v) => /^(none|matrix(3d)?\([^)]*\))/.exec(String(v))?.[0]; return !!t(x) && t(x) === t(y); };
const MOTION_SCREENS = 40, MOTION_GAP_MS = 2000, MOTION_ALT_MS = 370, MOTION_MIN = 0.02, MOTION_COLS = 4, MOTION_ROWS = 3;
// Which of these cells of the first screen hold a part that comes in as the page opens, seen from inside the page frame
// by frame. The looks above are taken from outside, and a copy that opens within a second of being asked for can be done
// before the first one: Kidznbaby's opening words fade in over half a second exactly as on the live page, all four looks
// at the copy on a busy machine came after that, and they were held as an entrance lost (Shopify, 2026-12-27). A part
// counts that was seen part way as well as at both ends: one that appears in one instant has not come in.
export async function opensInView(browser, url, profileName, keys, { ms = 7000 } = {}) {
  // (And parts at the foot of the first screen, watched the same way over the first few turns of the wheel: Ecostrong's
  // product row starts just under the window on the live page and, with the announcement bar left out, just inside it in
  // the copy, so it had come in there before the first look down the page, and was held as an entrance lost though it
  // slides in on the first turn on both, 2026-12-28. PRESERVE_OFF=entranceEdge)
  const edge = ruleOff('entranceEdge') ? 0 : 3;
  const top = keys.filter((k) => +(/^in:(\d+):/.exec(k) || [0, 99])[1] < MOTION_ROWS + edge), out = new Set(); if (!top.length) return out;
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true });
  try {
    await ctx.addInitScript(() => {
      const M = window.__pvOpens = new Map();
      const frame = () => {
        if (document.body) { let n = 0; for (const e of [document.documentElement, document.body, ...document.body.getElementsByTagName('*')]) {
          if (++n > 6000) break; const s = getComputedStyle(e), o = +s.opacity, t = s.transform, m = M.get(e);
          if (!m) { if (o < 0.95 || t !== 'none') M.set(e, { o0: o, t0: t, part: false, ts: new Set([t]) }); continue; }
          if (o > m.o0 + 0.05 && o < 0.95) m.part = true; if (m.ts.size < 12) m.ts.add(t); } }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const page = await ctx.newPage();
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 }).catch(() => {}); await sleep(ms);
    const read = () => page.evaluate(([rows, cols]) => {
      const ch = Math.round(innerHeight / rows), cw = innerWidth / cols, out = [];
      for (const [e, m] of window.__pvOpens || []) {
        if (!e.isConnected) continue; const b = e.getBoundingClientRect(), s = getComputedStyle(e); if (b.width * b.height < 150 || s.visibility === 'hidden' || +s.opacity < 0.95) continue;
        if (!((m.o0 < 0.6 && m.part) || (m.ts.size >= 4 && s.transform !== m.t0))) continue;
        out.push([Math.floor((b.top + scrollY + b.height / 2) / ch), Math.min(cols - 1, Math.max(0, Math.floor((b.left + b.width / 2) / cw))), b.top + scrollY < innerHeight * 1.35 && b.top + scrollY > innerHeight * 0.8 ? 1 : 0, Math.floor((b.top + scrollY) / ch), Math.floor((b.bottom + scrollY) / ch), m.o0 < 0.6 && m.part && b.left <= 1 && b.right >= innerWidth - 1 ? 1 : 0]);
      }
      return out;
    }, [MOTION_ROWS, MOTION_COLS]).catch(() => []);
    const cells = await read();
    if (top.some((k) => +k.split(':')[1] >= MOTION_ROWS)) { for (let n = 0; n < 4; n++) { if (page.viewportSize().width > 700) { await page.mouse.move(page.viewportSize().width / 2, page.viewportSize().height / 2); await page.mouse.wheel(0, 120); } else await page.evaluate(() => scrollBy({ top: 120, behavior: 'instant' })); await sleep(300); } await sleep(1500); cells.push(...(await read()).filter((x) => x[2])); }
    // (Or a part as wide as the window that fades in and reaches over the place: Kerimé Ataker's theme fades the whole page
    // in as it opens, the middle of that part is half way down the page, and the words of its first screen were held as an
    // entrance lost, 2027-01-02. PRESERVE_OFF=entranceWholePage)
    const wide = ruleOff('entranceWholePage') ? () => false : (r) => cells.some(([, , , y0, y1, w]) => w && y0 <= r && y1 >= r);
    for (const k of top) { const [, r, c] = k.split(':').map(Number); if (r < MOTION_ROWS ? wide(r) || cells.some(([y, x]) => Math.abs(y - r) <= 1 && Math.abs(x - c) <= 1) : cells.some(([, x, atEdge, y0, y1]) => atEdge && y0 <= r && y1 >= r && Math.abs(x - c) <= 1)) out.add(k); }
  } finally { await ctx.close().catch(() => {}); }
  return out;
}
// focus: block ids (the person's pins) watched wherever they are on the page, not only within the first screens: on
// Xanadu the undulating pictures a person pinned sat far below them, so this never looked at them (2026-11-27).
// Does what sits in these cells of the page (the "in:<row>:<column>" keys the entrance check hands out) change by
// itself while the page stands still? A logo that fades in when its turn comes, or a strip of reviews stepping along
// every ten seconds, reads as an entrance whenever a look happens to fall on its move, and no short wait tells it from
// one (girlfriend.com's press logos and review strip, 2026-12-13). Asked only about entrances about to be reported
// as lost: each cell is gone to, left to settle, and watched for up to thirty seconds (the logos took turns over more than twelve). Returns the keys that moved.
export async function movesByItself(browser, url, profileName, keys, { ms = 30000, settle = 2500 } = {}) {
  const out = new Set();
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true });
  try {
    const page = await ctx.newPage();
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 }).catch(() => {}); await sleep(1500);
    // Other platforms only, PRESERVE_OFF=selfCarried.
    const carried = otherPlatform() && !ruleOff('selfCarried');
    const look = (r, c) => page.evaluate(([r, c, rows, cols, carried]) => {
      const ch = Math.round(innerHeight / rows), cw = innerWidth / cols, top = r * ch - scrollY, left = c * cw, m = {};
      for (const e of document.body.getElementsByTagName('*')) {
        const b = e.getBoundingClientRect(); if (b.bottom < top || b.top > top + ch || b.right < left || b.left > left + cw || b.width * b.height < 150 || b.width * b.height > innerWidth * innerHeight * 0.6) continue;
        const s = getComputedStyle(e); if (s.visibility === 'hidden') continue;
        e.__pvMk = e.__pvMk || ('m' + Math.random().toString(36).slice(2));
        // (And what moves the boxes that hold it, a few up: a card carried along by an endless row keeps its own look
        // while the row's transform changes. Such a card's sticker read as an entrance lost wherever the copy's row was
        // elsewhere in its round, and was never found moving here; homeup.nl, Webflow clean test, 2026-12-26.)
        let up = '';
        if (carried) for (let a = e.parentElement, n = 0; a && a !== document.body && n < 8; a = a.parentElement, n++) { const t = getComputedStyle(a).transform; if (t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)') up += t; }
        m[e.__pvMk] = [b.left + scrollX, b.top + scrollY, +s.opacity, (s.transform === 'matrix(1, 0, 0, 1, 0, 0)' ? 'none' : s.transform) + s.translate, up];
      }
      return m;
    }, [r, c, MOTION_ROWS, MOTION_COLS, carried]).catch(() => ({}));
    const moved = (a, b) => a && b && ((Math.hypot(a[0] - b[0], a[1] - b[1]) > 8 && (a[3] !== b[3] || a[4] !== b[4])) || Math.abs(a[2] - b[2]) > 0.3);
    for (const key of keys) {
      const m = /^in:(\d+):(\d+)$/.exec(key); if (!m) continue;
      const r = +m[1], c = +m[2];
      await page.evaluate(([r, rows]) => { const ch = Math.round(innerHeight / rows); scrollTo(0, Math.max(0, r * ch + ch / 2 - innerHeight / 2)); }, [r, MOTION_ROWS]); await sleep(settle);
      let before = await look(r, c);
      for (let t = 0; t < ms && !out.has(key); t += 600) { await sleep(600); const now = await look(r, c); for (const k in now) if (moved(before[k], now[k])) { out.add(key); break; } before = now; }
    }
  } finally { await ctx.close().catch(() => {}); }
  return out;
}

// A Vimeo or YouTube film in the provider's own player (live) or our box that starts it (copy: build.mjs
// embedFilms / EMBED_SCRIPT, data-pv-bgvideo): the copy's player never starts while our checks look (__pvStill) and
// the provider may or may not play in our browser, so whether it moves says nothing about the copy. Left out of the
// parts watched for moving by themselves, as galleries are (Minnie Bird's franchise film, 2026-12-21).
const FILM_SEL = '[data-pv-embed], [data-pv-bgvideo], iframe[src*="player.vimeo.com/video/"], iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]';
// The screens of the page a confirming look needs, from the places a first look found something: each place's row
// with the one above and below it (an entrance counts in the next cell over), turned into screens of MOTION_ROWS rows.
// Places are "cell:<row>:<col>" or "in:<row>:<col>".
export function screensOf(keys, rows = MOTION_ROWS) {
  const out = new Set();
  for (const k of keys) { const m = /:(\d+):\d+$/.exec(String(k)); if (!m) continue; const r = +m[1]; for (const q of [r - 1, r, r + 1]) if (q >= 0) out.add(Math.floor(q / rows)); }
  return [...out].sort((x, y) => x - y);
}

export async function probeMotion(browser, url, profileName, { isCopy = false, focus = [], screens = null } = {}) {
  // The copy's page rules forbid it from fetching (connect-src 'none'); set aside so the animated-picture step below can
  // read the copy's own pictures.
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true, bypassCSP: isCopy });
  if (isCopy) await copyOnly(ctx);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  const out = {};
    // Parts that come in as they are scrolled to (slide or fade in, an underline drawn under a heading): where each
    // visible part is and how see-through it is, just after a screen is scrolled to and once it has settled. On the
    // Webflow spot check such entrances were lost while everything looked right in still pictures (Jeremy, 2026-12-12).
    const LOOK = (arg) => {
      const [below, replaced, zeroAuto] = Array.isArray(arg) ? arg : [arg, true, false];
      const m = new Map(), vw = innerWidth, vh = innerHeight * (1 + below); let n = 0;
      // The one picture that fills this part, if that is what it holds.
      const im1 = (e) => { const l = e.getElementsByTagName('img'); if (l.length !== 1) return null; const a = l[0].getBoundingClientRect(), b = e.getBoundingClientRect(); return a.width * a.height >= b.width * b.height * 0.6 ? l[0] : null; };
      for (const e of document.body.getElementsByTagName('*')) {
        if (n > 4000) break;
        if (/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|BR)$/.test(e.tagName)) continue;
        const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw || r.width * r.height < 150 || r.width * r.height > vw * vh * 0.6) continue;
        // A line under a word is as wide as the word: measured to the pixel pair, since a typeface arriving changes
        // it by a few hundredths, which read as the line being drawn in; and never a part that is not shown (the
        // labels of a closed menu: The Landmark Project, 2026-12-13).
        n++; const c = getComputedStyle(e); if (c.position === 'fixed' || c.position === 'sticky' || c.visibility === 'hidden') continue;
        // Nor a part of something pinned to the window (a sign-up pop-up that fades in over the live page after a
        // while is not the page's own entrance: girlfriend.com's Klaviyo form, 2026-12-13). Looked up once per part, once
        // it is laid out (not yet shown, it has no box to place it by).
        if (e.__pvPin === undefined && e.offsetParent) { e.__pvPin = false; for (let a = e.offsetParent; a; a = a.offsetParent) if (/^(fixed|sticky)$/.test(getComputedStyle(a).position)) { e.__pvPin = true; break; } }
        // A drawing (svg and what is in it) has no such chain to ask: its holders are walked instead. A badge of words
        // in a circle, pinned to the window's corner and turning as the page scrolls, read as a part that "slides in"
        // on six screens of Escale Designs' live phone page and held a copy that had lost nothing (2026-12-22).
        if (e.__pvPin === undefined && !(e instanceof HTMLElement)) { e.__pvPin = false; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(a).position)) { e.__pvPin = true; break; } }
        if (e.__pvPin) continue;
        // (Whether such a drawn edge can change gradually at all: with no transition and no animation of its own, a
        // change of it happens in one instant. See "boot" below.)
        // (Nor a small mark over a picture's frame, there until the picture has arrived: a lazy loader's spinner. Twenty-four
        // of them going away read as parts "drawn in" on New York Cares, whose copy, its pictures simply there, had lost
        // nothing: custom-built sites, round 2, 2026-12-22.)
        const frame = e.tagName === 'IMG' || (e.getElementsByTagName('img').length + e.getElementsByTagName('video').length + e.getElementsByTagName('iframe').length === 1);
        // (Nor any mark over such a frame while its picture is still on its way, whatever its size: over a small
        // picture, the 48 by 48 faces in New York Cares' community cards, the spinner covers most of it and was read as
        // six parts "drawn in" again: custom-built sites, round 4, 2026-12-23.)
        // (Or still marked as on its way by the loader, a moment after it has arrived: Blazy's "is-b-loading" stays on New
        // York Cares' face frames, its 30 px mark still up, until its own script catches up: custom-built sites, round 5.)
        const LOADING = /(^|[\s_-])(is-)?(b-)?(lazy)?loading($|[\s_-])/i, cn = (x) => String(x.className?.baseVal ?? x.className ?? '');
        const loading = frame && (() => { const m = e.tagName === 'IMG' ? e : e.querySelector('img,video'); return !!m && (LOADING.test(cn(e)) || LOADING.test(cn(m)) || (m.tagName === 'IMG' ? !(m.complete && m.naturalWidth) : m.readyState < 2)); })();
        // (Nor any edge on a picture, film or frame itself: such a part draws none, whatever its styles say. A
        // stylesheet that names one for every picture made each lazy picture's edge "appear" the
        // moment the picture arrived, since it is passed over while loading, and two Instagram tiles read as "drawn
        // in": Little Cup Coffee, Shopify working set, 2026-12-23. PRESERVE_OFF=replacedNoEdge)
        const noEdge = replaced && /^(IMG|VIDEO|IFRAME|CANVAS)$/.test(e.tagName);
        let pa = '', paStill = true, paWait = false; for (const ps of noEdge ? [] : ['::before', '::after']) { const q = getComputedStyle(e, ps);
          // (Nor one that turns for ever, whatever its size: a loader's spinner.)
          if (frame && (loading || parseFloat(q.width) * parseFloat(q.height) < r.width * r.height / 16 || (q.animationName && q.animationName !== 'none' && q.animationIterationCount === 'infinite'))) { if (loading && q.content && q.content !== 'none') paWait = true; continue; }
          // (An edge that is there but cannot be seen, squeezed to nothing or fully see-through, is no edge yet: a
          // menu link's underline waiting at scale 0 for the pointer arrived with the theme's script and read as
          // "drawn in": Kidznbaby's menu row, 2026-12-22.)
          if (q.content && q.content !== 'none' && !(q.opacity === '0' || /^matrix\((0, [^)]*|[^,]+, [^,]+, [^,]+, 0, [^)]*)\)$/.test(q.transform) || parseFloat(q.width) === 0 || parseFloat(q.height) === 0)) { pa += q.transform + '/' + (isNaN(parseFloat(q.width)) ? q.width : Math.round(parseFloat(q.width) / 2) * 2) + '/' + q.opacity + '/' + q.clipPath + ';'; if (q.animationName !== 'none' || q.transitionDuration.split(',').some((d) => parseFloat(d) > 0)) paStill = false; } }
        e.__pvLk = e.__pvLk || ('k' + Math.random().toString(36).slice(2));
        // Its own move (a transform, or top / left set): a part pushed down by a picture loading above it has none.
        // A transform that moves nothing is none: a site's script writes one on the children of a part it moves, and
        // each child then read as moving by itself.
        // A picture still arriving, or just arrived: many sites fade each picture in as it finishes loading (a lazy
        // loader's one-second fade). That is the picture loading, not an entrance of the page's design: a copy whose
        // pictures are simply there has lost nothing. Read as such it held four of five fresh copies of sites that
        // otherwise matched live screen for screen (2026-12-15). Its own fade is taken as finished.
        // The same for the frame a picture sits in alone (a gallery's item wrapper fades with its picture).
        const im = e.tagName === 'IMG' ? e : e.childElementCount <= 2 && (im1(e) || null);
        const arriving = !!im && (!im.complete || !im.naturalWidth || (im.__pvLd && performance.now() - im.__pvLd < 1500));
        m.set(e.__pvLk, [r.left + scrollX, r.top + scrollY, arriving ? 1 : +c.opacity, pa, r.width, r.height, (c.transform === 'matrix(1, 0, 0, 1, 0, 0)' ? 'none' : c.transform) + c.translate + (zeroAuto && c.top === '0px' ? 'auto' : c.top) + (zeroAuto && c.left === '0px' ? 'auto' : c.left) + c.clipPath, paStill,
          // Whether the part's own see-through could change gradually: no transition, no animation, and nothing written on the part itself by a script.
          !(c.animationName !== 'none' || c.transitionDuration.split(',').some((d) => parseFloat(d) > 0) || /opacity|transform|visibility|clip/.test(e.getAttribute('style') || '') || (+c.opacity < 1 && e.getAnimations && e.getAnimations().length)),
          // Whether an edge was passed over because the photo inside had yet to come.
          paWait]);
      }
      return [...m].map(([k, v]) => [k, v]);
    };
    // (A part given position relative with no offsets where it had none, top and left going from auto to 0px, has not
    // moved: Sendwave's Trustpilot widget, set so by its script as it loads and widened from its placeholder, read as
    // sliding in on the phone in every round, 2026-12-26. Other platforms only. PRESERVE_OFF=placeAutoZero)
    const zeroAuto = otherPlatform() && !ruleOff('placeAutoZero');
    const looks = (below = 0) => page.evaluate(LOOK, [below, !ruleOff('replacedNoEdge'), zeroAuto]).then((a) => new Map(a)).catch(() => new Map());
  try {
    // The first moments too: how the first screen looks just as the page's content is ready, against once it has
    // settled (an opening animation the copy lost opens finished).
    // That first look is taken by the page itself, a moment after its content is ready: asked for from here, it came
    // late on a busy machine (three checks side by side), after the copy's opening had already played, and the
    // opening then read as lost though the copy plays it (one check in five of the same saved copy, 2026-12-14).
    // And more than once (as the content is ready, then 80 and 150 ms on): a copy's opening starts the instant the
    // page does and is over in about 0.6 s, so one look 150 ms in met it mostly played, and later still on a busy
    // machine, where the timer itself runs late (diadembio.com's header and heading held as lost in about half the
    // looks with three checks side by side, 2026-12-15). A part's first look is the earliest of these that differs
    // from how it settles.
    await page.addInitScript(`window.__pvLook=${LOOK};window.__pvA0=[];window.__pvA0t=[];document.addEventListener('load',function(e){var t=e.target;if(t&&t.tagName==='IMG')t.__pvLd=performance.now()},true);document.addEventListener('DOMContentLoaded',function(){function l(){try{window.__pvA0.push(window.__pvLook([0,${!ruleOff('replacedNoEdge')},${zeroAuto}]));window.__pvA0t.push(performance.now())}catch(e){}}l();setTimeout(l,80);setTimeout(l,150)})`);
    await gotoSteady(page, url, { waitUntil: 'domcontentloaded', timeout: 90000 }); await sleep(150);
    const own = await page.evaluate(() => window.__pvA0 || []).catch(() => []);
    const early = own.length ? own.map((a) => new Map(a)) : [await looks()];
    // How long after the first look the second was taken (the page's own timer, late on a busy machine).
    const earlyGap = own.length > 1 ? await page.evaluate(() => (window.__pvA0t || [])[1] - (window.__pvA0t || [])[0]).catch(() => Infinity) : Infinity;
    // The earliest look a part is in.
    const A0 = new Map(); for (const M of early) for (const [k, v] of M) if (!A0.has(k)) A0.set(k, v);
    await page.waitForLoadState('load', { timeout: 90000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    // Hiding the live page's bars and pop-ups, to bring it to the state the copy is saved in, moves what sits below
    // them: a part 44 px lower in its first look than once settled, by our own doing. With a script that had also
    // just set the part's position, that read as the part sliding in, and a copy that matches was held for a lost
    // entrance (a heading with drawn underlines under an announcement bar, 2026-12-16). The first looks are moved
    // by as much as the hiding moved each part, for parts it did nothing else to.
    if (!isCopy) {
      const P = await looks(); await hideOverlays(page).catch(() => {}); const Q = await looks();
      for (const [k, q] of Q) { const p = P.get(k); if (!p || p[6] !== q[6] || p[2] !== q[2]) continue; const dx = q[0] - p[0], dy = q[1] - p[1]; if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
        for (const M of [...early, A0]) { const a = M.get(k); if (a && !a.__sh) { a[0] += dx; a[1] += dy; a.__sh = 1; } } }
    }
    await page.mouse.move(0, 0);
    const vh = await page.evaluate(() => innerHeight), h = await page.evaluate(() => document.documentElement.scrollHeight);
    // A block laid over a video that is playing (a section's background video) moves: which part of the video moves
    // in a given few seconds is up to the video. State of Sage's phone hero is a collage whose lower half holds still for
    // stretches, so its bottom text read as moving on the live page and still in the copy, which plays the same video
    // a few seconds behind (58-site run m8, 2026-11-30). A video that doesn't play doesn't count. Looked at screen by
    // screen, with the photos: a browser pauses a muted video that is off screen.
    const videoBlocks = () => page.evaluate(async () => {
      const vids = [...document.querySelectorAll('video')].filter((v) => !v.paused && v.readyState >= 2);
      const t0 = vids.map((v) => v.currentTime); await new Promise((r) => setTimeout(r, 600));
      const boxes = vids.filter((v, i) => v.currentTime !== t0[i]).map((v) => { const r = v.getBoundingClientRect(); return { x0: r.left + scrollX, y0: r.top + scrollY, x1: r.right + scrollX, y1: r.bottom + scrollY }; }).filter((r) => r.x1 - r.x0 > 20 && r.y1 - r.y0 > 20);
      const sel = '[id^="block-"],[data-block-id]', ids = [];
      for (const b of document.querySelectorAll(sel)) {
        if (b.querySelector(sel)) continue;
        const r = b.getBoundingClientRect(), x0 = r.left + scrollX, y0 = r.top + scrollY, x1 = r.right + scrollX, y1 = r.bottom + scrollY, area = Math.max(1, (x1 - x0) * (y1 - y0));
        if (boxes.some((m) => Math.max(0, Math.min(x1, m.x1) - Math.max(x0, m.x0)) * Math.max(0, Math.min(y1, m.y1) - Math.max(y0, m.y0)) > area * 0.5)) ids.push(b.id || b.getAttribute('data-block-id'));
      }
      return ids;
    }).catch(() => []);
    const videoBoxes = () => page.evaluate(async () => {
      const vids = [...document.querySelectorAll('video')].filter((v) => !v.paused && v.readyState >= 2);
      const t0 = vids.map((v) => v.currentTime); await new Promise((r) => setTimeout(r, 300));
      return vids.filter((v, i) => v.currentTime !== t0[i]).map((v) => { const r = v.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; });
    }).catch(() => []);
    const overVideo = new Set();
    const watch = async () => {
      const blocks = await page.evaluate(([gSel, fSel]) => {
        for (const e of document.querySelectorAll('body *')) { const p = getComputedStyle(e).position; if ((p === 'fixed' || p === 'sticky') && !e.dataset.pvHid) { e.dataset.pvHid = e.style.visibility || '-'; e.style.visibility = 'hidden'; } }
        const sel = '[id^="block-"],[data-block-id]';
        // A block that can't be seen (inside a closed menu, or a fixed part hidden just above) shows whatever is behind
        // it, and so does one laid over most of a gallery: on Memor a closed menu's links, and on phones three lines of
        // text, sat over the home page's slideshow and were judged by its pictures (2026-11-29). The galleries
        // themselves have their own check.
        const gal = [...document.querySelectorAll(gSel + ',' + fSel)].map((g) => g.getBoundingClientRect());
        const overGallery = (r) => r.width * r.height > 0 && gal.some((g) => Math.max(0, Math.min(r.right, g.right) - Math.max(r.left, g.left)) * Math.max(0, Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top)) > 0.5 * r.width * r.height);
        return [...document.querySelectorAll(sel)].filter((b) => !b.querySelector(sel) && !b.matches(gSel) && !b.querySelector(gSel) && !b.closest('[data-pv-hid]') && b.checkVisibility({ visibilityProperty: true })).map((b) => {
          const r = b.getBoundingClientRect();
          if (overGallery(r)) return null;
          const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
          return x1 - x0 < 16 || y1 - y0 < 16 ? null : { at: window.__preserveAnchor(b), x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
        }).filter(Boolean);
      }, [GALLERY_SEL, FILM_SEL]);
      // Cells over the whole screen, whatever the site is built with (Jeremy, 2026-12-12: no general part of the check may
      // depend on a platform). Where a platform's blocks are known they are watched too, and a cell that falls in a
      // block is dropped at the end in favour of the block's own entry, so a frozen part is reported once.
      // A slideshow that only reaches into a square (under half of it) is left out of that square too: it has its own check,
      // and the copy's is held still here. The foot of Hazlewood's first photo, 25 px of a 300 px square, was held as "the
      // photos below stand still" (Shopify working set, 2027-01-02). Other platforms. PRESERVE_OFF=galleryFoot
      const galleryFoot = otherPlatform() && !ruleOff('galleryFoot');
      const cells = await page.evaluate(([gSel, cols, rows, foot]) => {
        const gal = [...document.querySelectorAll(gSel)].map((g) => g.getBoundingClientRect());
        const gals = foot ? [...document.querySelectorAll(foot)].map((g) => g.getBoundingClientRect()) : [];
        const over = (list, c, share) => list.some((g) => Math.max(0, Math.min(c.right, g.right) - Math.max(c.left, g.left)) * Math.max(0, Math.min(c.bottom, g.bottom) - Math.max(c.top, g.top)) > share * c.width * c.height);
        const cw = innerWidth / cols, ch = Math.round(innerHeight / rows), out = [];
        const row0 = Math.ceil(scrollY / ch);
        for (let r = row0; (r + 1) * ch - scrollY <= innerHeight + 1; r++) for (let k = 0; k < cols; k++) {
          const c = { left: k * cw, right: (k + 1) * cw, top: r * ch - scrollY, bottom: (r + 1) * ch - scrollY, width: cw, height: ch };
          if (over(gal, c, 0.5)) continue;
          const cx = c.left + cw / 2, cy = c.top + ch / 2, hit = document.elementFromPoint(cx, cy);
          if (!hit || hit.closest('[data-pv-hid]')) continue;
          const at = window.__preserveAnchor(hit, cx, cy);
          out.push({ key: `cell:${r}:${k}`, at: { ...at, cell: `${r}:${k}` }, x: Math.round(c.left), y: Math.round(c.top), w: Math.round(cw), h: ch, cut: !foot ? [] : gals.filter((g) => over([g], c, 0)).map((g) => [g.left - 2, g.top - 2, g.right + 2, g.bottom + 2]) });
        }
        return out;
      }, [GALLERY_SEL + ',' + FILM_SEL, MOTION_COLS, MOTION_ROWS, galleryFoot ? GALLERY_SEL : '']).catch(() => []);
      // Three pictures a couple of seconds apart; a block moves if it changed between both pairs.
      // And a fourth just after the middle one, MOTION_ALT_MS later, for a second path through the same span: a part
      // that changes on a steady beat is back as it was whenever a gap holds a whole number of its beats, and with
      // the time a picture takes on a busy machine that happened by chance. A blink every 300 ms then read as still,
      // on the live page or in the copy, in about one check in three (2026-12-22). Both paths still need a change in
      // each of their two halves, so a part that changes once (an entrance) does not count.
      const shots = []; let alt = null;
      // In the window's own units, like the blocks' boxes (a phone's picture is otherwise three times as wide).
      for (let k = 0; k < 3; k++) {
        if (k) await sleep(k === 2 ? Math.max(0, MOTION_GAP_MS - MOTION_ALT_MS) : MOTION_GAP_MS);
        shots.push(PNG.sync.read(await page.screenshot({ scale: 'css' })));
        if (k === 1) { await sleep(MOTION_ALT_MS); alt = PNG.sync.read(await page.screenshot({ scale: 'css' })); }
      }
      const paths = (bl) => Math.max(Math.min(changedIn(shots[0], shots[1], bl), changedIn(shots[1], shots[2], bl)), Math.min(changedIn(shots[0], alt, bl), changedIn(alt, shots[2], bl)));
      const changedIn = (a, b, bl) => {
        let changed = 0;
        for (let y = bl.y; y < bl.y + bl.h && y < a.height; y += 2) for (let x = bl.x; x < bl.x + bl.w && x < a.width; x += 2) {
          if (bl.cut?.some((c) => x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3])) continue;
          const k = (y * a.width + x) * 4;
          if (Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2]) > 48) changed++;
        }
        return changed / (Math.ceil(bl.w / 2) * Math.ceil(bl.h / 2));
      };
      for (const id of await videoBlocks()) overVideo.add(id);
      const vids = await videoBoxes();
      // Whether each cell shows anything once settled, scrolled to with the wheel: text that comes in as the visitor
      // scrolls and never does in the copy leaves a cell blank there (BetterPet Pro, 2026-12-12).
      const shown = (a, bl) => { let n = 0, s1 = 0, s2 = 0; for (let y = bl.y; y < bl.y + bl.h && y < a.height; y += 3) for (let x = bl.x; x < bl.x + bl.w && x < a.width; x += 3) { const k = (y * a.width + x) * 4, v = a.data[k] * 0.3 + a.data[k + 1] * 0.59 + a.data[k + 2] * 0.11; n++; s1 += v; s2 += v * v; } return n > 0 && Math.sqrt(Math.max(0, s2 / n - (s1 / n) ** 2)) > 6; };
      out.__shown ||= {};
      out.__shownAt ||= {};
      // The live page counts as showing something only by the middle of a cell, the copy by the whole cell: words that
      // just reach into a cell's edge on the live page (an address line longer than the stand-in that replaces it in
      // the copy) are no sign of a part gone missing (Haddonfield Chiropractic, 2026-12-12).
      const core = (bl) => (isCopy ? bl : { ...bl, x: bl.x + Math.round(bl.w / 4), y: bl.y + Math.round(bl.h / 4), w: Math.round(bl.w / 2), h: Math.round(bl.h / 2) });
      // A cell mostly under a playing video shows something whatever the frame looks like (calm water in a film is as
      // even as an empty spot; The Landmark Project, 2026-12-12).
      const underVideo = (bl) => vids.some((m) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0.5 * bl.w * bl.h);
      // The copy's cell shows something when either the whole of it or its middle does: a small cloud in the middle
      // of a cell of even sky stood out there and was lost in the whole, so the copy alone read as empty (Air
      // Skydiving Club, 2026-12-13).
      const mid = (bl) => ({ ...bl, x: bl.x + Math.round(bl.w / 4), y: bl.y + Math.round(bl.h / 4), w: Math.round(bl.w / 2), h: Math.round(bl.h / 2) });
      // The picture is read at every third pixel, so a line one pixel thick is met or missed by where it falls: the small
      // arrows in United Boxing's phone footer stood one pixel lower in the copy and read as gone (Shopify, 2026-12-27).
      // A cell of the copy that looks empty is read again in between. Other platforms. PRESERVE_OFF=thinLinesRead
      const between = (bl) => isCopy && otherPlatform() && !ruleOff('thinLinesRead') && [[1, 1], [2, 2]].some(([x, y]) => shown(shots[2], { ...bl, x: bl.x + x, y: bl.y + y }) || shown(shots[2], { ...mid(bl), x: mid(bl).x + x, y: mid(bl).y + y }));
      for (const bl of cells) { out.__shown[bl.key] = out.__shown[bl.key] || underVideo(bl) || shown(shots[2], core(bl)) || (isCopy && shown(shots[2], mid(bl))) || between(bl); out.__shownAt[bl.key] ||= bl.at; }
      // A line of the copy that holds a stand-in for a contact detail (scrub.py: an address becomes "123 Main Street",
      // a phone number "(555) 555-0100", an email "name@yourcompany.com") is as long as the stand-in, not as the
      // owner's words: DGDM's footer address reached the right edge on the live phone page and stopped at two thirds
      // in the copy, and the cell past its end read as "shows on the live page, empty in the copy" in two rounds
      // running (Webflow held-back set, 2026-12-25). The cells such a line covers, taken as far as the part it sits
      // in goes, count as shown in the copy. PRESERVE_OFF=shownByStandIn
      if (isCopy && !ruleOff('shownByStandIn')) {
        const lines = await page.evaluate(() => { const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
          while ((n = w.nextNode()) && out.length < 40) { if (!/123 Main Street|Anytown|@yourcompany\.com|555\D{0,3}555\D{0,3}01\d\d/.test(n.nodeValue)) continue;
            let e = n.parentElement; while (e && e !== document.body && /^inline/.test(getComputedStyle(e).display)) e = e.parentElement; if (!e || e === document.body) continue;
            const r = e.getBoundingClientRect(); if (!(r.width > 2 && r.height > 2 && r.height < 400 && r.bottom > 0 && r.top < innerHeight)) continue;
            // (A line that is only as wide as its words: as far as the part it sits in goes, where the owner's words could reach.)
            let a = e.parentElement, k = 0, x1 = r.right; while (a && a !== document.documentElement && k++ < 5) { const q = a.getBoundingClientRect(); if (q.width > r.width + 2) { x1 = Math.max(x1, q.right); break; } a = a.parentElement; }
            out.push({ x0: r.left, y0: r.top, x1, y1: r.bottom }); }
          return out; }).catch(() => []);
        for (const bl of cells) if (!out.__shown[bl.key] && lines.some((m) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0)) out.__shown[bl.key] = true;
      }
      // Where the copy shows a third-party frame as the still picture it was saved as (embed-still.mjs).
      const stills = !isCopy ? [] : await page.evaluate(() => [...document.querySelectorAll('.preserve-embed-still, .preserve-embed-blank')].map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight).map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }))).catch(() => []);
      for (const bl of cells) {
        const frac = paths(bl);
        const onVideo = vids.some((m) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0.5 * bl.w * bl.h);
        // (A cell a playing film reaches into without filling half of it is noted too: see gate.mjs heldStill.)
        const byVideo = !onVideo && vids.some((m) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0.2 * bl.w * bl.h);
        const prev = out[bl.key];
        if (!prev || frac > prev.frac) out[bl.key] = { moving: frac >= MOTION_MIN || onVideo, frac: +frac.toFixed(3), at: bl.at, ...(onVideo ? { overVideo: true } : {}), ...(byVideo || prev?.byVideo ? { byVideo: true } : {}) };
        else if (byVideo && !prev.byVideo) out[bl.key] = { ...prev, byVideo: true };
        // (And a cell that a third-party frame saved as a still picture reaches into, in the copy: see gate.mjs heldStill.)
        if (isCopy && out[bl.key] && !out[bl.key].byStill && stills.some((m) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0.2 * bl.w * bl.h)) out[bl.key] = { ...out[bl.key], byStill: true };
      }
      // Parts the copy takes round on a timer as the site did (timed-parts.mjs): between the two pictures of a look the
      // round passes one stop, and which cells that changes depends on the stop. The copy starts its round when it
      // opens, so every look catches the same stop: on BetterPet's phone page the left quarter of the picture, which
      // differs between most stops, hardly did between those two, twice, and the copy was held as frozen there
      // (2026-12-22). Where the round is seen going in any cell its parts cover, all the cells they cover count.
      if (isCopy) {
        const round = await page.evaluate(() => (document.documentElement.hasAttribute('data-pv-tparts') ? [...document.querySelectorAll('[data-pv-tp]')].map((e) => { const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; }).filter((m) => m.x1 - m.x0 > 2 && m.y1 - m.y0 > 2) : [])).catch(() => []);
        // (A part much smaller than a cell, one word that changes, counts for the cell that holds most of it: it never
        // covered a tenth of one. PRESERVE_OFF=smallRoundParts)
        const small = !ruleOff('smallRoundParts');
        const over = round.length ? cells.filter((bl) => round.some((m) => { const a = Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)); return a > 0.1 * bl.w * bl.h || (small && a > 0.5 * (m.x1 - m.x0) * (m.y1 - m.y0)); })) : [];
        if (over.some((bl) => out[bl.key]?.moving && !out[bl.key].inRound)) { for (const bl of over) if (out[bl.key] && !out[bl.key].moving) out[bl.key] = { ...out[bl.key], moving: true, inRound: true }; }
        // A round whose stops last longer than the looks are apart (three pictures 2 s apart, a change needed between
        // each pair) shows in them only by chance: a word that changes every 3 s on sendhark.com's phone page did so
        // in the copy as on the live page, where each change is typed out over a second, and the copy was held as
        // frozen there in both looks (Webflow clean test, 2026-12-26). Where nothing was seen, the round's parts in
        // view are watched for one change of their own, up to 9 s: if our player moves them on, their cells count.
        // PRESERVE_OFF=slowRoundWatch
        else if (over.length && !over.some((bl) => out[bl.key]?.moving) && !ruleOff('slowRoundWatch') && await page.evaluate(async () => {
          const its = [...document.querySelectorAll('[data-pv-tp]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight; });
          if (!its.length) return false; let k = 0; const mo = new MutationObserver((r) => { k += r.length; });
          for (const x of its) mo.observe(x, { attributes: true, childList: true, characterData: true, subtree: true });
          const t = performance.now(); while (!k && performance.now() - t < 9000) await new Promise((r) => setTimeout(r, 100)); mo.disconnect(); return k > 0; }).catch(() => false))
          for (const bl of over) if (out[bl.key] && !out[bl.key].moving) out[bl.key] = { ...out[bl.key], moving: true, inRound: true, slowTurn: true };
      }
      // The same for a slideshow the copy turns by itself (our players: data-pv-swiper with autoplay, data-pv-gal with
      // auto): which cells a turn changes depends on the slides it goes between. Four quotes of different lengths
      // turned every four seconds on Penti's phone page, in the copy exactly as on the live page; the row under the
      // short ones changes only when the long one comes or goes, the look at the copy fell between two short ones,
      // and the copy was held as frozen there (2026-12-23). Slideshow by slideshow: where one is seen turning in any
      // cell it covers, all the cells it covers count. PRESERVE_OFF=selfPlayCells
      if (isCopy && !ruleOff('selfPlayCells')) {
        const shows = await page.evaluate(() => [...document.querySelectorAll('[data-pv-swiper],[data-pv-gal]')].map((e, n) => { let c = null; try { c = JSON.parse(e.getAttribute('data-pv-swiper') || e.getAttribute('data-pv-gal')); } catch {} return [e, n, c]; }).filter(([, , c]) => !!(c && (c.autoplay || c.auto))).map(([e, n, c]) => { const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, n, ms: +(c.autoplay || c.auto) || 0 }; }).filter((m) => m.x1 - m.x0 > 2 && m.y1 - m.y0 > 2)).catch(() => []);
        for (const m of shows) {
          const over = cells.filter((bl) => Math.max(0, Math.min(bl.x + bl.w, m.x1) - Math.max(bl.x, m.x0)) * Math.max(0, Math.min(bl.y + bl.h, m.y1) - Math.max(bl.y, m.y0)) > 0.1 * bl.w * bl.h);
          // One that turns less often than the looks can show (three pictures 2 s apart, a change needed between each
          // pair): a slideshow that moves on every 4 s can only be seen moving in them by chance, or, on the live page,
          // by its opening as the page loads; the copy's opens still and turns once in the window, and Snøhetta's hero
          // row was held as frozen though it stepped like the live one (custom-built held-back set, 2026-12-25). Such
          // a one is watched for a turn of its own, up to its rhythm and a second and a half more: if our player moves
          // it on, its cells count as moving. PRESERVE_OFF=slowSelfPlayWatch
          // (From any rhythm over the 2 s between pictures, not only over 3 s: one that turns every 3 s exactly, as
          // sendhark.com's quotes do, shows a change between both pairs one time in three. PRESERVE_OFF=slowSelfPlayFrom2)
          const slow = m.ms > MOTION_GAP_MS * (ruleOff('slowSelfPlayFrom2') ? 1.5 : 1) && !ruleOff('slowSelfPlayWatch') && over.length && !over.some((bl) => out[bl.key]?.moving);
          if (slow && await page.evaluate(async ([n, ms]) => { const e = document.querySelectorAll('[data-pv-swiper],[data-pv-gal]')[n]; if (!e) return false; let k = 0; const mo = new MutationObserver((r) => { k += r.length; }); const its = e.querySelectorAll('[data-pv-gi],.swiper-slide,.swiper-wrapper'); if (!its.length) return false; for (const x of its) mo.observe(x, { attributes: true, attributeFilter: ['class', 'style'] }); const t = performance.now(); while (!k && performance.now() - t < Math.min(ms, 9000) + 1500) await new Promise((r) => setTimeout(r, 100)); mo.disconnect(); return k > 0; }, [m.n, m.ms]).catch(() => false)) {
            for (const bl of over) if (out[bl.key] && !out[bl.key].moving) out[bl.key] = { ...out[bl.key], moving: true, inRound: true, slowTurn: true };
            continue;
          }
          if (over.some((bl) => out[bl.key]?.moving && !out[bl.key].inRound)) for (const bl of over) if (out[bl.key] && !out[bl.key].moving) out[bl.key] = { ...out[bl.key], moving: true, inRound: true };
        }
      }
      for (const bl of blocks) {
        const frac = paths(bl);
        const id = bl.at.blockId, prev = out[id];
        if (!prev || frac > prev.frac) out[id] = { moving: frac >= MOTION_MIN, frac: +frac.toFixed(3), at: bl.at };
      }
      await page.evaluate(() => { for (const e of document.querySelectorAll('[data-pv-hid]')) { e.style.visibility = e.dataset.pvHid === '-' ? '' : e.dataset.pvHid; delete e.dataset.pvHid; } });
    };
    const entrances = {}; let ahead = new Map();
    const heldBack = new Map();
    const only = Array.isArray(screens) ? new Set(screens) : null;
    for (let i = 0; i < MOTION_SCREENS && i * vh < h; i++) {
      // A confirming look goes over only the screens it was asked about, each with the two before it so that a part's
      // first look is taken as it was on the full look: a tall part's entrance starts as its top comes in, a screen or
      // more above the row its middle is counted in (Joby's phone: with one screen before, its lost entrance at 10,800
      // px went unseen on the live page too). The first screen always.
      // A screen passed over is still scrolled through, at a visitor's pace but without the looks and waits: jumped over,
      // what loads or starts as it is scrolled past had not yet come on the screens that were looked at, and Joby's
      // phone parts there read as blank on the live page too, which dropped two real findings (2026-12-29).
      if (only && i && !only.has(i) && !only.has(i + 1) && !only.has(i + 2)) { const from = await page.evaluate(() => scrollY); for (let k = 1; k <= 4; k++) { await page.mouse.wheel(0, Math.round((i * vh - from) / 4)); await sleep(70); } await sleep(250); continue; }
      // Long enough for entrance animations to finish: only motion that keeps going counts.
      // Scrolled the way a visitor does, with the wheel, a quarter of a screen at a time: some sites bring parts in only
      // on wheel scrolling, and jumping straight there showed them (BetterPet Pro's text by the wavy line, 2026-12-12).
      // Each part's first look is the earliest one: as it stood just below the window before the scroll, or at the
      // wheel step that brought it in. A look taken only once the screen was reached met some entrances half played,
      // and which ones depended on where a part sat on its screen: a copy laid out a few dozen pixels lower than the
      // live page (a stand-in typeface) then read as having lost them (Fondation Rilke on a phone, 2026-12-12).
      const A = new Map(i ? ahead : A0), first = (M) => { for (const [k, v] of M) if (!A.has(k)) A.set(k, v); };
      if (i) { const from = await page.evaluate(() => scrollY); for (let k = 1; k <= 4; k++) { await page.mouse.wheel(0, Math.round((i * vh - from) / 4)); await sleep(70); first(await looks(0.3)); } await sleep(150); const at = await page.evaluate(() => scrollY); if (Math.abs(at - i * vh) > vh / 3) await page.evaluate((y) => scrollTo(0, y), i * vh); }
      await sleep(120);
      if (i) first(await looks());
      await sleep(i < 3 ? 2380 : 1380);
      const B = await looks();
      if (isCopy && otherPlatform() && !ruleOff('waitedThenCame')) for (const [k, key, o, t, tr] of await page.evaluate(([rows, cols]) => [...document.querySelectorAll('[data-pv-reveal]')].filter((e) => e.__pvLk).map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e), x = r.left + r.width / 2, y = r.top + r.height / 2; return y < 0 || y > innerHeight || !r.width || (+c.opacity > 0.05 && c.transform === 'none') ? null : [e.__pvLk, `in:${Math.floor((y + scrollY) / Math.round(innerHeight / rows))}:${Math.min(cols - 1, Math.max(0, Math.floor(x / (innerWidth / cols))))}`, +c.opacity, c.transform !== 'none', c.transform]; }).filter(Boolean), [MOTION_ROWS, MOTION_COLS]).catch(() => [])) heldBack.set(k, [key, o, t, tr]);
      await watch();
      // What changed between the two, and not again since (that would be something moving by itself).
      const C = await looks(0.3); ahead = C;
      if (!A.size) continue;
      const ch = Math.round(vh / MOTION_ROWS), cw = (await page.evaluate(() => innerWidth)) / MOTION_COLS;
      const slid = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 8 && a[6] !== b[6];
      // An edge a part draws itself (::before / ::after) is the same edge when all that differs is a width a fiftieth
      // off or less: the live page grew a scrollbar a moment after it opened, a header's backdrop went from 1440 to
      // 1426 px wide, and the header read as "drawn in", which the copy, with nothing to wait for, could not match
      // (Alias Mae, its last finding, Shopify working set 2026-12-22). PRESERVE_OFF=edgeWidthNoise
      // And an edge that had no size of its own ("auto": it ran along in the line, its rules not there yet) and then has
      // one was placed in one instant, since neither can change gradually: the arrow in a round button whose icon
      // stylesheet came late on the live page (Studio Swaai, 2026-12-27). Other platforms. PRESERVE_OFF=edgePlaced
      const placed = otherPlatform() && !ruleOff('edgePlaced');
      const edgeSame = (x, y) => { if (x === y) return true; if (ruleOff('edgeWidthNoise')) return false; const A = x.split(';'), B = y.split(';'); if (A.length !== B.length) return false;
        return A.every((p, i) => { if (p === B[i]) return true; const u = p.split('/'), v = B[i].split('/'); if (u.length === 4 && v.length === 4 && placed && (u[1] === 'auto') !== (v[1] === 'auto') && u[2] === v[2] && u[3] === v[3]) return true; if (u.length !== 4 || v.length !== 4 || u[0] !== v[0] || u[2] !== v[2] || u[3] !== v[3]) return false; const m = +u[1], n = +v[1]; return m > 0 && n > 0 && Math.abs(m - n) <= Math.max(m, n) / 50; }); };
      // And an edge passed over in one look, because the photo in its frame was still loading, is not new in the next:
      // Occam's product cards lay a tint over each photo, and on a slow phone load the tint read as "drawn in" once
      // the photo had come (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=edgeWaitsPhoto
      const waited = otherPlatform() && !ruleOff('edgeWaitsPhoto'), waits = (a, b) => waited && ((a[9] && !a[3]) || (b[9] && !b[3]));
      const changed = (a, b) => a && b && (slid(a, b) || Math.abs(a[2] - b[2]) > 0.3 || (!edgeSame(a[3], b[3]) && !waits(a, b)) || (a[6] !== b[6] && /inset|polygon|circle/.test(a[6] + b[6])));
      // A part that moves WITH the scroll (it sits elsewhere a quarter screen up and returns on the way back down) is
      // not coming in: it reads as moved here only because its first look was at another scroll position, and whether
      // that look caught it differed between two loads of the same page (Air Skydiving Club's words that slide
      // sideways as their section passes, right in the copy and held as lost, 2026-12-12). Asked only when something
      // seems to have come in, so most screens are not scrolled twice.
      // A part that differs only in the very first look, and stands as it settles a moment later, was not brought in:
      // the page was still putting itself together (a theme's script switching a class on as it starts, and with it
      // the header's backdrop and the lines under its links, all at once and before anything could be seen). That is
      // not an opening animation, and a copy that opens as the page settles has lost nothing: Kidznbaby's header was
      // held as "drawn in" on both layouts (Shopify round 4, 2026-12-22). Only where the second look came promptly,
      // so an animation of ordinary length would still be under way in it.
      const boot = (k, b) => early.length > 1 && earlyGap < 250 && early[1].has(k) && changed(early[0].get(k), b) && !early.slice(1).some((m) => changed(m.get(k), b));
      // The same switch can come later than the second look: on the live page the theme's script ran 0.6 s after the
      // content was ready, the copy has nothing to wait for, and the header was held as "drawn in" again (Kidznbaby,
      // rerun on a busy machine, 2026-12-22). Where all that differs is an edge the part draws itself (::before /
      // ::after) and that edge has no transition and no animation in either look, the change took one instant
      // whenever it came: nothing was drawn in.
      // The same for a part that is see-through and then not (a menu row the theme shows once its script has run):
      // no transition, no animation, nothing written on it by a script, so it appeared in one instant.
      const edgeOnly = (a, b) => !!a && !!b && !slid(a, b) && !(a[6] !== b[6] && /inset|polygon|circle/.test(a[6] + b[6])) && (a[3] === b[3] || (a[7] === true && b[7] === true)) && (Math.abs(a[2] - b[2]) <= 0.3 || (a[8] === true && b[8] === true));
      const snap = (k, b) => early.some((m) => changed(m.get(k), b)) && early.every((m) => !m.has(k) || !changed(m.get(k), b) || edgeOnly(m.get(k), b));
      if (!i) for (const [k, b] of B) { if (!ruleOff('bootSnap') && snap(k, b)) { A.set(k, b); continue; }
        if (!ruleOff('bootFlip') && boot(k, b)) { A.set(k, early[1].get(k)); continue; } const M = early.find((m) => changed(m.get(k), b)); if (M) A.set(k, M.get(k)); }
      const cand = [...B].filter(([k, b]) => changed(A.get(k), b) && !changed(b, C.get(k)) && slid(A.get(k), b)).map(([k]) => k);
      const linked = new Set(); let dipped = false;
      if (cand.length) {
        // On the first screen the page is at its top, so there the quarter screen is down and back up.
        const q = Math.round(vh / 4) * (i ? 1 : -1);
        if (!i) dipped = true;
        // The page is given time to get there: a busy live page answered the wheel late, and a look taken before it
        // had moved made every such part seem to stay put.
        const y0 = await page.evaluate(() => scrollY), reach = async (y) => { for (let t = 0; t < 15 && Math.abs((await page.evaluate(() => scrollY)) - y) > 2; t++) await sleep(80); await sleep(260); };
        await page.mouse.wheel(0, -q); await reach(y0 - q); const D = await looks(0.3);
        await page.mouse.wheel(0, q); await reach(y0); const E = await looks(0.3);
        const off = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]);
        // Nor is it one when the page itself grew meanwhile: Sharge's footer rises with the scroll on both sides, the live
        // page became 30 px longer between two looks, so the footer came back 30 px lower and read as sliding in
        // (Shopify, 2026-12-27). The part's own shift says the same thing wherever the page put it: another a quarter
        // screen up, the same again on the way back. Other platforms. PRESERVE_OFF=linkedByShift
        const byShift = otherPlatform() && !ruleOff('linkedByShift');
        for (const k of cand) { const b = B.get(k), d = D.get(k), e = E.get(k); if (d && e && ((off(d, b) > 2 && off(e, b) <= 2) || (byShift && d[6] !== b[6] && e[6] === b[6]))) linked.add(k); }
      }
      // A part that changes again while the page stands still moves by itself: a slide of a strip that steps along on
      // a timer, a logo that fades in when its turn comes. Whether one read as an entrance depended on the moment the
      // looks fell on, differently on the live page and the copy, and held a copy that plays them all (girlfriend.com's
      // announcement strip and press logos, 2026-12-13). Where something seems to have come in, the screen is watched
      // a little over three seconds more, and what changed again is left out. Nor does a part count whose middle rests
      // beside the window (a strip of slides wider than the screen, moved along by its slider).
      const beside = (b) => b[0] + b[4] / 2 < 0 || b[0] + b[4] / 2 > cw * MOTION_COLS;
      const seems = [...B].filter(([k, b]) => changed(A.get(k), b) && !changed(b, C.get(k)) && !linked.has(k) && !beside(b)).map(([k]) => k);
      const selfMoving = new Set();
      if (seems.length) for (let t = 0; t < 2; t++) { await sleep(1600); const D = await looks(0.3); for (const k of seems) if (D.has(k) && changed(C.get(k) || B.get(k), D.get(k))) selfMoving.add(k); ahead = D; }
      // That quarter screen down and back on the first screen is our own scroll, and it brings in whatever waits just
      // below the window: a part that came in then met the next screen already in place, and since the detour is only
      // taken when the first screen has something to ask about, the live page and the copy could differ in nothing but
      // that. Spence's tab headings, 92 px below a phone's first screen, were held as an entrance the copy had lost
      // while the copy played it exactly as the live page does (Shopify working set, 2026-12-22). Such a part goes on
      // to the next screen as it stood before the detour. On Squarespace too since 2026-12-30: a film page's quote 175 px below the first
      // screen, played as on the live page, was held as lost, since only the copy's first screen had something to ask
      // about. PRESERVE_OFF=dipKeepsAhead
      if (dipped && !ruleOff('dipKeepsAhead')) { const foot = (await page.evaluate(() => scrollY + innerHeight).catch(() => 0)); for (const [k, c] of C) { const n = ahead.get(k); if (foot && c[1] >= foot && n && changed(c, n)) ahead.set(k, c); } }
      if (process.env.PV_DEBUG_ENT_SEL) { const ks = await page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.__pvLk).filter(Boolean), process.env.PV_DEBUG_ENT_SEL).catch(() => []); for (const k of ks) console.log('ENTSEL screen', i, JSON.stringify({ a: A.get(k), b: B.get(k), c: C.get(k), linked: linked.has(k), self: selfMoving.has(k), beside: B.has(k) && beside(B.get(k)), cand: cand.includes(k) })); }
      for (const [k, b] of B) {
        const a = A.get(k), c = C.get(k); if (!changed(a, b) || changed(b, c) || linked.has(k) || beside(b) || selfMoving.has(k)) continue;
        const how = slid(a, b) ? 'slides' : Math.abs(a[2] - b[2]) > 0.3 ? 'fades' : 'drawn';
        // A part that ends up unseen has not come in: Occam's grid holds each photo as a background with a see-through
        // picture laid over it, and that picture, counted as shown while it loads, read as fading in once it had
        // loaded and was see-through again (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=endsUnseen
        if (how === 'fades' && b[2] <= 0.02 && otherPlatform() && !ruleOff('endsUnseen')) continue;
        // Nor have a slideshow's own arrows, in full view from the first look, when all that changes as the page opens is
        // the place its script gives them once it knows the pictures' height: Hazlewood's two ran 36 px down in the
        // first second on the live page, stand there from the start in the copy, and were held as sliding in (Shopify,
        // 2026-12-28). Other platforms. PRESERVE_OFF=arrowsPlaced
        if (!i && how === 'slides' && otherPlatform() && !ruleOff('arrowsPlaced') && a[2] >= 0.95 && b[2] >= 0.95 && Math.abs(a[4] - b[4]) < 1 && Math.abs(a[5] - b[5]) < 1 && b[4] <= 120 && sameTurn(a[6], b[6])
          && await page.evaluate((k) => { for (const e of document.querySelectorAll('button,a,[role=button]')) if (e.__pvLk === k) return /\b(prev|previous|next|arrow)/i.test(`${(e.className.baseVal ?? e.className).toString().replace(/[_-]/g, ' ')} ${e.getAttribute('aria-label') || ''}`); return false; }, k).catch(() => false)) continue;
        const cx = b[0] + b[4] / 2, cy = b[1] + b[5] / 2, key = `in:${Math.floor(cy / ch)}:${Math.min(MOTION_COLS - 1, Math.max(0, Math.floor(cx / cw)))}`;
        // Where the finding's marker goes is given the way every other finding gives it: the block the part sits in and
        // a place inside it from 0 to 1. The first version handed over the part's distance from the left edge of the
        // page instead; the review marker's place has to lie between 0 and 1, so storing the finding was refused and
        // the whole job ended as an error (found placing ramp.com by hand, 2026-12-13, before this check went live).
        if (!entrances[key]) {
          const f = (v) => +Math.min(1, Math.max(0, v || 0)).toFixed(3);
          const at = await page.evaluate((k) => { for (const e of document.querySelectorAll('body *')) if (e.__pvLk === k) { const a = window.__preserveAnchor(e); return { blockId: a.blockId, x: a.x, y: a.y, pageY: a.pageY, label: a.label }; } return null; }, k).catch(() => null);
          const tall = at ? 0 : await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 0);
          entrances[key] = { how, px: Math.round(cx), at: at || { blockId: 'el:body', x: f(cx / (cw * MOTION_COLS)), y: f(cy / (tall || cy * 2)), pageY: Math.round(cy) } };
        }
        if (process.env.PV_DEBUG_ENT) console.log('ENT', key, how, await page.evaluate((k) => { for (const e of document.querySelectorAll('body *')) if (e.__pvLk === k) { const ch = []; for (let a = e; a; a = a.parentElement) ch.push(a.tagName + '.' + String(a.className.baseVal ?? a.className).slice(0, 30) + ':' + getComputedStyle(a).position); return ch.slice(0, 8).join(' < ') + ' pin=' + e.__pvPin + ' offP=' + (e.offsetParent && e.offsetParent.tagName); } return '?'; }, k).catch(() => '?'));
      }
    }
    out.__entrances = entrances;
    // A part the copy still held back where the check stopped, just short of the spot that sets it off, is above the window
    // at the next stop: it was never seen coming in, and read as "simply there". Skinolift's words on a film come in 27 px
    // of scroll later than on the live page, and the stop fell between the two (Shopify, 2027-01-01). Where a part with an
    // entrance of ours stood waiting, and has come in by the end, that is said (gate.mjs). Other platforms only.
    // PRESERVE_OFF=waitedThenCame
    if (heldBack.size) out.__waited = await page.evaluate((W) => { const m = new Map(W), o = {}; for (const e of document.querySelectorAll('[data-pv-reveal]')) { const w = m.get(e.__pvLk); if (!w || o[w[0]]) continue; const c = getComputedStyle(e);
      if (+c.opacity - w[1] > 0.3 || (w[2] && c.transform !== w[3])) o[w[0]] = 1; } return o; }, [...heldBack]).catch(() => ({}));
    for (const id of focus) {
      if (out[id]) continue;
      const ok = await page.evaluate((id) => {
        const el = id.indexOf('section:') === 0 ? document.querySelector('section[data-section-id="' + id.slice(8) + '"]') : document.getElementById(id) || document.querySelector('[data-block-id="' + id + '"]');
        if (!el) return false; el.scrollIntoView({ block: 'center' }); return true;
      }, id).catch(() => false);
      if (!ok) continue;
      await sleep(2500);
      await watch();
    }
    // An animated picture moves, on the live page and in the copy alike, even when the photos above caught it holding
    // a frame. (The live page's pictures can't always be read from the page; those keep the photo verdict.)
    for (const id of await page.evaluate(ANIMATED_IMAGE_BLOCKS).catch(() => [])) {
      if (out[id] && !out[id].moving) out[id] = { ...out[id], moving: true, animatedImage: true };
    }
    for (const id of overVideo) if (out[id] && !out[id].moving) out[id] = { ...out[id], moving: true, overVideo: true };
    for (const k of Object.keys(out)) if (k.startsWith('cell:') && out[k].at && out[out[k].at.blockId] && !out[out[k].at.blockId].at?.cell) delete out[k];
  } catch (e) { out.__error = String(e.message).split('\n')[0]; }
  finally { await ctx.close(); }
  return out;
}

// Blocks that stay invisible: marked when seen invisible on screen while scrolling through, listed if still invisible
// after the page has had time to animate. Shared by the copy's check and the live page's (probeStuck).
const MARK_HIDDEN = () => {
  for (const e of document.querySelectorAll('[class*="preFade"],[class*="preScale"],[class*="preSlide"],[class*="preClip"],[data-animation-role],.sqs-block-image,.sqs-block-html,.sqs-block-gallery,.ps-block-image,.ps-block-html,.ps-block-gallery')) {
    const r = e.getBoundingClientRect();
    if (r.top < innerHeight * 0.8 && r.bottom > innerHeight * 0.2 && r.left < innerWidth && r.right > 0 && r.height > 10 && +getComputedStyle(e).opacity < 0.1) e.setAttribute('data-preserve-was-hidden', '');
  }
};
const STUCK = () => [...document.querySelectorAll('[data-preserve-was-hidden]')].filter((e) => {
  // Hidden on purpose by an ancestor (closed menus, inactive slides) is not an animation that failed.
  for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') return false; }
  // Nor is a carousel's next slide, sticking out past the edge its carousel cuts at: Squarespace keeps those faded
  // out live too until they slide in (colorize's summary carousels, 2026-11-10).
  window.__pvOutside = window.__pvOutside || ((el) => { const r = el.getBoundingClientRect();
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a);
      if (/hidden|clip/.test(s.overflowX)) { const ar = a.getBoundingClientRect(); if (r.left < ar.left - 1 || r.right > ar.right + 1) return true; } }
    return false; });
  if (window.__pvOutside(e)) return false;
  let o = 1; for (let a = e; a; a = a.parentElement) o *= +getComputedStyle(a).opacity;
  return o < 0.1;
});
async function scanStuck(page, h, vh) {
  for (let y = 0; y < h; y += Math.round(vh * 0.7)) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await sleep(500);
    await page.evaluate(MARK_HIDDEN);
  }
  await sleep(2500);
  return page.evaluate(`(${STUCK})().map((e) => window.__preserveAnchor(e))`);
}

// The same scan on the live page: a block that stays invisible there too (a title shown only on hover, a button
// Squarespace never fades in) is the page as it is, not an animation the copy lost (Radhia Rahman, Margaret Rajic,
// Nov 18 showcase re-run).
export async function probeStuck(browser, url, profileName) {
  const ctx = await browser.newContext({ ...PROFILES[profileName].context, ignoreHTTPSErrors: true });
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await hideOverlays(page).catch(() => {});
    await page.mouse.move(0, 0);
    const h = await page.evaluate(() => document.documentElement.scrollHeight), vh = await page.evaluate(() => innerHeight);
    return await scanStuck(page, h, vh);
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
  finally { await ctx.close(); }
}

// In the page: the share of the links and buttons on show that take no clicks, because a part around them is marked
// "inert" or lets the pointer through. A page's own full-page window marks everything behind it this way while it is
// open; when the window is dropped from the copy and the mark stays, the whole page is dead (gap row 210). `top` says
// whether something that does take clicks sits at the middle of the first screen (an open window that was kept).
export function deadControls() {
  const seen = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[role="button"],[role="link"],[onclick]')].filter((e) => {
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
    const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none';
  });
  // Only a mark on the whole page counts for "lets the pointer through": a closed menu's links carry it by design.
  const off = [document.documentElement, document.body].some((e) => getComputedStyle(e).pointerEvents === 'none');
  const dead = seen.filter((e) => e.closest('[inert]') || (off && getComputedStyle(e).pointerEvents === 'none')).length;
  const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  return { controls: seen.length, dead, top: !!mid && mid !== document.body && mid !== document.documentElement };
}

// In the page: the pictures on show that have no picture to draw. One that reports no size is asked to decode before
// it counts: a picture whose "sizes" says it shows 1 px wide (a theme's placeholder value for phones) reports a size
// of 0 although its file loaded and it draws at the width its box gives it (Contourkin's two product pictures, 165 px
// files on a phone, Shopify round 2).
export async function countBrokenImages() {
  let n = 0;
  for (const i of document.images) {
    if (!(i.getBoundingClientRect().height > 20 && i.complete && i.naturalWidth === 0 && getComputedStyle(i).display !== 'none')) continue;
    if (await i.decode().then(() => true, () => false)) continue;
    n++;
  }
  return n;
}

// Pictures with room on the page and no file to draw. A picture that names its files only in "srcset" and loads
// lazily has no current file until it comes near the screen (a row's later cards, off to the right on a phone): it
// is waiting, not blank (Escale, Shopify round 2). One whose file is missing is counted by countBrokenImages.
// Does the page show nothing at all: no words, no picture, film, drawing or frame, no box with a background of its own?
// Runs in the page: true when the window cannot scroll (overflow hidden or clip reaches it from <html>, or from
// <body> when <html> leaves it alone) although the page is at least 300 px taller than the window.
// Pictures on show that stand where a component full of the site's page links stood: the link count of each.
export function picturedLinks() {
  return [...document.querySelectorAll('img[data-pv-still-links]')].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 20 && r.height > 8 && s.visibility !== 'hidden' && s.display !== 'none'; }).map((e) => +e.getAttribute('data-pv-still-links'));
}
export function lockedPage() {
  const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body);
  const lock = /hidden|clip/.test(h.overflowY) || (h.overflowY === 'visible' && /hidden|clip/.test(b.overflowY));
  if (lock && Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) > innerHeight + 300) return true;
  // Or the whole page held in one box pinned to the window, which only the site's own smooth-scrolling code would
  // move: the window has nothing to scroll, so the page above did not count it as locked, and AvroKO's copy, which
  // could not be scrolled at all, was flagged only for a layer left over it (2026-12-23). PRESERVE_OFF=heldPageLocked
  if (window.__pvNoHeldLock || Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) > innerHeight + 50) return false;
  const words = (document.body.innerText || '').length; if (words < 200) return false;
  for (const e of document.querySelectorAll('body > *, body > * > *, body > * > * > *')) {
    if (getComputedStyle(e).position !== 'fixed') continue;
    const r = e.getBoundingClientRect(); if (r.width < innerWidth * 0.8 || r.height < innerHeight + 300) continue;
    if ((e.innerText || '').length >= words * 0.5) return true;
  }
  return false;
}
export function emptyPage() {
  const b = document.body; if (!b) return true;
  if ((b.innerText || '').trim()) return false;
  const big = (e) => { const r = e.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; };
  for (const e of b.querySelectorAll('img,video,canvas,svg,iframe,object,embed,input,textarea,select,button')) if (big(e)) return false;
  let n = 0;
  for (const e of b.querySelectorAll('*')) { if (++n > 3000) return false; const s = getComputedStyle(e); if ((s.backgroundImage !== 'none' || !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) && big(e)) return false; }
  return true;
}

export function blankImages() {
  return [...document.images].filter((i) => {
    const r = i.getBoundingClientRect();
    if (!(r.height > 20 && r.width > 20) || i.getAttribute('src') || i.currentSrc) return false;
    const named = i.getAttribute('srcset') || (i.parentElement?.tagName === 'PICTURE' && i.parentElement.querySelector('source[srcset]'));
    return !(named && i.loading === 'lazy' && !i.complete);
  });
}

// The phone menu, tapped as a visitor would: whether it opens. On the copy (check) and, when it does not open there,
// on the live page too (probePhoneMenu): a button named for a menu that shows nothing when tapped on the live page
// either is the page as it stands, not a miss of ours (a Webflow site whose labelled button at the foot of the
// screen opens nothing; held as "burger menu does not open", never-seen round, 2026-12-22).
async function tapPhoneMenu(page, list = false) {
  const out = {};
  // The menu button a visitor would tap: Squarespace's own, or any button that names a menu (other platforms,
  // Lantern's "Open Menu"), and only one on screen. A button that is "visible" to Playwright but sits off screen inside
  // the closed menu panel (Lantern's "Toggle Menu" close button, x -60) was tapped instead, nothing opened, and the
  // copy was held with "phone menu doesn't open" while it opens fine (gap row 151). One that something covers still
  // counts, after any that can be tapped: a layer left over the button is a real break.
  const markMenuButton = (closing) => page.evaluate(([closing, tied]) => {
    // Named for a menu: in its label, or in its id or class as a menu button (Memor's "header-nav-item" Login link is not).
    const named = (e) => /menu|navigation/i.test([e.getAttribute('aria-label'), e.getAttribute('data-testid'), e.getAttribute('title')].join(' '))
      || /burger|menu-?(btn|button|toggle|trigger|open|icon)|(nav|navigation)-?(btn|button|toggle|trigger)|mobile-?(menu|nav)/i.test([typeof e.className === 'string' ? e.className : '', e.id].join(' '));
    const closer = (e) => /close|dismiss/i.test(e.getAttribute('aria-label') || '') || /(^|\s)(act|active|is-active|open|is-open)(\s|$)/.test(typeof e.className === 'string' ? e.className : '') || e.getAttribute('aria-expanded') === 'true';
    const onScreen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); const x = r.left + r.width / 2, y = r.top + r.height / 2, min = tied && Math.max(r.width, r.height) >= 14 ? 4 : 8; return r.width >= min && r.height >= min && x > 0 && x < innerWidth && y > 0 && y < innerHeight && s.visibility !== 'hidden' && +s.opacity >= 0.1; };
    const tappable = (e) => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); };
    const sq = [...document.querySelectorAll('.header-burger-btn, .burger, [class*="burger"] button')];
    const other = [...document.querySelectorAll('button, [role="button"], [aria-controls], [aria-expanded], a[href="#"]')].filter((e) => named(e) && !sq.includes(e));
    // Where no button is named for a menu, one that says which part it opens, when that part is ("nav", "menu-drawer"):
    // Studio Swaai's is a bare link home with aria-controls="nav", dead in the copy while the check found no menu
    // button to try (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=menuByWhatItOpens
    // First, the heading of a fold named for a menu (Shopify's own themes: <summary aria-label="Menu">), and a header
    // button that opens a drawer and shows a hamburger or says it has a menu (Dorina's "Toggle drawer").
    if (tied && ![...sq, ...other].some(onScreen)) other.push(...[...document.querySelectorAll('summary,a[href^="#"],button[aria-haspopup="menu"],button[class*="drawer" i],[class*="hamburger" i]')].map((e) => e.closest('summary,button,a') || e).filter((e, i, l) => l.indexOf(e) === i && e.getBoundingClientRect().top < innerHeight * 0.25 && !/cart|bag|search|account|filter|sort|close|skip/i.test([e.getAttribute('aria-label'), typeof e.className === 'string' ? e.className : ''].join(' ')) && (named(e) || (/drawer|hamburger/i.test(e.outerHTML.slice(0, 400)) && !!e.closest('header,[class*="header" i]')))));
    // Then whatever holds a menu icon in the top bar (Tenn Travel's is a <modal-trigger> around an icon called "svg-icon-menu",
    // Buzzclear's a bare link around a letter of an icon font, <i class="fc-hamburguer">, whose dead menu went unseen).
    if (tied && ![...sq, ...other].some(onScreen)) other.push(...[...document.querySelectorAll('svg use, svg, i[class]')].filter((e) => /(^|[-_# ])(menu|burger|hamburgu?er)([-_ ]|$)/i.test(e.localName === 'use' ? e.getAttribute('href') || e.getAttribute('xlink:href') || '' : e.getAttribute('class') || '')).map((e) => (e.closest('svg') || e).parentElement).filter((e) => e && (getComputedStyle(e).cursor === 'pointer' || e.localName.includes('-')) && e.getBoundingClientRect().top < innerHeight * 0.25));
    // Or the plain word (Little Cup Coffee's "Menu", with no label or name of any kind).
    if (tied && ![...sq, ...other].some(onScreen)) other.push(...[...document.querySelectorAll('button,a,[role="button"],summary,div,span')].filter((e) => /^\s*menu\s*$/i.test(e.textContent) && e.getBoundingClientRect().top < innerHeight * 0.25 && (/^(button|a|summary)$/.test(e.localName) || getComputedStyle(e).cursor === 'pointer')));
    if (tied && ![...sq, ...other].some(onScreen)) other.push(...[...document.querySelectorAll('[aria-controls]')].filter((e) => /(^|[-_ ])(nav|navigation|menu|drawer-?menu|burger)([-_ ]|$)/i.test(e.getAttribute('aria-controls')) && e.getBoundingClientRect().top < innerHeight * 0.25));
    const all = [...sq, ...other].filter(onScreen).filter((e) => (closing ? true : !/close|dismiss/i.test(e.getAttribute('aria-label') || '')));
    // A site's menu button is in its header or near the top of the screen. An accessibility widget's round button
    // in the bottom corner is labelled "Accessibility menu" too, came first on Art Explora's page, and the copy was
    // held for a menu that opens fine (Webflow round 1, 2026-12-10): it comes after any button up top.
    const upTop = (e) => !!e.closest('header,nav,[role="banner"],[role="navigation"]') || e.getBoundingClientRect().top < innerHeight * 0.25;
    const rank = (e) => (tappable(e) ? 0 : 4) + (closing ? (closer(e) ? 0 : 1) : (upTop(e) ? 0 : 2) + (sq.includes(e) ? 0 : 1));
    const e = all.sort((a, b) => rank(a) - rank(b))[0];
    document.querySelectorAll('[data-pv-menu-btn]').forEach((x) => x.removeAttribute('data-pv-menu-btn'));
    if (!e) return false;
    e.setAttribute('data-pv-menu-btn', '1'); return true;
  }, [closing, otherPlatform() && !ruleOff('menuByWhatItOpens')]);
  const tap = async (btn, timeout) => btn.click({ timeout }).catch(async () => { const r = await btn.boundingBox().catch(() => null); if (r) await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); });
  if (!(await markMenuButton(false))) return { state: 'n/a', markMenuButton, tap };
  const btn = page.locator('[data-pv-menu-btn]').first();
  // Which pinned parts already cover a good part of the screen, so a menu panel that comes in with the tap shows as new.
  const shown = (mark) => { let fresh = false; const W = (window.__pvWasShown ||= new WeakSet()); for (const e of document.querySelectorAll('body *')) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.5) continue; const r = e.getBoundingClientRect(); const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (w <= 0 || h <= 0 || w * h < 0.25 * innerWidth * innerHeight) continue; let f = e; while (f && !/^(fixed|sticky)$/.test(getComputedStyle(f).position)) f = f.parentElement; if (mark) { W.add(e); if (f) e.setAttribute('data-pv-shown', ''); } else if (f ? !e.hasAttribute('data-pv-shown') : (!W.has(e) && (e.closest('nav,header,[role="navigation"],[role="banner"],[role="dialog"]') || e.querySelectorAll('a[href]').length >= 3))) fresh = true; } return fresh; };
  // Or a panel of the site's menu that wasn't showing at all before the tap and now covers that much, pinned or not:
  // Webflow's menu drops out of a bar that scrolls away with the page, so nothing about it is pinned, and Doftek
  // was held while its menu opened (Webflow round 0, 2026-12-10). It must be part of the header or a menu, or hold
  // three links or more, so a hero slide that happens to come in with the tap is not taken for one.
  await page.evaluate(shown, true);
  const before = list ? new Set(await page.evaluate(menuWords)) : null;
  // A tap where the button is, if Playwright won't click it: it waits for the button to stand still, and a burger
  // inside a block that keeps animating never does (Breathpod, held as "burger menu does not open" while it opens
  // fine for a visitor, 2026-11-18).
  await tap(btn, 3000);
  await sleep(1000);
  out.mobileMenu = await page.evaluate(() => {
    // Squarespace 7.1 marks the header or body with menu-open; 7.0 templates with is-mobile-overlay-active (One Mag).
    if (/menu-open|menu--open|open-menu|mobile-overlay-active/.test(document.body.className + ' ' + (document.querySelector('header')?.className || ''))) return 'pass';
    const m = document.querySelector('.header-menu, [class*="mobile-menu"], [class*="menu-overlay"]');
    if (!m) return 'fail';
    const s = getComputedStyle(m); const r = m.getBoundingClientRect();
    return s.visibility !== 'hidden' && +s.opacity > 0.5 && r.height > 100 ? 'pass' : 'fail';
  });
  // Any other menu by what it does: a phone menu covers a good part of the screen when it opens.
  if (out.mobileMenu === 'fail') {
    // A pinned panel covering at least a quarter of the screen that wasn't there before the tap (Lantern's menu slides
    // in from the side). Pinned, or hanging from a header that stays with the scroll: the menu of Shopify's stock
    // theme drops out of its sticky header, and every store on it was held while its menu opened (measuring batch a, K5). A whole-screen picture change is not enough: a moving hero changes it with no menu at all.
    if (await page.evaluate(shown, false)) out.mobileMenu = 'pass';
    // Or a menu that answers a finger and not a mouse: Buzzclear's live menu read as one that opens nothing, which
    // would have excused the copy's dead one (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=menuFingerTap
    else if (otherPlatform() && !ruleOff('menuFingerTap')) {
      const r = await btn.boundingBox().catch(() => null);
      if (r) { await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2).catch(() => {}); await sleep(1000); if (await page.evaluate(shown, false)) out.mobileMenu = 'pass'; }
    }
  }
  let items, at, foot;
  if (list && out.mobileMenu === 'pass') { await sleep(800); items = (await page.evaluate(menuWords)).filter((t) => !before.has(t)); at = await page.evaluate(() => window.__pvMenuAt).catch(() => null); foot = await page.evaluate(menuFoot, items).catch(() => null); }
  return { state: out.mobileMenu, items, at, foot, btn, markMenuButton, tap };
}

export async function probePhoneMenu(browser, url, { list = false, shot = null } = {}) {
  const ctx = await browser.newContext({ ...PROFILES.mobile.context, ignoreHTTPSErrors: true });
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    // To read what the menu holds, the pop-ups are marked once and not again: the marking that runs on for twenty
    // seconds took Tenn Travel's own opened drawer for one.
    if (list) { await sleep(3000); await page.evaluate(markPromos).catch(() => 0); await page.addStyleTag({ content: OVERLAY_HIDE_CSS }).catch(() => {}); }
    else await hideOverlays(page).catch(() => {});
    const r = await tapPhoneMenu(page, list);
    if (shot) { await sleep(700); await page.screenshot({ path: shot }).catch(() => {}); }
    return list ? { state: r.state, items: r.items, foot: r.foot, at: r.at && r.items && Object.fromEntries(r.items.filter((t) => r.at[t]).map((t) => [t, r.at[t]])) } : r.state;
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
  finally { await ctx.close(); }
}

// One row of the opened phone menu pressed (menu-levels.mjs pressMenuRow), on a page of its own; or, with row 'shut', what
// shuts it (pressMenuShut), or 'down' for the same part way down the page (pressMenuDown).
// (On desktop too, where a "Menu" button opens a drawer: prof.)
export async function probeMenuRow(browser, url, row, deeper = null, prof = 'mobile') {
  const ctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true }), page = await ctx.newPage();
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await sleep(2000);
    await page.evaluate(markPromos).catch(() => 0); await page.addStyleTag({ content: OVERLAY_HIDE_CSS }).catch(() => {});
    if (row === 'shut') return await pressMenuShut(page, async () => (await tapPhoneMenu(page)).state === 'pass');
    if (row === 'top') return await readTopButton(page);
    if (row === 'search') return await readSearchAndFilms(page);
    if (row === 'colours') return await readCardColours(page, { touch: prof === 'mobile' });
    if (row === 'down') return await pressMenuDown(page, async () => (await tapPhoneMenu(page)).state === 'pass');
    return await pressMenuRow(page, async () => (await tapPhoneMenu(page)).state === 'pass', row, deeper, prof);
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
  finally { await ctx.close(); }
}

export async function check(url, profileName, { refDir, shotPrefix, isCopy }) {
  const prof = PROFILES[profileName];
  const browser = await launch();
  const ctx = await browser.newContext({ ...prof.context, ignoreHTTPSErrors: true });
  const external = new Set();
  if (isCopy) await copyOnly(ctx, external);
  // Our slideshow script holds still, showing the slide the capture saw, so the copy compares with the live shots.
  if (isCopy) await ctx.addInitScript(() => { window.__pvStill = true; });
  const page = await ctx.newPage();
  const errors = [], consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  const out = { url, profile: profileName, spots: {} };
  await ctx.addInitScript(ANCHOR);
  // Loads of a new document only: an address changed in place (history.replaceState) is no reload. Oscar Health's
  // copy keeps a small owner script that writes a key into the address on opening, and the copy was failed as "keeps
  // reloading itself" and never looked at (custom-built sites, held-back set, 2026-12-25). PRESERVE_OFF=reloadsByLoad
  let navs = 0;
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
  if (!ruleOff('reloadsByLoad')) { const cdp = await ctx.newCDPSession(page).catch(() => null);
    if (cdp) { await cdp.send('Page.enable').catch(() => {}); const top = (await cdp.send('Page.getFrameTree').catch(() => null))?.frameTree?.frame?.id;
      cdp.on('Page.navigatedWithinDocument', (e) => { if (!top || e.frameId === top) navs--; }); } }
  // Spots of one finding that land on the same place in a block are one spot, so no marker hides under another.
  const near = (a, b) => a.blockId === b.blockId && Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y - b.y) < 0.05;
  const spot = (code, list) => { for (const p of list || []) { const cur = out.spots[code] || []; if (cur.length < 3 && !cur.some((q) => near(p, q))) out.spots[code] = [...cur, p]; } };
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 60000 });
  } catch (e) { out.loadError = String(e.message).split('\n')[0]; }
  await sleep(4000);
  // A page that keeps reloading itself (a copy flipping between its phone and computer layouts) can't be checked.
  if (isCopy && navs > 1) {
    out.loadError = `the page keeps reloading itself (${navs} times in 4 seconds; last ${new URL(page.url()).pathname})`;
    out.externalRequests = [...external]; out.pageErrors = errors.length; out.errorSamples = [];
    await browser.close(); return out;
  }
  // A copy whose page itself stays hidden shows nothing at all, and its picture can match the live page's when the
  // capture's own reference picture was taken hidden too: hello-world-kosa's desktop Preserve was blank and read as 0%
  // different (2026-12-05).
  if (isCopy && !out.loadError) {
    const hidden = await page.evaluate(() => [document.documentElement, document.body].some((e) => { const s = e && getComputedStyle(e); return s && (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05); })).catch(() => false);
    if (hidden) out.loadError = 'the page stays hidden: nothing on it shows';
  }
  // Nor a copy with nothing on its page: a store's script emptied our browser's window during capture, an empty page
  // was saved, the live page's reference pictures were taken empty too, blank matched blank, and the copy came out
  // "ready" (thestonefly.com, Shopify held-back stores, 2026-12-22). No words and nothing drawn is not a copy.
  if (isCopy && !out.loadError) {
    const empty = await page.evaluate(emptyPage).catch(() => false);
    if (empty) out.loadError = 'the copy shows an empty page: no words and no pictures';
  }
  // Nor a copy a visitor cannot scroll: a pop-up's lock saved on <html> or <body> (overflow hidden for the window)
  // while the page runs on below it. Every probe here scrolls by script, which a lock does not stop, so Girlfriend
  // Collective's copy, held at its first screen for anyone with a wheel or a finger, came out "ready" (Shopify round 4,
  // seen by eye 2026-12-22). Other platforms for now, until a look over stored Squarespace copies.
  if (isCopy && !out.loadError && otherPlatform() && !ruleOff('copyScrolls')) {
    if (ruleOff('heldPageLocked')) await page.evaluate(() => { window.__pvNoHeldLock = 1; }).catch(() => {});
    const locked = await page.evaluate(lockedPage).catch(() => false);
    if (locked) out.loadError = 'the copy cannot be scrolled: the page is locked at its first screen';
  }
  // Marketing overlays still on screen. (Squarespace 7.0 parallax backgrounds are fixed layers too, but design, as are
  // layers capture found pinned over the live page with its marketing overlays hidden: data-pv-fixed.)
  if (ruleOff('overlaySeeThrough')) await page.evaluate(() => { window.__pvNoSeeThrough = 1; }).catch(() => {});
  if (ruleOff('overlayEmptyHolder')) await page.evaluate(() => { window.__pvNoEmptyHolder = 1; }).catch(() => {});
  out.overlaysVisible = await page.evaluate((sels) => {
    const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
    const named = [...document.querySelectorAll(sels.join(','))].filter(vis).map((e) => e.className.toString().slice(0, 40));
    // Pinned layers owner code builds again when the page opens (steady.mjs restart: data-pv-fixed-ids on its script).
    const built = new Set([...document.querySelectorAll('script[data-pv-fixed-ids]')].flatMap((x) => x.getAttribute('data-pv-fixed-ids').split(' ')));
    // Not one that cannot be seen or touched: inside a see-through holder (opacity is not handed down in the element's
    // own style, so the test above passes it) and letting taps through. The backdrop of a site's own closed window,
    // the same on the live page, held myUbiquity's copy (clean test of never-seen Webflow sites, 2026-12-23).
    // PRESERVE_OFF=overlaySeeThrough (window.__pvNoSeeThrough)
    const unseen = (e) => { if (window.__pvNoSeeThrough || getComputedStyle(e).pointerEvents !== 'none') return false; for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) if (+getComputedStyle(a).opacity <= 0.05) return true; return false; };
    // An empty holder covers only what its parts paint: a pinned box that lets taps through and paints nothing itself
    // (no fill, picture, edge or blur) is measured by the largest part inside it that shows something in the window.
    // A site's own closed menu drawer, a window-sized clear holder whose panel is parked beside the window, the same
    // on the live page, held myUbiquity's copy once the drawer was kept (2026-12-23).
    // PRESERVE_OFF=overlayEmptyHolder (window.__pvNoEmptyHolder)
    const onWin = (r) => Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    const paints = (e, s) => !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(s.backgroundColor) || s.backgroundImage !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none') || parseFloat(s.borderTopWidth) + parseFloat(s.borderLeftWidth) > 0 || s.boxShadow !== 'none'
      || /^(img|video|canvas|svg|iframe|picture|input|textarea|select|button)$/i.test(e.tagName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    const emptyHolder = (e, s) => !window.__pvNoEmptyHolder && s.pointerEvents === 'none' && !paints(e, s);
    const shownIn = (e) => { let m = 0, n = 0; for (const c of e.querySelectorAll('*')) { if (++n > 1500) return Infinity; const cs = getComputedStyle(c); if (!vis(c) || !paints(c, cs)) continue;
      let seen = true; for (let a = c.parentElement; a && a !== e; a = a.parentElement) { const as = getComputedStyle(a); if (as.display === 'none' || as.visibility === 'hidden' && cs.visibility !== 'visible' || +as.opacity <= 0.05) { seen = false; break; } }
      if (seen) m = Math.max(m, onWin(c.getBoundingClientRect())); } return m; };
    const big = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if (s.position !== 'fixed' || !vis(e) || unseen(e)) return false; const r = e.getBoundingClientRect();
      if (emptyHolder(e, s) && shownIn(e) <= innerWidth * innerHeight * 0.3) return false;
      // (The share of the window it covers: a cart or quick-view drawer parked beside the window, slid out with a transform until it is opened, covers none of it. Gaia Baby's three drawers held its copy, Shopify round 4, 2026-12-22.)
      const on = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      return on > innerWidth * innerHeight * 0.3 && !e.closest('header,#header,.header,[data-pv-fixed]') && ![...built].some((id) => e.closest(`[id="${CSS.escape(id)}"]`)) && !/parallax/i.test(e.className.toString()); }).map((e) => 'fixed:' + e.className.toString().slice(0, 40));
    return [...named, ...big].slice(0, 5);
  }, OVERLAY_SELECTORS);
  if (out.overlaysVisible.length) spot('overlay-left', await page.evaluate((sels) => [...document.querySelectorAll(sels.join(','))].filter((e) => e.getBoundingClientRect().width > 0).slice(0, 3).map((e) => window.__preserveAnchor(e)), OVERLAY_SELECTORS));
  // A picture standing where a component full of the site's page links stood (export-static.mjs notes the count).
  if (isCopy && otherPlatform() && !ruleOff('picturedLinks')) {
    out.picturedLinks = await page.evaluate(picturedLinks);
    if (out.picturedLinks.length) spot('links-saved-as-picture', await page.evaluate(() => [...document.querySelectorAll('img[data-pv-still-links]')].filter((e) => e.getBoundingClientRect().width > 20).slice(0, 3).map((e) => window.__preserveAnchor(e))));
  }
  await page.screenshot({ path: `${shotPrefix}-${profileName}.png` });
  // Squarespace video can't play in the capture browser (no H.264), so the live reference shows a blank or an error
  // where the copy plays its saved video. Those areas are left out of the picture comparison. So is a YouTube or Vimeo
  // block given the provider's still (build.mjs EMBED_SCRIPT, gap 130): the live block often draws nothing in the
  // capture browser while the copy shows the still (caoa.ca, 2026-12-08 check).
  // And a background video box (capture.mjs mediaBackgrounds, data-pv-bgvideo; live, the provider's player in a
  // .sqs-video-background box or one we would mark the same way): the provider often will not start it in our
  // browser, so one live look shows the film, the next a blank box, and the copy its still (22nd of Never's YouTube
  // hero read as 68% of the first screen differing, a false hold; Soda Creek spot check, 2026-12-15).
  const videoRects = () => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((v) => { const r = v.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }).filter((r) => r.w > 20 && r.h > 20), VIDEO_AREAS);
  out.videoMask = await videoRects().catch(() => []);
  // Scroll through, then look for broken images and elements stuck invisible (scroll animations that never ran).
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = prof.context.viewport.height;
  // An element counts as stuck only if it was invisible while on screen and is still invisible after the whole page
  // has been scrolled through and given time to animate (an entrance fade caught mid-way is not stuck).
  const stuckAt = await scanStuck(page, h, vh);
  const stuckList = stuckAt.map((a) => a.blockId);
  out.stuckAt = stuckAt;
  // Animated pictures too (lib.mjs ANIMATED_IMAGE_RECTS), once the scroll has loaded the lazy ones.
  out.videoMask.push(...await page.evaluate(ANIMATED_IMAGE_RECTS).catch(() => []));
  // And parts an endless animation keeps moving (lib.mjs ENDLESS_MOTION_RECTS).
  out.videoMask.push(...await page.evaluate(ENDLESS_MOTION_RECTS).catch(() => []));
  // And rows the copy's player keeps drifting (lib.mjs DRIFT_STRIP_RECTS).
  if (!ruleOff('driftLeftOut')) out.videoMask.push(...await page.evaluate(DRIFT_STRIP_RECTS).catch(() => []));
  // And parts the copy takes round on a timer as the site did (timed-parts.mjs): live is at another stop.
  out.videoMask.push(...await page.evaluate(TIMED_PART_RECTS).catch(() => []));
  const stuck = stuckList.length;
  out.stuckInvisible = stuck; out.stuckSamples = stuckList.slice(0, 4);
  // Faces the page actually drew with, once scrolled through (a browser loads a face only when text needs it), so the
  // review lists only fonts a visitor sees.
  out.fontsUsed = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => ({ family: f.family.replace(/^["']|["']$/g, ''), weight: f.weight, style: f.style })));
  // Positions are taken at the top of the page; block-relative positions don't depend on the scroll.
  if (stuck) spot('blocks-stay-invisible', stuckAt.slice(0, 3));
  spot('broken-images', await page.evaluate(() => [...document.images].filter((i) => i.getBoundingClientRect().height > 20 && i.complete && i.naturalWidth === 0 && getComputedStyle(i).display !== 'none').slice(0, 3).map((i) => window.__preserveAnchor(i))));
  // Blocks with their page positions, to place picture differences (measured later, after the browser closes).
  out.pageSize = await page.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
  out.blockRects = await page.evaluate(() => [...document.querySelectorAll('[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part],header,footer')].map((b) => { const r = b.getBoundingClientRect(); return { el: b, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }).filter((r) => r.w > 10 && r.h > 10).map((r) => { const a = window.__preserveAnchor(r.el.firstElementChild || r.el, r.x - scrollX + 1, r.y - scrollY + 1); return { blockId: a.blockId, label: a.label, x: r.x, y: r.y, w: r.w, h: r.h }; }));
  // Images that will never draw (emmagrinteriors' gallery, 2026-10-27): no file at all (a loader placeholder saved before
  // the loader ran), or a lazy image with a box 0 wide or high, which the browser never counts as near enough to load.
  // Only where there is room for a picture (a hidden slide or a closed menu doesn't count).
  const blankList = await page.evaluate(() => [...document.images].filter((i) => {
    for (let a = i; a; a = a.parentElement) if (getComputedStyle(a).display === 'none') return false;
    const p = i.parentElement?.getBoundingClientRect(); if (!p || p.width < 10 || p.height < 10) return false;
    if (!i.getAttribute('src') && !i.getAttribute('srcset')) return true;
    const r = i.getBoundingClientRect();
    return !i.complete && (r.width === 0 || r.height === 0);
  }).map((i) => window.__preserveAnchor(i.getBoundingClientRect().width > 4 ? i : i.parentElement)));
  out.brokenImages = await page.evaluate(countBrokenImages);
  out.deadControls = await page.evaluate(deadControls).catch(() => null);
  // What the check counts (and holds on) is placed too, so a blank image is never a finding without a marker
  // (Gucha Gucha, 2026-11-21: the count found one, the list above didn't, and it fell off the page).
  const blankCounted = await page.evaluate(`(${blankImages})().map((i) => window.__preserveAnchor(i))`);
  out.blankImages = blankCounted.length;
  spot('blank-images', [...blankCounted, ...blankList]);
  // From the top of the page, as the live page's reference picture is: the scans above leave the page scrolled to its
  // end, and a whole-page picture draws pinned and sticky parts where the window last was, so Margaret Rajic's sticky
  // green panel and pinned header showed at the bottom of the copy and the page read as 18% different.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await sleep(600);
  // Debug knob: how one part and the parts holding it stand as the whole-page picture is taken.
  if (process.env.PV_DEBUG_FULL_SEL) console.log('check full', profileName, JSON.stringify(await page.evaluate((sel) => { const o = []; for (let e = document.querySelector(sel); e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e), r = e.getBoundingClientRect(); o.push([e.tagName + '.' + String(e.className).slice(0, 30), c.opacity, c.visibility, c.display, Math.round(r.width) + 'x' + Math.round(r.height), e.getAnimations().map((a) => a.playState + ':' + Math.round(a.currentTime)).join(','), e.tagName === 'IMG' ? [e.complete, e.naturalWidth, (e.currentSrc || '').slice(-20)] : (e.getAttribute('style') || '').slice(0, 60)]); } return o; }, process.env.PV_DEBUG_FULL_SEL).catch((e) => String(e))));
  await fullPageShot(page, { path: `${shotPrefix}-full-${profileName}.png` }).catch(() => {});

  // Mobile menu or desktop dropdown.
  if (profileName === 'mobile') {
    const { state, items, at, foot, btn, markMenuButton, tap } = await tapPhoneMenu(page, otherPlatform() && !ruleOff('menuHoldsItsLinks'));
    out.mobileMenu = state;
    if (items) { out.menuItems = items; if (foot != null) out.menuFoot = foot; if (at) out.menuAt = Object.fromEntries(items.filter((t) => at[t]).map((t) => [t, at[t]])); }
    if (state !== 'n/a') {
      if (out.mobileMenu === 'fail') spot('phone-menu-broken', [await btn.evaluate((e) => window.__preserveAnchor(e)).catch(() => null)].filter(Boolean));
      await page.screenshot({ path: `${shotPrefix}-menu-${profileName}.png` });
      // Closed again with the button a visitor would press now: the same one, or the close button the open menu shows.
      if (await markMenuButton(true)) await tap(page.locator('[data-pv-menu-btn]').first(), 2000);
      await sleep(600);
      await page.evaluate(() => document.querySelectorAll('[data-pv-menu-btn], [data-pv-shown]').forEach((x) => { x.removeAttribute('data-pv-menu-btn'); x.removeAttribute('data-pv-shown'); }));
    }
  } else {
    const folder = page.locator('.header-nav-folder-title').filter({ visible: true }).first();
    if (await folder.count()) {
      // A plugin can take over a folder title and open its own panel on hover instead of Squarespace's dropdown, which it
      // leaves hidden (Paws with Claus's "Book Now", 2026-11-20): the screen changing visibly on hover counts too.
      const before = PNG.sync.read(await page.screenshot());
      await folder.hover({ timeout: 3000 }).catch(() => {}); await sleep(700);
      const after = PNG.sync.read(await page.screenshot());
      const opened = after.width === before.width && after.height === before.height && pixelmatch(before.data, after.data, null, after.width, after.height, { threshold: 0.15 }) / (after.width * after.height) > 0.02;
      out.dropdown = opened ? 'pass' : await page.evaluate(() => { const c = document.querySelector('.header-nav-item--folder:hover .header-nav-folder-content, .header-nav-folder-content'); if (!c) return 'fail'; const s = getComputedStyle(c); return s.visibility !== 'hidden' && +s.opacity > 0.5 && c.getBoundingClientRect().height > 10 ? 'pass' : 'fail'; });
      if (out.dropdown === 'fail') spot('dropdown-broken', [await folder.evaluate((e) => window.__preserveAnchor(e)).catch(() => null)].filter(Boolean));
    } else out.dropdown = 'n/a';
  }

  if (profileName === 'desktop') {
    out.pointer = 'n/a';
    for (const [x, y] of [0.5, 0.3, 0.7].map((f, k) => [Math.round(prof.context.viewport.width * f), [450, 300, 600][k]])) {
      await page.mouse.move(x, y, { steps: 3 }); await sleep(250);
      if ((await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? getComputedStyle(e).cursor : ''; }, [x, y])) !== 'none') continue;
      const look = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if (s.pointerEvents !== 'none' || !/fixed|absolute/.test(s.position) || s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.1) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.width < 200 && r.height > 2 && r.height < 200; }).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top]; }));
      const a = await look();
      await page.mouse.move(x + 60, y + 40, { steps: 6 }); await sleep(600);
      const b = await look();
      const follows = b.some(([bx, by]) => a.some(([ax, ay]) => Math.abs(bx - ax - 60) < 20 && Math.abs(by - ay - 40) < 20));
      out.pointer = follows ? 'pass' : 'fail';
      if (!follows) spot('pointer-missing', [await page.evaluate(([x, y]) => window.__preserveAnchor(document.elementFromPoint(x, y)), [x + 60, y + 40]).catch(() => null)].filter(Boolean));
      break;
    }
    await page.mouse.move(0, 0);
  }

  // Galleries / carousels / slideshows: see probeGalleries. out.gallery sums them up for older readers.
  out.galleries = await probeGalleries(browser, url, profileName, { isCopy });
  out.gallery = !out.galleries.length ? 'n/a' : out.galleries.some((g) => g.next === 'fail') ? 'fail' : out.galleries.some((g) => g.autoplay || g.next === 'pass') ? 'pass' : 'unknown';

  // Replica notice on a navigation link (copies only).
  if (isCopy) {
    // A page link a visitor can actually tap: on screen once scrolled to, not covered by anything, outside menus.
    const marked = await page.evaluate(async (skipOpeners) => {
      for (const a of document.querySelectorAll('a[href]')) {
        const h = a.getAttribute('href') || '';
        // (Not a link that opens a recorded part of the page: a header's search link inside its own <modal-trigger>
        // brings up the search bar in the copy as on the live page, with no note to show; Tenn Travel, 2026-12-22.)
        if (!/^(\/[^/]|https?:)/.test(h) || h === '/' || a.matches('[data-folder-id]') || a.closest('.header-menu, nav, header') || (skipOpeners && a.closest('[data-pv-at]'))) continue;
        a.scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 150));
        const r = a.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && (hit === a || a.contains(hit))) { a.setAttribute('data-preserve-probe', ''); return h.slice(0, 80); }
      }
      return null;
    }, !ruleOff('noteNotOnOpeners'));
    out.replicaProbe = marked;
    if (marked) {
      // Links inside moving rows (drifting testimonials, marquees) can slide out from under the pointer, so a miss is
      // retried; leaving the page at any point is a failure.
      const before = page.url();
      out.replicaNotice = 'fail';
      for (let i = 0; i < 3 && page.url() === before; i++) {
        await page.locator('[data-preserve-probe]').click({ timeout: 3000, force: true }).catch(() => {});
        // (The note on a link that might have a stand-in comes a third of a second after the tap, later on a busy
        // machine: looked for over a second and a half, not once at half a second; Buzzclear's cart icon, 2026-12-22.)
        let seen = 0; for (let k = 0; k < 6 && !seen && page.url() === before; k++) { await sleep(250); seen = await page.locator('text=/viewing a snapshot of how this page|interactive replica of a real website|preview copy of the site/').count().catch(() => 0); }
        if (page.url() === before && seen) { out.replicaNotice = 'pass'; break; }
      }
      if (out.replicaNotice === 'fail' && page.url() === before) spot('replica-notice-missing', [await page.locator('[data-preserve-probe]').evaluate((e) => window.__preserveAnchor(e)).catch(() => null)].filter(Boolean));
    } else out.replicaNotice = 'n/a';
  }

  out.pageErrors = errors.length; out.errorSamples = [...new Set(errors)].slice(0, 3);
  out.consoleErrors = consoleErrors.length;
  out.externalRequests = [...external];
  await browser.close();
  if (refDir) {
    const dpr = prof.context.deviceScaleFactor || 1;
    // Against the live page in the copy's substitute fonts when the gate took that picture (gate.mjs liveSelfDiff).
    const ref = (f) => (fs.existsSync(`${refDir}/live-sub-${f}.png`) ? `${refDir}/live-sub-${f}.png` : `${refDir}/ref-${f}.png`);
    out.diffFirstScreen = await diffPct(ref(profileName), `${shotPrefix}-${profileName}.png`, null, out.videoMask, dpr);
    out.diffFullPage = await diffPct(ref(`full-${profileName}`), `${shotPrefix}-full-${profileName}.png`, null, out.videoMask, dpr);
    // Each difference area goes on the smallest block that contains it.
    // A point outside every block (a full-width banner, say) goes on the page itself.
    const place = (pt) => { const b = (out.blockRects || []).filter((r) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h).sort((p, q) => p.w * p.h - q.w * q.h)[0]
      || (out.pageSize && { blockId: 'el:body', label: '', x: 0, y: 0, ...out.pageSize }); return b ? { blockId: b.blockId, label: b.label, pageY: Math.round(pt.y), x: +Math.min(1, (pt.x - b.x) / b.w).toFixed(3), y: +Math.min(1, (pt.y - b.y) / b.h).toFixed(3) } : null; };
    spot('first-screen-differs', (out.diffFirstScreen?.hot || []).slice(0, 1).map(place).filter(Boolean));  // one: the first screen is small
    spot('page-differs', (out.diffFullPage?.hot || []).map(place).filter(Boolean));
  }
  delete out.blockRects; delete out.pageSize;
  return out;
}

// The words of the links, buttons and fold headings a visitor could press on the screen right now.
function menuWords() {
  const out = [], at = {};
  for (const e of document.querySelectorAll('a, button, summary, [role="button"], [data-pv-at], [aria-expanded]')) {
    const t = (e.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (t.length < 2 || t.length > 60) continue;
    const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 8 || r.height < 8 || x <= 0 || x >= innerWidth || y <= 0 || y >= innerHeight) continue;
    const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h) || h.contains(e))) { out.push(t); at[t] ||= [r.left, x, y].map(Math.round); }
  }
  window.__pvMenuAt = at;   // where each stands, for menuMisplaced
  return [...new Set(out)];
}

// Where the opened menu's panel ends, below the window's foot (+) or above it (-): the outermost pinned or scrolling
// box, half a window tall or more, round most of the words the tap brought. Runs in the page.
function menuFoot(items) {
  const want = new Set(items), n = new Map(); let all = 0;
  for (const e of document.querySelectorAll('a,button,summary,[role="button"]')) {
    const t = (e.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase(), r = e.getBoundingClientRect();
    if (![...want].some((w) => String(w).toLowerCase() === t) || r.width < 2 || r.height < 2) continue;
    let top = null; all++;
    for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) { if (p.querySelector('[data-pv-menu-btn]')) break; const s = getComputedStyle(p); if ((/fixed|absolute/.test(s.position) || /auto|scroll/.test(s.overflowY)) && p.getBoundingClientRect().height >= innerHeight / 2) top = p; }
    if (top) n.set(top, (n.get(top) || 0) + 1);
  }
  const best = [...n].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 3 && best[1] > all / 2 ? Math.round(best[0].getBoundingClientRect().bottom - innerHeight) : null;
}
// A menu that ends at the window's foot on the live page and well past it, or short of it, in the copy: Glacier
// Gaming's ran 55 px past the window, its last row out of reach, and the check passed it (Shopify, 2026-12-29).
export const menuFootOff = (live, copy) => (live == null || copy == null || Math.abs(live) > 4 || Math.abs(copy) <= 24 ? 0 : copy);

// A menu that opens with its links in the wrong place: of the words both menus hold (three or more), most stand
// elsewhere across the window, or are spaced differently down it (the whole menu may sit higher: the copy leaves out
// announcement bars). Mackage's and Element Matcha's phone menus opened without the panel round them, pushed into the
// header bar, and the check passed them for having all their links (Shopify, 2026-12-27).
export function menuMisplaced(live, copy) {
  if (!live || !copy) return [];
  const both = Object.keys(live).filter((t) => copy[t]); if (both.length < 3) return [];
  const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], up = mid(both.map((t) => copy[t][2] - live[t][2]));
  const off = both.filter((t) => (Math.abs(copy[t][0] - live[t][0]) > 16 && Math.abs(copy[t][1] - live[t][1]) > 16) || Math.abs(copy[t][2] - live[t][2] - up) > 40);
  return off.length >= 3 && off.length > both.length / 2 ? off : [];
}

// A menu that opens without its links: the live one shows three or more words to press that the copy's lacks, and
// the copy shows less than a third of them. Tenn Travel's drawer is shared by its menu, search and cart, and the copy's
// opened empty while the check passed it (Shopify, 2026-12-27).
export function menuLostLinks(live, copy) {
  if (!Array.isArray(live) || !Array.isArray(copy) || live.length < 3) return [];
  const have = new Set(copy); const lost = live.filter((t) => !have.has(t));
  return lost.length >= 3 && lost.length > live.length * 2 / 3 ? lost : [];
}
