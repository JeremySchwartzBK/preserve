// Part-by-part comparison with the live page (plan "A more robust Preserve quality check", step 3; Jeremy asked for it
// 2026-11-13). Pixel diffs say "something differs" and can't tell a moved photo from a slideshow on another slide; most
// layout problems Jeremy found in the spot-checks were a part of the page with the wrong size or place: Minaa B's color
// block too short and wide so the person no longer overlaps it, Field Theory's hero not as tall, Myrtle Green's heading
// shapes too big, Margaret Rajic's nav pushed onto a hidden second row, Gather's text running into its button at tablet
// width, Backbipoc's footer spilling off the right edge, Borrachito's reservation widget cropped.
//
// probeLayout opens a page at one width and measures every block (keys from __preserveAnchor: block ids, sections as
// section:<id>, header and footer as el:header / el:footer), all positions in page pixels:
//   box      { x, y, w, h }      the block itself; ry/rx: its place inside its section
//   lines    n                   lines of text it shows (font swaps change wrapping first)
//   pics     [[w, h], ...]       its largest pictures (img, svg, canvas, video, background images), biggest first
//   picUnknown true             it holds a video with no picture yet, whose size can't be known (not compared)
//   frames   [{ w, h, drawn }]   embedded frames (live) or the stand-ins the copy keeps for them (picture or empty box)
//   spill    px                  how far its content runs past the window's left or right edge
//   paint    [rects]             what it actually draws (text lines, pictures, filled boxes, buttons), for overlaps
// and returns { width, height, blocks, overlaps: { "a|b": share } }.
//
// compareLayout(live, copy) lists what differs, by code (see CODES). Every finding is relative: a carousel whose slides
// sit off-screen on the live page too, or blocks that overlap on purpose, don't count.
import { PNG } from 'pngjs';
import { PROFILES, sleep, otherPlatform, OVERLAY_SELECTORS, markPromos, BOT_CHECK_RE, routeFontSwaps, OVERLAY_HIDE_CSS, hideOverlays, copyOnly, addStyle, gotoSteady } from './lib.mjs';
import { ANCHOR } from './check.mjs';
import { ruleOff } from './rules.mjs';

// Widths compared: the two layouts a Preserve keeps, a laptop-sized window (Minaa B's color block only came apart
// there) and a tablet-sized one (Gather's overlap only showed there).
// At the in-between widths only what looks broken counts (parts running into each other or off the screen, a missing
// widget): sizes there are already covered by the size check (resize.mjs), and embeds never show that width.
export const LAYOUT_WIDTHS = [
  { prof: 'desktop', width: 1440 },
  { prof: 'desktop', width: 1280, codes: ['parts-overlap-differently', 'part-cut-off', 'frame-missing'] },
  { prof: 'desktop', width: 1024, codes: ['parts-overlap-differently', 'part-cut-off', 'frame-missing'] },
  { prof: 'mobile', width: 390 },
];

