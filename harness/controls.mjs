// Every control a visitor can press, found on the page rather than from a list of widgets we already know: arrows, dots,
// play and next buttons, inside the page and inside the frames third-party widgets draw in. Each is pressed on the live
// page and on the copy, and the part around it is pictured as it moves, so the check sees what a visitor sees when they
// click (Jeremy's Vative spot check, 2026-12-11: half of his catches came from clicking — Elfsight reviews arrows that
// did nothing (BabyEase, Tortacos, Adaptive), Add to cart with no preview note (BLS), a gallery reel whose pictures
// shrank to strips while sliding (Spartan), slide dots missing on the phone (Eddie Rocket's), carousel arrows drawn
// thinner (Canberra). behavior.mjs's arrow test only knows rows the browser scrolls sideways, and only off Squarespace.)
//
// probeControls(browser, url, prof, { isCopy }) -> {
//   controls: { key: { kind, label, at, box, style, reacted, gap, idle } }   key = <frame block>|<block>|<kind>|<n>
//   counts:   { '<frame block>|<block>|<kind>': n }                         how many of each kind each part has
//   buy:      [{ label, at, note }]                                          copy only: buy buttons and whether the
//                                                                             preview note answered a press
// }
// compareControls(live, copy, prof) -> { code: [{ at, detail }] }
import { PNG } from 'pngjs';
import { intoView, PROFILES, sleep, markPromos, hideOverlays, copyOnly, addStyle, gotoSteady, parkPointer, otherPlatform } from './lib.mjs';
import { ANCHOR } from './check.mjs';
import { ruleOff } from './rules.mjs';
import { MUSIC_PLAYER } from './embed-still.mjs';

const MAX_CLICKS = 12;          // controls pressed per page and layout, top to bottom, at most two of a kind per part
const PX = 48;                  // a pixel counts as changed past this sum of channel differences (behavior.mjs's)
export const CONTROL_REACT = 0.04;   // share of the part that must change after a press, beyond what it does by itself
export const PRESS_REACT = 0.05;     // share of the window that must change after pressing a plain part
export const SPOT_REACT = 0.01;      // the same for a spot on a photo, which changes one card beside it
export const GAP_MORE = 0.12;        // extra share of the part left as bare background mid-move that reads as "strips"
const MAX_PRESSES = 4;          // plain pressable parts tried per page and layout (after the named controls), two per part of the page
const MAX_TABS = 10;            // tabs of marked rows of tabs, per page and layout
const TIMES = [150, 400, 800, 1600]; // ms after the press the part is pictured
const BUY = /\b(add to (cart|bag|basket)|buy( it)? now|purchase|checkout|book now|reserve|(choose|select) options|quick ?(add|buy|shop|look|view))\b/i;
const NOTE = /viewing a snapshot of how this page|interactive replica of a real website|preview copy of the site/i;

// One of a set (a slideshow's dots or labels, a row of tabs) where the site marks exactly one as the current one: whether
// the mark is on this one (1) or on another (0); null where there is no such set. In the page.
export const markedOne = (e, named) => {
  const on = (x) => x.matches('[aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-pressed="true"]') || /(^|[\s_-])(active|current|selected)(\s|$)/i.test(String(x.className?.baseVal ?? x.className ?? ''));
  for (let x = e, d = 0; x && d < 3; x = x.parentElement, d++) {
    const set = [...(x.parentElement?.children || [])].filter((q) => q.tagName === x.tagName && q.getBoundingClientRect().width > 0);
    if (set.length < 2) continue;
    const lit = set.filter((q) => on(q) || (d && [...q.querySelectorAll(e.tagName)].some(on)));
    // The one that looks lit counts before the one named so: a row's player in the copy moves the look and leaves the
    // name where it was saved (Fiesta Factory's dots, right in every press and reported; 2026-12-30).
    if (lit.length === 1 && set.length > 2) {
      const look = (q) => { const c = getComputedStyle(q), r = q.getBoundingClientRect(); return [c.backgroundColor, c.opacity, c.borderTopColor, c.color, Math.round(r.width / 2), Math.round(r.height / 2)].join('|'); }, L = set.map(look);
      const odd = set.filter((q, i) => L.filter((y) => y === L[i]).length === 1); if (odd.length === 1 && new Set(L).size === 2) lit[0] = odd[0];
    }
    if (lit.length === 1) return named ? set.map((q) => (q.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 20)).join('/').slice(0, 120) || `${set.length} of them` : lit[0] === x ? 1 : 0;
  }
  return null;
};
// Whether the pressed one takes the mark and keeps it for half of `ms`. Sharge's copy lit the right label for 0.6 s and
// went on to the next slide's. `before` is what markedOne said ahead of the press; nothing is said unless the mark was on
// another then. A copy that fails is pressed once more: a slideshow that plays by itself can go on in that very moment.
const markBefore = (h) => (ruleOff('pressTakesMark') || !otherPlatform() ? null : h.evaluate(markedOne).catch(() => null));
async function takesMark(h, before, ms, isCopy) {
  if (before !== 0) { await sleep(ms); return undefined; }
  const keeps = async (ms) => { let own = 0, all = 0, t = Date.now(); const t0 = t;
    do { await sleep(100); const m = await h.evaluate(markedOne).catch(() => null), n = Date.now(); if (m != null) { all += n - t; if (m === 1) own += n - t; } t = n; } while (t - t0 < ms);
    return all ? +(own >= all / 2) : null; };
  let took = await keeps(ms);
  if (took === 0 && isCopy) { await h.click({ timeout: 3000, force: true }).catch(() => {}); took = await keeps(2000); }
  return took == null ? undefined : { took, set: await h.evaluate(markedOne, true).catch(() => null) };
}
// Run in the page: of these dots (their data-pv-ctl), the one whose class is unlike all the others', which agree.
const oddDot = (ns) => {
  const l = ns.map((n) => [n, document.querySelector(`[data-pv-ctl="${n}"]`)]).filter((x) => x[1]).map(([n, e]) => [n, String(e.className.baseVal ?? e.className).split(/\s+/).filter(Boolean).sort().join(' ')]);
  if (l.length < 3) return null;
  const odd = l.filter((x) => l.filter((y) => y[1] === x[1]).length === 1), rest = new Set(l.filter((x) => x !== odd[0]).map((x) => x[1]));
  return odd.length === 1 && rest.size === 1 ? odd[0][0] : null;
};
const shot = async (page) => PNG.sync.read(await page.screenshot({ scale: 'css' }));
function changed(a, b, r) {
  let n = 0, c = 0;
  for (let y = Math.max(0, r.y); y < Math.min(a.height, b.height, r.y + r.h); y += 2)
    for (let x = Math.max(0, r.x); x < Math.min(a.width, b.width, r.x + r.w); x += 2) {
      const i = (y * a.width + x) * 4, j = (y * b.width + x) * 4;
      n++; if (Math.abs(a.data[i] - b.data[j]) + Math.abs(a.data[i + 1] - b.data[j + 1]) + Math.abs(a.data[i + 2] - b.data[j + 2]) > PX) c++;
    }
  return n ? c / n : 0;
}
// Share of the part that is bare background: the colour of its corners, where a slide's picture doesn't reach. A row
// whose pictures shrink to strips while it moves shows far more of it mid-move than the live row does.
function bare(a, r, grounds = null) {
  const px = (x, y) => { const i = (Math.min(a.height - 1, Math.max(0, y)) * a.width + Math.min(a.width - 1, Math.max(0, x))) * 4; return [a.data[i], a.data[i + 1], a.data[i + 2]]; };
  const cs = [px(r.x + 2, r.y + 2), px(r.x + r.w - 3, r.y + 2), px(r.x + 2, r.y + r.h - 3), px(r.x + r.w - 3, r.y + r.h - 3)];
  const bg = [0, 1, 2].map((k) => cs.map((c) => c[k]).sort((p, q) => p - q)[1]);
  // Bare background shows at the corners themselves: where fewer than three of the four are that colour, the corners
  // are pictures (one slide gliding out as the next glides in, each reaching its edge), and whatever in them happens
  // to share a corner's colour is not a gap. Primitive Skate's hero read "62% bare mid-move" for a dark slide arriving
  // beside a photograph, in a copy that glides just as the live page does. PRESERVE_OFF=bareCornersAgree
  if (!ruleOff('bareCornersAgree') && cs.filter((c) => Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) <= PX).length < 3) return 0;
  // And it is a colour the page paints there itself: a slide whose picture is black to its edges fills three corners as it
  // glides through, and Burnside's hero read "41% bare mid-move" in a copy that shows every picture all the way
  // (Shopify held-back stores, 2026-12-30). PRESERVE_OFF=gapOwnGround
  if (grounds && !grounds.some((g) => Math.abs(g[0] - bg[0]) + Math.abs(g[1] - bg[1]) + Math.abs(g[2] - bg[2]) <= PX)) return 0;
  let n = 0, c = 0;
  for (let y = Math.max(0, r.y); y < Math.min(a.height, r.y + r.h); y += 3)
    for (let x = Math.max(0, r.x); x < Math.min(a.width, r.x + r.w); x += 3) {
      const i = (y * a.width + x) * 4; n++;
      if (Math.abs(a.data[i] - bg[0]) + Math.abs(a.data[i + 1] - bg[1]) + Math.abs(a.data[i + 2] - bg[2]) <= PX) c++;
    }
  return n ? c / n : 0;
}
const r3 = (v) => +v.toFixed(3);

// Runs in each frame: marks the controls it finds and the part (widget) each one moves, and describes them.
const FIND = (start) => {
  const ARROW = /\b(arrow|next|prev|previous|forward|backward|chevron|carousel__arrow|slick-(next|prev)|swiper-button|flickity-prev-next|splide__arrow|glide__arrow)/i;
  const DOT = /\b(dot|dots|bullet|pagination|pager|indicator|slick-dots|swiper-pagination-bullet|flickity-page-dot|splide__pagination__page)/i;
  const PLAY = /\b(play|pause|mute|unmute|volume|fullscreen|full-screen)\b/i;
  const words = (e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.className?.baseVal ?? e.className, e.getAttribute('data-test'), e.id].filter(Boolean).join(' ');
  const out = []; let n = start;
  for (const e of document.querySelectorAll('button, [role="button"], a[href="#"], a[href^="javascript"], [aria-label], [class*="arrow" i], [class*="next" i], [class*="prev" i], [class*="dot" i], [class*="bullet" i], [class*="pagination" i] > *')) {
    if (e.dataset.pvCtl != null) continue;
    const r = e.getBoundingClientRect(), buy = BUYX.test((e.textContent || '').trim().slice(0, 40));
    if (r.width < 6 || r.height < 6 || r.width > (buy ? 700 : 200) || r.height > (buy ? 120 : 200)) continue;
    const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') continue;
    const rest = +s.opacity < 0.05; if (rest && !window.__pvRestToo) continue;
    if (e.closest(`header, #header, .header, nav, footer, ${buy ? '' : 'form, '}[class*="cookie" i], [class*="announcement" i], .sqs-announcement-bar, [data-pv-promo]`)) continue;
    if (e.parentElement?.closest('[data-pv-ctl]')) continue;   // the button, not the arrow drawn inside it
    // A map's own buttons (zoom, full screen, the map's kind) are part of the map, which a copy shows as it stood: the
    // live map opens over the whole window on "Toggle fullscreen view" and the copy's does not, and Portsmouth Golf
    // Centre's copy was held for that button alone (Webflow working set, 2026-12-23). PRESERVE_OFF=mapControls.
    if (!window.__pvMapCtl && e.closest('.gm-style, .mapboxgl-map, .maplibregl-map, .leaflet-container')) continue;
    if (e.querySelector('button, [role="button"], a[href]')) continue;   // a wrapper around the buttons, not one
    // An arrow drawn beside the words of a link to another page is the link's own mark, not a control ("Learn More ->"):
    // on the live page a press starts the link's hover move, in the copy it shows the note, and Zalcore's seven card
    // links read as arrows that do nothing (Webflow baseline, 2026-12-21).
    // So is an arrow picture laid over a card that is one link, words or none (dgdm.fr's article cards), unless it is a button.
    const link = !buy && e.parentElement?.closest('a[href]');
    if (link && !/^(#|javascript:|$)/.test(link.getAttribute('href') || '') && ((link.textContent || '').trim().length > (e.textContent || '').trim().length || !e.matches('button, [role="button"], [tabindex]'))) continue;
    // A link to another page drawn with an arrow mark of its own ("All articles" with class icon-top-right-arrow) is
    // no slide arrow either: on the live page the site's router swaps the whole page in on a press, which read as the
    // part moving 99%, while the copy shows its note, and Anduril was held for it (custom-built sites, round 9,
    // 2026-12-25). Only a link whose own words are not next / previous. PRESERVE_OFF=arrowLinkWords
    if (!buy && !window.__pvArrowLinkOk && e.matches('a[href]') && !/^(#|javascript:|$)/.test(e.getAttribute('href') || '')) {
      const say = (e.textContent || '').trim().replace(/\s+/g, ' ');
      if (/[a-z]{3}/i.test(say) && !/^(next|prev(ious)?|forward|back(ward)?)\b/i.test(say)) continue;
    }
    // A slide is not an arrow for standing beside the one that shows: Swiper names the two next to it
    // "swiper-slide-prev" and "swiper-slide-next", and which picture that is depends on the moment. Sharge's row of press
    // logos was held for "arrows of another size" (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=slidesNotArrows
    const w = window.__pvSlideNames ? words(e) : words(e).replace(/(^|\s)(swiper-slide|splide__slide|glide__slide|slick-slide)[\w-]*/g, ' '), text = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    // "prev" is also short for "preview": a review app's stars badge (jdgm-prev-badge, which opens the product's
    // reviews) and a "frame-preview-link" were read as previous-slide arrows, and the copy, where they show the
    // snapshot note or open their window as recorded, was held for an arrow that does nothing (Landmark Project,
    // Lindsay Letters, 2026-12-21).
    const named = ARROW.test(w) && !/preview|review|rating|badge|\bstars?\b/i.test(w);
    // A dot can be named only by what it says to a screen reader ("Load slide 1 of 2", "Go to slide 3"): Opro
    // Mouthguards' were pressed as plain buttons, so the rule for the lit dot below never reached them and the
    // copy was held for the dot of the slide already on show (2026-12-22).
    const says = /\b(go to |load |show |view )?slide \d+( of \d+)?\b/i.test(text) || /\b(go to |load |show |view )?slide \d+( of \d+)?\b/i.test(e.getAttribute('aria-label') || '');
    // An arrow whose words hold both sides (Flickity's shared class "flickity-prev-next-button" on its "next" arrow) goes
    // to the side its label, or else its own class word, says: Bridgewater's next arrows were read as previous ones, so
    // the check compared each with the copy's previous arrow and pressed it as one (custom-built sites, round 7,
    // 2026-12-24); the copy's capture already reads them so (arrowBothSides). PRESERVE_OFF=arrowBothSidesCheck
    let back = /prev|back|left/i.test(w);
    if (back && /next|forward|right/i.test(w) && !window.__pvNoArrowBoth) {
      const lab = `${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''}`, cls = ` ${String(e.getAttribute('class') || '').toLowerCase()} `;
      const lb = /prev|back|left/i.test(lab), ln = /\bnext\b|forward|right/i.test(lab), cb = / (prev|previous|left|back) /.test(cls), cn = / (next|right|forward) /.test(cls);
      if (lb !== ln) back = lb; else if (cb !== cn) back = cb;
    }
    const kind = BUYX.test(text) ? 'buy' : named || /^[‹›<>←→]$/.test(text) ? (back ? 'prev' : 'next') : DOT.test(w) || says ? 'dot' : PLAY.test(w) ? 'play' : null;
    if (!kind) continue;
    // An arrow the page fades away while there is nowhere to go on its side: noted, not judged (see "resting" below).
    if (rest) { if (kind === 'prev' || kind === 'next') { const q = window.__preserveAnchor ? window.__preserveAnchor(e) : { blockId: 'frame' }; (window.__pvResting = window.__pvResting || []).push([e.closest('section[data-section-id]')?.getAttribute('data-section-id') || q.blockId, kind]); } continue; }
    // A dot drawn alone is an ornament, not a slide's dot: nothing a visitor would press (no button, link, role,
    // label or pointer cursor) and no other dot beside it. Ravetree's labels are underlined with a line that ends in a
    // 6 px dot (class "divider-element dot") which glides along as the label scrolls in; pressing it "moved 5% of
    // the live page, nothing in the copy" and the copy was held for that alone (second Webflow clean test,
    // 2026-12-26). PRESERVE_OFF=loneDot
    if (kind === 'dot' && !window.__pvLoneDot && !says && !e.matches('button, a, [role], [aria-label], [tabindex], [onclick]') && s.cursor !== 'pointer') {
      const cls = String(e.getAttribute('class') || ''), sibs = e.parentElement ? [...e.parentElement.children].filter((x) => x !== e && x.tagName === e.tagName && String(x.getAttribute('class') || '').split(/\s+/)[0] === cls.split(/\s+/)[0]) : [];
      if (!sibs.length) continue;
    }
    // A dot on a card that is pressed as a whole is the card's ornament: a ticket shop marks "3 left" with a dot and the
    // level with three, 144 of them on one page, each with the hand its card gives it. Pressed, the card opens, and the
    // copy was held for "pressing a dot does nothing" though its cards open as well (2026-12-30). Nothing of its own
    // to press (no button, link, role or label), and the outermost box that gives it the hand holds a picture or a
    // line of words and is no slideshow. PRESERVE_OFF=dotOnCard
    if (kind === 'dot' && !window.__pvDotOnCard && !says && s.cursor === 'pointer' && !e.matches('button, a, [role], [aria-label], [tabindex], [onclick]')) {
      let card = e; while (card.parentElement && card.parentElement !== document.body && getComputedStyle(card.parentElement).cursor === 'pointer') card = card.parentElement;
      if (card !== e && !card.closest('[class*="slide" i], [class*="slick" i], [class*="swiper" i], [class*="carousel" i], [class*="gallery" i]') && (card.querySelector('img, picture, video') || card.textContent.trim().length > 20)) continue;
    }
    // A slideshow's own pause button stops what moves: there is nothing to see happen after the press, and what the
    // pictures did show on the live page was the slideshow's next step falling into them, 61% of the window, against
    // a copy that happened to rest (Opro Mouthguards' "Pause slideshow", held by this alone, 2026-12-22). Not judged
    // by pictures. A film's play button still is.
    if (kind === 'play' && /pause/i.test(w + ' ' + text) && /slide-?show|slider|carousel|autoplay|rotat/i.test(w + ' ' + text)) continue;
    // The part the control moves: the nearest box around it big enough to hold a row of pictures.
    let part = e.parentElement;
    while (part && part !== document.body) { const q = part.getBoundingClientRect(); if (q.width >= 200 && q.height >= 100 && q.width * q.height >= 4 * r.width * r.height) break; part = part.parentElement; }
    if (!part || part === document.body) part = e.parentElement;
    e.dataset.pvCtl = n; part.dataset.pvCpart = part.dataset.pvCpart || n;
    // How the control is drawn: the box and the first line or shape inside it (arrows are usually an svg stroke).
    // An svg line is drawn as thick as its stroke times the svg's scale (its size over its viewBox), so both are kept.
    const shapes = [...e.querySelectorAll('path, line, polyline, polygon')], stroked = shapes.find((x) => getComputedStyle(x).stroke !== 'none');
    const g = stroked || shapes[0] || e.querySelector('svg') || e, gs = getComputedStyle(g), svg = e.querySelector('svg');
    const sr = svg?.getBoundingClientRect(), vb = svg?.viewBox?.baseVal, scale = sr && vb?.width ? sr.width / vb.width : 1;
    let op = 1; for (let a = e; a && a !== document.body; a = a.parentElement) op *= +getComputedStyle(a).opacity;
    const plays = (e) => { for (let a = e, i = 0; a && a !== document.body && i < 7; a = a.parentElement, i++) { const l = [...(a.matches('[data-pv-swiper],[data-pv-gal]') ? [a] : []), ...a.querySelectorAll('[data-pv-swiper],[data-pv-gal]')]; if (l.length) return l.some((x) => /"auto(play)?":[1-9]/.test((x.getAttribute('data-pv-gal') || '') + (x.getAttribute('data-pv-swiper') || ''))); } return false; };
    const style = { color: s.color, background: s.backgroundColor, w: Math.round(r.width), h: Math.round(r.height), stroke: gs.stroke, strokeWidth: +((parseFloat(gs.strokeWidth) || 0) * scale).toFixed(2), fill: gs.fill, opacity: +op.toFixed(2) };
    const at = window.__preserveAnchor ? window.__preserveAnchor(e) : { blockId: 'frame' };
    // Grouped by section, which the copy keeps as the live page has it (a list section's items get new ids in the copy).
    const group = e.closest('section[data-section-id]')?.getAttribute('data-section-id') || at.blockId;
    // A dot that is lit (the slide on show): pressing it moves nothing, on either page.
    const on = kind === 'dot' && (e.matches('[aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-pressed="true"]') || /(^|[\s_-])(active|current|selected)(\s|$)/i.test(String(e.className.baseVal ?? e.className)));
    out.push({ n, kind, group, label: (text || w).slice(0, 60), at, part: +part.dataset.pvCpart, y: r.top + scrollY, style, ...(on ? { on: 1 } : {}), ...(e.closest('[data-pv-tp]') || e.querySelector('[data-pv-tp]') ? { round: 1 } : {}), ...(/^(prev|next)$/.test(kind) && plays(e) ? { plays: 1 } : {}) });
    n++;
  }
  // Plain parts a visitor can press that no list names: anything the page gives a hand cursor that is not a link to
  // somewhere else (side tabs, cards that open a panel, an owner's own buttons made of divs). Found on the page
  // itself only, never inside a widget's frame. (Spot check 2, 2026-12-16: four side tabs opened panels on the live
  // site and did nothing in the copy, and the check passed it: gap row 218.)
  if (!window.__pvNoPress && window === window.top) {
    const A11Y = /\b(enable|open|show|turn on)\s+(the\s+)?accessibility\b|\baccessibility\s+(menu|tools?|options|widget|settings|mode|adjustments)\b|^\s*accessibility\s*$/i;
    const RISKY = /\b(submit|send|subscribe|sign ?(up|in)|log ?(in|out)|order|pay|delete|remove|download|share|print|call|email|accept|agree)\b/i;
    const vw = innerWidth, vh = innerHeight;
    // A heading over a shut part, which many themes open on a phone (a footer's "Shop", "Help"): the theme need not
    // give it a hand cursor, and it can hold a link. Three at most, in the footer too, and judged by whether the part
    // under it opens. Studio Swaai's three were dead in the copy and nothing said so (Shopify, 2026-12-27). Other
    // platforms. PRESERVE_OFF=foldedCheck
    const shut = (x) => { if (!x || !(x.textContent || '').trim()) return false; const c = getComputedStyle(x), r = x.getBoundingClientRect(); return c.display === 'none' || c.visibility === 'hidden' || r.height < 2; };
    let folds = 0;
    for (const e of document.querySelectorAll('body *')) {
      if (e.dataset.pvCtl != null || /^(INPUT|SELECT|TEXTAREA|LABEL|VIDEO|AUDIO|IFRAME|OPTION|SVG|PATH)$/i.test(e.tagName)) continue;
      if (!window.__pvMapCtl && e.closest('.gm-style, .mapboxgl-map, .maplibregl-map, .leaflet-container')) continue;   // a map's own buttons (see above)
      // Pressable by what it is (a button, a tab, a link to a place on this page) or by the hand cursor the page gives
      // it. A site that draws its own cursor shows none at all, so the cursor can't be the only sign.
      const named = e.matches('button, [role="button"], [role="tab"], summary, a[href^="#"]');
      const s = getComputedStyle(e), fold = !!window.__pvFold && folds < 3 && /^H[2-6]$/.test(e.tagName) && shut(e.nextElementSibling);
      if (!named && !fold && s.cursor !== 'pointer') continue;
      if (!named && !fold && e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer') continue;   // the whole pressable part, once
      if (!named && e.closest('button, [role="button"], [role="tab"], summary, a[href^="#"]')) continue;
      const r = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect();
      // A spot on a photo may take its press on a see-through label over a dot its holder draws. Robags' three, each
      // showing its own bag, were dead in the copy and this check passed it (Shopify, 2027-01-02). Such a label lies on a
      // holder of about its own size; real buttons that are see-through at rest wait for the pointer and are not meant.
      // Other platforms. PRESERVE_OFF=pressGlassCheck
      const spot = !!window.__pvSpots && !named && !fold && +s.opacity < 0.05 && s.visibility !== 'hidden' && r.width >= 8 && r.height >= 8 && r.width <= 80 && r.height <= 80 && q.width <= r.width + 24 && q.height <= r.height + 24 && e.parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      if (!spot && (r.width < 20 || r.height < 16 || r.width * r.height > 0.35 * vw * vh)) continue;
      if (s.visibility === 'hidden' || s.display === 'none' || (!spot && +s.opacity < 0.05)) continue;
      // A link to another page is not pressed. One to a place on this page is: it may open a panel (side tabs) or
      // jump there, and a press that moves the page is left out of the comparison when it is made.
      const leaves = (a) => { const h = a.getAttribute('href') || ''; return !(/^javascript/i.test(h) || h === '' || h[0] === '#'); };
      const a = e.closest('a[href]'); if (a && leaves(a)) continue;
      if (!fold && [...e.querySelectorAll('a[href]')].some(leaves)) continue;
      if (e.closest((fold ? '' : 'footer, ') + 'header, #header, .header, nav, form, [class*="cookie" i], [class*="announcement" i], .sqs-announcement-bar, [data-pv-promo], [data-pv-ctl]') || e.querySelector('[data-pv-ctl], video, iframe, input, select, textarea')) continue;
      const text = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), w = words(e);
      if (BUYX.test(text) || RISKY.test(text) || RISKY.test(e.getAttribute('aria-label') || '') || ARROW.test(w) || DOT.test(w) || PLAY.test(w)) continue;
      // An accessibility tool's own switch ("Enable Accessibility" at the top of Sweetgreen's page, outside its header,
      // custom-built held-back site, 2026-12-25) opens the tool's panel on the live page; the tool can't work in a copy
      // and is left out by design (floating app buttons, 2026-12-24), so its button doing nothing there is no miss.
      // PRESERVE_OFF=a11yToolControls
      if (!window.__pvA11yCtl && A11Y.test(text + ' ' + (e.getAttribute('aria-label') || ''))) continue;
      if (/pause/i.test(w + ' ' + text) && /slide-?show|slider|carousel|autoplay|rotat/i.test(w + ' ' + text)) continue;   // a slideshow's pause button: see above
      e.dataset.pvCtl = n; e.dataset.pvCpart = e.dataset.pvCpart || n;
      const at = window.__preserveAnchor ? window.__preserveAnchor(e) : { blockId: 'frame' };
      const group = e.closest('section[data-section-id]')?.getAttribute('data-section-id') || at.blockId;
      out.push({ n, kind: 'press', group, label: (text || w).slice(0, 60), at, part: +e.dataset.pvCpart, y: r.top + scrollY, style: null, ...(fold ? { fold: 1 } : {}), ...(spot ? { spot: 1 } : {}), ...(e.matches('[role="tab"]') && (e.closest('[role="tablist"]') || e.parentElement).querySelectorAll('[role="tab"]').length > 1 ? { tab: 1 } : {}) });
      n++; if (fold) folds++;
    }
  }
  return out;
};

async function open(browser, url, prof, isCopy) {
  const ctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true });
  if (isCopy) await copyOnly(ctx);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (!isCopy) { await page.evaluate(markPromos).catch(() => 0); await hideOverlays(page).catch(() => {}); }
  await addStyle(page, 'html,body{scroll-behavior:auto!important}');
  const vh = await page.evaluate(() => innerHeight), H = await page.evaluate(() => document.documentElement.scrollHeight);
  // Through the page once, slowly enough for widgets that load when scrolled near (Elfsight reviews, Tortacos), then
  // a moment for them to draw.
  for (let y = 0; y < H; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await sleep(400); }
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => scrollTo(0, 0)); await sleep(2000);
  return { ctx, page };
}