const measure = () => {
  const SEL = '[id^="block-"],.sqs-block,[data-block-id],section[data-section-id],.shopify-section[id],[data-pv-part],header,footer';
  try { window.__pvMarkParts(true); } catch { /* parts the markup names are still measured */ }
  const vw = innerWidth, sy = scrollY;
  const seen = new Map();
  const key = (el) => { const k = window.__preserveAnchor(el).blockId; const n = seen.get(k) || 0; seen.set(k, n + 1); return n ? `${k}#${n}` : k; };
  const shown = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05; };
  const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top + sy), w: Math.round(r.width), h: Math.round(r.height) });
  const els = [...document.querySelectorAll(SEL)].filter((e) => e.id || e.getAttribute('data-block-id') || e.matches('section[data-section-id],.shopify-section[id],[data-pv-part],header,footer'));
  const blocks = {}, clips = new Map();
  for (const el of els) {
    if (el.closest('.preserve-tour,#preserve-tour,[data-preserve-ui]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || !shown(el)) continue;
    const k = key(el);
    // A Shopify section is the smallest part its theme names: compared whole (lines, pictures, overlaps) unless it
    // holds named parts of its own.
    const leaf = el.matches('.shopify-section,[data-pv-part]') ? !el.querySelector('[id^="block-"],[data-block-id],.shopify-section[id],[data-pv-part]') : !el.matches('section,header,footer') && !el.querySelector('[id^="block-"],.sqs-block');
    const sec = el.parentElement?.closest('section[data-section-id],.shopify-section[id],header,footer');
    const sr = sec ? sec.getBoundingClientRect() : null;
    const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
    let th = 0; for (const ch of txt.toLowerCase().replace(/[^a-z]+/g, '')) th = (th * 31 + ch.charCodeAt(0)) | 0;
    const b = { box: box(r), leaf, label: txt.slice(0, 60), th };
    // How much taller one turn of a slideshow in it makes it than another, by the copy's own record of the turns.
    for (const g of [el, ...el.querySelectorAll('[data-pv-gal]')]) { const t = g.getAttribute('data-pv-gal'); if (!t || !/"auto":[1-9]/.test(t)) continue; try { const H = {}; for (const st of JSON.parse(t).steps || []) st.forEach((q, i) => { const m = /(?:^|;)\s*height:\s*([\d.]+)px/.exec(q[1] || ''); if (m) (H[i] ||= []).push(+m[1]); }); for (const l of Object.values(H)) b.turnH = Math.max(b.turnH || 0, Math.round(Math.max(...l) - Math.min(...l))); } catch {} }
    // Owner code blocks run their own scripts (text that types itself, tabs, reveals): their lines aren't steady.
    if (leaf && el.matches('.sqs-block-code,.ps-block-code,.sqs-block-embed,.ps-block-embed')) b.code = true;
    if (!leaf && el.matches('header,footer')) b.edge = true;
    // A part that travels by itself (a strip of repeated words running across the page) is somewhere else at every
    // moment, on the live page and in the copy alike: its place can't be compared. Girlfriend's "Loved by over 860,000
    // customers" strip read as sitting 9,872 px from where it is on the live page (first Shopify round, 2026-12-09).
    for (let x = el; x && x !== document.body && !b.moves; x = x.parentElement) {
      if (x.hasAttribute('data-pv-tick')) b.moves = true;
      else for (const a of x.getAnimations()) { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (a.playState === 'running' && t && t.iterations === Infinity && (a.effect.getKeyframes?.() || []).some((f) => 'transform' in f || 'translate' in f || 'left' in f || 'marginLeft' in f)) { b.moves = true; break; } }
      if (x === sec) break;
    }
    if (sr) { b.rx = Math.round(r.left - sr.left); b.ry = Math.round(r.top - sr.top); b.sec = sec.getAttribute('data-section-id') ? 'section:' + sec.getAttribute('data-section-id') : sec.matches('.shopify-section') ? sec.id : 'el:' + sec.tagName.toLowerCase(); }
    if (leaf) {
      // What shows of each rectangle: cut to the boxes of ancestors that hide their overflow (a carousel's strip, a
      // cropped picture), but not to the page's own edges, so content running off the page still counts as spilling.
      const clipOf = (e) => {
        if (clips.has(e)) return clips.get(e);
        let c = null;
        const p = e.parentElement;
        if (p && p !== document.body && p !== document.documentElement) {
          c = clipOf(p);
          const cs = getComputedStyle(p);
          if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.clipPath !== 'none') {
            const q = p.getBoundingClientRect();
            const own = { l: cs.overflowX !== 'visible' ? q.left : -1e9, r: cs.overflowX !== 'visible' ? q.right : 1e9, t: cs.overflowY !== 'visible' ? q.top : -1e9, b: cs.overflowY !== 'visible' ? q.bottom : 1e9 };
            c = c ? { l: Math.max(c.l, own.l), r: Math.min(c.r, own.r), t: Math.max(c.t, own.t), b: Math.min(c.b, own.b) } : own;
          }
        }
        clips.set(e, c); return c;
      };
      let clipped = false;
      const cut = (q, e, text = false) => {
        const c = clipOf(e); if (!c) return q;
        if (text && (q.left < c.l - 2 || q.right > c.r + 2 || q.top < c.t - 2 || q.bottom > c.b + 2)) clipped = true;
        const l = Math.max(q.left, c.l), r = Math.min(q.right, c.r), t = Math.max(q.top, c.t), bt = Math.min(q.bottom, c.b);
        return r - l < 1 || bt - t < 1 ? null : { left: l, right: r, top: t, bottom: bt, width: r - l, height: bt - t };
      };
      const onPage = (q) => q && q.right > 0 && q.left < vw;
      // Text lines: distinct line tops of the text that shows (slides parked off to the side don't count).
      const tops = new Set(), dim = new Set(), paint = [];
      // (And where each line stands with a moving letter back on its line: compareLayout, linesDancing.)
      const rest = new Set(), moves = el.getAnimations({ subtree: true }).length > 0, lift = new Map();
      const liftOf = (e) => { if (!moves || !e || e === el) return 0; if (!lift.has(e)) { let y = 0; if (e.getAnimations().length) { const t = getComputedStyle(e).transform; if (t !== 'none') y = new DOMMatrixReadOnly(t).m42 - (e.offsetHeight ? (e.getBoundingClientRect().height - e.offsetHeight) / 2 : 0); } lift.set(e, y + liftOf(e.parentElement)); } return lift.get(e); };
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) {
        if (!n.textContent.trim() || !n.parentElement) continue;
        if (!shown(n.parentElement)) {
          // (Lines still waiting to fade in are counted apart: compareLayout, linesStillFading.)
          const cs = getComputedStyle(n.parentElement);
          if (cs.display !== 'none' && cs.visibility !== 'hidden' && (/[1-9]/.test(cs.transitionDuration) || cs.animationName !== 'none')) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 2 && q.height > 4 && onPage(q)) dim.add(Math.round((q.top + sy) / 6)); }
          continue;
        }
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const q0 of rg.getClientRects()) {
          const q = q0.width > 2 && q0.height > 4 ? cut(q0, n.parentElement, true) : null; if (!q) continue;
          if (onPage(q)) { tops.add(Math.round((q.top + sy) / 6)); rest.add(Math.round((q.top - liftOf(n.parentElement) + sy) / 6)); }
          paint.push(box(q));
        }
      }
      b.lines = tops.size; const faint = [...dim].filter((t) => !tops.has(t)).length; if (faint) b.linesFaint = faint; if (rest.size !== tops.size) b.linesRest = rest.size;
      const pics = [], full = [], glide = [], every = [], turn = [], glides = new Map();
      for (const p of el.querySelectorAll('img,svg,canvas,video,picture,[style*="background-image"],.preserve-embed-still')) {
        if (p.closest('svg') && p.tagName.toLowerCase() !== 'svg') continue;
        // A text highlight (Squarespace's marker or underline drawn behind words) belongs to the words, not a picture:
        // the Preserve's stand-in draws it one piece per word, so its pieces measured other sizes than live's one or two
        // while the words looked the same (hello-world-kosa's "The Kosa Experience", Dec 9, gap 157).
        if (p.closest('.TextShape-node')) continue;
        let q0 = p.getBoundingClientRect(); if (q0.width < 24 || q0.height < 24 || !shown(p)) continue;
        // A video with no picture yet (it failed in our browser, or hasn't loaded) fills its whole box, black or with
        // the player's "not available" message, whatever size its picture draws at once it plays: Helen Keeble's tall
        // video in a wide box measured 828 px wide on the live page against the copy's 262 px still (audit 2026-12-07,
        // a false hold). Its size is unknown, so the block's pictures aren't compared.
        if (p.tagName.toLowerCase() === 'video' && !p.videoWidth) { b.picUnknown = true; continue; }
        // Nor is a picture's that has not arrived yet: without it the box has whatever height its description or its
        // holder gives, 350x80 for a blog post's 350x245 photo on Little Big Bikes' live phone page, and the copy was
        // held three times running (Shopify working set, 2026-12-27). (One that failed is told elsewhere.)
        // PRESERVE_OFF=picNotArrived
        if (p.tagName === 'IMG' && !p.complete && (p.currentSrc || p.getAttribute('src') || p.getAttribute('srcset'))) b.picWaits = true;
        // A picture fitted inside its box (object-fit: contain) only paints part of it: Squarespace's own script and
        // the Preserve's stylesheet size that box differently while the picture shows the same (Sam Fresquez, 1024 px).
        const nw = p.naturalWidth || p.videoWidth, nh = p.naturalHeight || p.videoHeight, fit = getComputedStyle(p).objectFit;
        // A drawn shape (Squarespace shape blocks are SVG) can likewise paint only part of its box when the box's
        // proportions change: what it draws is measured, not the box (Minaa B's color block at laptop widths).
        if (p.tagName.toLowerCase() === 'svg') {
          const rs = [...p.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,image,use')].map((x) => x.getBoundingClientRect()).filter((x) => x.width > 1 && x.height > 1);
          if (rs.length) {
            const l = Math.min(...rs.map((x) => x.left)), t = Math.min(...rs.map((x) => x.top)), r = Math.max(...rs.map((x) => x.right)), bt = Math.max(...rs.map((x) => x.bottom));
            q0 = { left: l, top: t, right: r, bottom: bt, width: r - l, height: bt - t };
          }
        }
        if (nw && nh && /contain|scale-down/.test(fit)) {
          const k = Math.min(q0.width / nw, q0.height / nh, fit === 'scale-down' ? 1 : Infinity), w = nw * k, h = nh * k;
          const l = q0.left + (q0.width - w) / 2, t = q0.top + (q0.height - h) / 2;
          q0 = { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h };
        }
        // A picture inside a strip that glides by itself within the part (a row of brand logos running across a
        // section) is on the page at one moment and past its edge the next: the largest logo showing was Brother's
        // on the live page and Lenovo's in the copy, and the same strip read as "142×80 px, 213×80 on the live page"
        // (Workgroup Store, Shopify held-back stores, 2026-12-22). Such pictures are noted whole, showing or not.
        // The copy's strip may be one our gallery player drifts (data-pv-gal with a drift) where the live one runs on a
        // stylesheet animation: that is a gliding strip too (the same store, a day later, still held).
        if (q0.width >= 24 && q0.height >= 24 && !p.classList.contains('preserve-embed-still')) {
          let mv = false;
          for (let x = p.parentElement; x && x !== el && !mv; x = x.parentElement) { if (!glides.has(x)) glides.set(x, x.hasAttribute('data-pv-tick') || /"drift":[1-9]/.test(x.getAttribute('data-pv-gal') || '') || x.getAnimations().some((a) => { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); return a.playState === 'running' && t && t.iterations === Infinity && (a.effect.getKeyframes?.() || []).some((f) => 'transform' in f || 'translate' in f || 'left' in f || 'marginLeft' in f); })); mv = glides.get(x); }
          if (mv) glide.push([Math.round(q0.width), Math.round(q0.height)]);
          // Every picture's whole size, and those in a row the copy steps along on a timer: see compareLayout, picRowTurn.
          every.push([Math.round(q0.width), Math.round(q0.height)]);
          const row = p.closest('[data-pv-gal],[data-pv-swiper]'); if (row && el.contains(row) && /"auto(play)?":[1-9]/.test((row.getAttribute('data-pv-gal') || '') + (row.getAttribute('data-pv-swiper') || ''))) turn.push([Math.round(q0.width), Math.round(q0.height)]);
        }
        const q = cut(q0, p); if (!q || q.width < 24 || q.height < 24) continue;
        // The still the Preserve keeps for an embedded widget is compared as a frame, below. Where the live widget
        // draws inside a custom element instead (Shopify's "Follow on Shop" button), the live page shows no picture
        // there, and the still measured against the block's next picture, a 38 px payment icon (stock Dawn footers,
        // Shopify measuring K8).
        // A picture that is turned (or kept turning: Detour Coffee's "rotating-image" badge) covers a box that depends
        // on the angle of the moment, 312 px in the copy and 248 on the live page for the same 248 px picture: its
        // own laid-out size is compared instead (Shopify round 3).
        const turned = (() => { for (let a = p; a && a !== el.parentElement; a = a.parentElement) { const m = /^matrix\(([^)]+)\)/.exec(getComputedStyle(a).transform || ''); if (m) { const v = m[1].split(',').map(Number); if (Math.abs(v[1]) > 0.01 || Math.abs(v[2]) > 0.01) return true; } } return false; })();
        // A drawing (svg) has no offset size; its worked-out width and height are the same thing.
        const laid = turned ? (p.offsetWidth > 0 ? [p.offsetWidth, p.offsetHeight] : [parseFloat(getComputedStyle(p).width), parseFloat(getComputedStyle(p).height)]) : null;
        if (onPage(q) && !p.classList.contains('preserve-embed-still')) full.push([Math.round(q0.width), Math.round(q0.height)]);
        // (Third and fourth: its whole size. Fifth: 1 where a side edge of the window cuts it; see compareLayout.)
        if (onPage(q) && !p.classList.contains('preserve-embed-still')) pics.push([...(laid && laid[0] > 0 && laid[1] > 0 ? [Math.round(laid[0]), Math.round(laid[1])] : [Math.round(q.width), Math.round(q.height)]), Math.round(q0.width), Math.round(q0.height), q0.left < -1 || q0.right > document.documentElement.clientWidth + 1 ? 1 : 0]);
        paint.push(box(q));
      }
      b.picsN = pics.length;
      const uniq = (l) => { const seen = new Set(); return l.filter((x) => !seen.has(x.join('x')) && seen.add(x.join('x'))).slice(0, 24); };
      if (every.length) b.picsEvery = uniq(every); if (turn.length) b.picsTurn = uniq(turn);
      b.pics = pics.sort((a, c) => c[0] * c[1] - a[0] * a[1]).slice(0, 4);
      // Each picture's whole size too, before the window's or a holder's edge cuts it: a strip that glides shows a
      // different slice of its pictures at every moment (see compareLayout).
      if (full.length) b.picsFull = full.sort((a, c) => c[0] * c[1] - a[0] * a[1]).slice(0, 4);
      if (glide.length) b.picsGlide = glide.sort((a, c) => c[0] * c[1] - a[0] * a[1] || c[0] - a[0]).slice(0, 4);
      // Every size among the strip's pictures, too: its pictures may load only as they come into the window, and the
      // largest one loaded on one side is then not the largest on the other (see compareLayout).
      if (glide.length) { const seen = new Set(); b.picsGlideAll = glide.filter((x) => !seen.has(x.join('x')) && seen.add(x.join('x'))).slice(0, 24); }
      // Filled boxes and buttons (shapes, color blocks, outlined buttons) draw too.
      // (The copy's own names for the template's buttons begin "ps-": without them an outlined button drew nothing in the
      // copy, so a heading that runs into one on both pages read as overlapping on the live page alone, 2027-01-01.)
      const BTN = 'button,input,textarea,select,' + ['sqs', 'ps'].map((n) => `a.${n}-button-element--primary,a.${n}-block-button-element,.${n}-button-element`).join(',');
      for (const p of [el, ...el.querySelectorAll('*')].slice(0, 300)) {
        const cs = getComputedStyle(p); if (!shown(p)) continue;
        const filled = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
        const btn = p.matches(BTN);
        if (!filled && !btn) continue;
        const q = cut(p.getBoundingClientRect(), p); if (q && q.width >= 12 && q.height >= 12) paint.push(box(q));
      }
      // Frames: the live page's own; the copy's stand-ins (a picture of it, or an empty box when it didn't draw).
      b.frames = [...el.querySelectorAll('iframe,.preserve-embed-still,.preserve-embed-blank')].map((f) => {
        const q = f.getBoundingClientRect();
        return q.width < 40 || q.height < 30 || !shown(f) ? null : { w: Math.round(q.width), h: Math.round(q.height), blank: f.classList.contains('preserve-embed-blank') };
      }).filter(Boolean);
      // Content running past the window's edges (after the cuts above: only what would show on a wider window).
      let spill = 0;
      // Past the window as the device has it: a phone page with something wider than the screen gets a wider layout
      // window (innerWidth 481 on a 390 px phone) and can be dragged sideways; measured against that, the live page's
      // own overhang read as none and the same picture in the copy, whose window stays 390, as 90 px cut off (Gaia
      // Baby's banner picture, 2026-12-22).
      const dw = Math.min(vw, document.documentElement.clientWidth || vw);
      for (const q of paint) spill = Math.max(spill, q.x + q.w - dw, -q.x);
      b.spill = Math.max(0, Math.round(spill));
      b.paint = paint.slice(0, 120);
      b.clipped = clipped; // some of its text is hidden inside a strip or cropped box (a carousel): lines aren't compared
    }
    blocks[k] = b;
  }
  // Overlaps between leaf blocks of the same section: share of the smaller block's drawn area that the other covers.
  const overlaps = {};
  // Each place a block draws counts once: a carousel stacks its slides' pictures in the same spot (The Lurk Shop's
  // project slideshow, 2026-11-28), and counting each one made the heading over it read as wholly covered on the live
  // page, where all the slides were, and half covered in the copy, which keeps one, as if the two had moved apart.
  for (const b of Object.values(blocks)) if (b.paint) { const seen = new Set(); b.paint = b.paint.filter((q) => { const k = [q.x, q.y, q.w, q.h].join(); return !seen.has(k) && seen.add(k); }); }
  const leaves = Object.entries(blocks).filter(([, b]) => b.leaf && b.paint?.length);
  const inter = (a, c) => Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
  // Areas are of what each block draws as a whole (its rectangles merged), so a spot two rectangles both cover counts
  // once: a crossfading slideshow draws the incoming and outgoing slide a pixel apart (651 and 652 wide), which the
  // exact-match step above misses, and the heading over it read as wholly covered on the live page against half in the
  // copy (The Lurk Shop at 1024 px, Nov 29 showcase re-run).
  const cover = (a, c) => {
    const xs = [...new Set([...a, ...c].flatMap((q) => [q.x, q.x + q.w]))].sort((m, n) => m - n);
    const ys = [...new Set([...a, ...c].flatMap((q) => [q.y, q.y + q.h]))].sort((m, n) => m - n);
    const xi = new Map(xs.map((v, i) => [v, i])), yi = new Map(ys.map((v, i) => [v, i])), W = xs.length;
    const mark = (rs, bit, g) => { for (const q of rs) for (let y = yi.get(q.y); y < yi.get(q.y + q.h); y++) for (let x = xi.get(q.x); x < xi.get(q.x + q.w); x++) g[y * W + x] |= bit; };
    const g = new Uint8Array(W * ys.length); mark(a, 1, g); mark(c, 2, g);
    const s = [0, 0, 0, 0];
    for (let y = 0; y < ys.length - 1; y++) for (let x = 0; x < W - 1; x++) { const v = g[y * W + x]; if (v) s[v] += (xs[x + 1] - xs[x]) * (ys[y + 1] - ys[y]); }
    return { a: s[1] + s[3], c: s[2] + s[3], both: s[3] };
  };
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const [ka, a] = leaves[i], [kb, c] = leaves[j];
    if (a.sec !== c.sec || inter(a.box, c.box) === 0) continue;
    const u = cover(a.paint, c.paint);
    const share = u.both / Math.max(1, Math.min(u.a, u.c));
    if (share >= 0.02) overlaps[[ka, kb].sort().join('|')] = +Math.min(1, share).toFixed(3);
  }
  // (Debug knob PV_DEBUG_LAYOUT_PAINT=1: the drawn boxes are kept in the result, to see what an overlap is made of.)
  for (const b of Object.values(blocks)) { if (b.paint) b.ink = b.paint.length; if (!window.__pvKeepPaint) delete b.paint; }
  return { width: vw, height: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, blocks, overlaps };
};