export { open as openForControls, FIND };

// What a thin strip shows (a message bar at the top of the page: one line of words between two arrows), or null where
// the arrow sits in no such strip. The part an arrow moves is looked for by its size, and nothing around such an arrow
// is tall enough short of the page itself: its press was judged by the whole window, of which one line of words is
// next to nothing, so Primitive Skate's arrows read "0.2%" on the live page, where they turn the message, and in a copy
// where they did nothing, and the copy was passed (Shopify working set, 2026-12-28). The strip is read by its words
// instead: those drawn in it, and where. Only where the part found is far taller than the window. PRESERVE_OFF=thinStrips
export async function stripWords(c) {
  return c.frame.evaluate(([n, part]) => {
    const e = document.querySelector(`[data-pv-ctl="${n}"]`), p = document.querySelector(`[data-pv-cpart="${part}"]`);
    if (!e || !p || p.getBoundingClientRect().height < 1.5 * innerHeight) return null;
    let box = null;   // the nearest thin box that holds words
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const q = a.getBoundingClientRect(); if (q.height >= 100) break; if (q.width >= 200 && q.height >= 16 && (a.innerText || '').replace(e.innerText || '', '').trim().length > 5) { box = a; break; } }
    if (!box) return null;
    const b = box.getBoundingClientRect(), out = [];
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) {
      const s = t.data.trim(), x = t.parentElement; if (s.length < 3 || !x || x.closest('style, script, svg, button, [data-pv-ctl]:not([data-pv-cpart])')) continue;
      const g = document.createRange(); g.selectNodeContents(t); const q = g.getBoundingClientRect(), mx = q.left + q.width / 2, my = q.top + q.height / 2;
      if (!q.width || mx < b.left || mx > b.right || my < b.top || my > b.bottom) continue;
      let o = 1; for (let a = x; a && a !== box.parentElement; a = a.parentElement) { const k = getComputedStyle(a); if (k.visibility === 'hidden') { o = 0; break; } o *= +k.opacity; }
      if (o < 0.5) continue;
      const hit = document.elementFromPoint(mx, my);
      if (hit && box.contains(hit) && !hit.contains(x) && !x.contains(hit)) continue;   // another message lies over it
      out.push(s.slice(0, 60));
    }
    return out.length ? { t: out.join(' | ') } : null;
  }, [c.n, c.part]).catch(() => null);
}
export async function probeControls(browser, url, prof, { isCopy = false } = {}) {
  const out = { controls: {}, counts: {}, buy: [] };
  let ctx;
  try {
    const o = await open(browser, url, prof, isCopy); ctx = o.ctx; const page = o.page;
    // Every frame on the page: a widget's frame is keyed by the block it sits in, so the same widget matches on both sides.
    const found = [];
    for (const f of page.frames()) {
      let fkey = 'page';
      if (f !== page.mainFrame()) {
        const fe = await f.frameElement().catch(() => null); if (!fe) continue;
        // (A music player is kept as a picture of itself, by design: its own buttons are not looked for in the copy.
        // Little Amps' Spotify list, Shopify, 2026-12-30. PRESERVE_OFF=playerStills)
        if (otherPlatform() && !ruleOff('playerStills') && MUSIC_PLAYER.test(f.url())) continue;
        const vis = await fe.boundingBox().catch(() => null); if (!vis || vis.width < 100 || vis.height < 60) continue;
        fkey = await fe.evaluate((e) => (window.__preserveAnchor ? window.__preserveAnchor(e).blockId : 'frame')).catch(() => 'frame');
        await f.evaluate(`window.BUYX = ${BUY}`).catch(() => {});
      } else await f.evaluate(`window.BUYX = ${BUY}`).catch(() => {});
      if (ruleOff('pressCheck')) await f.evaluate(() => { window.__pvNoPress = 1; }).catch(() => {});   // PRESERVE_OFF=pressCheck
      if (!otherPlatform() || ruleOff('slidesNotArrows')) await f.evaluate(() => { window.__pvSlideNames = 1; }).catch(() => {});
      if (ruleOff('mapControls')) await f.evaluate(() => { window.__pvMapCtl = 1; }).catch(() => {});   // PRESERVE_OFF=mapControls
      if (ruleOff('dotOnCard')) await f.evaluate(() => { window.__pvDotOnCard = 1; }).catch(() => {});   // PRESERVE_OFF=dotOnCard
      if (ruleOff('loneDot')) await f.evaluate(() => { window.__pvLoneDot = 1; }).catch(() => {});   // PRESERVE_OFF=loneDot
      if (ruleOff('arrowBothSidesCheck')) await f.evaluate(() => { window.__pvNoArrowBoth = 1; }).catch(() => {});   // PRESERVE_OFF=arrowBothSidesCheck
      if (ruleOff('arrowLinkWords')) await f.evaluate(() => { window.__pvArrowLinkOk = 1; }).catch(() => {});   // PRESERVE_OFF=arrowLinkWords
      if (ruleOff('a11yToolControls')) await f.evaluate(() => { window.__pvA11yCtl = 1; }).catch(() => {});   // PRESERVE_OFF=a11yToolControls
      if (otherPlatform() && !ruleOff('pressGlassCheck')) await f.evaluate(() => { window.__pvSpots = 1; }).catch(() => {});   // PRESERVE_OFF=pressGlassCheck
      if (otherPlatform() && !ruleOff('foldedCheck')) await f.evaluate(() => { window.__pvFold = 1; }).catch(() => {});   // PRESERVE_OFF=foldedCheck
      if (otherPlatform() && !ruleOff('arrowResting')) await f.evaluate(() => { window.__pvRestToo = 1; window.__pvResting = []; }).catch(() => {});
      const list = await f.evaluate(FIND, found.length).catch(() => []);
      for (const [g, k] of await f.evaluate(() => window.__pvResting || []).catch(() => [])) (out.resting = out.resting || {})[`${fkey}|${g || 'page'}|${k}`] = 1;
      for (const c of list) found.push({ ...c, frame: f, fkey });
    }
    // Keys: frame, block, kind and the control's place among that block's controls of the kind, top to bottom.
    found.sort((a, b) => a.y - b.y);
    found.sort((a, b) => (a.kind === 'press') - (b.kind === 'press'));   // plain parts last: what they open may stay open
    const seen = {};
    for (const c of found) {
      const base = `${c.fkey}|${c.group || 'page'}|${c.kind}`;
      // A plain part goes by its words, not its place: the two pages need not offer the same number of them.
      const sk = c.kind === 'press' ? `${base}|${c.label}` : base;
      c.key = c.kind === 'press' ? `${base}|${c.label.replace(/\|/g, ' ')}|${(seen[sk] = (seen[sk] ?? -1) + 1)}` : `${base}|${(seen[base] = (seen[base] ?? -1) + 1)}`;
      out.counts[base] = (out.counts[base] || 0) + 1;
    }
    const before = page.url();
    // Links pressed while probing must not leave the page (the live site's arrows are sometimes links).
    const hold = async (f) => f.evaluate(() => { if (window.__pvHold) return; window.__pvHold = 1; addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (a && !/^#|^javascript/.test(a.getAttribute('href') || '')) e.preventDefault(); }, true); }).catch(() => {});
    const perPart = {}; let clicks = 0, presses = 0, tabs = 0;
    // One dot is pressed for each part: the first that is not lit. A slideshow that moves on by itself stands on a
    // later slide on the live page by the time the check comes to it, while the copy, held still for the check, stands
    // on its first: the first dot then moved the live page and, rightly, nothing in the copy, and the copy was held
    // for a dot that works (WePropel, a never-seen Webflow site, 2026-12-22). The result is kept under the part's
    // first dot on both pages, so the two are compared whichever dot each page had lit. PRESERVE_OFF=dotNotLit
    // A theme can mark its lit dot with a word of its own (Little Big Bikes: "is-primary"): where no dot of a part says it
    // is lit, the one whose class differs while all the others' agree is (2026-12-27). PRESERVE_OFF=dotOddOne
    if (!ruleOff('dotOddOne')) for (const pk of new Set(found.filter((c) => c.kind === 'dot').map((c) => `${c.fkey}|${c.part}`))) {
      const l = found.filter((c) => c.kind === 'dot' && `${c.fkey}|${c.part}` === pk); if (l.some((c) => c.on)) continue;
      const odd = await l[0].frame.evaluate(oddDot, l.map((c) => c.n)).catch(() => null), c = l.find((x) => x.n === odd); if (c) c.on = 1;
    }
    const dotOf = {}, dotKey = {};
    if (!ruleOff('dotNotLit')) for (const c of found) if (c.kind === 'dot') { const pk = `${c.fkey}|${c.part}|dot`; dotKey[pk] ??= c.key; if (!c.on && !dotOf[pk]) dotOf[pk] = c; }
    for (const c of found) {
      out.controls[c.key] = { kind: c.kind, label: c.label, at: c.at, style: c.style, ...(c.on ? { on: 1 } : {}), ...(c.round ? { round: 1 } : {}), ...(c.plays ? { plays: 1 } : {}) };
      if (c.kind === 'buy') {
        // A buy button is never pressed on the live site. In the copy it must answer with the preview note.
        if (isCopy) {
          const h = await c.frame.$(`[data-pv-ctl="${c.n}"]`); if (!h) continue;
          // Bringing a button into view can slide the row it sits in: the row goes back where it stood afterwards, or
          // its arrow, pressed later at the row's end, rightly does nothing here while the live row, never touched,
          // moves (Tilezone's product row: six "Quick look" buttons, the last two beyond the row's edge; "moves it on
          // the live page (43%), not in the copy (0%)", 2026-12-23). PRESERVE_OFF=buyRowsBack
          const rows = ruleOff('buyRowsBack') ? null : await h.evaluateHandle((e) => { const L = []; for (let x = e.parentElement; x && x !== document.documentElement; x = x.parentElement) if (x.scrollWidth > x.clientWidth + 1 || x.scrollLeft) L.push([x, x.scrollLeft]); return L; }).catch(() => null);
          const rowsBack = async () => { if (rows) await rows.evaluate((L) => { for (const [x, v] of L) if (x.scrollLeft !== v) { const b = x.style.scrollBehavior; x.style.scrollBehavior = 'auto'; x.scrollLeft = v; x.style.scrollBehavior = b; } }).catch(() => {}); };
          await intoView(h); await sleep(300);
          // A button that cannot be reached where it stands, on a slide of a row that has not come round or outside the
          // window after all, is not pressed: the press would land on whatever lies there, and "no note" would be said
          // of a button no visitor can press yet. Primitive Skate's product rows hold twelve "Add To Cart" buttons,
          // four on show; the other slides' buttons read "does nothing" seven times over, while each shows the note
          // when pressed by hand (2026-12-24). PRESERVE_OFF=buyReachable
          if (!ruleOff('buyReachable') && !(await h.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            if (!(r.width && r.height) || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
            const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); }).catch(() => true))) { await rowsBack(); continue; }
          // (A press that did not land, on a machine busy with other copies, is not a button without a note: one more
          // try before saying so. Besame Cosmetics' eight buttons all read "no note" in one run and all showed it in
          // the next, 2026-12-22.)
          let note = false;
          // A buy button whose press opens a window the capture recorded (a "Quick look" with the real product in it)
          // has answered the press: the window is the answer, and no note is due. Tilezone's first "Quick look" was
          // held for it, and the five after it too, pressed with that window still in the way (2026-12-24). A window
          // here is something new at the window's middle that sits in a pinned layer. PRESERVE_OFF=buyOpensWindow
          const mid = (set) => page.evaluate((set) => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); if (set) { window.__pvMid = e; return false; }
            const was = window.__pvMid; if (!e || e === was) return false;
            // (Through a sealed part's own tree too: Mackage's window is an element with no box, whose pinned layer is sealed
            // inside it, and its six buttons that open it read as answering nothing; Shopify, 2026-12-28.)
            const first = (e.shadowRoot && e.shadowRoot.elementFromPoint(innerWidth / 2, innerHeight / 2)) || e;
            for (let x = first; x && x !== document.documentElement; x = x.assignedSlot || x.parentElement || x.getRootNode().host) { const p = getComputedStyle(x).position; if (p === 'fixed' || x.tagName === 'DIALOG') return !(was && x.contains(was)); }
            return false; }, set).catch(() => false);
          for (let t = 0; t < 2 && !note; t++) {
            if (!ruleOff('buyOpensWindow')) await mid(true);
            await h.click({ timeout: 3000, force: true }).catch(() => {}); await sleep(700 + t * 800);
            note = page.url() === before && await page.locator(`text=${NOTE}`).first().isVisible().catch(() => false);
            if (!note && page.url() === before && !ruleOff('buyOpensWindow') && await mid(false)) { note = true; await page.keyboard.press('Escape').catch(() => {}); await sleep(400); if (await mid(false)) { await h.click({ timeout: 2000, force: true }).catch(() => {}); await sleep(400); } }
          }
          out.buy.push({ label: c.label, at: c.at, note });
          await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => document.querySelector('#preserve-replica-note, [data-preserve-replica]')?.remove()).catch(() => {});
          await rowsBack();
        }
        continue;
      }
      if (c.kind === 'press') {
        // A plain part is judged by the whole window: what it opens can be anywhere. One that leaves the page (a
        // script that sends the visitor elsewhere) is not compared; the copy has nowhere to go.
        const gk = `press|${c.group}`;
        // Every tab of a marked row of tabs is pressed, not two of them: each shows its own content, and one can be dead
        // where its neighbours work. B2B Lifelikes' fourth product tab was, and the check, which had counted it, passed the
        // copy (Shopify, 2027-01-02). Other platforms. PRESERVE_OFF=everyTab
        const everyTab = c.tab && otherPlatform() && !ruleOff('everyTab');
        if (everyTab ? ++tabs > MAX_TABS : presses >= MAX_PRESSES || (perPart[gk] = (perPart[gk] || 0) + 1) > 2) continue;
        const h = await c.frame.$(`[data-pv-ctl="${c.n}"]`); if (!h) continue;
        await intoView(h); await sleep(800);
        if (!(await h.boundingBox().catch(() => null))) continue;
        const vp = page.viewportSize(), box = { x: 0, y: 0, w: vp.width, h: vp.height };
        await hold(c.frame);
        const a = await shot(page); await sleep(TIMES.at(-1)); const b = await shot(page);
        const idle = changed(a, b, box), y0 = await page.evaluate(() => scrollY);
        // A press that could not be made on the live page says nothing about the copy. LeTAO's desktop page keeps its
        // phone menu's button 35 px outside the window's left edge, where nobody can reach it; the click failed on
        // both sides, the live hero's slideshow turned in that moment, and the copy was held for a dead button
        // (Shopify working set, 2026-12-30). One the copy alone can't press is still a miss. PRESERVE_OFF=pressMade
        const mark0 = await markBefore(h), made = await h.click({ timeout: 3000 }).then(() => true, () => false); if (!everyTab) presses++;
        const took = await takesMark(h, mark0, TIMES.at(-1), isCopy);
        const left = page.url().split('#')[0] !== before.split('#')[0] || Math.abs((await page.evaluate(() => scrollY).catch(() => y0)) - y0) > 4;
        if (left && page.url().split('#')[0] !== before.split('#')[0]) { await page.goBack().catch(() => {}); await sleep(1500); }
        const opened = c.fold && !left && await h.evaluate((e) => { const x = e.nextElementSibling; return !!x && getComputedStyle(x).visibility !== 'hidden' && x.getBoundingClientRect().height > 8; }).catch(() => false);
        const after = left ? 0 : c.fold ? +opened : changed(b, await shot(page), box);
        Object.assign(out.controls[c.key], { box, idle: r3(idle), reacted: !made && !isCopy && !left && !ruleOff('pressMade') ? null : r3(after), left, ...(c.spot ? { spot: 1 } : {}), ...(took != null && made && !left ? took : {}) });
        // The pointer then leaves the page, not for the window's corner, which is still the site's top bar: a menu the
        // press opened stays open in a copy while the pointer is anywhere in its bar, lay over the hero, and the
        // hero's arrow was read as doing nothing (Yellowbox, whose arrow works, 2026-12-26).
        await page.keyboard.press('Escape').catch(() => {}); await parkPointer(page);
        continue;
      }
      const pk = `${c.fkey}|${c.part}|${c.kind === 'prev' ? 'next' : c.kind}`;
      if (c.kind === 'dot' && dotOf[pk] && dotOf[pk] !== c) continue;
      const rk = c.kind === 'dot' && dotKey[pk] ? dotKey[pk] : c.key;
      // (Both arrows of a thin strip are tried: one of them can rest at its end.)
      const strip = (c.kind === 'prev' || c.kind === 'next') && otherPlatform() && !ruleOff('thinStrips') && await stripWords(c);
      if (clicks >= MAX_CLICKS || (perPart[pk] = (perPart[pk] || 0) + 1) > (strip ? 2 : 1)) continue;
      let h = await c.frame.$(`[data-pv-ctl="${c.n}"]`); const p = await c.frame.$(`[data-pv-cpart="${c.part}"]`);
      if (!h || !p) continue;
      await intoView(p); await intoView(h); await sleep(800);
      // Which dot is lit is asked again now, the moment before the press: a slideshow that moves on by itself has
      // moved on since its dots were listed, minutes of other presses ago, on the live page and in the copy alike. The
      // dot chosen then as "not lit" was the lit one by now, the press rightly did nothing, and the copy was held for
      // a dot that works (WePropel again, 2026-12-23, once its dots were lit right). PRESERVE_OFF=dotLitNow
      if (c.kind === 'dot' && dotOf[pk] && !ruleOff('dotLitNow')) {
        const ns = found.filter((x) => x.kind === 'dot' && x.frame === c.frame && `${x.fkey}|${x.part}|dot` === pk).map((x) => x.n);
        const lit = ruleOff('dotOddOne') ? null : await c.frame.evaluate(oddDot, ns).catch(() => null);
        const n = await c.frame.evaluate(([ns, lit]) => { for (const n of ns) { if (n === lit) continue; const e = document.querySelector(`[data-pv-ctl="${n}"]`); if (!e) continue;
          const on = e.matches('[aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-pressed="true"]') || /(^|[\s_-])(active|current|selected)(\s|$)/i.test(String(e.className.baseVal ?? e.className));
          if (!on) return n; } return null; }, [ns, lit]).catch(() => null);
        if (n != null && n !== c.n) { const h2 = await c.frame.$(`[data-pv-ctl="${n}"]`); if (h2) h = h2; }
        // The same step on both pages: the live page and the copy stood on different slides, so one dot slid the next
        // slide in and the other ran past three, and a half of a slide that is plain by design was read as bare
        // background "in the copy only" (christchurch, 60-site test, 2026-12-29). With three dots or more, the first
        // is pressed and the slideshow left to settle, and the second is the press that is judged.
        // PRESERVE_OFF=dotSameStep
        if (ns.length > 2 && !ruleOff('dotSameStep')) {
          const [d1, d2] = [ns[0], ns[1]].map((k) => c.frame.$(`[data-pv-ctl="${k}"]`)), e1 = await d1, e2 = await d2;
          if (e1 && e2) { await e1.click({ timeout: 3000, force: true }).catch(() => {}); await sleep(TIMES.at(-1) + 300); h = e2; }
        }
      }
      // Whether the control stands out of sight even so: on a slide its slideshow has shifted past the opening's edge, where
      // no visitor can press it before the arrow brings it back. Little Big Bikes' looping review row holds each film
      // twice; the live row and the copy's stood at different turns, three "Play" buttons to the left of the opening
      // read as dead in the copy, and each opens its film once it is brought round (Shopify working set, 2026-12-27).
      // Compared below. PRESERVE_OFF=controlAway
      const away = !ruleOff('controlAway') && await h.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (!/hidden|clip/.test(getComputedStyle(a).overflowX)) continue; const q = a.getBoundingClientRect(); if (q.width && (x < q.left || x > q.right)) return true; } return false; }).catch(() => false);
      const bb = await p.boundingBox().catch(() => null), vp = page.viewportSize();
      if (!bb) continue;
      const box = { x: Math.max(0, Math.round(bb.x)), y: Math.max(0, Math.round(bb.y)), w: Math.round(Math.min(bb.width, vp.width - Math.max(0, bb.x))), h: Math.round(Math.min(bb.height, vp.height - Math.max(0, bb.y))) };
      if (box.w < 60 || box.h < 30) continue;
      await hold(c.frame);
      const a = await shot(page); await sleep(TIMES.at(-1)); const b = await shot(page);
      const idle = changed(a, b, box);
      const fr0 = await c.frame.evaluate(() => document.querySelectorAll('iframe[data-pv-runtime]').length).catch(() => 0);
      // A press that starts a film in its part has worked, however little of the picture has changed a second and
      // a half in: Mini Mad Things' nine "Play media" buttons start their films in the copy as on the live store,
      // where the press also swaps a still for the film and so changes most of the card; the copy's film was already
      // in place, opens on a slow shot, and the copy was held for nine buttons that work (Shopify working set,
      // 2026-12-25). Counted on both sides: films in the part that are running and drawn. PRESERVE_OFF=filmStartCounts
      const running = () => ruleOff('filmStartCounts') ? 0 : c.frame.evaluate((n) => { const q = document.querySelector(`[data-pv-cpart="${n}"]`); return q ? [...q.querySelectorAll('video')].filter((v) => !v.paused && !v.ended && v.readyState >= 2 && v.currentTime > 0 && v.getBoundingClientRect().width >= 40).length : 0; }, c.part).catch(() => 0);
      const pl0 = await running();
      const w0 = strip && await stripWords(c);
      // (Whether the note is up: a note left by an earlier press says nothing about this one.)
      // (Our note fades out and stays in the page unseen, which the browser tool still calls visible.)
      const noteUp = () => page.locator(`text=${NOTE}`).first().evaluate((e) => e.isConnected && e.getClientRects().length > 0 && +getComputedStyle(e).opacity > 0.05 && getComputedStyle(e).visibility !== 'hidden', null, { timeout: 200 }).catch(() => false);
      let note0 = isCopy && c.kind === 'play' && !ruleOff('playNoteCounts') ? await noteUp() : null;
      // One still up from the press before is waited out, up to ten seconds: a slideshow's three play buttons, pressed
      // one after the other, each showed the note, and the second and third read as dead (2026-12-29).
      // PRESERVE_OFF=playNoteWaits
      if (note0 && !ruleOff('playNoteWaits')) for (let k = 0; k < 20 && note0; k++) { await sleep(500); note0 = await noteUp(); }
      const mark0 = c.kind === 'dot' ? await markBefore(h) : null;
      await h.click({ timeout: 3000, force: true }).catch(() => {}); clicks++;
      const taking = takesMark(h, mark0, TIMES.at(-1), isCopy), pics = []; let t = 0;
      for (const ms of TIMES) { await sleep(ms - t); t = ms; pics.push(await shot(page)); }
      const took = await taking;
      if (page.url() !== before) { await page.goBack().catch(() => {}); await sleep(1500); }
      // (PV_DEBUG_PRESS=<part of a control's key or words>: the pictures before and after its press, to /tmp.)
      if (process.env.PV_DEBUG_PRESS && `${c.key} ${c.label}`.includes(process.env.PV_DEBUG_PRESS)) { const { writeFileSync } = await import('node:fs'); [b, ...pics].forEach((x, i) => writeFileSync(`/tmp/pvpress-${isCopy ? 'copy' : 'live'}-${i}.png`, PNG.sync.write(x))); console.log('PVPRESS', c.key, c.label, JSON.stringify(box)); }
      // The strip's words, over two presses, and a third where one changed them and one did not: a strip that also
      // turns by its own timer can do so in the middle of a press.
      let words;
      if (strip) {
        const w1 = await stripWords(c), did = w0 && w1 ? [w0.t !== w1.t] : [];
        for (let k = 0; k < 2 && did.length === k + 1 && (k === 0 || did[0] !== did[1]); k++) {
          await sleep(600); const x = await stripWords(c);
          await h.click({ timeout: 3000, force: true }).catch(() => {}); await sleep(700); const y = await stripWords(c);
          if (x && y) did.push(x.t !== y.t);
        }
        if (did.length > 1) words = +(did.filter(Boolean).length >= 2);
      }
      const after = changed(b, pics.at(-1), box), moved = Math.max(...pics.map((q) => changed(b, q, box)));
      // The colours the page paints behind and in the part: of what lies at its middle and near its edges, and all that holds it.
      const grounds = otherPlatform() && !ruleOff('gapOwnGround') && Math.max(...pics.slice(0, -1).map((q) => bare(q, box))) >= GAP_MORE ? await c.frame.evaluate((b) => {
        const out = new Set(['255,255,255']); let any = 0;
        for (const [fx, fy] of [[0.5, 0.5], [0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95]]) for (const e of document.elementsFromPoint((b.x + b.w * fx) / b.k, (b.y + b.h * fy) / b.k)) { any++; for (let x = e; x; x = x.parentElement) { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(getComputedStyle(x).backgroundColor); if (m && +(m[4] ?? 1) > 0.05) out.add(m.slice(1, 4).join()); } }
        return any ? [...out].map((x) => x.split(',').map(Number)) : null;
      }, { ...box, k: b.width / (page.viewportSize()?.width || b.width) }).catch(() => null) : null;
      const gap = Math.max(...pics.slice(0, -1).map((q) => bare(q, box, grounds))) - Math.max(bare(b, box), bare(pics.at(-1), box));
      // A press that starts the copy's stand-in player (build.mjs EMBED_SCRIPT: a Wistia, YouTube or Vimeo frame put in
      // the film's box) has worked, though the check, which lets the copy reach nothing outside it, sees only the
      // still behind an empty frame: Guardian Direct's ten story films play in the copy by hand, and the copy was held
      // for "pressing play does nothing" (custom-built sites, rounds 7 to 9). PRESERVE_OFF=embedStartCounts
      const fr1 = ruleOff('embedStartCounts') ? fr0 : await c.frame.evaluate(() => document.querySelectorAll('iframe[data-pv-runtime]').length).catch(() => fr0);
      const pl1 = await running();
      // So has a press on a play button that stops one: the film was already running when the press came (a film that
      // plays by itself while its card is in the window), the press paused it, and a paused film looks like a running
      // one a moment before. Six of Mini Mad Things' nine "Play media" buttons on a phone read as "moves it on the
      // live page (100%), not in the copy (0%)" for buttons that stop and start their films (Shopify round 5,
      // 2026-12-26). PRESERVE_OFF=filmStopCounts
      const stopped = pl1 < pl0 && !ruleOff('filmStopCounts') && /\b(play|pause)/i.test(c.label || '');
      // A play button whose film is another company's player answers in the copy with the "this is a replica" note, as
      // meant (Jeremy's review of the 60-site test, 2026-12-27): three right copies were held for a play button that
      // "does nothing", since the note shows beside the part, not in it. PRESERVE_OFF=playNoteCounts
      const noted = note0 === false && await noteUp();
      Object.assign(out.controls[rk], { box, idle: r3(idle), reacted: r3(fr1 > fr0 || pl1 > pl0 || stopped || noted ? 1 : Math.max(after, moved)), gap: r3(gap), ...(words != null ? { words } : {}), ...(took != null ? took : {}), ...(away ? { away: true } : {}), ...(rk !== c.key ? { pressed: c.label } : {}) });
      await page.keyboard.press('Escape').catch(() => {});
    }
  } catch (e) { out.error = String(e.message || e).slice(0, 300); }
  finally { await ctx?.close().catch(() => {}); }
  return out;
}

// The live readings of two looks as one: each control's share of bare background mid-move is the larger of the two.
// How much of a gliding row is bare in the photos hangs on the instant they are taken: Volatus' phone slideshow,
// running back through its slides on "previous", read 0% on one look at the live page and 34% on the next, the copy
// 34% every time, and the copy was held whenever the live page happened to read 0% twice (Webflow working set,
// 2026-12-25). What the live page has once shown is what the copy is held to. PRESERVE_OFF=gapLiveBothLooks
export function liveGapsOver(a, b) {
  if (ruleOff('gapLiveBothLooks') || !a?.controls || !b?.controls) return b;
  const controls = {};
  for (const [k, v] of Object.entries(b.controls)) { const g = a.controls[k]?.gap; controls[k] = g != null && v?.gap != null && g > v.gap ? { ...v, gap: g } : v; }
  return { ...b, controls };
}
// The copy's own slideshows, stepped all the way round: the turn from the last slide to the first is where a player can
// lose the slide going out, and the presses above are only ever the first ones. Grundig's and Hazlewood's heroes ran the
// first slide in beside a blank and passed (Shopify, 2026-12-28). Counted where slides standing in a row fill the
// slideshow's window at rest and leave a fifth of it empty for over a tenth of a second on the way, more than half of it
// at some moment (the glide starts fast, so more than half is bare only briefly).
// roundTrips(browser, url, prof) -> [{ at, detail }]. Other platforms. PRESERVE_OFF=roundTrips
export const ROUND_BARE = 0.5, ROUND_MS = 120, ROUND_STEPS = 10;
export async function roundTrips(browser, url, prof, { maxMs = 45000 } = {}) {
  const ctx = await browser.newContext({ ...PROFILES[prof].context, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  try {
    const page = await ctx.newPage(); await page.addInitScript(ANCHOR);
    await gotoSteady(page, url, { waitUntil: 'load', timeout: 90000 }).catch(() => {}); await sleep(1200);
    const seen = await page.evaluate(async ([maxSteps, maxMs]) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = performance.now(), out = [];
      await Promise.all([...document.querySelectorAll('[data-pv-gal]')].map(async (g) => {
        let c; try { c = JSON.parse(g.getAttribute('data-pv-gal')); } catch { return; } if (!c || !c.steps || c.steps.length < 3 || c.steps.length > maxSteps) return;
        const next = [...document.querySelectorAll('[data-pv-gal-next]')].find((e) => e.getAttribute('data-pv-gal-next').split(/\s+/).includes(String(c.id))); if (!next && !c.auto) return;
        const rows = [...g.querySelectorAll('*')].filter((e) => e.children.length > 1 && /translate/.test(e.style.transform) && ![...e.querySelectorAll('*')].some((k) => k.children.length > 1 && /translate/.test(k.style.transform) && k.getBoundingClientRect().width > innerWidth * 0.5)); if (!rows.length) return;
        // How much of the window (0 to 1) some slide lies over at this moment.
        const full = () => { const G = g.getBoundingClientRect(), W = Math.max(1, G.width), R = [];
          for (const row of [...rows, ...g.querySelectorAll('[data-pv-ghost]')]) for (const k of row.children) { const r = k.getBoundingClientRect(), x = Math.max(0, r.left - G.left), y = Math.min(W, r.right - G.left); if (y > x && r.height > G.height * 0.4) R.push([x, y]); }
          let n = 0, e = 0; for (const [a, z] of R.sort((p, q) => p[0] - q[0])) if (z > e) { n += z - Math.max(a, e); e = z; } return n / W; };
        if (g.getBoundingClientRect().width < innerWidth * 0.3 || full() < 0.95) return;
        let on = true, since = 0, worst = 0, least = 1; const f = (now) => { const v = full(); if (v < 0.8) { since ||= now; worst = Math.max(worst, now - since); least = Math.min(least, v); } else since = 0; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
        for (let k = 0; k <= c.steps.length && performance.now() - t0 < maxMs; k++) { if (next) next.click(); await wait(next ? 1000 : Math.min(c.auto, 6000) + 200); }
        on = false; const a = window.__preserveAnchor ? window.__preserveAnchor(g) : null;
        out.push({ worst: Math.round(worst), least, rest: full(), at: a && { blockId: a.blockId, x: a.x, y: a.y, pageY: a.pageY, label: a.label } });
      })); return out; }, [ROUND_STEPS, maxMs]).catch(() => []);
    if (process.env.PV_DEBUG_ROUND) console.log('ROUND', prof, JSON.stringify(seen.map((x) => [x.worst, +x.least.toFixed(2), +x.rest.toFixed(2)])));
    return seen.filter((x) => x.worst >= ROUND_MS && x.least < ROUND_BARE).map((x) => ({ at: x.at || { blockId: 'el:body', x: 0.5, y: 0.1 }, detail: `${prof}: going round from its last slide to its first, a slideshow shows ${Math.round((1 - x.least) * 100)}% bare background in the copy` }));
  } finally { await ctx.close().catch(() => {}); }
}

// The copy against the live page, control by control.
//   control-does-nothing      pressing it changes its part on the live page, not in the copy
//   control-moves-differently the part shows much more bare background mid-move in the copy (pictures shrunk to strips)
//   control-missing           a kind of control a part has on the live page (slide dots, arrows) is gone in the copy
//   control-looks-different   the control is drawn differently: its line thinner or thicker, another colour, another size
//   buy-button-no-note        a buy button in the copy answers a press with nothing (no preview note)
export function compareControls(live, copy, prof) {
  const lost = { 'control-does-nothing': [], 'control-moves-differently': [], 'control-missing': [], 'control-looks-different': [], 'buy-button-no-note': [] };
  if (!live || !copy || live.error || copy.error) return lost;
  const where = (k) => k.split('|').slice(0, 2).filter((x) => x !== 'page').join(' in ') || 'the page';
  // One of a set takes the site's mark when it is pressed live, while another takes it in the copy: it brings the wrong
  // one. Each label under Sharge's hero brought the slide after its own, something moved on both pages, and nothing said
  // so (Shopify working set, 2026-12-30). By the set, not by the one pressed: a hero that plays by itself has another
  // label lit on each page, so another is pressed. Other platforms. PRESERVE_OFF=pressTakesMark
  const all = (r) => Object.entries(r.controls || {}).filter(([, x]) => x.took != null).map(([k, x]) => ({ ...x, id: `${k.split('|').slice(0, 3).join('|')}|${x.set}` }));
  const lt = all(live), told = new Set();
  for (const c of all(copy)) {
    const own = lt.filter((x) => x.id === c.id);
    if (c.took !== 0 || told.has(c.id) || !own.length || own.some((x) => x.took !== 1)) continue;
    told.add(c.id); lost['control-does-nothing'].push({ at: c.at, detail: `${prof}: pressing "${c.label}" (one of ${c.set}) makes another one the current one in the copy, itself on the live page` });
  }
  for (const [k, l] of Object.entries(live.controls || {})) {
    const c = copy.controls?.[k];
    if (!c) continue;
    const at = c.at || l.at || { blockId: k.split('|')[1] };
    if (l.kind === 'press') {
      // The same plain part on both pages, by its words.
      if (l.label === c.label && !l.left && !c.left && l.reacted != null && c.reacted != null && l.idle < 0.02 && c.idle < 0.02 && l.reacted >= (l.spot ? SPOT_REACT : PRESS_REACT) && (!l.spot || l.idle < SPOT_REACT / 2) && c.reacted < l.reacted / 3)
        lost['control-does-nothing'].push({ at, detail: `${prof}: pressing "${l.label}" changes the page on the live site (${Math.round(l.reacted * 100)}% of the window), not in the copy (${Math.round(c.reacted * 100)}%)` });
      continue;
    }
    // A slideshow that turns by itself and stands at its other end on the other page: where it ends, one arrow fades and the
    // other comes. Premiata's two slides, 15 s each, showed "next" on one page and "back" on the other, and the copy was
    // held for a dead arrow and for two drawn differently, though both pages do the same (Shopify working set,
    // 2026-12-29). The arrow the copy does show must still answer. PRESERVE_OFF=otherEnd
    if (/^(prev|next)$/.test(l.kind) && otherPlatform() && !ruleOff('otherEnd')) {
      const mk = k.split('|').map((x, i, a) => (i === a.length - 2 ? (x === 'prev' ? 'next' : x === 'next' ? 'prev' : x) : x)).join('|'), lm = live.controls[mk], cm = copy.controls[mk], shown = (x) => (x.style?.opacity ?? 1) >= 0.05;
      if (mk !== k && lm && cm && shown(l) !== shown(lm) && shown(c) !== shown(cm) && shown(l) !== shown(c)) { const own = shown(c) ? c : cm; if (own.reacted == null || own.reacted >= CONTROL_REACT) continue; }
    }
    // An arrow no visitor can see on either page, on a phone, where nothing brings it out (Mackage's journal row shows its
    // arrows under a mouse only): how it moves the row is nobody's concern (Shopify, 2026-12-28). PRESERVE_OFF=arrowsUnseen
    if (prof === 'mobile' && otherPlatform() && !ruleOff('arrowsUnseen') && l.style?.opacity < 0.05 && c.style?.opacity < 0.05) continue;
    // Out of sight in the copy when it was pressed, and another of the same kind in the same part answers there: the
    // press reached nothing, which says nothing about the control (see "away" above).
    const part = (key) => key.split('|').slice(0, 3).join('|');
    if (c.away && c.reacted < CONTROL_REACT && Object.entries(copy.controls).some(([q, o]) => q !== k && part(q) === part(k) && !o.away && o.reacted >= CONTROL_REACT)) continue;
    if (l.words === 1 && c.words === 0) { lost['control-does-nothing'].push({ at, detail: `${prof}: pressing ${l.kind} "${l.label}" in ${where(k)} brings another message on the live page, not in the copy` }); continue; }
    if (l.reacted != null && c.reacted != null && l.idle < 0.02 && l.reacted >= CONTROL_REACT && c.idle < 0.02 && c.reacted < l.reacted / 3)
      lost['control-does-nothing'].push({ at, detail: `${prof}: pressing ${l.kind} "${l.label}" in ${where(k)} moves it on the live page (${Math.round(l.reacted * 100)}%), not in the copy (${Math.round(c.reacted * 100)}%)` });
    // Where the live part itself shows bare background mid-move (a row of product cards on a plain backdrop), the
    // share swings with the instant of each photo: Cranks and Coffee's row, moving alike on both pages, read 40% in
    // the copy and 28% live and the copy was held (Shopify working set, 2026-12-23). The copy's share must then also
    // be twice the live one. PRESERVE_OFF=gapTwice
    else if (l.gap != null && c.gap != null && c.reacted >= CONTROL_REACT && c.gap - Math.max(0, l.gap) >= GAP_MORE && (ruleOff('gapTwice') || c.gap >= 2 * Math.max(0, l.gap)))
      lost['control-moves-differently'].push({ at, detail: `${prof}: after pressing ${l.kind} in ${where(k)}, ${Math.round(c.gap * 100)}% of the part shows bare background mid-move in the copy, ${Math.round(Math.max(0, l.gap) * 100)}% on the live page` });
    const ls = l.style || {}, cs = c.style || {};
    const thin = ls.strokeWidth > 0 && cs.strokeWidth > 0 && Math.abs(ls.strokeWidth - cs.strokeWidth) / ls.strokeWidth > 0.25;
    const size = Math.abs((ls.w || 0) - (cs.w || 0)) > Math.max(4, 0.2 * (ls.w || 0)) || Math.abs((ls.h || 0) - (cs.h || 0)) > Math.max(4, 0.2 * (ls.h || 0));
    const paint = (ls.color !== cs.color && ls.stroke === 'none') || ls.background !== cs.background || (ls.stroke !== 'none' && ls.stroke !== cs.stroke);
    // (An arrow of a slideshow the copy plays by itself is dimmed where it ends, and each page stands on its own slide when it
    // is read: Robags' opening one, step for step alike, was held for "35% vs 100%" on both arrows; 2027-01-01. It must
    // still answer a press. PRESERVE_OFF=dimByTurn)
    const byTurn = c.plays && otherPlatform() && !ruleOff('dimByTurn') && (c.reacted == null || c.reacted >= CONTROL_REACT || l.reacted < CONTROL_REACT);
    const faint = !byTurn && Math.abs((ls.opacity ?? 1) - (cs.opacity ?? 1)) > 0.3;
    const base = k.split('|').slice(0, 3).join('|');
    // A dot that is lit on one page and not on the other is not compared by its drawing: a slideshow that moves on by
    // itself stands on another slide by the time each page is read, and many themes draw the lit dot wider or darker.
    // Tilezone's second dot read as "size 44x24 vs 24x24", lit on one side only (Shopify held-back stores,
    // 2026-12-23). The part's other dots, lit alike on both pages, are still compared. PRESERVE_OFF=dotLitLooks
    if (l.kind === 'dot' && !l.on !== !c.on && !ruleOff('dotLitLooks')) continue;
    // Nor is a control that is part of a round the copy takes on a timer as the site did (timed-parts.mjs; the copy
    // names such parts): each page is on whichever stop it has got to when it is read, and the control is drawn for
    // that stop. Uptut's five tabs step every six seconds and the current tab's arrow and ground are coloured; the
    // copy, going round as the live page does, was held for the colour of a tab that was current on one page and not
    // on the other (redo round, 2026-12-25). Whether it answers a press is still checked. PRESERVE_OFF=roundLooks
    if (c.round && !ruleOff('roundLooks')) continue;
    if ((thin || size || paint || faint) && !lost['control-looks-different'].some((x) => x.base === base)) lost['control-looks-different'].push({ base, at, detail: `${prof}: ${l.kind} in ${where(k)} is drawn differently (${[thin && `line ${ls.strokeWidth} vs ${cs.strokeWidth}`, size && `size ${ls.w}x${ls.h} vs ${cs.w}x${cs.h}`, paint && 'colour', faint && `seen at ${Math.round((ls.opacity ?? 1) * 100)}% vs ${Math.round((cs.opacity ?? 1) * 100)}%`].filter(Boolean).join(', ')})` });
  }
  for (const [k, n] of Object.entries(live.counts || {})) {
    if (k.endsWith('|buy') || k.endsWith('|play') || k.endsWith('|press')) continue;
    const m = copy.counts?.[k] || 0;
    // A row that goes to and fro by itself shows one arrow at a time, the one for the side it can go to, and each page
    // is read at whichever end it has got to: Little Big Bikes' press quotes showed "previous" on the live page and
    // "next" in the copy, which has both (Shopify, 2026-12-27). Not missing while the copy's own rests, faded away,
    // beside its other one. Other platforms. PRESERVE_OFF=arrowResting
    const twin = k.endsWith('|prev') ? k.replace(/prev$/, 'next') : k.endsWith('|next') ? k.replace(/next$/, 'prev') : null;
    if (m === 0 && twin && copy.resting?.[k] && copy.counts?.[twin]) continue;
    if (m === 0 && n >= (k.endsWith('|dot') ? 2 : 1)) lost['control-missing'].push({ at: { blockId: k.split('|')[1] }, detail: `${prof}: ${where(k)} has ${n} ${k.split('|')[2]} control(s) on the live page, none in the copy` });
  }
  for (const b of copy.buy || []) if (!b.note) lost['buy-button-no-note'].push({ at: b.at, detail: `${prof}: "${b.label}" does nothing in the copy instead of showing the preview note` });
  return lost;
}