// Whether each frame on the live page drew anything (a widget stopped by a bot check shows one flat color).
async function framesDrawn(page) {
  const out = [];
  for (const f of await page.$$('iframe')) {
    const b = await f.boundingBox().catch(() => null);
    if (!b || b.width < 40 || b.height < 30) continue;
    try {
      const png = PNG.sync.read(await f.screenshot({ timeout: 5000 }));
      let lo = 765, hi = 0; for (let i = 0; i < png.data.length; i += 4 * 97) { const v = png.data[i] + png.data[i + 1] + png.data[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      // A widget stopped by a bot check that shows words (Colorize's sign-up form: "Failed to verify your browser ...
      // Vercel Security Checkpoint", Nov 29 showcase re-run) didn't draw the widget either; the copy keeps the real one.
      let text = '';
      try { const fr = await f.contentFrame(); text = fr ? await fr.evaluate(() => (document.body?.innerText || '').slice(0, 2000)) : ''; } catch {}
      out.push(hi - lo > 36 && !BOT_CHECK_RE.test(text));
    } catch { out.push(null); }
  }
  return out;
}

// Squarespace's "fit text" (.sqsrte-scaled-text) sizes a heading to fill exactly one line, and its script settles on
// a size a hair too big on some loads, so the last letter drops to a second line: Back Bipoc's footer name flips
// between 237.1 px (one line) and 237.3 px (two lines) from load to load and even within one load (Dec 7). One line
// is what the owner set up, and what the Preserve keeps. On the live page, a fitted heading that wraps is shrunk by
// the smallest step (at most 2%) that puts it back on one line, before it is measured. The copy is never touched, so
// a fitted heading that really wraps in the Preserve still shows.
export function settleScaledText() {
  let n = 0, css = '';
  document.querySelectorAll('.sqsrte-scaled-text').forEach((el, i) => {
    // Lines its words sit on (the text's own boxes: a heading's box starts higher or lower than its letters).
    const lines = () => {
      const tops = new Set(), w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        if (!t.data.trim()) continue;
        const r = document.createRange(); r.selectNodeContents(t);
        for (const q of r.getClientRects()) if (q.width > 0.5 && q.height > 0) tops.add(Math.round(q.top));
      }
      return tops.size;
    };
    const fs = parseFloat(getComputedStyle(el).fontSize); if (!fs) return;
    // Held at one size with a rule the page's script can't override (it keeps resizing while it runs).
    let size = fs;
    if (lines() >= 2) {
      const was = el.style.fontSize;
      for (let k = 1; k <= 20; k++) { el.style.fontSize = `${(fs * (1 - k / 1000)).toFixed(2)}px`; if (lines() < 2) { size = parseFloat(el.style.fontSize); n++; break; } }
      el.style.fontSize = was;
    }
    el.setAttribute('data-pv-fit', i);
    css += `.sqsrte-scaled-text[data-pv-fit="${i}"]{font-size:${size}px!important}`;
  });
  if (css) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
  return n;
}

// Rows whose items run past their holder's edge (products side by side, moved by arrows or a swipe): the items in order
// and which one shows first. Read twice, 2.5 s apart, so a row that moves by itself is left out; one that waits longer
// between two steps is known by our own player's note on it (Rosie Ray's reviews step every three seconds and a bit,
// and were held for standing one review on, 2027-01-01. PRESERVE_OFF=rowsSelfPlaying). The Essential's
// Bestsellers and then its New Arrivals opened two and three products along in the Preserve and nothing said so
// (Shopify working set, 2026-12-27).
export const rowStarts = () => {
  const out = [], count = new Map();
  for (const strip of document.querySelectorAll('body *')) {
    const kids = [...strip.children]; if (kids.length < 4 || kids.length > 80) continue;
    const rs = kids.map((k) => k.getBoundingClientRect()), on = kids.map((k, i) => i).filter((i) => rs[i].width >= 80 && rs[i].height >= 80);
    if (on.length < 4) continue;
    const a = rs[on[0]]; if (!on.every((i) => Math.abs(rs[i].top - a.top) < 6 && Math.abs(rs[i].width - a.width) < 6)) continue;
    let l = 0, r = innerWidth;
    for (let e = strip; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') { r = l; break; } if (c.overflowX !== 'visible') { const q = e.getBoundingClientRect(); l = Math.max(l, q.left); r = Math.min(r, q.right); } }
    if (r - l < a.width * 0.6) continue;
    const play = !window.__pvRowsAll && strip.closest('[data-pv-gal],[data-pv-swiper]');
    if (play && /"auto(play)?":[1-9]/.test((play.getAttribute('data-pv-gal') || '') + (play.getAttribute('data-pv-swiper') || ''))) continue;
    on.sort((i, j) => rs[i].left - rs[j].left);
    if (rs[on[on.length - 1]].right <= r + 20 && rs[on[0]].left >= l - 20) continue; // all of it shows
    const names = on.map((i) => (kids[i].textContent || '').toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 80));
    if (new Set(names.filter(Boolean)).size < 4) continue;
    const first = on.findIndex((i) => rs[i].left >= l - a.width * 0.25 && rs[i].left < r); if (first < 0) continue;
    const at = window.__preserveAnchor(strip).blockId, n = count.get(at) || 0; count.set(at, n + 1);
    out.push({ key: n ? `${at}#${n}` : at, names, first: names[first], y: Math.round(a.top + scrollY), label: (kids[on[first]].innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40) });
  }
  return out;
};

// Rows of small like parts (a slideshow's dots, or numbers): how many stand in each, by the nearest
// part with an id and their order in it.
export const dotRows = () => {
  const out = [], nth = new Map();
  for (const p of document.body.querySelectorAll('div,ul,ol,nav,p,span')) {
    const k = p.children; if (k.length < 2 || k.length > 80) continue;
    const t = k[0].tagName; let ok = true; const names = [];
    for (const e of k) {
      const r = e.getBoundingClientRect(), n = (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim();
      if (e.tagName !== t || r.width < 2 || r.height < 2 || r.width > 48 || r.height > 48 || e.querySelector('img,svg,video') || (!e.hasAttribute('aria-label') && /\p{L}/u.test(n))) { ok = false; break; }
      names.push(n);
    }
    if (!ok || !k[0].checkVisibility({ visibilityProperty: true })) continue;
    const id = p.closest('[id]')?.id || '', i = nth.get(id) || 0; nth.set(id, i + 1);
    out.push({ key: id + '#' + i, names, y: Math.round(p.getBoundingClientRect().top + scrollY) });
  }
  return out;
};

// Words standing in the page outside its own parts (header, main, footer, sections), and every word the page holds, seen
// or not: what an app or a captcha service put at the end of the body.
export const looseWords = () => {
  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim().toLowerCase(), out = [];
  for (const top of document.body.children) {
    if (/^(script|style|noscript|template|link|iframe)$/.test(top.localName) || /preserve|^pv-/.test(top.id + ' ' + top.className) || top.matches('header,main,footer,nav') || top.querySelector('header,main,footer,h1') || document.body.children.length < 3) continue;
    const words = [], w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); let first = null;
    for (let n; (n = w.nextNode());) {
      const t = norm(n.data), e = n.parentElement; if (t.length < 4 || !/\p{L}{3}/u.test(t) || e.closest('script,style,noscript,template')) continue;
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect();
      if (r.width < 8 || r.height < 6 || r.right < 8 || r.left > innerWidth - 8 || r.bottom + scrollY < 0) continue;
      first ||= { y: Math.round(r.top + scrollY), id: top.id || '' }; words.push(t);
    }
    if (words.length) out.push({ words, ...first });
  }
  return { loose: out, all: norm(document.body.textContent) };
};

export async function probeLayout(browser, url, { prof = 'desktop', width, isCopy = false, fontSwaps = {} } = {}) {
  const base = PROFILES[prof].context;
  const ctx = await browser.newContext({ ...base, viewport: { width: width || base.viewport.width, height: base.viewport.height }, ignoreHTTPSErrors: true });
  if (isCopy) await copyOnly(ctx);
  // The live page in the copy's substitute fonts (lib.mjs fontSwapsFor): a substitute's taller lines made Mei Wen
  // See's intro read as a different size (Nov 29 showcase re-run).
  if (!isCopy) await routeFontSwaps(ctx, fontSwaps);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  try {
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await addStyle(page, 'html,body{scroll-behavior:auto!important}');
    // Through the page once so lazy pictures load and entrance animations finish, then back to the top (sticky headers
    // and scroll-shrunk headers measured as a visitor first sees them).
    const vh = await page.evaluate(() => innerHeight);
    // (To the page's end as it is by then: SoccerMaxx's live phone page grows from 5,770 to 7,160 pixels as its parts come
    // in, the walk ended where the page had first ended, and the row above the footer was measured before its slideshow
    // had started, twice as tall: "the footer sits 250 px off", three copies running, 2026-12-27. A page that goes on
    // growing is left at three times its first length. PRESERVE_OFF=layoutWalkGrows)
    const tall = () => page.evaluate(() => document.documentElement.scrollHeight), H0 = await tall(), grows = !ruleOff('layoutWalkGrows');
    let far = 0;  // how far down the page the walk came
    const walk = async (H0) => { for (let y = 0, H = H0; y < H; y += Math.round(vh * 0.7)) { far = Math.max(far, await page.evaluate((y) => { scrollTo({ top: y, behavior: 'instant' }); return scrollY; }, y)); await sleep(250); if (grows) H = Math.max(H, Math.min(await tall(), H0 * 3)); }
      await page.evaluate(() => scrollTo(0, 0)); await sleep(1500); };
    await walk(H0);
    if (!isCopy) {
      await page.evaluate(markPromos).catch(() => 0);
      await hideOverlays(page).catch(() => {});
      await page.evaluate(settleScaledText).catch(() => 0);
      await sleep(300);
      // A page its own pop-up held still was never walked: nothing below the first screen had come in when it was
      // measured. Little Big Bikes' phone page stood behind a holiday notice, its row of articles 295 px tall where a
      // visitor who shuts the notice sees 755, and a right copy was held for that and for two texts (2026-12-28). With
      // the pop-up gone the page is walked now. Not on Squarespace. PRESERVE_OFF=layoutWalkFreed
      if (otherPlatform() && !ruleOff('layoutWalkFreed') && far < vh / 2 && await tall() > vh * 1.5) await walk(await tall());
    }
    if (process.env.PV_DEBUG_LAYOUT_PAINT) await page.evaluate(() => { window.__pvKeepPaint = 1; });
    const m = await page.evaluate(measure);
    if (otherPlatform() && !ruleOff('rowStarts')) {
      if (ruleOff('rowsSelfPlaying')) await page.evaluate(() => { window.__pvRowsAll = 1; }).catch(() => {});
      const one = await page.evaluate(rowStarts).catch(() => []); await sleep(2500);
      const two = new Map((await page.evaluate(rowStarts).catch(() => [])).map((x) => [x.key, x.first]));
      m.rows = one.filter((x) => x.first && two.get(x.key) === x.first);
    }
    if (otherPlatform() && !ruleOff('dotsDoubled')) m.dots = await page.evaluate(dotRows).catch(() => null);
    if (otherPlatform() && !ruleOff('leftOverParts')) m.words = await page.evaluate(looseWords).catch(() => null);
    if (!isCopy) {
      const drawn = await framesDrawn(page); let i = 0;
      for (const b of Object.values(m.blocks)) for (const f of b.frames || []) f.drawn = drawn[i++] ?? null;
    }
    return m;
  } catch (e) { return { error: String(e.message).split('\n')[0].slice(0, 200) }; }
  finally { await ctx.close(); }
}

// Limits (tuned on check-cases.json with score-check.mjs --add-layout).
export const LIMITS = {
  size: 0.15, sizePx: 24,        // a block's width or height off by more than this share and these pixels
  move: 0.12, movePx: 40,        // its place in its section, as a share of the section's size
  pic: 0.2, picPx: 24,           // its largest picture
  lines: 1,                      // more than this many lines more or fewer (and at least a quarter of them)
  overlap: 0.15,                 // share of the smaller block newly covered (or no longer covered)
  spill: 24,                     // px past the window's edge, beyond what the live page does
  frame: 0.2,                    // a frame's stand-in size off by more than this share
  minBlock: 40,                  // blocks smaller than this (either side) are not size-checked
};

export const CODES = ['part-size-differs', 'part-moved', 'picture-size-differs', 'text-wraps-differently', 'parts-overlap-differently', 'part-cut-off', 'frame-missing', 'frame-size-differs', 'row-starts-elsewhere', 'left-over-part'];


export function compareLayout(live, copy, { label = '', codes = null } = {}) {
  const out = Object.fromEntries(CODES.map((c) => [c, []]));
  if (!live || !copy || live.error || copy.error) return out;
  const L = LIMITS;
  const off = (a, b, share, px) => Math.abs(a - b) > Math.max(px, share * Math.max(a, b));
  const at = (k, b) => ({ blockId: k.replace(/#\d+$/, ''), label: b?.label || '', pageY: b?.box?.y });
  const where = label ? `${label}: ` : '';
  const secs = (m, k) => m.blocks[k];
  // Only where the same items stand in both rows and each row holds the other's first one once: a list the store
  // shuffles or has changed since has no first item to compare.
  const once = (r, n) => r.names.filter((x) => x === n).length === 1;
  for (const l of live.rows || []) {
    const c = (copy.rows || []).find((x) => x.key === l.key); if (!c || c.first === l.first || !once(c, l.first) || !once(l, c.first)) continue;
    const li = l.names.filter((x) => c.names.includes(x)), ci = c.names.filter((x) => l.names.includes(x));
    if (li.length < l.names.length * 0.8 || li.join('|') !== ci.join('|')) continue;
    out['row-starts-elsewhere'].push({ at: { blockId: l.key.replace(/#\d+$/, ''), label: l.label, pageY: l.y }, detail: `${where}a row starts at “${c.label}” in the Preserve and at “${l.label}” on the live page` });
  }
  // A part outside the page's own whose words the live page holds nowhere, shown or hidden: "Protected by hCaptcha" at
  // the foot of Mycurestore's phone copy, put in while the page was being recorded (Shopify, 2026-12-27). Only seen by
  // eye before. Other platforms. PRESERVE_OFF=leftOverParts
  if (live.words && copy.words && live.words.all.length > 200) for (const p of copy.words.loose) {
    // (Most of its words, that is: "Privacy" and "Terms" under it stand in the page's footer as well.)
    const gone = p.words.filter((t) => !live.words.all.includes(t)), len = (l) => l.join('').length;
    if (len(gone) < 8 || len(gone) < len(p.words) / 2) continue;
    out['left-over-part'].push({ at: { blockId: p.id, label: gone[0].slice(0, 60), pageY: p.y }, detail: `${where}“${gone.slice(0, 2).join(' ').slice(0, 60)}” shows in the Preserve and not on the live page` });
  }
  // A row of dots that stands twice over: DLG International Trading's best sellers had 22 dots for 11, the old ones put
  // back beside the redrawn ones, and the check passed it (Shopify, 2026-12-28). Exactly twice, with the same names in
  // the same order both times over: a slideshow with more or fewer pages is not this. PRESERVE_OFF=dotsDoubled
  for (const l of live.dots || []) {
    const c = (copy.dots || []).find((x) => x.key === l.key), n = l.names.length; if (!c || c.names.length !== 2 * n) continue;
    if (!l.names.every((x, i) => c.names[i] === x && c.names[i + n] === x)) continue;
    out['left-over-part'].push({ at: { blockId: l.key.replace(/#\d+$/, ''), label: 'slideshow dots', pageY: c.y }, detail: `${where}a slideshow's row of ${n} dots shows twice in the Preserve` });
  }
  // Sections where some words differ (contact details we replace, live edits): rows there size around other words.
  const reworded = new Set();
  for (const [k, lb] of Object.entries(live.blocks)) { const cb = copy.blocks[k]; if (cb && lb.leaf && lb.th !== cb.th) { reworded.add(lb.sec); } }
  for (const [k, lb] of Object.entries(live.blocks)) {
    const cb = copy.blocks[k];
    if (!cb) continue; // a block the copy doesn't have shows up in the pixel and content checks
    // Different words (contact details we replace, a price or date that changed on the live site) size a block
    // differently for a good reason: only its place is compared.
    const sameText = lb.th === cb.th && !reworded.has(lb.leaf ? lb.sec : k);
    const name = lb.label ? `“${lb.label.slice(0, 40)}”` : k.replace(/#\d+$/, '');
    const big = lb.leaf ? Math.min(lb.box.w, lb.box.h, cb.box.w, cb.box.h) >= L.minBlock : !lb.edge && !k.startsWith('el:');
    // (A self-playing slideshow whose box takes each slide's own height is as tall as the slide each page was on when it was
    // measured: Dos Foxes' phone hero, 517 on its first slide and 378 on its third, on both pages; Shopify held-back
    // stores, 2026-12-30. A difference its own turns make says nothing. Other platforms. PRESERVE_OFF=sizeByTurn)
    const byTurn = cb.turnH && otherPlatform() && !ruleOff('sizeByTurn') && Math.abs(lb.box.h - cb.box.h) <= cb.turnH + L.sizePx;
    if (big && sameText && (off(lb.box.w, cb.box.w, L.size, L.sizePx) || (!byTurn && off(lb.box.h, cb.box.h, L.size, L.sizePx))))
      out['part-size-differs'].push({ at: at(k, lb), leaf: lb.leaf, detail: `${where}${name} is ${cb.box.w}×${cb.box.h} px in the Preserve, ${lb.box.w}×${lb.box.h} on the live page` });
    if (!lb.leaf) continue;
    const ls = lb.sec && secs(live, lb.sec), cs = lb.sec && secs(copy, lb.sec);
    if (ls && cs && !lb.moves && !cb.moves && lb.rx != null && cb.rx != null && (Math.abs(lb.rx - cb.rx) > Math.max(L.movePx, L.move * ls.box.w) || Math.abs(lb.ry - cb.ry) > Math.max(L.movePx, L.move * ls.box.h)))
      out['part-moved'].push({ at: at(k, lb), detail: `${where}${name} sits ${Math.round(cb.rx - lb.rx)} px across, ${Math.round(cb.ry - lb.ry)} px down from where it is on the live page` });
    // In a part that travels by itself the edge of the window or of its holder cuts each picture at a different place
    // from moment to moment: Beachapalooza's gliding photo strip read as "249 px wide, 176 on the live page" for
    // pictures that are 347 px on both (2026-12-15). There the pictures' whole sizes are compared.
    const gl = (lb.moves || cb.moves) && lb.picsFull && cb.picsFull;
    // Pictures in a strip gliding inside the part: where none of the part's other pictures is larger, the largest of
    // the strip's pictures is compared, whichever of them is showing now.
    const ar = (x) => (x ? x[0] * x[1] : 0), inner = (b) => b.picsGlide && ar(b.picsGlide[0]) >= ar(b.picsFull?.[0]);
    const gi = !gl && inner(lb) && inner(cb);
    const lp = gi ? lb.picsGlide[0] : gl ? lb.picsFull[0] : lb.pics?.[0], cp = gi ? cb.picsGlide[0] : gl ? cb.picsFull[0] : cb.pics?.[0];
    // A strip whose pictures load only as they glide into the window has, at any moment, some of them not drawn yet:
    // the largest one drawn on the live page was a 370 px word mark while the copy, every picture in it loaded, had a
    // 150 px badge that is larger by area, and the same strip read as "150×150 px, 370×42 on the live page" (Hikeep's
    // scrolling text strip, four copies running, Shopify round 5, 2026-12-26). In a gliding strip the largest picture
    // of one side only has to be among the other side's.
    const same = (a, c) => !off(a[0], c[0], L.pic, L.picPx) && !off(a[1], c[1], L.pic, L.picPx);
    // PRESERVE_OFF=picGlideAmong
    const among = !ruleOff('picGlideAmong') && gi && lp && cp && ((cb.picsGlideAll || []).some((x) => same(lp, x)) || (lb.picsGlideAll || []).some((x) => same(cp, x)));
    // The strip may also be standing still on one side at the moment it is read (a store's strip that only runs while
    // it is in the window; ours runs always): that side then has no strip sizes at all and its largest picture is the
    // one that happens to be drawn. Its whole size only has to be among the running side's (the same strip, a copy
    // later: every picture of it loaded in the copy, two of four on the live page). PRESERVE_OFF=picGlideOneSide
    const whole = (a) => [a[2] ?? a[0], a[3] ?? a[1]];
    const oneSide = !ruleOff('picGlideOneSide') && !gl && !gi && lp && cp && ((inner(cb) && !lb.picsGlide && cb.picsGlideAll.some((x) => same(whole(lp), x))) || (inner(lb) && !cb.picsGlide && lb.picsGlideAll.some((x) => same(whole(cp), x))));
    // A picture in a row that runs past the side of the window is cut there, and how much of it shows depends on
    // where the row stands and which of its pictures are drawn: Hikeep's blog row on a phone had its first picture
    // not yet drawn on the live page, the next one showed 65 px at the window's edge, and the row read as "289×216
    // px, 65×216 on the live page" for pictures that are 289×216 on both (the same copy). Where the window's side
    // cuts the picture compared on the side that shows fewer pictures, the two are compared whole. (A row with the
    // same pictures showing that stands at another place is still compared as it shows.)
    // PRESERVE_OFF=picEdgeWhole
    // A row that steps along on a timer shows other pictures at each moment: the largest logo in Guests on Earth's row
    // was 100x76 in the copy and 130x36 on the live page, both of them in the row at those sizes on both sides
    // (Shopify, 2026-12-27). In a row the copy plays by itself it is enough that each side's largest is among the
    // other's. Other platforms. PRESERVE_OFF=picRowTurn
    const has = (l, x) => (l || []).some((y) => same(whole(x), y));
    const turns = otherPlatform() && !ruleOff('picRowTurn') && lp && cp && has(cb.picsTurn, cp) && has(cb.picsTurn, lp) && has(lb.picsEvery, cp);
    const fewer = lp && cp && ((lp[4] && !cp[4] && lb.picsN < cb.picsN) || (cp[4] && !lp[4] && cb.picsN < lb.picsN));
    const edge = !ruleOff('picEdgeWhole') && !gi && !gl && fewer && lp[2] && cp[2] && same([lp[2], lp[3]], [cp[2], cp[3]]);
    if (lp && cp && !among && !oneSide && !edge && !turns && !(lb.frames?.length) && !lb.picUnknown && !cb.picUnknown && !((lb.picWaits || cb.picWaits) && !ruleOff('picNotArrived')) && (off(lp[0], cp[0], L.pic, L.picPx) || off(lp[1], cp[1], L.pic, L.picPx)))
      out['picture-size-differs'].push({ at: at(k, lb), detail: `${where}a picture in ${name} is ${cp[0]}×${cp[1]} px, ${lp[0]}×${lp[1]} on the live page` });
    // Lines that had not faded in yet when the live page was measured are lines all the same: a film page's list, whose
    // lines come in one after another, read as 10 lines on the live page and 15 in the copy, and has 15 on both
    // (2026-12-30). PRESERVE_OFF=linesStillFading
    const fading = lb.linesFaint && !ruleOff('linesStillFading') && Math.abs(lb.lines + lb.linesFaint - cb.lines - (cb.linesFaint || 0)) <= L.lines;
    // Letters that dance up and down, each in its own time, stand at as many heights as there are letters: a heading of
    // three lines read as 10 lines in the copy and eight on the live page (2026-12-30). With each letter back on its
    // line the count is the text's own. PRESERVE_OFF=linesDancing
    const own = (x) => (!ruleOff('linesDancing') && x.linesRest) || x.lines, ln = own(lb), cn = own(cb);
    if (sameText && !fading && !lb.code && !lb.clipped && !cb.clipped && ln >= 2 && cn >= 1 && Math.abs(ln - cn) > L.lines && Math.abs(ln - cn) >= ln / 4)
      out['text-wraps-differently'].push({ at: at(k, lb), detail: `${where}${name} takes ${cn} lines in the Preserve, ${ln} on the live page` });
    if ((cb.spill || 0) - (lb.spill || 0) > L.spill)
      out['part-cut-off'].push({ at: at(k, lb), detail: `${where}${name} runs ${cb.spill} px past the edge of the window` });
    (lb.frames || []).forEach((f, i) => {
      if (f.drawn === false) return; // didn't draw on the live page either
      const c = cb.frames?.[i];
      if (!c || c.blank) out['frame-missing'].push({ at: at(k, lb), detail: `${where}an embedded ${f.w}×${f.h} part in ${name} (a form, booking or map widget) is ${c ? 'an empty box' : 'missing'} in the Preserve` });
      else if (off(f.w, c.w, L.frame, 24) || off(f.h, c.h, L.frame, 24)) out['frame-size-differs'].push({ at: at(k, lb), detail: `${where}an embedded part in ${name} is ${c.w}×${c.h} px, ${f.w}×${f.h} on the live page` });
    });
  }
  for (const pair of new Set([...Object.keys(live.overlaps), ...Object.keys(copy.overlaps)])) {
    const [a, b] = pair.split('|');
    if (!live.blocks[a] || !live.blocks[b] || !copy.blocks[a] || !copy.blocks[b]) continue;
    // A block that draws nothing on one side (text not yet faded in on the live page) can't be compared.
    if (![live.blocks[a], live.blocks[b], copy.blocks[a], copy.blocks[b]].every((x) => x.ink)) continue;
    const l = live.overlaps[pair] || 0, c = copy.overlaps[pair] || 0;
    // Newly overlapping (they don't touch on the live page), or no longer overlapping (they clearly did).
    // Or text that sat wholly on a backdrop (a color block, a shape) now running off it (Minaa B at laptop widths).
    const offBackdrop = l >= 0.97 && c <= l - 0.03;
    if (!(l < 0.03 && c >= L.overlap) && !(c < 0.03 && l >= L.overlap) && !offBackdrop) continue;
    const n = (k) => (live.blocks[k].label ? `“${live.blocks[k].label.slice(0, 30)}”` : k);
    out['parts-overlap-differently'].push({ at: at(a, live.blocks[a]), detail: offBackdrop ? `${where}${n(a)} and ${n(b)} no longer line up: part of one runs off the other (${Math.round((l - c) * 100)}% of it)` : c > l ? `${where}${n(a)} and ${n(b)} run into each other in the Preserve (not on the live page)` : `${where}${n(a)} and ${n(b)} overlap on the live page, not in the Preserve` });
  }
  if (codes) for (const c of CODES) if (!codes.includes(c)) out[c] = [];
  return out;
}
