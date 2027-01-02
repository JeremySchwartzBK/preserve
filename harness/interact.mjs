// Clicks and hovers that plugins drive (plugin replay step 2b; Jeremy approved 2026-11-18, thread "Plan support for
// Squarespace plugins"). A plugin (Will Myers, Ghost Plugins, Square Refresh, SquareKicker, an owner's own code) opens
// a mega menu on hover, a slide-out panel or an accordion on click, swaps a picture under the pointer. The copy drops
// the plugin's script, so none of that happened in the Preserve: the quality check held such sites for "hover effect
// lost" or "dropdown doesn't open" (Field Theory, Ela House, Honeybelle, Samuel Sparrow in the Nov 16 run).
//
// Watch and replay, never the plugin's code: while capturing, we note which elements plugin code (anything that isn't
// Squarespace's own) listens on for clicks or the pointer (LISTEN_INIT, installed before the page's scripts run). Each
// one is hovered (desktop) and clicked or tapped, and we record what the plugin changed: class names, other attributes
// and inline styles on elements already there, and elements it added. Only changes that show on screen are kept, and
// nothing that changes by itself while we wait (a slideshow) counts. We also note how each one closes again: when the
// pointer leaves, a second click, Escape, or a click elsewhere. The elements involved are numbered (data-pv-at), the
// recorded states go in the page as data (script#preserve-acts-data, of a type of our own: the scrub step drops JSON data), elements a plugin added go back in the page
// hidden (inline display:none, its own display kept in data-pv-hide) so every later step (pictures, our own stylesheet) treats them as part of the page, and our
// stand-in (build.mjs ACT_SCRIPT) makes the same changes on the same gestures. Our own stylesheet (own-css.mjs) shows
// each state once and writes its look as rules, as it does for galleries.

// Installed with addInitScript, before any of the page's scripts: remembers which elements code from outside
// Squarespace listens on, for clicks ("c") or the pointer arriving ("h"). The caller is read from the call stack: a
// frame from a plugin's address, or from the page itself (code the owner pasted in), makes it a plugin's listener.
// Just before the page is saved: anything our presses changed that has since gone back to a value one of them made
// (the page's own code putting itself where our tap left it) is put back as the page was before we pressed anything.
// Only such values: a change the page made for its own reasons (a picture that finished loading) stays.
export const PUT_BACK_TAPS = () => {
  let n = 0;
  for (const [e, o] of window.__pvTapBase || []) for (const a in o) {
    const v = e.getAttribute(a);
    if (v !== o[a].base && o[a].made.includes(v)) { if (o[a].base === null) e.removeAttribute(a); else e.setAttribute(a, o[a].base); n++; }
  }
  return n;
};

export const LISTEN_INIT = `(() => {
  if (window.__pvL) return;
  const SQ = /(^|\\.)(squarespace\\.com|sqspcdn\\.com|squarespace-cdn\\.com)(:|\\/|$)/;
  const KIND = { click: 'c', mousedown: 'c', mouseup: 'c', pointerdown: 'c', pointerup: 'c', touchstart: 'c', touchend: 'c',
    mouseenter: 'h', mouseover: 'h', pointerenter: 'h', pointerover: 'h' };
  const reg = new Map(), deleg = { c: 0, h: 0, m: 0 }, own = new Set();
  window.__pvL = { reg, deleg, own };
  const orig = EventTarget.prototype.addEventListener;
  const fromPlugin = () => {
    const lim = Error.stackTraceLimit; Error.stackTraceLimit = 40;
    const st = new Error().stack || ''; Error.stackTraceLimit = lim;
    const hosts = [];
    for (const l of st.split('\\n').slice(2)) { const m = /(https?:\\/\\/[^/\\s)]+)[^\\s)]*:\\d+:\\d+/.exec(l); if (m) hosts.push(m[1].replace(/^https?:\\/\\//, '')); }
    return hosts.some((h) => !SQ.test(h));
  };
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    try {
      const k = KIND[type];
      if (k && fromPlugin()) {
        if (this instanceof Element) { const r = reg.get(this) || {}; r[k] = 1; reg.set(this, r); }
        else if (this === document || this === window) deleg[k]++;
      }
      // (The page's own code following every move of the pointer: see hoverSweep.)
      else if ((type === 'mousemove' || type === 'pointermove') && (this === document || this === window) && fromPlugin()) deleg.m++;
      // What the site builder's own code listens on for a press is noted apart (see "own-scroll" below).
      else if (k === 'c' && this instanceof Element) own.add(this);
    } catch (e) { /* never get in the page's way */ }
    return orig.call(this, type, fn, o);
  };
  // The same through a handler property (button.onclick = ...): a plugin's phone menu wired that way was never pressed,
  // and the copy's menu button did nothing (State of Sage's popout menu, gap row 156).
  const PROP = { onclick: 'c', onmousedown: 'c', onmouseup: 'c', onpointerdown: 'c', onpointerup: 'c', ontouchstart: 'c', ontouchend: 'c',
    onmouseenter: 'h', onmouseover: 'h', onpointerenter: 'h', onpointerover: 'h' };
  for (const P of [HTMLElement.prototype, SVGElement.prototype]) for (const p in PROP) {
    const d = Object.getOwnPropertyDescriptor(P, p);
    if (!d || !d.set || !d.configurable) continue;
    Object.defineProperty(P, p, { ...d, set(fn) {
      try { if (fn && fromPlugin()) { const r = reg.get(this) || {}; r[PROP[p]] = 1; reg.set(this, r); } } catch (e) { /* never get in the page's way */ }
      return d.set.call(this, fn);
    } });
  }
  // What the page is still fetching (a press that opens a window may fetch what goes in it): counted, so the recorder
  // can wait for it. Never in the page's way.
  const net = window.__pvNet = { seq: 0, open: new Set() };
  try {
    const f0 = window.fetch;
    if (f0) window.fetch = function () { const r = f0.apply(this, arguments); try { const id = ++net.seq; net.open.add(id); const done = () => net.open.delete(id); r.then(done, done); setTimeout(done, 8000); } catch (e) { /* as above */ } return r; };
    const s0 = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () { try { const id = ++net.seq; net.open.add(id); const done = () => net.open.delete(id); this.addEventListener('loadend', done); setTimeout(done, 8000); } catch (e) { /* as above */ } return s0.apply(this, arguments); };
  } catch (e) { /* as above */ }
})();`;

import { slottedHelper, OVERLAY_SELECTORS, markPromos, keepOwnLayers, otherPlatform, parkPointer } from './lib.mjs';
import { ruleOff } from './rules.mjs';
import { recordTabSlides } from './tab-slides.mjs';

// In the page, right after a press: did the press send the page somewhere else? If so, where it came to rest is written
// on the control (data-pv-goto) as a place the copy can find again at any window size: the top or the end of the page,
// or an edge of a part of the page (marked data-pv-goto-at), with what is left over in px. The page is then put back
// where it was. Links to a named place on the page are not ours: those already work. A control as big as a section
// (a listener on a whole area) is left alone, so presses elsewhere in it keep doing what they do.
export async function pressScroll([i, y0, py]) {
  if (Math.abs(scrollY - y0) < 60) return false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let y = scrollY, still = 0;
  for (let k = 0; k < 24 && still < 2; k++) { await wait(150); if (Math.abs(scrollY - y) < 1) still++; else still = 0; y = scrollY; }
  const back = () => scrollTo({ top: y0, left: scrollX, behavior: 'instant' });
  const t = document.querySelector(`[data-preserve-ic~="${i}"]`);
  if (!t || Math.abs(scrollY - y0) < 60) { back(); return false; }
  const tr = t.getBoundingClientRect();
  if (tr.width * tr.height > innerWidth * innerHeight * 0.25) { back(); return false; }
  const a = t.closest('a[href]'), h = (a && a.getAttribute('href')) || '';
  if (/^#./.test(h)) { let g = null; try { g = document.getElementById(decodeURIComponent(h.slice(1))); } catch {} if (g) { back(); return false; } }
  const max = document.documentElement.scrollHeight - innerHeight;
  let goal = null;
  if (scrollY <= 2) goal = { top: 1 };
  else if (scrollY >= max - 2) goal = { end: 1 };
  else {
    // An edge of a wide part of the page that now sits at the top of the window, or just under a bar that stays at the
    // top (a banner's arrow stops with the banner's end under the site's header): the largest part whose edge is there.
    // Failing that, the nearest edge, with how far off it is. Parts that stay put in the window are no place to go.
    const memo = new WeakMap(), stays = (e) => { if (!e || e === document.body || e === document.documentElement) return false; if (memo.has(e)) return memo.get(e); const v = /fixed|sticky/.test(getComputedStyle(e).position) || stays(e.parentElement); memo.set(e, v); return v; };
    let bar = 0;
    for (let e = document.elementFromPoint(innerWidth / 2, 2); e && e !== document.body; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) { const r = e.getBoundingClientRect(); if (r.top <= 2 && r.height < innerHeight * 0.4) bar = Math.max(bar, r.bottom); }
    let best = null;
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect(); if (r.width < innerWidth * 0.6 || r.height < 40) continue;
      if (e.closest('[data-preserve-busy]') || stays(e)) continue;
      for (const [edge, v] of [['t', r.top], ['b', r.bottom]]) for (const under of bar ? [bar, 0] : [0]) {
        const d = Math.abs(v - under), exact = d <= 3, area = r.width * r.height;
        if (d > 200) continue;
        if (!best || (exact && !best.exact) || (exact === best.exact && (exact ? area > best.area : d < best.d - 0.5))) best = { e, edge, d, exact, area, o: exact ? 0 : -v, bar: exact && under > 0 };
      }
    }
    if (!best) { back(); return false; }
    const n = String((window.__pvGotoN = (window.__pvGotoN || 0) + 1));
    if (!best.e.hasAttribute('data-pv-goto-at')) best.e.setAttribute('data-pv-goto-at', n);
    goal = { t: best.e.getAttribute('data-pv-goto-at'), e: best.edge, o: Math.round(best.o), ...(best.bar ? { bar: 1 } : {}) };
  }
  // (How far the control itself rose in the window: see "opensAndGoes" below.)
  if (py !== undefined) t.__pvRose = [Math.round(py - tr.top - tr.height / 2), Math.round(tr.top + tr.height / 2)];
  t.setAttribute('data-pv-goto', JSON.stringify(goal));
  back();
  return true;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A look into the page that waits on the page's own clock (its timers, its frames) is bounded by ours as well: after a
// press that switched insitro.com to another page in place, the page's timers stopped firing, the wait for its
// animations to end never returned, and the capture stood still until it was stopped at 30 minutes (custom-built
// sites, round 1, 2026-12-22). A wait that runs out counts as settled; a hover's frames, as none recorded.
const within = (p, ms, dflt) => Promise.race([p, sleep(ms).then(() => dflt)]);
export const FROZEN = 'the page stopped answering while we pressed';
// The recorder as a whole ran far past its time without the tab freezing: one step waited on something that never came
// (Sendwave's capture stood still between listing what to press and the first press, until the capture was stopped at
// 30 minutes; Ro's the same way; custom-built sites, round 2, 2026-12-22). The capture takes that layout again without
// presses, as for FROZEN.
export const STALLED = 'the presses ran far past their time';
// Asked every few seconds whether the page still answers; two missed answers in a row (15 s each) and it has not.
// A look that fails because the page has just moved on to another document is an answer.
async function watchFrozen(page, stop, { every = 5000, wait = 15000 } = {}) {
  for (let miss = 0; !stop.done;) {
    await sleep(every); if (stop.done) return;
    miss = (await within(page.evaluate(() => 1).catch(() => 1), wait, 0)) ? 0 : miss + 1;
    if (miss >= 2 && !stop.done) throw new Error(FROZEN);
  }
}
const PX = 48;
// Attributes a picture's loader sets when it comes into view.
export const LAZY_ATTR = /^(src|srcset|sizes|loading|data-src|data-srcset|data-loader|data-load|data-loaded|data-image-.*|data-image)$/; // a pixel counts as changed past this sum of channel differences (behavior.mjs)

// Already replayed by our own stand-ins, or not this step's job: galleries, plugin carousels (one click is one step of
// many, a later step's job), video players, sliders, tickers, followers, scroll effects,
// forms, checkout, and Squarespace's own header menus (MENU_SCRIPT). A map stays as it was saved: clicking one opens
// Google's place cards, whose links and cursors point at Google (Developt, 2026-12-08 check).
const SKIP_IN = '[data-pv-cck],[data-pv-rdi],[data-pv-rdk]:has([data-pv-rdi]),.gm-style,.sqs-block-map,.accordion-items-container,.flickity-enabled,.slick-slider,.swiper,.splide,.glide,.owl-carousel,.sqs-video-icon,.sqs-video-wrapper,.video-player,[data-pv-gal],[data-pv-swiper],[data-pv-swd],[data-pv-sw-next-of],[data-pv-sw-prev-of],[data-pv-tick],[data-pv-pointer],[data-pv-scroll],[data-pv-htrack],[data-pv-scrollshow],form,.sqs-add-to-cart-button,[data-add-to-cart],.header-burger,.header-menu,iframe';

// The changes between two attribute records, per element: class names added and removed, inline style properties,
// other attributes.
export function splitChange(attr, ov, nv) {
  if (attr === 'class') {
    const o = new Set((ov || '').split(/\s+/).filter(Boolean)), n = new Set((nv || '').split(/\s+/).filter(Boolean));
    const add = [...n].filter((x) => !o.has(x)), rem = [...o].filter((x) => !n.has(x));
    return add.length || rem.length ? { c: [add, rem] } : null;
  }
  if (attr === 'style') {
    const parse = (t) => Object.fromEntries((t || '').split(';').map((x) => { const i = x.indexOf(':'); return i < 0 ? null : [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; }).filter((x) => x && x[0]));
    const o = parse(ov), n = parse(nv), s = {};
    for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) if (o[k] !== n[k]) s[k] = [o[k] ?? null, n[k] ?? null];
    return Object.keys(s).length ? { s } : null;
  }
  return ov === nv ? null : { a: { [attr]: [ov, nv] } };
}

// Share of pixels that changed between b and c but not between a and b (what moves by itself doesn't count).
function changedPixels(a, b, c, skip = [], over = []) {
  let n = 0;
  const inside = (list, x, y) => list.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
    if (skip.length && inside(skip, x, y) && !(over.length && inside(over, x, y))) continue;
    const i = (y * c.width + x) * 4;
    const d = (p, q) => Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]);
    if (d(b, c) > PX && d(a, b) <= PX) n++;
  }
  return n / ((c.width / 2) * (c.height / 2));
}

// The same count inside one box of the window, every pixel, as a share of the box.
function changedIn(a, b, c, box) {
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y)), x1 = Math.min(c.width, Math.ceil(box.x + box.w)), y1 = Math.min(c.height, Math.ceil(box.y + box.h));
  if (x1 - x0 < 4 || y1 - y0 < 4) return 0;
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * c.width + x) * 4;
    const d = (p, q) => Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]);
    if (d(b, c) > PX && d(a, b) <= PX) n++;
  }
  return n / ((x1 - x0) * (y1 - y0));
}

// A control keeps no pointed-at look our presses left on it. SoccerMaxx's tabs slide a dark fill in as the pointer
// comes and out as it goes; in a full capture two of its tab presses were noted as not undone and those two tabs were
// saved solid black with their names unseen, while on a quiet machine the same presses left nothing behind
// (Shopify working set, 2026-12-26). How each control and what is inside it was styled is noted before the first try;
// at the end, with the pointer on nothing, one that is otherwise as it was (same classes, same state) has a leftover
// style put back. One whose style moves by itself, before or after, is left alone. PRESERVE_OFF=controlsAtRest
const noteRest = (page) => page.evaluate(async () => {
  // The part that stood open as the page opened stands open again before the presses begin (noteCurrent, below).
  for (const [p, r] of window.__pvCur0 || []) if (p.isConnected && p.children.length === r.length && r.every(([e, , c]) => e.parentElement === p && e.getAttribute('class') === c)) for (const [e, v] of r) if (e.getAttribute('aria-current') !== v) { if (v == null) e.removeAttribute('aria-current'); else e.setAttribute('aria-current', v); }
  const inside = (c) => [c, ...c.querySelectorAll('*')].slice(0, 40).filter((e) => !e.closest('[data-pv-gi],[data-pv-scroll],[data-pv-gal-pick]'));
  const state = (c) => ['class', 'disabled', 'aria-selected', 'aria-expanded', 'aria-pressed', 'aria-current'].map((a) => c.getAttribute(a)).join('|');
  const at = () => new Map([...document.querySelectorAll('[data-preserve-ic]')].slice(0, 80).map((c) => [c, { s: state(c), in: inside(c).map((e) => [e, e.getAttribute('style')]) }]));
  const one = at(); await new Promise((r) => setTimeout(r, 300));
  for (const o of one.values()) o.in = o.in.filter(([e, v]) => e.getAttribute('style') === v);
  // (And which of several parts side by side is the open one: "currentAtRest".)
  const row = (p) => [...p.children].map((e) => [e, e.getAttribute('aria-current'), e.getAttribute('class')]), rows = [];
  for (const e of document.querySelectorAll('[aria-current="true"]')) { const p = e.parentElement; if (rows.length < 40 && p && p.children.length > 1 && p.children.length <= 12 && !rows.some((r) => r[0][0].parentElement === p) && !e.closest('[data-pv-gal],[data-pv-swiper],[data-pv-swd],[data-pv-gi],[data-pv-gal-pick],[data-pv-rdi],.swiper,.slick-slider,.flickity-enabled,.splide,.glide,.keen-slider,a')) rows.push(row(p)); }
  await new Promise((r) => setTimeout(r, 300));
  window.__pvTicks = [...document.querySelectorAll('input[type=checkbox],input[type=radio]')].slice(0, 3000).map((e) => [e, e.checked]);
  window.__pvNums = [...document.querySelectorAll('input[type=number],input[name=quantity],input[name="updates[]"]')].slice(0, 60).map((e) => [e, e.value]);
  window.__pvAtRest = { at: one, state, rows: rows.filter((r) => r.every(([e, v, c]) => e.getAttribute('aria-current') === v && e.getAttribute('class') === c)) };
}).catch(() => {});
// Which of several parts side by side stands open as the page opens, noted before the first pointer move. By the time
// the presses began, Sharge's four panels had been left with the fourth open by a step before them, and that was
// taken for the resting one: the copy opened on it, or on none, where the site opens on the first (2026-12-28). Only
// where the open part itself is the larger, so a tab whose panel stands elsewhere is not turned without its panel.
// PRESERVE_OFF=currentFirst
export function noteCurrent() {
  const out = [];
  for (const e of document.querySelectorAll('[aria-current="true"]')) {
    const p = e.parentElement; if (out.length >= 40 || !p || p.children.length < 2 || p.children.length > 12 || e.closest('a') || out.some((o) => o[0] === p)) continue;
    const kids = [...p.children], me = e.getBoundingClientRect(); if (kids.filter((k) => k.getAttribute('aria-current') === 'true').length !== 1) continue;
    if (!kids.every((k) => { const r = k.getBoundingClientRect(); return k === e || me.height > r.height + 8 || me.width > r.width + 8; })) continue;
    out.push([p, kids.map((k) => [k, k.getAttribute('aria-current'), k.getAttribute('class')])]);
  }
  window.__pvCur0 = out; return out.length;
}
// The site's own code is told so as well, by pointing at the one that stood open: Sharge remembers which panel it opened
// last and shuts that one, so with only the look put back, pointing at the second shut the fourth and left the first
// open beside it, and the copy was saved with two open (2026-12-29). Before the parts to press are picked, since which
// one is "open" is read there. Desktop. PRESERVE_OFF=currentPointed
const pointCurrent = async (page) => {
  const off = () => page.evaluate(() => (window.__pvCur0 || []).map(([p, r], n) => (p.isConnected && p.children.length === r.length && r.every(([e]) => e.parentElement === p) && r.some(([e, v]) => e.getAttribute('aria-current') !== v) ? n : -1)).filter((n) => n >= 0)).catch(() => []);
  const rows = (await off()).slice(0, 8); if (!rows.length) return 0; let n = 0;
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  for (const i of rows) {
    const q = await page.evaluate(async (i) => { const e = window.__pvCur0[i][1].find((r) => r[1] === 'true')[0]; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 250));
      const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, t = document.elementFromPoint(x, y); return t && e.contains(t) ? { x, y } : null; }, i).catch(() => null);
    if (!q) continue; await page.mouse.move(q.x, q.y); await page.mouse.move(q.x + 2, q.y); await sleep(400); await parkPointer(page); n++;
  }
  await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y0).catch(() => {}); await sleep(200);
  return n;
};
// Put back once more as the page is saved, after the passes at other window widths. PRESERVE_OFF=currentAtSave
export function putCurrent() {
  let n = 0;
  for (const [p, r] of window.__pvCur0 || []) if (p.isConnected && p.children.length === r.length && r.every(([e, , c]) => e.parentElement === p && e.getAttribute('class') === c)) for (const [e, v] of r) if (e.getAttribute('aria-current') !== v) { if (v == null) e.removeAttribute('aria-current'); else e.setAttribute('aria-current', v); n++; }
  return n;
}
// A number a press of ours changed goes back to what it was, told to the page as a visitor's typing is, so what the
// store writes from it goes back too: "+" beside the quantity was pressed, rightly not kept, and United Boxing's copy
// said "Add to cart, $350.00" for a $175.00 bag (Shopify held-back run 2, 2026-12-27). PRESERVE_OFF=numbersBack
const numbersBack = (page) => page.evaluate(async () => {
  const N = (window.__pvNums || []).filter(([e, v]) => e.isConnected && e.value !== v); window.__pvNums = null;
  for (const [e, v] of N) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }
  if (N.length) await new Promise((r) => setTimeout(r, 1200));
  return N.length;
}).catch(() => 0);
// Of parts side by side of which one is open (aria-current="true"), the one open at rest is open again at the end.
// Sharge's four panels open the one under the pointer; the pointer's last pass left none open, and the copy showed four
// shut panels where the site opens with the first (Shopify held-back run 2, 2026-12-27). Only where that attribute is
// all that differs. PRESERVE_OFF=currentAtRest
const backToRest = (page) => page.evaluate(async (cur) => {
  const R = window.__pvAtRest; if (!R) return 0; window.__pvAtRest = null; const left = []; let put = 0;
  if (cur) for (const r of R.rows || []) {
    if (!r.every(([e, , c]) => e.isConnected && e.getAttribute('class') === c)) continue;
    for (const [e, v] of r) if (e.getAttribute('aria-current') !== v) { if (v == null) e.removeAttribute('aria-current'); else e.setAttribute('aria-current', v); put++; }
  }
  for (const [c, o] of R.at) if (c.isConnected && R.state(c) === o.s) for (const [e, v] of o.in) if (e.isConnected && e.getAttribute('style') !== v) left.push([e, v, e.getAttribute('style')]);
  if (!left.length) return put; await new Promise((r) => setTimeout(r, 300));
  let n = put; for (const [e, v, now] of left) if (e.getAttribute('style') === now) { if (v == null) e.removeAttribute('style'); else e.setAttribute('style', v); n++; }
  return n;
}, !ruleOff('currentAtRest')).catch(() => 0);

// A box or round button our presses ticked is unticked again, and one they unticked is ticked. Burnside's "Compare"
// boxes, and thirty of Premiata's, are empty on the site and were saved ticked: nothing took our ticks back, and the
// menu recorder after us writes a box as it finds it (Shopify working set, 2027-01-01). Set without an event, so the
// site does not answer it as a press. PRESERVE_OFF=ticksBack
const ticksBack = (page) => page.evaluate(() => {
  let n = 0;
  // (The ticked ones first: ticking a round button unticks the others of its group by itself.)
  for (const want of [true, false]) for (const [e, was] of window.__pvTicks || []) if (was === want && e.isConnected && e.checked !== was) { e.checked = was; n++; }
  return n;
}).catch(() => 0);

const restRule = () => otherPlatform() && !ruleOff('controlsAtRest');

// Styles a press brought in for a window that is shut again dress that window only. Hikeep's quick view loads a
// product page's own <style> (".badge { background: red }") into the home page, and it stayed after the window
// closed: every sale label on the phone copy was saved red where the site opens with yellow (2026-12-26). The page's
// <style> tags are noted before the first try; at the end, one that is new and lies in a box not showing has its rules
// held to that box. One in a box that shows is left as it is. PRESERVE_OFF=lateStylesHeld
const lateRule = () => otherPlatform() && !ruleOff('lateStylesHeld');
const noteStyles = (page) => page.evaluate(() => { window.__pvStyles0 = new Set(document.querySelectorAll('style')); }).catch(() => {});
const holdLateStyles = (page) => page.evaluate(() => {
  const had = window.__pvStyles0; if (!had) return 0; window.__pvStyles0 = null; let n = 0;
  const unseen = (e) => !e.getClientRects().length && getComputedStyle(e).display !== 'contents' || getComputedStyle(e).visibility === 'hidden';
  const parts = (sel) => { const out = []; let d = 0, q = '', at = 0; for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (c === '\\') { i++; continue; } if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && !d) { out.push(sel.slice(at, i)); at = i + 1; } } out.push(sel.slice(at)); return out.map((x) => x.trim()); };
  const hold = (sel, w) => parts(sel).map((x) => { const m = /(::[\w-]+(\([^()]*\))?|:(before|after|first-line|first-letter))(:[\w-]+)*$/.exec(x), i = m ? m.index : x.length; return x.slice(0, i) + w + x.slice(i); }).join(', ');
  const walk = (rules, w) => { for (const r of rules) { if (r.selectorText != null && r.style) { const was = r.selectorText; r.selectorText = hold(was, w); if (r.selectorText === was) return false; } else if (r.cssRules && !/keyframes/i.test(r.constructor.name) && !walk(r.cssRules, w)) return false; } return true; };
  for (const st of document.querySelectorAll('body style')) {
    if (had.has(st) || !st.sheet || st.closest('svg') || !st.parentElement) continue;
    let box = null; for (let e = st.parentElement; e && e !== document.body; e = e.parentElement) if (unseen(e)) box = e;
    if (!box) continue;
    if (!box.hasAttribute('data-pv-late')) box.setAttribute('data-pv-late', String(document.querySelectorAll('[data-pv-late]').length + 1));
    const id = box.getAttribute('data-pv-late'), text = st.textContent;
    if (walk(st.sheet.cssRules, `:where([data-pv-late="${id}"], [data-pv-late="${id}"] *)`)) { st.textContent = [...st.sheet.cssRules].map((r) => r.cssText).join('\n'); n++; } else st.textContent = text;
  }
  return n;
}).catch(() => 0);

// A request that puts something in a shop's cart.
export const fillsCart = (q) => q.method() !== 'GET' && /\/(cart|basket|bag)\/add(\.js(on)?)?\/?$/i.test(new URL(q.url()).pathname);

// A window the page left open over everything (a <dialog open> laid over the window, not marked as a pop-up) is shut as a
// visitor would, with its own close button, else by the browser's own way of closing one. Guests on Earth's "quick add"
// window does not listen for Escape: left open by an earlier step, it lay over 30 of the page's 36 buttons, the phone's
// menu button among them, and none of those was pressed (Shopify working set, 2026-12-29). Given a button's number, only
// one that lies over that button and does not hold it. Other platforms only. PRESERVE_OFF=leftDialogs
export async function shutLeftDialogs(page, i = null) {
  const step = (hard) => page.evaluate(([i, hard, windows]) => { let esc = false;
    const e = i == null ? null : document.querySelector(`[data-preserve-ic~="${i}"]`); if (i != null && !e) return 0; let n = 0;
    const over = (d) => { const pts = e ? (() => { const r = e.getBoundingClientRect(); return [[r.left + r.width / 2, r.top + r.height / 2]]; })() : [[0.5, 0.5], [0.5, 0.15], [0.5, 0.85], [0.15, 0.5], [0.85, 0.5]].map(([x, y]) => [x * innerWidth, y * innerHeight]);
      return pts.filter(([x, y]) => d.contains(document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), Math.min(innerHeight - 1, Math.max(0, y))))).length >= (e ? 1 : 3); };
    // (One that is not a <dialog> but says it is a window over the page: only its own close button, then Escape below.
    // Hikeep's product windows are elements of the theme's own. PRESERVE_OFF=leftWindows)
    if (windows) for (const d of document.querySelectorAll('[role="dialog"][aria-modal="true"]:not(dialog)')) {
      if ((e && d.contains(e)) || d.closest('[data-preserve-promo]') || !/fixed/.test(getComputedStyle(d).position) || !over(d)) continue;
      const x = [...d.querySelectorAll('button,[role="button"]')].find((b) => /\bclose\b|dismiss/i.test([b.getAttribute('aria-label'), b.getAttribute('class'), b.getAttribute('title')].join(' ')));
      if (hard) { esc = true; continue; } if (x) x.click(); n++;
    }
    for (const d of document.querySelectorAll('dialog[open],dialog:modal')) {
      if ((e && d.contains(e)) || d.closest('[data-preserve-promo]') || !/fixed/.test(getComputedStyle(d).position) && !d.matches(':modal') || !over(d)) continue;
      if (!d.open) { d.setAttribute('open', ''); d.close(); n++; continue; } // (Its mark written away by hand, by the site or by our undoing, a modal window still lies over the page, and close() alone does nothing.)
      const x = hard ? null : [...d.querySelectorAll('button,[role="button"]')].find((b) => /\bclose\b|dismiss/i.test([b.getAttribute('aria-label'), b.getAttribute('class'), b.getAttribute('title')].join(' ')));
      if (x) x.click(); else if (d.close) d.close(); n++;
    }
    return esc ? -1 : n;
  }, [i, hard, !ruleOff('leftWindows')]).catch(() => 0);
  const n = await step(false); if (!n) return 0;
  await sleep(700); const m = await step(true); if (m < 0) await page.keyboard.press('Escape').catch(() => {}); if (m) await sleep(m < 0 ? 700 : 300); return n;
}

// The last step before a page is saved: a window over the page that one of the recorded presses opens, and that stands there
// opened, is put back as that press found it. Hikeep's fourth "shop the look" window stood open in the phone copy though
// the theme held it for shut (its lock on the page was off), so neither its close button nor Escape did anything
// (Shopify working set, 2027-01-02). Returns how many. Other platforms only. PRESERVE_OFF=leftDialogsAtSave
export const restDialogs = () => { let S, n = 0; try { S = JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch { return 0; } if (!Array.isArray(S)) S = S.s || [];
  for (const d of document.querySelectorAll('[role="dialog"][aria-modal="true"][data-pv-at],dialog[data-pv-at]')) {
    if (d.closest('[data-preserve-promo]') || !/fixed/.test(getComputedStyle(d).position) || !d.checkVisibility({ visibilityProperty: true })) continue;
    const pts = [[0.5, 0.5], [0.5, 0.15], [0.5, 0.85], [0.15, 0.5], [0.85, 0.5]]; if (pts.filter(([x, y]) => d.contains(document.elementFromPoint(x * innerWidth, y * innerHeight))).length < 3) continue;
    const id = d.getAttribute('data-pv-at'), all = S.filter((s) => s.ch && s.ch[id]).map((s) => s.ch[id]); if (!all.length) continue;
    const a = all[0].a || {}, c = all[0].c || [[], []], says = JSON.stringify([a, c]); if (!Object.keys(a).length && !c[0].length && !c[1].length || all.some((x) => JSON.stringify([x.a || {}, x.c || [[], []]]) !== says)) continue;
    if (Object.keys(a).some((k) => k !== 'style' && d.getAttribute(k) !== a[k][1]) || c[0].some((k) => !d.classList.contains(k)) || c[1].some((k) => d.classList.contains(k))) continue;
    for (const k in a) if (a[k][0] === null) d.removeAttribute(k); else d.setAttribute(k, a[k][0]); d.classList.remove(...c[0]); d.classList.add(...c[1]); n++;
  }
  return n; };

// A window that came up by itself and that a button on the page opens too (it names the window in aria-controls, or links
// to its id) is shut as a visitor would, with Escape or its own close button, and is then a window like any other: at
// rest it is shut, and its button is pressed. Mackage's sign-up window comes up five seconds after load and from the
// envelope in its header; put aside as a pop-up, its opening was never seen whole, and it was saved with no box, 635 px
// at the top of the desktop page (2026-12-28). One that does not shut stays a pop-up. Returns how many were shut.
// Other platforms only. PRESERVE_OFF=ownWindowShut
async function shutOwnWindows(page) {
  // The marked windows a button in view names; how each stands, and where its close button is.
  const ids = await page.evaluate(() => [...document.querySelectorAll('[data-preserve-promo][id]')].filter((e) => {
    const id = CSS.escape(e.id); let by = []; try { by = [...document.querySelectorAll(`[aria-controls~="${id}"],a[href="#${id}"]`)]; } catch {}
    return by.some((b) => { const r = b.getBoundingClientRect(); return !e.contains(b) && r.width > 4 && r.height > 4 && b.checkVisibility({ visibilityProperty: true, opacityProperty: true }); });
  }).map((e) => e.id).slice(0, 3));
  const look = (id) => page.evaluate((id) => {
    const e = document.getElementById(id); if (!e) return { up: false }; const all = [];
    const walk = (r) => { for (const x of r.children) { all.push(x); if (x.shadowRoot) walk(x.shadowRoot); walk(x); } };
    all.push(e); if (e.shadowRoot) walk(e.shadowRoot); walk(e);
    const shows = (x, n) => { const r = x.getBoundingClientRect(); return r.width >= n && r.height >= n && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && x.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };
    if (!all.some((x) => shows(x, 40))) return { up: false };
    const names = (x) => ['aria-label', 'title', 'part', 'class', 'id', 'name'].map((a) => x.getAttribute(a) || '').join(' ');
    const c = all.find((x) => x.matches('button,[role="button"],a') && shows(x, 8) && (/^\s*(x|×|✕|✖|close)\s*$/i.test(x.textContent || '') || /close|dismiss/i.test(names(x))));
    const r = c && c.getBoundingClientRect(); return { up: true, at: r ? [r.left + r.width / 2, r.top + r.height / 2] : null };
  }, id);
  let n = 0;
  for (const id of ids) {
    const mark = (on) => page.evaluate(([id, on]) => { const e = document.getElementById(id); if (e) on ? e.setAttribute('data-preserve-promo', '') : e.removeAttribute('data-preserve-promo'); }, [id, on]);
    await mark(false); let s = await look(id);
    if (s.up) { await page.keyboard.press('Escape').catch(() => {}); await sleep(700); s = await look(id); }
    if (s.up && s.at) { await page.mouse.click(s.at[0], s.at[1]).catch(() => {}); await sleep(900); s = await look(id); await page.mouse.move(-2, 300).catch(() => {}); }
    if (s.up) await mark(true); else { n++; await page.evaluate((id) => document.getElementById(id)?.setAttribute('data-pv-ownshut', ''), id).catch(() => {}); }
  }
  return n;
}

// In the page: the links and buttons that change the page's language, in window.__pvLangs (a WeakSet).
export function markLanguagePickers() {
  // (A cuisine is called Italian or Thai too, and a nail bar sells polish: an English name counts beside "English" only.)
  const ENGL = new Set('french german spanish italian portuguese dutch danish swedish norwegian finnish polish czech greek turkish russian ukrainian arabic hebrew hindi chinese japanese korean thai vietnamese indonesian catalan romanian hungarian welsh'.split(' '));
  const NAMES = new Set(('english fran\u00e7ais francais deutsch espa\u00f1ol espanol italiano portugu\u00eas portugues nederlands dansk svenska norsk suomi polski \u010de\u0161tina \u03b5\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03ac t\u00fcrk\u00e7e \u0440\u0443\u0441\u0441\u043a\u0438\u0439 \u0443\u043a\u0440\u0430\u0457\u043d\u0441\u044c\u043a\u0430 \u0627\u0644\u0639\u0631\u0628\u064a\u0629 \u05e2\u05d1\u05e8\u05d9\u05ea \u4e2d\u6587 \u65e5\u672c\u8a9e \ud55c\uad6d\uc5b4 catal\u00e0 cymraeg').split(' '));
  const CODES = new Set('en fr de es it pt nl da sv no nb fi pl cs el tr ru uk ar he hi zh ja ko th vi id ca ro hu cy eng fra deu esp ita'.split(' '));
  const CODE = /^[a-z]{2,3}([-_][a-z]{2,4})?$/i, set = window.__pvLangs = new WeakSet();
  const words = (e) => (e.textContent.trim() || e.getAttribute('aria-label') || e.getAttribute('title') || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const all = [...document.querySelectorAll('a,button,[role="button"],[role="menuitem"],[role="option"],[onclick],[data-lang],[data-gt-lang],[data-google-lang]')].filter((e) => e !== document.body && e !== document.documentElement);
  const code = all.filter((e) => CODES.has(words(e))), named = all.filter((e) => NAMES.has(words(e)) || ENGL.has(words(e)));
  const by = (e, o) => { let a = e; for (let k = 0; k < 3 && a; k++, a = a.parentElement) if (a !== document.body && a.textContent.length < 400 && a.contains(o)) return true; return false; };
  let n = 0;
  for (const e of all) {
    const at = ['data-lang', 'data-gt-lang', 'data-google-lang', 'data-language', 'hreflang'].some((a) => CODE.test(e.getAttribute(a) || '')) && e.textContent.trim().length < 40;
    const w = words(e);
    if (at || /doGTranslate|googtrans/i.test(e.getAttribute('onclick') || '') || (NAMES.has(w) && (w !== 'english' || named.length > 1)) || (ENGL.has(w) && named.some((o) => words(o) === 'english' && by(e, o))) || (CODES.has(w) && code.some((o) => o !== e && words(o) !== w && by(e, o)))) { set.add(e); n++; for (const c of e.querySelectorAll('*')) set.add(c); }
  }
  return n;
}

// Marketing pop-ups (the copy drops them, insides and all) out of the way while presses are recorded: State of Sage's
// newsletter pop-up had opened over the whole page by then, every press was "covered", and its popout menu button was
// never pressed (gap row 156). A part inside one that sets its own visibility would show through, so its insides too.
export async function recordInteractions(page, prof, opts = {}) {
  // Pop-ups we know only by what they do (a layer that takes every tap) are found now, while one may be open.
  await page.evaluate(markPromos).catch(() => 0);
  const leftShut = otherPlatform() && !ruleOff('leftDialogs') ? await shutLeftDialogs(page) : 0;
  const ownShut = otherPlatform() && !ruleOff('ownWindowShut') ? await shutOwnWindows(page).catch(() => 0) : 0;
  // What the page holds before any press, to tell later what our presses left behind (see LEFT OVER below).
  // (With the pointer off the page first: a menu that opens on hover, opened by where the steps before left the
  // pointer, was already in the page here and so counted as the page's own; Amby's Resources menu, a Framer site,
  // was saved open over the top of every desktop screen. Other platforms only. PRESERVE_OFF=basePointerOff)
  if (otherPlatform() && !ruleOff('leftOpenNew')) {
    if (!ruleOff('basePointerOff')) { await page.mouse.move(-2, Math.round((page.viewportSize() || { height: 800 }).height / 2)).catch(() => {}); await sleep(700); }
    await page.evaluate(() => { const all = document.body.querySelectorAll('*'); window.__pvBase = new WeakSet(all); window.__pvBaseSig = new Set([...all].map((e) => e.tagName + '.' + (e.getAttribute('class') || ''))); }).catch(() => {});
  }
  await page.evaluate((sel) => { const st = document.createElement('style'); st.id = 'pv-acts-pass'; st.textContent = sel + '{visibility:hidden!important;pointer-events:none!important}'; document.head.appendChild(st); }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',')).catch(() => {});
  // Every platform but Squarespace: a marketing pop-up that takes itself out of the page at the first tap anywhere
  // (Klaviyo's sign-up form closes on a tap outside it) is not "part of the page" the press replaced. The first
  // control tried, the phone menu button, was skipped for it on Fjallraven Australia and the copy's phone menu never
  // opened (Shopify measuring batch e, 2026-12-10). The pop-up is dropped from the copy either way.
  if (otherPlatform()) await page.evaluate((sel) => { window.__pvOvSel = sel; }, OVERLAY_SELECTORS.join(',')).catch(() => {});
  // What was marked a pop-up before any press of ours stood there at rest: it stays a pop-up, whatever our presses
  // do to it later (see keepOwnLayers).
  if (otherPlatform()) await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-promo]')) e.__pvPromoRest = 1; }).catch(() => {});
  // A press the site makes from a timer of its own, while we are trying a control, is kept from landing. A page that
  // turns its first-screen tabs every five seconds by "clicking" the next tab closed its phone menu each time (the
  // menu closes on any click outside it), on the live page as under our recorder: the menu opened at our press,
  // shut by itself before we pressed again, our second press opened it once more, and it was left out as "opens
  // over the page and does not close", so the copy's phone menu did nothing (monmariagedigital.fr, Webflow clean
  // test, 2026-12-26). A click made by script counts as the site's answer to a press when it is made while a
  // real one is being handled (a custom arrow that clicks a hidden one), or is one of ours (see press, below); any other is from a
  // timer and is stopped while the recorder runs. What turns by itself is recorded elsewhere (timed-parts.mjs).
  // (The site's answer can come a moment later, too: Homebred's search button loads what it needs and then clicks the
  // opener of its window, some 10 ms on; that click was stopped and its search was left out as "nothing changed"
  // (Shopify working set, 2027-01-02). One within 150 ms of a real click is let through,
  // unless the same set of parts was already seen clicking by itself (tabs on a timer). PRESERVE_OFF=clickSoonAfter)
  // Other platforms. PRESERVE_OFF=timerClicks
  if (otherPlatform() && !ruleOff('timerClicks')) await page.evaluate((noSoon) => {
    if (window.__pvTimerClicksOff) return; let inside = false, n = 0, last = -1e9; const selfMade = new WeakSet();
    const T = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup'];
    const real = () => { if (!inside) { inside = true; setTimeout(() => { inside = false; }, 0); } };
    const seen = (e) => { if (e.isTrusted) real(); };
    const stop = (e) => { const t = performance.now(); if (e.isTrusted) { last = t; real(); return; } if (t > (window.__pvTimerClicksUntil || 0) || inside || (!noSoon && t - last <= 150 && !selfMade.has(e.target.parentNode)) || t - (window.__pvOwnClickAt || -1e9) <= 80) return; if (e.target.parentNode) selfMade.add(e.target.parentNode); e.stopImmediatePropagation(); e.preventDefault(); n++; };
    // (Only while a try is under way: each try pushes this half a minute on, so nothing of ours that clicks by script
    // in a later step is stopped if the recorder ends early.)
    window.__pvTimerClicksUntil = performance.now() + 30000;
    for (const t of T) addEventListener(t, seen, true); addEventListener('click', stop, true);
    window.__pvTimerClicksOff = () => { for (const t of T) removeEventListener(t, seen, true); removeEventListener('click', stop, true); delete window.__pvTimerClicksOff; return n; };
  }, ruleOff('clickSoonAfter')).catch(() => {});
  // A tab that stops answering altogether (a site's own script running without end: insitro.com's, after its menu
  // links had switched pages in place a few times; custom-built sites, round 1, 2026-12-22) is given up on: every
  // look into the page waited for ever, and the capture stood still until it was stopped at 30 minutes. The capture
  // takes that layout again without presses (capture.mjs).
  const stop = {};
  // Ten times the time it is given to press (two minutes on a desktop, one on a phone), and never under five minutes.
  const capMs = opts.capMs ?? Math.max(300000, 10 * (opts.budgetMs ?? actsTime(prof)));
  const cap = (async () => { for (const t = Date.now(); !stop.done && Date.now() - t < capMs;) await sleep(Math.min(1000, capMs)); if (!stop.done) throw new Error(STALLED); })();
  try {
    if (restRule() && prof !== 'mobile' && !ruleOff('currentPointed')) await within(pointCurrent(page), 12000, 0);
    const out = await Promise.race([recordPresses(page, prof, opts), watchFrozen(page, stop), cap]);
    if (restRule() && !ruleOff('numbersBack')) { const n = await within(numbersBack(page), 5000, 0); if (n) out.numbersBack = n; }
    if (restRule() && !ruleOff('ticksBack')) { const n = await within(ticksBack(page), 5000, 0); if (n) out.ticksBack = n; }
    if (restRule()) { if (prof !== 'mobile') await parkPointer(page); await sleep(700); const n = await within(backToRest(page), 5000, 0); if (n) out.atRest = n; }
    // (Tabs whose panels stand side by side: see tab-slides.mjs. PRESERVE_OFF=tabSlides)
    if (!ruleOff('tabSlides')) { const t = await within(recordTabSlides(page, prof), 40000, null); if (t?.strips) out.tabSlides = t; }
    if (ownShut) out.ownShut = ownShut;
    if (leftShut) out.dialogsShut = (out.dialogsShut || 0) + leftShut;
    if (lateRule()) { const n = await within(holdLateStyles(page), 5000, 0); if (n) out.lateStyles = n; }
    return out;
  }
  finally { stop.done = true; await within(page.evaluate(() => document.getElementById('pv-acts-pass')?.remove()).catch(() => {}), 5000); }
}
// Parts that answer the pointer through code that listens on the whole page (a site builder's "interactions": a card
// that changes colour, a button whose arrow slides, set by script, not by a :hover rule). Nothing on the part itself
// says so, so none was ever tried and the copy lost every such effect (zalcore.com's figure cards, 2026-12-21).
// The pointer is taken over what a visitor would point at, a screen at a time, and whatever script then restyles is
// marked as a hover candidate (data-preserve-hs). What changes without the pointer, or wherever the pointer goes (a
// circle that follows it), is not a hover effect. Off: PRESERVE_OFF=hoverSweep.
async function hoverSweep(page, SKIP, { maxMs = 30000, maxMarks = 14, maxScreens = 10 } = {}) {
  const t0 = Date.now();
  // An owner's script can work out from every move of the pointer which card it is over, with no listener on the card
  // and none for the pointer arriving: cards whose text shows under the pointer stayed blank in the copy (60-site
  // test, 2026-12-29). PRESERVE_OFF=sweepOnMoves
  const ok = await page.evaluate(([moves, nearest, halfDrawn]) => {
    const L = window.__pvL; if (!L) return false;
    const all = document.body.getElementsByTagName('*').length; let h = L.deleg.h + (moves ? L.deleg.m || 0 : 0);
    for (const [e, r] of L.reg) if (r.h && e !== document.body && e !== document.documentElement && e.getElementsByTagName('*').length > all * 0.5) h++;
    if (!h) return false;
    const S = window.__pvHS = { log: [], cur: -1, at: [], marks: 0, was: new Map() };
    // (A write that leaves the attribute as it was changed nothing: a site that takes its "open" name off whatever the
    // pointer leaves, open or not, had every row it left counted as one that answers. PRESERVE_OFF=sweepNearest)
    S.came = new WeakSet();
    const came = (t) => { for (let a = t; a && a !== document.body; a = a.parentElement) if (S.came.has(a)) return true; return false; };
    S.mo = new MutationObserver((rs) => { const gone = new Set(); for (const r of rs) { if (r.type === 'childList') { for (const n of r.removedNodes) gone.add(n); for (const n of r.addedNodes) if (n.nodeType === 1 && !gone.has(n)) S.came.add(n); continue; } if (nearest && r.oldValue === r.target.getAttribute(r.attributeName)) continue; S.log.push([S.cur, r.target]); if (halfDrawn && came(r.target)) continue; const o = S.was.get(r.target) || {}; if (!(r.attributeName in o)) { o[r.attributeName] = r.oldValue; S.was.set(r.target, o); } } });
    S.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style', 'class'], attributeOldValue: true, childList: halfDrawn });
    // What already answers the pointer by a listener of its own, or says it opens something, is tried anyway: the
    // sweep stays off it (a menu opened in passing and left open would be the page the presses are then measured on).
    S.known = [...L.reg].filter(([e, r]) => r.h && e !== document.body && e !== document.documentElement && e.getElementsByTagName('*').length <= all * 0.5).map(([e]) => e);
    return true;
  }, [!ruleOff('sweepOnMoves'), !ruleOff('sweepNearest'), otherPlatform() && !ruleOff('halfDrawn')]).catch(() => false);
  if (!ok) return 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  let marks = 0;
  for (let k = 0; k < maxScreens && marks < maxMarks && Date.now() - t0 < maxMs; k++) {
    const pts = await page.evaluate(async ([k, SKIP]) => {
      const S = window.__pvHS, y = k * Math.round(innerHeight * 0.9);
      if (k && y > document.documentElement.scrollHeight - innerHeight + 50) return null;
      scrollTo(0, y); await new Promise((r) => setTimeout(r, 450));
      S.log.length = 0; S.cur = -1; S.at = []; S.was.clear();
      // What a visitor points at: links, buttons, anything drawn with a hand, parts a builder gave an id for its
      // effects, and a coarse grid for the rest. One point per small cell.
      const pts = [], cells = new Set(), put = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 4 || y < 4 || x > innerWidth - 4 || y > innerHeight - 4) return; const c = (x >> 6) + ':' + (y >> 6); if (cells.has(c)) return; const t = document.elementFromPoint(x, y); if (!t || t.closest(SKIP) || t.closest('iframe,video,[data-pv-gal],[data-preserve-busy],[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]') || S.known.some((e) => e.contains(t))) return; cells.add(c); pts.push([x, y]); };
      let n = 0;
      for (const e of document.querySelectorAll('a,button,[role=button],[data-w-id],[class*="card" i],[class*="item" i],[class*="btn" i],[class*="button" i]')) { if (++n > 3000 || pts.length >= 36) break; const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.width * r.height > innerWidth * innerHeight * 0.4) continue; put(r.left + r.width / 2, Math.max(r.top, 0) / 2 + Math.min(r.bottom, innerHeight) / 2); }
      for (const fy of [0.2, 0.5, 0.8]) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) put(innerWidth * fx, innerHeight * fy);
      return pts;
    }, [k, SKIP]).catch(() => null);
    if (!pts) break;
    await page.mouse.move(2, 2); await sleep(350);
    for (let i = 0; i < pts.length; i++) {
      await page.evaluate(([i, x, y]) => { const S = window.__pvHS; S.cur = i; S.at[i] = document.elementFromPoint(x, y); }, [i, ...pts[i]]).catch(() => 0);
      await page.mouse.move(pts[i][0], pts[i][1], { steps: 2 }); await sleep(110);
    }
    await page.mouse.move(2, 2); await sleep(250);
    // What the pointer changed and the page has not put back once the pointer is gone (a panel that opens on hover
    // and waits for a press elsewhere) is put back as it was: the sweep leaves the page as it found it.
    for (let w = 0; w < 4; w++) {
      const left = await page.evaluate((force) => {
        const S = window.__pvHS, quiet = new Set(S.log.filter((l) => l[0] < 0).map((l) => l[1])); let n = 0;
        for (const [t, o] of S.was) { if (quiet.has(t) || !t.isConnected) continue; for (const a in o) { if (t.getAttribute(a) === o[a] || (o[a] == null && t.getAttribute(a) === '')) continue; n++; if (force) { if (o[a] == null) t.removeAttribute(a); else t.setAttribute(a, o[a]); } } }
        // (Our own putting back is not the page answering the pointer.)
        if (force) S.mo.takeRecords();
        return n;
      }, w === 3).catch(() => 0);
      if (process.env.PV_DEBUG_IA) console.log('sweep left', w, left); if (!left) break; await sleep(250);
    }
    marks = await page.evaluate(([n, maxMarks, nearest]) => {
      const S = window.__pvHS, quiet = new Set(S.log.filter((l) => l[0] < 0).map((l) => l[1]));
      const first = new Map(), where = new Map(), large = [];
      for (const [i, t] of S.log) { if (i < 0 || quiet.has(t) || !t.isConnected) continue; if (!first.has(t)) first.set(t, i); if (!where.has(t)) where.set(t, new Set()); where.get(t).add(i); }
      for (const [t, i] of first) {
        if (S.marks >= maxMarks) break;
        // Restyled wherever the pointer went: it follows the pointer.
        if (where.get(t).size > Math.max(4, n * 0.5)) continue;
        // Of the points it changed at, the one nearest to it: code that answers a moment late logs its first change
        // under the next point, half a screen away, and the card was passed over in one run and found in the next
        // (60-site test, 2026-12-29). PRESERVE_OFF=sweepNearest
        let c = null, area = Infinity;
        for (const j of nearest ? new Set([...where.get(t)].flatMap((k) => k ? [k, k - 1] : [k])) : [i]) {
          const at = S.at[j]; if (!at || !at.isConnected) continue;
          let q = at; while (q && !q.contains(t)) q = q.parentElement;
          if (!q || q === document.body || q === document.documentElement) continue;
          const b = q.getBoundingClientRect(); if (b.width * b.height < area) { area = b.width * b.height; c = q; }
        }
        if (!c) continue;
        const r = c.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
        if (r.width * r.height > innerWidth * innerHeight * 0.35) {
          // A large card that itself changes with the pointer on it, no more than a screen: tried once the smaller
          // parts have theirs (the first of six cards filled most of the window, 2026-12-29).
          if (nearest && c === t && r.width * r.height <= innerWidth * innerHeight) large.push(c);
          continue;
        }
        if (c.closest('[data-preserve-hs]') || c.querySelector('[data-preserve-hs]')) continue;
        c.setAttribute('data-preserve-hs', ''); S.marks++;
      }
      for (const c of large) if (S.marks < maxMarks && !c.closest('[data-preserve-hs]') && !c.querySelector('[data-preserve-hs]')) { c.setAttribute('data-preserve-hs', ''); S.marks++; }
      return S.marks;
    }, [pts.length, maxMarks, !ruleOff('sweepNearest')]).catch((e) => { if (process.env.PV_DEBUG_IA) console.log('sweep marks failed', e.message.slice(0, 200)); return marks; });
  }
  await page.evaluate((y) => { const S = window.__pvHS; if (S) { S.mo.disconnect(); delete window.__pvHS; } scrollTo(0, y); }, y0).catch(() => 0);
  await sleep(600);
  return marks;
}

// How long the controls of one layout are tried for. A phone layout had half a desktop's time, from when only
// Squarespace sites were copied and their phone pages had few controls of their own. A store's phone page has as
// many as its desktop page: Hikeep's had 36, 13 were tried before the time ran out, and the button that opens its
// film window was not among them, so it did nothing in the copy while the recorder alone on the live page keeps it
// (four copies running, Shopify round 5, 2026-12-26). Other platforms: the phone layout gets the desktop's time.
// PRESERVE_OFF=phoneActsTime
// And four minutes in all: on a busy machine a press takes over ten seconds, and nine of SoccerMaxx's 36 controls were
// tried in two, its "Check availability at other stores" window not among them (2026-12-27). PRESERVE_OFF=actsLonger
export const actsTime = (prof) => (otherPlatform() && !ruleOff('actsLonger') ? 2 : 1) * (prof === 'desktop' || (otherPlatform() && !ruleOff('phoneActsTime')) ? 120000 : 60000);
async function recordPresses(page, prof, { budgetMs = actsTime(prof), maxCand = 36, overMs = null, skipSigs = null } = {}) {
  // A page with dozens of controls can be given more time by hand (ramp.com: 31 controls at about ten seconds each,
  // and its "Play video" buttons come last; 2026-12-14). The time allowed is unchanged where this is not set.
  budgetMs *= Math.min(6, Math.max(1, +process.env.PRESERVE_INTERACT_TIME || 1));
  const { PNG } = await import('pngjs');
  const shot = async () => PNG.sync.read(await page.screenshot({ scale: 'css' }));
  const t0 = Date.now();
  const out = { candidates: 0, tried: 0, kept: 0, states: [], skipped: {} };
  const setRest = new Map();
  const SHOP = otherPlatform();
  // How each attribute was before anything here changed it: what PUT_BACK_TAPS puts back. Read from the first change
  // seen after this point, not from the press that happened to note it first: on One Mag's phone page the page's own
  // code had reopened its menu after we put it back, the next press saw it open, and that open menu was taken for how
  // the page was, so the copy was saved with the menu open (Nov 29 showcase re-run).
  // (Begun with the pointer on nothing: the step before can leave it resting on a part that looks different while
  // pointed at, and that look would be taken for how the page was. Lobie's header is see-through over the hero until
  // the pointer is on it; the pointer lay on it as the presses began, the first change seen was the header going
  // clear again as the pointer left, so "solid" was put back just before the save and the copy's header was a cream
  // band over the hero, at every width (Shopify working set, 2026-12-23). Other platforms. PRESERVE_OFF=pressesFromRest)
  if (SHOP && prof !== 'mobile' && !ruleOff('pressesFromRest')) { await parkPointer(page); await sleep(400); }
  await page.evaluate((halfDrawn) => {
    if (window.__pvOrig) return;
    const M = window.__pvOrig = new Map(), into = new WeakSet();
    const came = (t) => { for (let a = t; a && a !== document.body; a = a.parentElement) if (into.has(a)) return true; return false; };
    new MutationObserver((rs) => { const gone = new Set(); for (const r of rs) { if (r.type === 'childList') { for (const n of r.removedNodes) gone.add(n); for (const n of r.addedNodes) if (n.nodeType === 1 && !gone.has(n)) into.add(n); continue; } if (halfDrawn && came(r.target)) continue; const o = M.get(r.target) || {}; if (!(r.attributeName in o)) { o[r.attributeName] = r.oldValue; M.set(r.target, o); } } })
      .observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, childList: halfDrawn });
  }, SHOP && !ruleOff('halfDrawn')).catch(() => 0);
  let last = null; const skip = (why) => { out.skipped[why] = (out.skipped[why] || 0) + 1; last = why; };
  let dismiss = null;
  // Parts that put elements in and take them out by themselves (a hero that types prompts and swaps pictures on its
  // own clock), found by watching the page for a few seconds first. What happens inside them while we press is
  // theirs, not the press's: flora.ai's hero added reply lines while a header menu was hovered, so each menu read as
  // "replaces part of the page" and only one of its two menus was kept (2026-12-14).
  out.busy = await page.evaluate(() => new Promise((res) => {
    const seen = new Set();
    const mo = new MutationObserver((ms) => { for (const m of ms) { const t = m.type === 'characterData' ? m.target.parentElement : m.target; if (t && t !== document.body && t !== document.documentElement) seen.add(t); } });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    setTimeout(() => { mo.disconnect(); let n = 0; for (const t of seen) if (t.isConnected && !t.querySelector('[data-preserve-busy]')) { t.setAttribute('data-preserve-busy', ''); n++; } res(n); }, 5000);
  })).catch(() => 0);
  // Candidates: elements plugin code listens on, then (when a plugin listens on the whole page) buttons and other
  // things that look clickable. Visible, a sensible size, and not inside something we already handle.
  // Marketing popups and bars are dropped from the copy (their close buttons have nothing to close there).
  // "header-menu" and "header-burger" are Squarespace's names for the phone menu our own script opens. Other platforms use
  // the same words for something else: Shopify's newest themes call the whole desktop menu <header-menu class="header-menu">,
  // so not one of its items was ever tried (Cranks and Coffee, 2026-12-27). PRESERVE_OFF=headerMenuName
  // A recorded slideshow's arrow or dot that stands outside the slideshow has its player already. Dorina's phone rows
  // have theirs up beside the heading: the press was recorded as well, and the two players moved the row together, to
  // the wrong place (Shopify, 2026-12-27). Other platforms. PRESERVE_OFF=galArrowsPlayed
  const SKIP = (SHOP && !ruleOff('headerMenuName') ? SKIP_IN.replace(',.header-burger,.header-menu', '') : SKIP_IN) + (SHOP && !ruleOff('galArrowsPlayed') ? ',[data-pv-gal-next],[data-pv-gal-prev],[data-pv-gal-pick]' : '') + ',' + OVERLAY_SELECTORS.join(',');
  if (prof === 'desktop' && !ruleOff('hoverSweep')) out.swept = await hoverSweep(page, SKIP).catch(() => 0);
  // (Each part the sweep found gets a little time of its own, so the menus and presses keep theirs.)
  if (out.swept) budgetMs += Math.min(60000, out.swept * 6000);
  if (ruleOff('pickersOpen')) await page.evaluate(() => { window.__pvNoPickers = 1; }).catch(() => {});
  if (ruleOff('searchLinks')) await page.evaluate(() => { window.__pvNoSearchLinks = 1; }).catch(() => {});
  if (ruleOff('pressGlass')) await page.evaluate(() => { window.__pvNoPressGlass = 1; }).catch(() => {});
  if (ruleOff('pressSealedNot')) await page.evaluate(() => { window.__pvPressSealed = 1; }).catch(() => {});
  // A control that puts the page into another language is left alone. What it does can't work in the copy, and pressing it
  // changes the words of the whole page for good: a chalet's three flags ("English | French | German") drive a translation
  // service; after our press the page's first words were saved in French and all the rest as empty boxes, its guest quotes
  // and its footer among them (the 31-site test, 2026-12-31). Known by a language it names in an attribute, or by words
  // that are nothing but a language's name (or its code, beside another). Any platform. PRESERVE_OFF=langNotPressed
  if (!ruleOff('langNotPressed')) await page.evaluate(markLanguagePickers).catch(() => {});
  if (SHOP && !ruleOff('popovers')) await page.evaluate(() => { window.__pvPopPress = 1; }).catch(() => {});
  await page.evaluate((v) => { window.__pvNoWholeSets = v; }, !SHOP || ruleOff('setsWhole')).catch(() => {});
  const cands = await page.evaluate(([prof, SKIP_IN, maxCand, shop, goto, links, sets, tied, bare, spread, inner, opens, swapSets, tabList, ix2, openers, dbgSel, ix2Sets, headTop, hoverOk, named, folds, noAddr, thin, menuLinks, menusAll, rows, ownMenu, noFoldSet]) => {
    const L = window.__pvL; if (!L) return [];
    // (A real button can be drawn thinner than a finger, its tap area widened by the theme's styles: Mackage's phone menu
    // button is two lines, 16 x 5 px, was never tried and did nothing in the copy; Shopify, 2026-12-27. Other platforms.
    // PRESERVE_OFF=thinButtons)
    const vis = (e, clear) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e), min = thin && Math.max(r.width, r.height) >= 14 && e.matches('button,summary,[role=button],[aria-controls]') ? 4 : 8; return r.width >= min && r.height >= min && r.width * r.height < innerWidth * innerHeight * 0.8 && s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none' && (clear || +s.opacity > 0.05); };
    const SKIP_LINK = '.gm-style,.sqs-block-map,form,iframe,.header-menu,[data-preserve-promo]';
    const list = [], seen = { h: new Set(), c: new Set() };
    // A part tied to the scroll is replayed by its own stand-in, and what sits in it was never pressed. A row of cards
    // that slides sideways as the page scrolls is such a part, and each card a button that opens a window: none opened
    // in the copy (aeoconf.com's sessions, 2026-12-22). A real button inside one is pressed after all (click only);
    // the press is kept only if it leaves the scroll-tied parts themselves alone (below, "changes a part tied to the scroll").
    const TIED = '[data-pv-scroll],[data-pv-htrack]', REST = SKIP_IN.split(',').filter((q) => q !== '[data-pv-scroll]' && q !== '[data-pv-htrack]').join(',');
    const inTied = (e, k) => tied && k === 'c' && e.matches('button,[role="button"]') && !e.closest(REST) && !!e.closest(TIED);
    // A country or language picker is a form, and forms are left alone so that nothing is ever sent; but its list only
    // opens and closes. Steeltown Garage's opens as the pointer comes onto it, and did not in the copy; in some
    // fourteen stores a press on one did nothing (Shopify, 2026-12-27). Only the part that opens the list is tried: a
    // summary, a button that says what it opens, or what answers the pointer around one of these. The choices in it,
    // which would send the form, are not. window.__pvNoPickers switches it off (PRESERVE_OFF=pickersOpen).
    const NOFORM = SKIP_IN.split(',').filter((q) => q !== 'form').join(','), OPENS = 'summary,button[type="button"][aria-controls],button[type="button"][aria-expanded],button[aria-expanded][aria-controls]';
    const picker = (e, k) => { if (!shop || window.__pvNoPickers) return false; const f = e.closest('form[action*="/localization"]'); if (!f || e === f || e.closest(NOFORM)) return false; return k === 'c' ? e.matches(OPENS) : e.matches(OPENS) || !!e.querySelector(OPENS); };
    // A play button on a slide of a recorded slideshow, where the slide holds no film of its own, opens a film
    // somewhere else (a window over the page): it is a press of its own, not a control of the slideshow. Little Big
    // Bikes' review cards (Judge.me) each carry one; the row of cards was recorded as a slideshow, so the buttons were
    // never tried and did nothing in the copy, though the recorder keeps them when the row is not recorded (Shopify
    // working set, 2026-12-24). window.__pvNoPlayInSlide switches it off.
    const playInSlide = (e, k) => { if (!shop || k !== 'c' || window.__pvNoPlayInSlide || !e.matches('button,[role="button"]')) return false;
      if (!/^\s*play\b/i.test(e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '')) return false;
      const sl = e.closest('[data-pv-gi]'); return !!sl && !sl.querySelector('video') && !e.closest('[data-pv-gal]').querySelector(':scope > video'); };
    // Shown only while the part it sits in is pointed at (see hoverShown below): drawn and of a size, whatever its
    // opacity and whether it takes the pointer at rest.
    let nNamed = 0;
    const hovs = new WeakSet(), visHov = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width >= 8 && r.height >= 8 && r.width * r.height < innerWidth * innerHeight * 0.8 && s.visibility !== 'hidden' && s.display !== 'none'; };
    // Every platform but Squarespace: a fully see-through part that listens for the press itself and shows the hand is
    // what the visitor presses; what they see is drawn by the part it lies on. Robags' three spots on a photo (the dot
    // is the holder's, a see-through label over it takes the press) were never tried, and the copy's did nothing
    // (Shopify working set, 2027-01-02). PRESERVE_OFF=pressGlass
    const glass = (e, k, why) => { if (!shop || k !== 'c' || why !== 'listener' || window.__pvNoPressGlass || vis(e) || !vis(e, true)) return false;
      const r = e.getBoundingClientRect(), p = e.parentElement; if (getComputedStyle(e).cursor !== 'pointer' || r.width * r.height > innerWidth * innerHeight * 0.05 || e.matches('input,select,textarea,button,[role="button"],a[href]')) return false;
      // (No real button, and on a holder of about its own size: a "quick add" on a product card is see-through too, until
      // the card is pointed at, and hoverShown looks after those.)
      const q = p && p.getBoundingClientRect(); if (!q || q.width > r.width + 24 || q.height > r.height + 24) return false;
      return p.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !p.closest('[aria-hidden="true"]'); };
    const add = (e, k, why) => {
      // Every platform but Squarespace: the limit is applied after the list is sorted (below), not while collecting. A
      // page with dozens of wish-list buttons filled the list before the header's own menu button was looked at, and
      // Goondiwindi Cotton's phone menu was never tried (Shopify measuring batch e, 2026-12-10).
      // (Nor a part inside a sealed widget, which no press of ours finds again by its number: a strip of fourteen videos
      // with its own buttons filled the list on Guests on Earth's page, the header's menu button was never looked at, and
      // 29 of the 36 tries found nothing there; Shopify working set, 2026-12-29. PRESERVE_OFF=pressSealedNot)
      if (shop && !window.__pvPressSealed && e.getRootNode() !== document) return;
      if (k === 'c' && window.__pvLangs?.has(e)) return;   // (see markLanguagePickers)
      if (k === 'c' && window.__pvRowArrows?.has(e)) return;   // (see lazy-slides.mjs)
      if (seen[k].has(e) || list.length >= (shop ? maxCand * 8 : maxCand + (why === 'own-menu' ? 2 : 0)) || !e.isConnected || e === document.body || e === document.documentElement) return;
      // (A script-only link is pressed wherever it sits and however it is drawn: one stretched, see-through, over a
      // whole card of a row that slides is the card's press, not a control of the row.)
      if (why === 'script-link' ? e.closest(SKIP_LINK) || !vis(e, true) : (e.closest(SKIP_IN) && !inTied(e, k) && !playInSlide(e, k) && !picker(e, k)) || !(vis(e) || (hovs.has(e) && visHov(e)) || glass(e, k, why))) return;
      // Squarespace's own folder dropdowns have our stand-in: only plugin code listening on them makes them a candidate.
      if (why !== 'listener' && e.closest('.header-nav-folder-title,.header-nav-item--folder')) return;
      // A link to another page is a link: clicking it shows the "snapshot" note, whatever a plugin does with it on the
      // way (a booking popup, say); hovering it can still open a plugin's menu.
      // (But a link that names a part of this page as the one it controls is that part's opener, whatever address it
      // carries for a browser without script: Studio Swaai's phone menu button is a link home that says aria-controls
      // "nav", it was never tried, and the copy answered it with the note about links; Shopify, 2026-12-27. A few of
      // them; not a cart's or an account's, whose link is a page of the shop. Other platforms. PRESERVE_OFF=namedPanelLinks)
      const ctls = named && k === 'c' && e.matches('a[href][aria-controls]') && !/cart|checkout|account|login|customer/i.test((e.getAttribute('href') || '') + ' ' + e.getAttribute('aria-controls'));
      const panel = ctls && nNamed < 6 && document.getElementById(e.getAttribute('aria-controls')), opener = !!panel && !panel.contains(e) && !/^https?:/i.test(e.getAttribute('href').replace(location.origin, ''));
      // (And a header link that says it has a menu, on a page that listens for the pointer as a whole: Shopify's own
      // newest themes write "on:pointerenter" on the item and hear it on the document, so no listener is found on it.
      // Cranks and Coffee's five header menus were passed over as plain links; 2026-12-27. PRESERVE_OFF=headerMenuLinks)
      const menuLink = menuLinks && k === 'h' && why === 'page-listener' && e.matches('a[aria-haspopup]') && !!e.closest('header, nav, [role="banner"], [role="navigation"]') && e.getBoundingClientRect().top + scrollY < innerHeight * 0.5;
      if (!opener && !menuLink && why !== 'search-link' && (k === 'c' || (why !== 'listener' && why !== 'sweep' && why !== 'ix2')) && e.closest('a[href]') && !/^(#|javascript:|$)/.test(e.closest('a[href]').getAttribute('href') || '')) return;
      if (opener) nNamed++;
      seen[k].add(e); list.push({ e, k, why });
    };
    // A listener on a box that holds most of the page is the page listening (React and others put theirs on the box
    // the app is drawn in, not on the document): ramp.com's menus open on hover, through such a listener, and none was
    // tried, so its header dropdowns did nothing in the copy (2026-12-12).
    const all = document.body.getElementsByTagName('*').length, deleg = { c: L.deleg.c, h: L.deleg.h };
    for (const [e, r] of L.reg) {
      if (e !== document.body && e !== document.documentElement && e.getElementsByTagName('*').length > all * 0.5) { if (r.c) deleg.c++; if (r.h) deleg.h++; continue; }
      if (r.h && prof === 'desktop') add(e, 'h', 'listener');
      if (r.c) add(e, 'c', 'listener');
    }
    // Controls that say they open something, hovered where the page listens for the pointer.
    // ... and the parts a pass of the pointer over the page found restyled by script (hoverSweep).
    for (const e of document.querySelectorAll('[data-preserve-hs]')) { e.removeAttribute('data-preserve-hs'); add(e, 'h', 'sweep'); }
    // Webflow keeps a list of its own interactions (the Interactions panel: "on hover", "on click"), all started by
    // one listener on the page, so the parts that start them listen for nothing themselves. Hovers were found only
    // by sweeping the pointer over a sample of the page, presses only on buttons and the like: a column of rows low
    // on the page that each fold open under the pointer was never tried, and stood shut in the copy
    // (merchantxporter.com, Webflow working set, 2026-12-23). The list names the parts (by id or class) and whether
    // each interaction runs at this window width; they are added to the parts to try. A hint that only adds.
    // PRESERVE_OFF=ix2Triggers
    const ix2Toggle = new Set();
    if (ix2) try {
      const ev = window.Webflow.require('ix2').store.getState().ixData.events || {}, w = innerWidth, mq = w >= 992 ? 'main' : w >= 768 ? 'medium' : w >= 480 ? 'small' : 'tiny'; let nh = 0, nc = 0;
      for (const key of Object.keys(ev)) { const x = ev[key], ty = x && x.eventTypeId, k = ty === 'MOUSE_OVER' ? 'h' : ty === 'MOUSE_CLICK' || ty === 'MOUSE_SECOND_CLICK' ? 'c' : null;
        if (!k || (k === 'h' && prof !== 'desktop') || (Array.isArray(x.mediaQueries) && !x.mediaQueries.includes(mq))) continue;
        for (const t of (x.targets && x.targets.length ? x.targets : [x.target])) { if (!t) continue; let els = [];
          try { els = t.id ? document.querySelectorAll('[data-w-id="' + String(t.id).replace(/["\\]/g, '') + '"]') : t.selector ? document.querySelectorAll(t.selector) : []; } catch {}
          if (ty === 'MOUSE_SECOND_CLICK') for (const e of els) ix2Toggle.add(e);
          for (const e of els) { if ((k === 'h' ? nh : nc) >= 12) break; const was = list.length; add(e, k, 'ix2'); if (list.length > was) { if (k === 'h') nh++; else nc++; } } } }
    } catch {}
    if (deleg.h && prof === 'desktop') for (const e of document.querySelectorAll('[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]')) add(e, 'h', 'page-listener');
    if (deleg.c && !L.deleg.c) for (const e of document.querySelectorAll('button:not([type=submit]),[role=button],[aria-expanded],[aria-controls],summary')) add(e, 'c', 'page-listener');
    if (L.deleg.c) for (const e of document.querySelectorAll('button:not([type=submit]),[role=button],[aria-expanded],[aria-controls],summary')) add(e, 'c', 'page-listener');
    // A link whose address is only a note for a script ("#popup=/some-page": nothing on the page carries that name, so
    // the browser itself does nothing with it) where plugin code listens on the whole page: a plugin that opens a
    // window with more about what was pressed (Capstones' partner logos, 2026-12-15). One per address: a row of logos
    // that repeats to fill a strip names each twice.
    if (L.deleg.c && links) { const got = new Set(); for (const e of document.querySelectorAll('a[href^="#"]')) { const h = e.getAttribute('href'); if (h.length < 3 || got.has(h)) continue; let named = null; try { named = document.getElementById(decodeURIComponent(h.slice(1))) || document.getElementsByName(decodeURIComponent(h.slice(1)))[0]; } catch {} if (named) continue; const was = list.length; add(e, 'c', 'script-link'); if (list.length > was) got.add(h); } }
    // A link to nowhere ("#" alone: the browser itself does nothing with it but jump to the top) where code listens on
    // the whole page: a button made of a link, pressed through the page's own listener (a Webflow interaction on a
    // "Join Us" button that slides a form panel in; The Creator Accountant, never-seen Webflow site, 2026-12-22: not a
    // candidate, so the button did nothing in the copy). Seen ones only, one per wording and look, eight at most,
    // since a page can carry many such links that do nothing. PRESERVE_OFF=pressBareLinks
    // (One that is see-through until the pointer is over the part it sits in is a control all the same: the small
    // arrows on Yellowbox's product cards, which flip the card to its second photo, show when the card is pointed at;
    // they were passed over and did nothing in the copy (Shopify round 5, 2026-12-26). Taken where a rule of the
    // site's own stylesheets shows it under :hover. Other platforms. PRESERVE_OFF=pressHoverShown)
    const hoverShown = (e) => {
      if (!hoverOk) return false;
      const walk = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { if (walk(r.cssRules)) return true; continue; } const t = r.selectorText; if (!t || !t.includes(':hover') || !/opacity|visibility/.test(r.style.cssText)) continue; for (const one of t.split(',')) { if (!one.includes(':hover')) continue; try { if (e.matches(one.replace(/:hover/g, ''))) return true; } catch { /* a selector this browser cannot read */ } } } return false; };
      for (const sh of document.styleSheets) { try { if (walk(sh.cssRules)) return true; } catch { /* a stylesheet from elsewhere */ } }
      return false;
    };
    if (L.deleg.c && bare) { const got = new Set(); let n = 0; for (const e of document.querySelectorAll('a[href="#"]')) { if (n >= 8) break; const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.width < 8 || r.height < 8 || c.visibility === 'hidden') continue; const k = (e.textContent || '').trim().slice(0, 40) + '|' + e.className; if (got.has(k)) continue; if (+c.opacity < 0.05) { if (!hoverShown(e)) continue; hovs.add(e); } const was = list.length; add(e, 'c', 'bare-link'); if (list.length > was) { got.add(k); n++; } } }
    // The header's search button is often a link to the search page (for a browser without script) that the theme answers
    // by opening its search panel, and nothing on it says so: pressed in the copy it only showed the note about links,
    // in some twenty of 64 stores (Almada, Girlfriend, Kidznbaby and others, Shopify working set, 2027-01-02). The first
    // two seen near the top are pressed; one that does leave the page is dropped like any other press that does.
    // Other platforms. PRESERVE_OFF=searchLinks
    if (shop && !window.__pvNoSearchLinks) { let n = 0; for (const e of document.querySelectorAll('a[href*="/search"]')) { if (n >= 2) break; let u; try { u = new URL(e.getAttribute('href'), location.href); } catch { continue; }
      const r = e.getBoundingClientRect(); if (u.host !== location.host || !/\/search\/?$/.test(u.pathname) || u.search.length > 1 || r.top + scrollY > innerHeight * 0.5) continue; const was = list.length; add(e, 'c', 'search-link'); if (list.length > was) n++; } }
    // The same for the controls inside a plain box that listens for clicks (a header wrapper that handles its menu button).
    // (A holder that names what its buttons control is still a holder: Lindsay Letters' <carousel-navigation
    // aria-controls> with a button per collection was pressed once in its middle, "nothing changed", and neither tab
    // did anything in the copy, 2026-12-21.)
    const holder = (e) => !e.matches('button,[role=button],summary,a') && (!e.matches('[aria-expanded],[aria-controls]') || e.querySelectorAll('button,[role=button],[role=tab]').length >= 2);
    // So is a link with no address at all, where the page itself listens and gives it a hand cursor: Buzzclear's phone
    // menu button is <a data-action="toggle-browse">, was never tried and did nothing in the copy, though the copy had
    // passed the check (Shopify, 2026-12-27). Eight at most, one of each kind. Other platforms. PRESERVE_OFF=addresslessLinks
    if (L.deleg.c && noAddr) { const got = new Set(); for (const e of document.querySelectorAll('a:not([href])')) { if (got.size >= 8) break; const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.width < 8 || r.height < 8 || r.right <= 0 || r.left >= innerWidth || c.visibility === 'hidden' || c.cursor !== 'pointer') continue; const k = (e.textContent || '').trim().slice(0, 40) + '|' + e.className + '|' + Object.values(e.dataset).join(); if (got.has(k)) continue; const was = list.length; add(e, 'c', 'page-listener'); if (list.length > was) got.add(k); } }
    if (shop) for (const [e, r] of L.reg) if (r.c && e !== document.body && e !== document.documentElement && holder(e)) for (const x of e.querySelectorAll('button:not([type=submit]),[role=button],[aria-expanded],[aria-controls],summary')) add(x, 'c', 'page-listener');
    // And a button that opens its panel by naming it, with no script on it at all (popovertarget; see popovers below).
    if (shop && window.__pvPopPress) for (const e of document.querySelectorAll('button[popovertarget],button[commandfor]')) add(e, 'c', 'listener');
    // And headings with a closed part right under them, where the box around them or the page listens for presses: a
    // footer's columns folded shut on a phone, each heading holding a link for a browser without script. The footer was
    // pressed once in its middle and its headings did nothing in the copy (Studio Swaai, Shopify, 2026-12-27). A few of
    // them. Other platforms. PRESERVE_OFF=foldedHeadings
    if (folds) {
      const shut = (x) => { if (!x || !(x.textContent || '').trim()) return false; const c = getComputedStyle(x), r = x.getBoundingClientRect(); return c.display === 'none' || c.visibility === 'hidden' || r.height < 2; };
      const boxes = [...L.reg].filter(([e, r]) => r.c && e !== document.body && e !== document.documentElement).map(([e]) => e); let n = 0;
      for (const e of document.querySelectorAll('h2,h3,h4,h5,h6')) {
        if (n >= 6) break;
        const r = e.getBoundingClientRect(); if (r.width < 60 || r.height < 12 || r.height > 120 || !shut(e.nextElementSibling)) continue;
        if (!L.deleg.c && !boxes.some((b) => b.contains(e))) continue;
        const was = list.length; add(e, 'c', 'fold'); if (list.length > was) n++;
      }
    }
    // Controls the site builder's own code listens on have stand-ins of ours, each for its kind, and are not pressed
    // here. One kind had none: a control that takes the visitor elsewhere on the page (a banner's "scroll down" arrow).
    // A few small ones that name themselves that way are pressed last, and kept only if the page moves (pressScroll).
    if (goto) {
      // (Not the arrows of a slideshow or the openers of a menu, which say "arrow" and "down" too.)
      const SAYS = /scroll|jump|(^|[^a-z])(down|top)([^a-z]|$)/i, NOT = /prev|next|slide|carousel|gallery|drop|menu|nav|play|pause|close|cart|search/i; let n = 0;
      for (const e of L.own || []) {
        if (n >= 4) break;
        if (!e.isConnected || e.matches('a[href],button[type=submit],input,select,textarea,video,audio,img') || e.querySelector('a[href],input,video,iframe')) continue;
        const says = [e.className && e.className.toString(), e.id, e.getAttribute('aria-label'), e.getAttribute('title'), (e.textContent || '').trim().slice(0, 40)].join(' ');
        const r = e.getBoundingClientRect(); if (!SAYS.test(says) || NOT.test(says) || r.width * r.height > innerWidth * innerHeight * 0.05) continue;
        const was = list.length; add(e, 'c', 'own-scroll'); if (list.length > was) n++;
      }
    }
    // A second kind with no stand-in: a button of the site builder's own that opens a window over the page (a form
    // block set to show only a button, the form in a panel once it is pressed: the copy kept a button that did
    // nothing; first-copy cause list, 2026-12-23). A few real buttons with words on them, pressed last and kept only if
    // a window then lies over most of the page (below, "not a control that opens a window"). PRESERVE_OFF=pressOwnOpens
    // A third kind: the builder's own button that opens the site's menu, on a template whose menu our stand-in does
    // not know (MENU_SCRIPT knows the current header's). An older template keeps its phone menu button in a bar at the
    // bottom of the screen; nothing of ours answered it, and the menu did not open in the copy (60-site test,
    // Jeremy's review, 2026-12-27). Up to two small, visible controls that the builder's code listens on and whose
    // name says menu, pressed and recorded like any other press. PRESERVE_OFF=pressOwnMenu
    if (ownMenu) {
      const SAYS = /nav-?toggle|menu-?toggle|toggle-?(nav|menu)|burger|hamburger|mobile-?nav|menu-?(btn|button|icon|trigger)|nav-?(btn|button|icon|trigger)/i; let n = 0;
      for (const e of L.own || []) {
        if (n >= 2) break;
        if (!e.isConnected || e.closest('.header-burger-btn')) continue;
        const says = [e.className && e.className.toString(), e.id, e.getAttribute('aria-label')].join(' ');
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (!SAYS.test(says) || r.width < 8 || r.height < 8 || r.width * r.height > innerWidth * innerHeight * 0.05 || cs.visibility === 'hidden' || cs.display === 'none' || r.bottom < 0 || r.top > innerHeight) continue;
        const was = list.length; add(e, 'c', 'own-menu'); if (list.length > was) n++;
      }
    }
    if (opens) {
      const NOT = /prev|next|slide|carousel|gallery|drop|menu|nav|play|pause|mute|close|cart|search|accordion|toggle|burger|scroll|zoom|share|copy|add|quantity|variant/i; let n = 0;
      for (const e of L.own || []) {
        if (n >= 4) break;
        if (!e.isConnected || !e.matches('button:not([type=submit]):not([aria-expanded]):not([aria-controls]),[role=button]:not([aria-expanded]):not([aria-controls])') || e.closest('a[href]') || e.querySelector('a[href],input,video,iframe')) continue;
        const words = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), says = [e.className && e.className.toString(), e.id, e.getAttribute('aria-label'), e.getAttribute('title'), words].join(' ');
        if (!words || NOT.test(says)) continue;
        const was = list.length; add(e, 'c', 'own-open'); if (list.length > was) n++;
      }
    }
    // Nested candidates on the same element tree with the same gesture: keep the outermost (one hover, one state).
    // Except a plain box that only listens for the controls inside it: a header whose wrapper takes the clicks for
    // its menu button was pressed in its middle, on the logo, which "goes to another page", and the menu button
    // inside it was never tried (Little Howdy's and Detour Coffee's phone menus, first Shopify round, 2026-12-09).
    // The controls are the candidates then, not the box. Shopify only until a Squarespace site check.
    const CTRL = 'button,[role=button],[aria-expanded],[aria-controls],summary';
    // On every platform when the box holds two or more such controls: a row of tabs whose holder takes the clicks was
    // pressed once, in its middle, "nothing changed", and no tab did anything in the copy (Highgear's services tabs,
    // a Will Myers plugin, 2026-12-15). Those controls are a set (data-preserve-grp): see "pick one of several" below.
    const inBox = (y) => list.filter((x) => x !== y && x.k === 'c' && x.e !== y.e && y.e.contains(x.e) && (x.e.matches(CTRL) || x.why === 'fold'));
    const boxOnly = new Set(list.filter((y) => y.k === 'c' && (shop ? holder(y.e) : !y.e.matches(CTRL + ',a')) && inBox(y).length >= (shop ? 1 : sets ? 2 : Infinity)));
    if (sets) { let g = 0; for (const y of boxOnly) { const m = inBox(y).filter((x) => x.why !== 'fold' && !x.e.hasAttribute('data-preserve-grp') && ![...boxOnly].some((z) => z !== y && y.e.contains(z.e) && z.e.contains(x.e))); if (m.length >= 2) { for (const x of m) x.e.setAttribute('data-preserve-grp', String(g)); g++; } } }
    // Tabs that are not side by side in the markup: links within the page that name nothing (a script's own
    // controls), or parts marked as tabs, that share one class name. Each sat in its own panel on a doctor's practice
    // site (side tabs, gap row 232): a press on one slid its panel over the page, nothing closed it but a press on
    // another tab, and three of four were left out as "opens over the page and does not close".
    const nameless = (e) => { if (!e.matches('a[href^="#"]')) return false; const h = e.getAttribute('href').slice(1); if (!h) return true; try { return !(document.getElementById(decodeURIComponent(h)) || document.getElementsByName(decodeURIComponent(h))[0]); } catch { return true; } };
    if (sets) { let g = 100; const by = new Map(), pkeys = new Map(); for (const x of list) { const ixs = ix2Sets && x.why === 'ix2' && !ix2Toggle.has(x.e); if (x.k !== 'c' || x.e.hasAttribute('data-preserve-grp') || !(x.why === 'script-link' || x.e.getAttribute('role') === 'tab' || nameless(x.e) || ixs)) continue; // Tabs in a marked row of tabs (role tablist) are one set whatever their class names say: the tab that shows
        // carries a name the others lack ("w--current"), so by class name it fell outside the set, no press on a set
        // member was undone, and the first was left out as "does not close" and left showing for the rest (Salesboat's
        // service tabs on a phone, Webflow working set, 2026-12-23). PRESERVE_OFF=tabListSets
        const tl = tabList && x.e.getAttribute('role') === 'tab' ? x.e.closest('[role="tablist"]') : null;
        // Parts Webflow's own interactions start on a press and nothing of theirs undoes (no "second click" in its
        // list), side by side under one parent with one class name: a menu whose items each bring their own card to
        // the front. Each press changed a fifth of the window, pressing again changed nothing back, and all but the
        // resting one were left out as "opens over the page and does not close" (think-e.be's Technological / Social
        // / Regulatory menu, second Webflow clean test, 2026-12-26). As a set a press on the resting one undoes the
        // others. PRESERVE_OFF=ix2Sets
        if (ixs && !tl && !(x.why === 'script-link' || x.e.getAttribute('role') === 'tab' || nameless(x.e))) { if (!x.e.parentElement) continue; if (!pkeys.has(x.e.parentElement)) pkeys.set(x.e.parentElement, pkeys.size); }
        const cn = String(x.e.className || '').trim(); if (!cn && !tl) continue; const key = tl || (ixs && pkeys.has(x.e.parentElement) && !(x.e.getAttribute('role') === 'tab') ? 'ix2:' + pkeys.get(x.e.parentElement) + ' ' : '') + x.e.tagName + ' ' + cn; if (!by.has(key)) by.set(key, []); by.get(key).push(x); }
      for (const m of by.values()) if (m.length >= 2 && m.length <= 8) { for (const x of m) x.e.setAttribute('data-preserve-grp', String(g)); g++; } }
    // Buttons of one kind in one list, one of them carrying a class name the others lack (the one that is "on"): tabs
    // too, whatever they are called. Workgroup Store's brand tabs (ul > li > button, the first "…__button--active")
    // were tried one by one on a phone, the first changed nothing, and each of the others changed a quarter of the
    // window with nothing found to put it back: "opens over the page and does not close", and no tab worked in the
    // copy (Shopify held-back stores, 2026-12-22). As a set a press on the resting one undoes the others. Not on
    // Squarespace until a site check.
    if (sets && shop) { let g = 200; const by = new Map();
      for (const x of list) { const e = x.e; if (x.k !== 'c' || e.hasAttribute('data-preserve-grp') || !(e.tagName === 'BUTTON' || e.getAttribute('role') === 'button') || !e.parentElement) continue;
        const key = e.parentElement.matches('li') && e.parentElement.parentElement ? e.parentElement.parentElement : e.parentElement; if (!by.has(key)) by.set(key, []); by.get(key).push(x); }
      for (const m of by.values()) { if (m.length < 2 || m.length > 8 || new Set(m.map((x) => x.e.tagName)).size > 1) continue;
        const toks = m.map((x) => new Set(String(x.e.className.baseVal ?? x.e.className).split(/\s+/).filter(Boolean)));
        const common = [...toks[0]].filter((c) => toks.every((t) => t.has(c))); if (!common.length) continue;
        const extra = toks.map((t) => [...t].filter((c) => !common.includes(c)).length);
        // The one that is "on" may say so in words for screen readers instead (aria-current, aria-selected or
        // aria-pressed on one of them alone): Opro Mouthguards' slideshow dots, where the dot of the slide that shows
        // changed nothing when pressed and stayed dead in the copy (2026-12-22).
        const said = m.map((x) => ['aria-current', 'aria-selected', 'aria-pressed'].some((a) => { const v = x.e.getAttribute(a); return v != null && v !== 'false'; }));
        // Or the one that is "on" carries one name where each of the others carries another, the same for all of
        // them (three or more: "button--primary" on the tab that shows, "button--secondary" on the rest; Hikeep's
        // product tabs on a phone, two of three left out as "does not close" and twenty seconds spent on each,
        // 2026-12-23).
        const sig = toks.map((t) => [...t].filter((c) => !common.includes(c)).sort().join(' ')), sigs = [...new Set(sig)];
        const swap = swapSets && m.length >= 3 && sigs.length === 2 && sigs.every((x) => x && !/\s/.test(x)) && sigs.some((x) => sig.filter((y) => y === x).length === 1);
        if (!swap && extra.filter((n) => n > 0).length !== 1 && !(extra.every((n) => !n) && said.filter(Boolean).length === 1)) continue;
        for (const x of m) x.e.setAttribute('data-preserve-grp', String(g)); g++; } }
    // Nor, for hovers, parts of one kind that a larger hover part holds two or more of: a row of product cards that
    // listens for the pointer (to show its arrows) and cards that each listen too (to slide to their second picture)
    // are a hover each, the row's and every card's. With only the row kept, its turn, pointer on its fourth card,
    // recorded that card sliding as the row's doing (Cranks and Coffee, Shopify working set, 2026-12-23; see "hover
    // belongs to a part inside" below). Not on Squarespace until a site check. PRESERVE_OFF=hoverInnerOwn
    // A row of like parts of which one stands open, where pointing at another (or, on a phone, tapping it) opens that one
    // and shuts the first: Sharge's four "Why SHARGE?" panels. They stay as they are when the pointer leaves, so each
    // read as a hover that does not undo, had it been tried; with more kinds of part than places they were not even
    // that (Shopify held-back run 2, 2026-12-27). They are a set, like tabs, whose resting member is the open one. Not in
    // a header or a menu, where the marked one is the page the visitor is on. PRESERVE_OFF=pointedRows
    if (rows) { let g = 300; const OPEN = /^(is-|item-|panel-)?(active|current|open|opened|selected|expanded)$/i;
      const isOpen = (e) => { const c = e.getAttribute('aria-current'), q = e.getAttribute('aria-selected'); return (c != null && c !== 'false' && c !== 'page') || q === 'true' || [...e.classList].some((t) => OPEN.test(t)); };
      for (const K of ['h', 'c']) { const by = new Map();
        for (const x of list) { const e = x.e, p = e.parentElement; if (x.k !== K || !p || e.hasAttribute('data-preserve-grp') || e.matches('a[href],button,input,select,video') || e.closest('header, nav, [role="banner"], [role="navigation"]')) continue; if (!by.has(p)) by.set(p, []); by.get(p).push(x); }
        for (const m of by.values()) { if (m.length < 2 || m.length > 8 || new Set(m.map((x) => x.e.tagName)).size > 1 || m.filter((x) => isOpen(x.e)).length !== 1) continue;
          for (const x of m) { x.e.setAttribute('data-preserve-grp', String(g)); x.row = isOpen(x.e) ? 'rest' : 'one'; } g++; } }
      // So are parts alone in a holder each, holders side by side of which one carries a name the others do not that
      // says it is the open one: the spots on Robags' photo ("active-pulse" on the holder of the spot whose bag shows;
      // Shopify working set, 2027-01-02). PRESERVE_OFF=pressGlass
      if (shop && !window.__pvNoPressGlass) { const by = new Map(), SAYS = /(^|[-_])(active|current|open|opened|selected|expanded|on)([-_]|$)/i;
        for (const x of list) { const e = x.e, h = e.parentElement, p = h && h.parentElement; if (x.k !== 'c' || !p || h.children.length !== 1 || e.hasAttribute('data-preserve-grp') || e.matches('a[href],input,select,video') || e.closest('header, nav, [role="banner"], [role="navigation"]')) continue; if (!by.has(p)) by.set(p, []); by.get(p).push(x); }
        for (const m of by.values()) { if (m.length < 2 || m.length > 8 || new Set(m.map((x) => x.e.tagName + ' ' + x.e.className)).size > 1) continue;
          const hs = m.map((x) => [...x.e.parentElement.classList]), common = hs[0].filter((c) => hs.every((h) => h.includes(c))); if (!common.length) continue;
          const more = hs.map((h) => h.filter((c) => !common.includes(c))); if (more.filter((h) => h.length).length !== 1 || !more.flat().some((c) => SAYS.test(c))) continue;
          m.forEach((x, i) => { x.e.setAttribute('data-preserve-grp', String(g)); x.row = more[i].length ? 'rest' : 'one'; }); g++; } } }
    // Fold-out rows of the browser's own (<details>) that all stand shut are no tabs, even where opening one shuts the
    // rest: each shuts on its own second press. Kept as a set, of which one always stands open, Buzzclear's questions
    // opened in the copy and never shut, and the set's own first did nothing (Shopify, 2026-12-29). PRESERVE_OFF=foldsNoSet
    if (shop && !noFoldSet) { const by = new Map(); for (const x of list) { const g = x.e.getAttribute('data-preserve-grp'); if (g !== null) by.set(g, [...(by.get(g) || []), x.e]); }
      for (const l of by.values()) if (l.length > 1 && l.every((e) => { const d = e.closest('details'); return d && !d.open && (e === d || e.closest('summary')?.parentElement === d); })) for (const e of l) e.removeAttribute('data-preserve-grp'); }
    // Nor is a row that says it is shut (aria-expanded="false") one of a set whose other members say nothing of the
    // kind: Rosie Ray's box of questions listens for all its buttons at once, the ones that pick a subject and the
    // questions under them, so all were kept as one set, and a question opened in the copy and never shut (Shopify
    // held-back stores, 2026-12-30). It has a second press of its own. PRESERVE_OFF=foldsNoSet
    if (shop && !noFoldSet) { const by = new Map(), ex = (e) => e.getAttribute('aria-expanded'); for (const x of list) { const g = x.e.getAttribute('data-preserve-grp'); if (g !== null) by.set(g, [...(by.get(g) || []), x.e]); }
      for (const l of by.values()) if (l.filter((e) => ex(e) === null).length >= 2) for (const e of l) if (ex(e) === 'false') e.removeAttribute('data-preserve-grp'); }
    const kindH = (x) => x.e.tagName + '.' + (x.e.className && x.e.className.toString() || '').slice(0, 60), manyOf = new Map(), hin = new Set();
    // (A single one counts too where it says it has a menu: Girlfriend's one header menu sits in a header box that
    // listens as well, only the box was hovered, at its middle, and the menu never opened in the copy; 2026-12-27.
    // And one with a listener of its own inside a part that only our sweep picked out: Little Big Bikes' header row was
    // hovered as one, and its three menus were not.
    // PRESERVE_OFF=headerMenuLinks)
    const many = (x, y) => { if (!inner || x.k !== 'h') return false; if (menuLinks && ((y.why === 'sweep' && x.why === 'listener') || x.e.matches('[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]'))) { hin.add(x.e); return true; } const key = kindH(x); let m = manyOf.get(y); if (!m) manyOf.set(y, m = new Map()); if (!m.has(key)) m.set(key, list.filter((z) => z.k === 'h' && z.e !== y.e && y.e.contains(z.e) && kindH(z) === key).length); if (m.get(key) < 2) return false; hin.add(x.e); return true; };
    const dbgE = dbgSel ? document.querySelector(dbgSel) : null; if (dbgSel) window.__pvDbgWhy = { found: !!dbgE, list: list.length, inList: list.filter((x) => x.e === dbgE).map((x) => x.k + ':' + x.why), boxOnly: [...boxOnly].some((x) => x.e === dbgE), under: list.filter((y) => dbgE && y.e !== dbgE && y.e.contains(dbgE)).map((y) => y.k + ' ' + y.e.tagName + '.' + String(y.e.className).slice(0, 40)).slice(0, 6) };
    const keep = list.filter((x) => !boxOnly.has(x) && (hovs.has(x.e) || !list.some((y) => y !== x && !boxOnly.has(y) && y.k === x.k && y.e !== x.e && y.e.contains(x.e) && !many(x, y))));
    window.__pvHin = new Set(keep.filter((x) => hin.has(x.e)).map((x) => x.e));
    // What sits at the top of the page goes first: the phone menu is the press a visitor needs most, and a page with
    // twenty review cards that each open a window used the whole time before its turn came (Tote Label, first Shopify
    // round, 2026-12-09). Every platform but Squarespace for now.
    // (A bar above the header, an offer or a notice, pushes the header down: Dune Security's phone menu button sat at
    // 233 under a 197 px notice, was the seventeenth press in line, and the time was up before its turn; the menu did
    // nothing in the copy (third Webflow clean test, 2026-12-26). A control in the page's header or navigation that
    // lies in the upper half of the first window is at the top too. PRESERVE_OFF=pressHeadTop)
    const atTop = (e) => { const y = e.getBoundingClientRect().top + scrollY; return y < 200 || (headTop && y < innerHeight * 0.5 && !!e.closest('header, nav, [role="banner"], [role="navigation"]')); };
    // A menu button found by its name (own-menu, above) is tried first: the limit below must not drop it, nor the time run out before it.
    if (keep.some((x) => x.why === 'own-menu')) { const o0 = new Map(keep.map((x, i) => [x, i])); keep.sort((x, y) => (x.why === 'own-menu' ? 0 : 1) - (y.why === 'own-menu' ? 0 : 1) || o0.get(x) - o0.get(y)); }
    if (shop) { const top = (x) => (atTop(x.e) ? 0 : 1); const o = new Map(keep.map((x, i) => [x, i])); keep.sort((x, y) => top(x) - top(y) || o.get(x) - o.get(y));
      // The limit takes the first three of each kind (same gesture, tag and class names) before any fourth: a page of
      // product cards that each listen for the pointer filled the list with 21 hovers of one kind, and a floating
      // "Reviews" tab that opens the store's reviews over the page, last in the markup, was never tried (Glacier PC
      // Gaming, Shopify working set, 2026-12-23). The rest of the places go to the others in their order, as before.
      // PRESERVE_OFF=pressKindsFirst
      if (spread && keep.length > maxCand) {
        const kind = (x) => x.k + ' ' + x.e.tagName + '.' + (x.e.className && x.e.className.toString() || '').slice(0, 60), cnt = new Map(), pick = new Set();
        // Before those, a press on a control that says what it opens (aria-controls, aria-expanded): up to two of a kind
        // and twelve in all. A page with more kinds of part than places left the last kinds in the markup out however
        // plain their purpose: SoccerMaxx's "Check availability at other stores" button, which opens a panel of the
        // store's shops, came after 36 kinds of links that light up under the pointer, was never tried, and did
        // nothing in the copy (Shopify working set, 2026-12-25). PRESERVE_OFF=pressOpenersFirst
        const said = new Set();
        if (openers) { const c2 = new Map(); for (const x of keep) { if (said.size >= 12) break; if (x.k !== 'c' || !x.e.matches('[aria-controls],[aria-expanded]')) continue; const n = c2.get(kind(x)) || 0; c2.set(kind(x), n + 1); if (n < 2) { said.add(x); pick.add(x); x.op = true; } } }
        // And every menu of the page's header that opens under the pointer, up to twelve: a header's menus are all of one
        // kind, and with more kinds of part than places only the first three were tried, so four of Sharge's seven never
        // opened in the copy (Shopify held-back run 2, 2026-12-27). PRESERVE_OFF=headerMenusAll
        if (menusAll) { let m = 0; for (const x of keep) { if (m >= 12) break; if (x.k !== 'h' || !atTop(x.e) || !x.e.closest('header, nav, [role="banner"]') || !(x.e.matches('details,[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]') || x.e.querySelector('details,[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]') || x.e.querySelectorAll('a[href]').length >= 3)) continue; pick.add(x); m++; } }
        // (And the parts of a row of which one stands open: pointedRows above.)
        { let m = 0; for (const x of keep) if (x.row && m < 12) { pick.add(x); m++; } }
        for (const x of keep) { const n = cnt.get(kind(x)) || 0; cnt.set(kind(x), n + 1); if (n < 3 && pick.size < maxCand) pick.add(x); }
        // And all of a set, once any of it is taken, up to twelve more: one row of tabs is one thing to a visitor. B2B
        // Lifelikes' row of four product tabs is one kind, so the fourth was never tried and did nothing in the copy
        // (Shopify, 2027-01-02). PRESERVE_OFF=setsWhole
        if (!window.__pvNoWholeSets) { const grp = (x) => x.e.getAttribute('data-preserve-grp'), some = new Set([...pick].map(grp).filter((g) => g !== null)); let m = 0; for (const x of keep) if (m < 12 && x.k === 'c' && !pick.has(x) && some.has(grp(x))) { pick.add(x); m++; } }
        for (const x of keep) { if (pick.size >= maxCand) break; pick.add(x); }
        // ...and of those kept the first of each kind is tried before any second (members of a set stay together):
        // with the tab in the list at last it was still the 35th try, and the time was up.
        const seenKind = new Set(), late = new Set();
        for (const x of keep) { if (!pick.has(x) || x.e.hasAttribute('data-preserve-grp')) continue; if (seenKind.has(kind(x)) && !said.has(x)) late.add(x); else seenKind.add(kind(x)); }
        const kept = keep.filter((x) => pick.has(x)), oo = new Map(kept.map((x, i) => [x, i]));
        kept.sort((x, y) => top(x) - top(y) || (x.row ? 0 : 1) - (y.row ? 0 : 1) || (late.has(x) ? 1 : 0) - (late.has(y) ? 1 : 0) || oo.get(x) - oo.get(y));
        keep.length = 0; keep.push(...kept);
      } else keep.splice(maxCand); }
    if (dbgSel && window.__pvDbgWhy) window.__pvDbgWhy.kept = keep.map((x, i) => (x.e === dbgE ? i + ':' + x.k : null)).filter(Boolean);
    // One element can be both a hover and a click candidate: it carries both numbers.
    return keep.map((x, i) => { x.e.setAttribute('data-preserve-ic', ((x.e.getAttribute('data-preserve-ic') || '') + ' ' + i).trim()); return { i, k: x.k, why: x.why, op: !!x.op, row: x.row || null, top: atTop(x.e), pair: keep.findIndex((y) => y !== x && y.e === x.e), hov: hovs.has(x.e), hover: !!(L.reg.get(x.e)?.h || deleg.h), tag: x.e.tagName.toLowerCase(), cls: (x.e.className && x.e.className.toString() || '').slice(0, 60), lab: (x.e.getAttribute('aria-label') || x.e.textContent || '').trim().slice(0, 40) }; });
  }, [prof, SKIP, maxCand, SHOP, !ruleOff('pressScroll'), !ruleOff('scriptLinks'), !ruleOff('pressSets'), !ruleOff('pressInScrollTied'), !ruleOff('pressBareLinks'), !ruleOff('pressKindsFirst'), SHOP && !ruleOff('hoverInnerOwn'), !ruleOff('pressOwnOpens'), !ruleOff('setSwapMember'), !ruleOff('tabListSets'), !ruleOff('ix2Triggers'), !ruleOff('pressOpenersFirst'), process.env.PV_DEBUG_IA_SEL || '', !ruleOff('ix2Sets'), !ruleOff('pressHeadTop'), SHOP && !ruleOff('pressHoverShown'), SHOP && !ruleOff('namedPanelLinks'), SHOP && !ruleOff('foldedHeadings'), SHOP && !ruleOff('addresslessLinks'), SHOP && !ruleOff('thinButtons'), SHOP && !ruleOff('headerMenuLinks'), SHOP && !ruleOff('headerMenusAll'), SHOP && !ruleOff('pointedRows'), !ruleOff('pressOwnMenu'), ruleOff('foldsNoSet')]).catch(() => []);
  if (process.env.PV_DEBUG_IA_SEL) console.log('interact why', JSON.stringify(await page.evaluate(() => window.__pvDbgWhy || null).catch(() => null)));
  if (process.env.PV_DEBUG_IA) console.log('interact candidates', JSON.stringify(cands.map((c) => [c.i, c.k, c.why, c.lab])));
  if (restRule()) await noteRest(page);
  if (lateRule()) await noteStyles(page);
  // Hovers only, no presses (PRESERVE_INTERACT=hover): for a page whose own code breaks when pressed.
  if (process.env.PRESERVE_INTERACT === 'hover') cands.splice(0, cands.length, ...cands.filter((c) => c.k === 'h'));
  // Presses a capture before this one found to lead to another page for good (capture.mjs leftSkipPress), left out.
  const sigOf = (c) => [c.k, c.tag, c.lab || '', c.cls || ''].join('|');
  if (skipSigs && skipSigs.length) { const n0 = cands.length; cands.splice(0, cands.length, ...cands.filter((c) => !skipSigs.includes(sigOf(c)))); out.skippedLeft = n0 - cands.length; }
  out.candidates = cands.length;
  // A part seen changing in those few seconds stands for the whole of what moves with it: flora.ai's hero runs a 25 s
  // loop, and the parts it had not reached yet in the watch (its picture, its row of chips) still read as a hover
  // "replacing part of the page". The mark goes up to the largest holder that holds none of the parts we test.
  if (out.busy) await page.evaluate(() => {
    for (const t of [...document.querySelectorAll('[data-preserve-busy]')]) {
      let e = t; while (e.parentElement && e.parentElement !== document.body && !/^(HEADER|NAV|MAIN)$/.test(e.parentElement.tagName) && !e.parentElement.querySelector('[data-preserve-ic]')) e = e.parentElement;
      if (e !== t) { t.removeAttribute('data-preserve-busy'); e.setAttribute('data-preserve-busy', ''); }
    }
  }).catch(() => {});
  if (!cands.length) { await page.evaluate(() => { document.querySelectorAll('[data-preserve-busy]').forEach((e) => e.removeAttribute('data-preserve-busy')); if (window.__pvTimerClicksOff) window.__pvTimerClicksOff(); }).catch(() => {}); return out; }

  // Nothing leaves the page while we click: navigations get an empty "no content" answer (the browser then stays on the
  // page; refusing them outright would swap the page for an error page), new windows don't open, forms don't send.
  let navs = 0;
  // Nor does anything go into the shop's cart: Contour & Kin's small cart buttons put a bag in it, and the phone copy was
  // saved with a "1" on the cart (Shopify working set, 2026-12-29). Other platforms only. PRESERVE_OFF=cartStays
  const cartStays = otherPlatform() && !ruleOff('cartStays');
  const block = (route) => (cartStays && fillsCart(route.request()) ? route.abort() : route.request().isNavigationRequest() && route.request().frame() === page.mainFrame() ? (navs++, route.fulfill({ status: 204, body: '' })) : route.fallback());
  await page.route('**/*', block);
  try { return await record(); } finally {
    await page.unroute('**/*', block).catch(() => {});
    await page.evaluate(() => {
      document.querySelectorAll('[data-preserve-ic]').forEach((e) => e.removeAttribute('data-preserve-ic')); document.querySelectorAll('[data-preserve-grp]').forEach((e) => e.removeAttribute('data-preserve-grp'));
      document.querySelectorAll('[data-preserve-busy]').forEach((e) => e.removeAttribute('data-preserve-busy'));
      for (const [e, h] of window.__pvAlerts || []) if (e.isConnected && e.innerHTML !== h) e.innerHTML = h; window.__pvAlerts = null;
      if (window.__pvOpen) { window.open = window.__pvOpen; removeEventListener('click', window.__pvStopNav); removeEventListener('submit', window.__pvStopSub, true); }
    }).catch(() => {});
  }
  async function record() {
  await page.evaluate(([scriptHref, formAnswers]) => {
    window.__pvScriptHref = scriptHref;
    window.__pvOpen = window.open; window.open = () => { window.__pvNavs++; return null; };
    window.__pvNavs = 0;
    // Where the page is: a site whose own router changes pages in place (Next.js and the like) moves the address
    // without loading a new document (see "goes to another page" below).
    window.__pvPath0 = location.pathname;
    // Last in line: a link click no script took over would have gone to another page (counted, then stopped).
    // (Not a link whose address is a script, "javascript:void(0)": it goes nowhere. Gensler's phone menu button is one;
    // counted as leaving, it was left out, and the menu it opened stayed over the page and covered every control
    // after it; custom-built sites, round 6, 2026-12-24. PRESERVE_OFF=scriptHrefStays)
    // A form's own answer to our press ("Invalid e-mail format" under Almada Label's newsletter box) is no part of the
    // page: a message place in a form that stood empty is empty again once the presses are done (2026-12-30).
    // Other platforms. PRESERVE_OFF=formAnswers
    window.__pvAlerts = formAnswers ? [...document.querySelectorAll('[role="alert"],[role="status"],[aria-live]')].filter((e) => !e.textContent.trim() && !e.querySelector('img,svg,video') && (e.closest('form') || e.parentElement?.querySelector('form,input'))).map((e) => [e, e.innerHTML]) : [];
    window.__pvStopNav = (e) => { const a = e.target.closest && e.target.closest('a[href]'); const h = a ? (a.getAttribute('href') || '') : ''; if (a && !/^#/.test(h) && !(window.__pvScriptHref && /^\s*javascript:/i.test(h)) && !e.defaultPrevented) { window.__pvNavs++; e.preventDefault(); } };
    addEventListener('click', window.__pvStopNav);
    window.__pvStopSub = (e) => e.preventDefault(); addEventListener('submit', window.__pvStopSub, true);
  }, [otherPlatform() && !ruleOff('scriptHrefStays'), otherPlatform() && !ruleOff('formAnswers')]);
  // A film a press opens in a window that was on the page all along: the page's code only adds the provider's player
  // (a frame) to it. Frames are otherwise left out of what a press adds, so the window came back empty in the copy
  // (Hikeep's "play" opens its YouTube film in a pop-up; Little Big Bikes' review films, Shopify, 2026-12-23). A frame
  // that holds a known provider's player counts as added; build.mjs openedFilms turns it into a box that starts the
  // player once the window shows it. Other platforms only. PRESERVE_OFF=filmFramesAdded
  const y0 = await page.evaluate((ff) => { window.__pvRec = 1;
    window.__pvFilm = ff ? (n) => n.tagName === 'IFRAME' && /player\.vimeo\.com\/video\/\d+|youtube(?:-nocookie)?\.com\/embed\/[\w-]{11}|iframe\.mediadelivery\.net\/embed\/\d+\//i.test(n.getAttribute('src') || n.getAttribute('data-src') || '') : null;
    return scrollY; }, otherPlatform() && !ruleOff('filmFramesAdded'));
  // The page itself can still start over (a script that rewrites the document): then nothing recorded is kept.
  const alive = () => page.evaluate(() => window.__pvRec === 1).catch(() => false);

  // Attribute changes and added elements under the whole page, from start() to stop().
  const start = () => page.evaluate(([scr, trimmed, texts, halfDrawn]) => {
    // A line of text written anew whole ("<small>From</small> $12.99" on a press of a colour): what it held before, so
    // that it can be put back whole. Elements alone went back, after the new text: 40 of Glacier's 48 prices read
    // "$12.99 From" in the copy, and a press added a second "From" (Shopify, 2026-12-28). Other platforms only.
    // (Emptied and filled again piece by piece counts as well: Glacier's own way.) PRESERVE_OFF=textsBack
    window.__pvTx = texts ? new Map() : null;
    window.__pvTxNote = (m) => {
      const X = window.__pvTx; if (!X || X.has(m.target) || m.previousSibling || m.nextSibling || !m.removedNodes.length || m.removedNodes.length > 12) return;
      if ([...m.removedNodes].some((n) => n.nodeType === 3 && n.data.trim())) X.set(m.target, [...m.removedNodes]);
    };
    const bare = (n) => n.outerHTML.replace(/ data-(?:pv|preserve)-[\w-]+="[^"]*"/g, '');
    window.__pvM = { at: new Map(), added: [], removed: [], first: new Map(), came: new WeakSet(), late: new Map() };
    // A part the press brings in is often still being drawn: the theme puts a menu in the page half measured, then lays
    // it out. What its pieces were a moment after they came in is no "before" to go back to: put back, it stayed on the
    // theme's own menu, which it keeps and shows again, and every later opening was laid out at no width. Primitive
    // Skate's Collections, three columns on live, came out as one list three times as tall, and Shop's columns stood
    // against each other (Shopify, 2027-01-02). "late" holds what was first seen changing after its part came in.
    // Other platforms. PRESERVE_OFF=halfDrawn
    const came = (t) => { for (let a = t; a && a !== document.body; a = a.parentElement) if (window.__pvM.came.has(a)) return true; return false; };
    // Where every box that can be scrolled inside itself stands (found once, read at each start): pointing at a part
    // can move such a box along, which no attribute records (see "sc" in stop). Not on Squarespace until a site check.
    if (scr) {
      if (!window.__pvScrBoxes) window.__pvScrBoxes = [...document.body.querySelectorAll('*')].filter((e) => { if (e.scrollWidth - e.clientWidth < 8 && e.scrollHeight - e.clientHeight < 8) return false; const c = getComputedStyle(e); return /auto|scroll|hidden/.test(c.overflowX + ' ' + c.overflowY); }).slice(0, 500);
      if (!window.__pvScrAt) window.__pvScrAt = new Map(window.__pvScrBoxes.map((e) => [e, e.scrollLeft]));
      window.__pvM.sc = window.__pvScrBoxes.filter((e) => e.isConnected).map((e) => [e, e.scrollLeft, e.scrollTop]);
    }
    // An empty part the page takes out and makes anew in the same place is the page's own upkeep, not the press's doing:
    // Squarespace's moving background art makes its drawing surface again whenever the page's width changes, which a
    // window that locks the page's scrolling does. Read as "the press replaces part of the page", all seven of
    // Capstones' pop-up windows were left out in about one run in three, and our undo put the old, dead surface back
    // (2026-12-15). Such a pair is left out of what was added and what was taken out: -> [added, removed].
    window.__pvUntwin = (added, removed) => {
      const tw = new Set();
      // Nor is what the press takes out of a part it has itself just brought in: Studio Swaai's theme puts its own copy
      // of the header's links into the phone menu as it opens and drops the account link from that copy, and the menu was
      // left out as "replaces part of the page" (Shopify, 2026-12-27). Only a part that was not in the page before.
      // Other platforms. PRESERVE_OFF=pressOwnPartsTrimmed
      const born = (t) => { const M = window.__pvM; for (let a = t; a && a !== document.body; a = a.parentElement) if (M.first.get(a) === 'a') return true; return false; };
      const rem = removed.filter(([n, t]) => {
        if (trimmed && !n.isConnected && t && t.isConnected && born(t)) return false;
        // (The same word in a line written anew is no change.)
        if (window.__pvTx && !n.isConnected && window.__pvTx.has(t)) { const y = added.find((x) => !tw.has(x) && x.isConnected && x.parentElement === t && bare(x) === bare(n)); if (y) { tw.add(y); return false; } }
        if (n.isConnected || n.firstElementChild || (n.textContent || '').trim()) return true;
        const x = added.find((x) => !tw.has(x) && x.isConnected && x.parentElement === t && x.tagName === n.tagName && x.className === n.className && !x.firstElementChild && !(x.textContent || '').trim());
        if (!x) return true; tw.add(x); return false;
      });
      return [tw.size ? added.filter((x) => !tw.has(x)) : added, rem];
    };
    window.__pvMo = new MutationObserver((ms) => {
      const gone = new Set(); // (taken out and put straight back, as a drawer brought to the front is: it did have a before)
      for (const m of ms) {
        for (const n of m.removedNodes) gone.add(n);
        if (m.type === 'attributes') {
          const a = m.attributeName;
          if (/^data-(preserve|pv)-/.test(a)) continue;
          const o = window.__pvM.at.get(m.target) || {}; if (!(a in o)) { o[a] = m.oldValue; if (halfDrawn && came(m.target)) { const l = window.__pvM.late; if (!l.has(m.target)) l.set(m.target, new Set()); l.get(m.target).add(a); } } window.__pvM.at.set(m.target, o);
        } else if (m.target.closest && m.target.closest('[data-preserve-busy]')) { continue; } else {
          // Elements the page takes out are remembered with where they sat, so a press that swaps part of the page for
          // something else (a colour swatch that rebuilds a product card's pictures) can be undone in full: Spence's
          // phone copy kept the new pictures hidden and had lost the old ones, leaving its product cards empty
          // (first Shopify round, 2026-12-09). "first" tells an element that was there before from one that came and went.
          const M = window.__pvM; window.__pvTxNote(m);
          for (const n of m.removedNodes) if (n.nodeType === 1 && (!/^(SCRIPT|STYLE|LINK|IFRAME|NOSCRIPT)$/.test(n.tagName) || (window.__pvFilm && window.__pvFilm(n)))) { if (!M.first.has(n)) M.first.set(n, 'r'); if (M.first.get(n) === 'r') M.removed.push([n, m.target, m.nextSibling, m]); }
          for (const n of m.addedNodes) if (n.nodeType === 1 && (!/^(SCRIPT|STYLE|LINK|IFRAME|NOSCRIPT)$/.test(n.tagName) || (window.__pvFilm && window.__pvFilm(n)))) { if (!gone.has(n)) M.came.add(n); if (!M.first.has(n)) M.first.set(n, 'a'); M.added.push(n); }
        }
      }
    });
    window.__pvMo.observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, childList: true });
  }, [SHOP && !ruleOff('hoverScrolls'), SHOP && !ruleOff('pressOwnPartsTrimmed'), SHOP && !ruleOff('textsBack'), SHOP && !ruleOff('halfDrawn')]);
  // What changed (and is still changed), as { el, attr: [old, new] } on live elements; held in window.__pvLast.
  const stop = (noise) => page.evaluate(([noise, other, icons, shared, lists, halfDrawn]) => {
    window.__pvShared = shared;
    window.__pvMo.takeRecords(); window.__pvMo.disconnect();
    const ch = [];
    for (const [e, o] of window.__pvM.at) {
      // (What follows the pointer moves because our press moved the pointer, not because of the press: its place is
      // the pointer stand-in's to set. Brandworks' menu button "moved" the circle that follows the mouse.)
      if (!e.isConnected || (other && e.hasAttribute('data-pv-pointer')) || (noise && e.hasAttribute('data-preserve-noise'))) continue;
      const d = {}; for (const a in o) { const nv = e.getAttribute(a); if (nv !== o[a]) d[a] = [o[a], nv]; }
      if (Object.keys(d).length) ch.push([e, d]);
    }
    const [added, removed] = window.__pvUntwin(window.__pvM.added.filter((n) => n.isConnected && !window.__pvM.added.some((p) => p !== n && p.contains(n) && !(shared && window.__pvM.first.get(p) === 'r' && window.__pvM.first.get(n) === 'a'))), window.__pvM.removed);
    // (With how to find the holder again if the site draws it anew: its path by tag and place from the page, and its
    // tag and class names.)
    const pathOf = (e) => { const p = []; for (; e && e !== document.body; e = e.parentElement) { const q = e.parentElement; if (!q) return null; p.unshift([e.tagName, [...q.children].indexOf(e)]); } return e ? p : null; };
    for (const n of added) { n.__pvParent = n.parentElement; n.__pvNext = n.nextSibling; n.__pvPWhere = n.parentElement && { path: pathOf(n.parentElement), tag: n.parentElement.tagName, cls: n.parentElement.getAttribute('class') || '' }; }
    // How each looked inside while open, at its fullest: a framework can empty an added part before taking it out
    // (ramp.com's video window lost its player on closing, and opened as an empty dark sheet in the copy, 2026-12-14).
    for (const n of added) { const k = n.getElementsByTagName('*').length; if (!(n.__pvFull >= k)) { n.__pvFull = k; n.__pvSnap = n.innerHTML; } }
    // Only elements new to the page count as added. One that was there before and was only moved (a looping
    // slideshow takes a slide out and puts it back at the other end while we hover something else) is not the
    // press's doing: kept as "added", it went back in hidden for good, and Ontario Lacrosse's hero slideshow
    // turned into an empty blue area two slides out of three (2026-12-10). Revert still puts moved ones back.
    const fresh = added.filter((n) => window.__pvM.first.get(n) !== 'r');
    // Only content counts as taken out: a picture, a drawing, or more than a few words (not a helper element or a tooltip).
    const ov = window.__pvOvSel, promo = (n, t) => { if (!ov) return false; try { return n.matches(ov) || !!n.querySelector(ov) || !!(t && t.closest && t.closest(ov)); } catch { return false; } };
    // (Not a drawing surface on its own: only the page's code can fill one, and code that takes one out is making it anew,
    // at once or a moment later; see __pvUntwin.)
    const big = ([n, t]) => !n.isConnected && !n.__pvKept && n.tagName !== 'CANVAS' && !promo(n, t) && (n.matches('img,picture,video,canvas,svg') || !!n.querySelector('img,picture,video,canvas,svg') || (n.textContent || '').trim().length > 40);
    // An icon a press trades inside a small control (a menu button's three lines for a cross, drawn anew by an app
    // framework in place of the old one) is the control's own look changing, not part of the page replaced: counted as
    // "replaces part of the page", eNavvi's phone menu was not kept and did nothing in the copy (custom-site round 0,
    // 2026-12-21). The new icon is kept as an added part; the icon that shows while closed is hidden while open (see
    // the state's "ch" below).
    const ctl = (t) => (t && t.closest ? t.closest('button,a,[role=button],[aria-expanded],[aria-controls]') : null);
    const small = (c) => { const r = c.getBoundingClientRect(); return r.width * r.height < innerWidth * innerHeight * 0.05; };
    const swapped = removed.filter(([n, t]) => { const c = ctl(t); return !!c && small(c) && fresh.some((x) => x.isConnected && x.parentElement === t && x.tagName === n.tagName); });
    // Header menus that share one panel, each putting its own list in the place of the last: what the second takes out is
    // the list the first one opened (it carries our number), not part of the page. It is hidden while the second is
    // open, like the traded icon above. The new list also counts where the panel around it was only moved (above).
    // Primitive Skate's "Collections" was left out as "replaces part of the page" (Shopify, 2026-12-27). Other
    // platforms. PRESERVE_OFF=sharedMenuPanel
    // (Also where the list it replaces was in the panel before any press of ours, drawn by the page as it opened or left
    // by an earlier look, in a header's panel that this press opened. PRESERVE_OFF=listsBesideEachOther)
    const opensHolder = (t) => !!t.closest('header,nav,[role=navigation],[class*=header i]') && ch.some(([e]) => e !== document.body && e !== document.documentElement && e.contains(t));
    const sameKind = (n, t) => lists && opensHolder(t) && fresh.some((f) => f.isConnected && f.parentElement === t && f.tagName === n.tagName && f.getAttribute('class') === n.getAttribute('class'));
    if (shared) for (const x of removed) { const [n, t] = x; if (!swapped.includes(x) && !n.isConnected && t && t.isConnected && (n.matches('[data-pv-at]') || sameKind(n, t)) && fresh.some((f) => f.isConnected && f.parentElement === t && f.tagName === n.tagName)) swapped.push(x); }
    // Boxes the press left scrolled somewhere else inside themselves: [box, [left, top] before, [left, top] now].
    // A theme's product card slides its row of pictures along to the second one while it is pointed at, by scrolling
    // the row, and back when the pointer leaves; the copy's card stayed on its first picture (Vino Disco, Shopify
    // round 4, 2026-12-22). Kept for hovers only (see where the state is numbered).
    const sc = (window.__pvM.sc || []).filter(([e, x, y]) => e.isConnected && (Math.abs(e.scrollLeft - x) > 4 || Math.abs(e.scrollTop - y) > 4)).map(([e, x, y]) => [e, [Math.round(x), Math.round(y)], [Math.round(e.scrollLeft), Math.round(e.scrollTop)]]);
    // A part the press moved to another place in the page and left showing there: Webflow's phone menu is lifted out
    // of the header bar into a layer under it while open, and put back on closing. Played back where it was, it came
    // out narrow and half off the top of the window (Sofia Larios, Webflow, 2026-12-22). Up to three such parts are
    // kept with where they went; a part that was only shuffled inside the same parent is not one.
    // (A theme's drawer often has no box of its own, only the pieces in its sealed part: Element Matcha's.)
    const moved = removed.filter(([n, t]) => n.isConnected && window.__pvM.first.get(n) === 'r' && n.parentElement && n.parentElement !== t && t.isConnected && !fresh.some((f) => f.contains(n)) && (() => { const has = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height > 0; }; return has(n) || (shared && !!n.shadowRoot && [...n.shadowRoot.querySelectorAll('*')].some(has)); })()).slice(0, 3).map(([n]) => [n, n.parentElement, n.nextElementSibling]);
    // What stands in the header parts this press changed, while they are open (see the leftovers at the end).
    const on = new Set();
    if (lists) for (const [e] of ch) { if (e === document.body || e === document.documentElement || !e.closest('header,nav,[role=navigation],[class*=header i]')) continue; const all = e.querySelectorAll('*'); if (all.length > 4000) continue; for (const x of all) if (!on.has(x) && x.childElementCount && x.getBoundingClientRect().height > 1 && x.checkVisibility({ visibilityProperty: true, opacityProperty: true })) on.add(x); }
    window.__pvLast = { on, ch, added, fresh, removed, sc, swap: swapped.map(([n, t]) => [n.tagName, t]), moved };
    // A lone icon (a drawing or picture with no words) taken out of a small icon holder that is still on the page is
    // the site redrawing an icon, not replacing part of the page: opening Oscar Health's phone menu redraws the arrow
    // icons on its three brand cards, and the menu was skipped as replacing part of the page, so the copy's menu
    // button did nothing (held-back sites, 2026-12-26). Other platforms only. PRESERVE_OFF=iconSlotRedrawn
    const iconSlot = ([n, t]) => { if (!icons || !t || !t.isConnected || (n.textContent || '').trim() || !(n.matches('svg,img,picture') || (n.children.length === 1 && n.firstElementChild.matches('svg,img')))) return false;
      const r = t.getBoundingClientRect(); return r.width <= 64 && r.height <= 64; };
    const lost = removed.filter((r) => big(r) && !swapped.includes(r) && !iconSlot(r)).length;
    // How the parts holding what opened look while it is open: an attribute that hides a whole part (hidden, inert,
    // aria-hidden) is noted on each of its holders. A framework can set one of those on a shared panel only after the
    // first menu closes, once our watch is over: flora.ai's two header menus share one panel, which had no "hidden"
    // when Product opened and got one when it closed, so the copy saved the panel hidden and Product opened into it
    // unseen (2026-12-14). The state puts back what each holder had while open (see HOLDER_ATTRS below).
    // The direct holder's own style too: the panel flora.ai shares between its menus is placed under each menu by
    // an inline style the page writes on opening and leaves there, so the copy kept the last menu's place for both.
    for (const n of fresh) { const anc = []; for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) anc.push([e, Object.fromEntries(['hidden', 'inert', 'aria-hidden'].concat(e === n.parentElement ? ['style'] : []).map((a) => [a, e.getAttribute(a)]))]); n.__pvAnc = anc; }
    // From here until revert, what our presses to close it again change too (Breathpod's reviews carousel: a second
    // tap moved it on, and the copy began on its second card, where a swipe shows nothing new; Nov 28 re-run).
    if (shared) for (const n of fresh) if (n.isConnected && n.style && n.style.visibility === 'visible') n.__pvSeenVis = 1;
    if (!noise) return { n: ch.length, added: fresh.length, removed: lost };
    const U = window.__pvU = { at: new Map(), added: [], removed: [], first: new Map(), came: new WeakSet() };
    const cameU = (t) => { for (let a = t; a && a !== document.body; a = a.parentElement) if (U.came.has(a)) return true; return false; };
    window.__pvUo = new MutationObserver((ms) => {
      const gone = new Set();
      for (const m of ms) {
        for (const n of m.removedNodes) gone.add(n);
        // (What was drawn anew since has no look from before: see "late" above.)
        if (halfDrawn) for (const n of m.addedNodes) if (n.nodeType === 1 && !gone.has(n)) U.came.add(n);
        if (m.type === 'attributes') { const a = m.attributeName; if (/^data-(preserve|pv)-/.test(a) || (halfDrawn && cameU(m.target))) continue; const o = U.at.get(m.target) || {}; if (!(a in o)) o[a] = m.oldValue; U.at.set(m.target, o); }
        else if (m.target.closest && m.target.closest('[data-preserve-busy]')) continue;
        else {
          window.__pvTxNote(m);
          for (const n of m.removedNodes) if (n.nodeType === 1 && (!/^(SCRIPT|STYLE|LINK|IFRAME|NOSCRIPT)$/.test(n.tagName) || (window.__pvFilm && window.__pvFilm(n)))) { if (!U.first.has(n)) U.first.set(n, 'r'); if (U.first.get(n) === 'r') U.removed.push([n, m.target, m.nextSibling, m]); }
          for (const n of m.addedNodes) if (n.nodeType === 1 && (!/^(SCRIPT|STYLE|LINK|IFRAME|NOSCRIPT)$/.test(n.tagName) || (window.__pvFilm && window.__pvFilm(n)))) { if (!U.first.has(n)) U.first.set(n, 'a'); U.added.push(n); }
        }
      }
    });
    window.__pvUo.observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, childList: true });
    return { n: ch.length, added: fresh.length, removed: lost };
  }, [noise, SHOP, otherPlatform() && !ruleOff('iconSlotRedrawn'), SHOP && !ruleOff('sharedMenuPanel'), SHOP && !ruleOff('listsBesideEachOther'), SHOP && !ruleOff('halfDrawn')]);
  const markNoise = () => page.evaluate(() => { for (const [e] of window.__pvLast.ch) e.setAttribute('data-preserve-noise', ''); });
  // Back to how the page was: attributes as they were, added elements taken out (kept aside for a kept state).
  // Every change our presses made is remembered too, with how the page was before the first of them: a carousel's own
  // code can still think it is on the slide our tap took it to after revert, and put itself back there later on its
  // own (Breathpod's credentials carousel moved to its second card again on the next resize, and the copy was saved
  // there, past the point a swipe reaches; Nov 28 re-run). PUT_BACK_TAPS undoes those just before the page is saved.
  const revert = (selfClosed = false) => page.evaluate(([selfClosed, sameSlot, once, halfDrawn]) => {
    const B = window.__pvTapBase ||= new Map();
    const O = window.__pvOrig;
    const late = window.__pvM?.late, isLate = (e, a) => !!late && !!late.get(e)?.has(a);
    const note = (e, a, base, made) => { if (isLate(e, a)) return; const o = B.get(e) || {}; const w = O && O.get(e); if (w && a in w) base = w[a]; if (!(a in o)) o[a] = { base, made: [] }; if (made !== base && !o[a].made.includes(made)) o[a].made.push(made); B.set(e, o); };
    // A part an app framework drew keeps the framework's own notes on it (React, Vue, Svelte, Angular and the like
    // all hang them on the element as properties whose names start with two underscores or two dollar signs; plain
    // page code and jQuery leave none). The framework still counts on such a part being where it put it: taken out
    // or put back by us, its next redraw fails ("the node to be removed is not a child of this node") and the site
    // shows its own error screen in place of the page (flora.ai and ramp.com, gap row 194: one hover that redrew
    // the header, our undo, and the whole page was "This page couldn't load"). Those are left for the page itself
    // to undo once the pointer has gone.
    const owned = (n) => { try { for (const k of Object.keys(n)) if ((k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')) return true; } catch {} return false; };
    const U = window.__pvU;
    // What our presses took out of the page goes back where it sat, last out first: a "close" button on an
    // announcement bar removed the bar (Lantern, 2026-12-08), and the copy was saved without it.
    const twinOf = (n, p) => [...p.children].find((x) => x !== n && x.tagName === n.tagName && x.className === n.className && !x.firstElementChild && !(x.textContent || '').trim());
    for (const n of window.__pvPutBack || []) if (n.isConnected && n.parentElement && twinOf(n, n.parentElement)) n.remove();
    const back = (list) => {
      // Last out first, but elements taken out in one go (one change record) go back in the order they stood.
      const groups = []; for (const x of list) { const g = groups[groups.length - 1]; if (g && g[0][3] === x[3]) g.push(x); else groups.push([x]); }
      // Nor one the framework has already drawn again in the same place (same kind of element, the framework's own):
      // a framework wipes its notes off an element it takes out, so an icon it traded on a press looked like ours to put
      // back, and eNavvi's menu button showed two sets of lines in the copy (custom-site round 0, 2026-12-21).
      // (Nor one whose place the framework has filled with its own part of the same kind, whatever its classes: a
      // film's play / pause button whose two icons differ in class, traded by the site itself as its film paused
      // while a link press took the page away and back, and our undo put the old icon back beside the new one; Altos
      // Labs' phone hero showed both, round 12, 2026-12-27. Other platforms only. PRESERVE_OFF=redrawnSameSlot)
      const inSlot = (n, p, next) => sameSlot && owned(p) && [...p.children].some((x) => x !== n && x.tagName === n.tagName && owned(x) && (next && next.parentNode === p ? x.nextElementSibling === next || x.nextSibling === next : !x.nextElementSibling));
      const redrawn = (n, p, next) => inSlot(n, p, next) || [...p.children].some((x) => x !== n && x.tagName === n.tagName && (x.getAttribute('class') || '') === (n.getAttribute('class') || '') && owned(x));
      for (const g of groups.reverse()) for (const [n, p, next] of g) if (!n.isConnected && p.isConnected && !owned(n) && !redrawn(n, p, next)) {
        // An empty part the page has since made anew stays out; one put back is remembered, to go again should the page
        // make its own a moment later (see __pvUntwin).
        const empty = !n.firstElementChild && !(n.textContent || '').trim();
        if (empty && twinOf(n, p)) continue;
        try { p.insertBefore(n, next && next.parentNode === p ? next : null); if (empty) (window.__pvPutBack ||= []).push(n); } catch {}
      }
    };
    // A part the press brought in that the page has laid out anew inside since (pieces taken out and others put in) is
    // the page's own work and goes aside whole: taking the new pieces out again broke the layout. PRESERVE_OFF=halfDrawn
    if (U && halfDrawn) for (const f of window.__pvLast?.fresh || []) {
      const inF = (t) => t !== f.parentElement && f.contains(t);
      if (U.added.some((n) => n !== f && inF(n)) && U.removed.some(([, t]) => inF(t))) { U.added = U.added.filter((n) => n === f || !inF(n)); U.removed = U.removed.filter(([, t]) => !inF(t)); }
    }
    if (U && window.__pvUntwin) [U.added, U.removed] = window.__pvUntwin(U.added, U.removed);
    if (U) for (const [e, o] of U.at) for (const a in o) note(e, a, o[a], e.getAttribute(a));
    if (window.__pvLast) for (const [e, d] of window.__pvLast.ch.concat(window.__pvLast.rest || [])) for (const a in d) note(e, a, d[a][0], d[a][1]);
    if (U) {
      window.__pvUo.takeRecords(); window.__pvUo.disconnect(); window.__pvU = null;
      // (What the press itself changed is put back below, from before the press: not by way of how it stood while open.
      // A theme's window that opens whenever it is given "open" opened again at that and lay over the ten buttons still
      // to be tried: Mackage, Shopify, 2026-12-27. Other platforms. PRESERVE_OFF=undoOnce)
      const last = new Map(once && window.__pvLast ? window.__pvLast.ch.concat(window.__pvLast.rest || []) : []);
      for (const [e, o] of U.at) { if (owned(e)) continue; for (const a in o) { if (last.has(e) && a in last.get(e) && !isLate(e, a)) continue; if (once && e.getAttribute(a) === o[a]) continue; if (o[a] === null) e.removeAttribute(a); else e.setAttribute(a, o[a]); } }
      for (const n of U.added) if (n.isConnected) { if (owned(n)) n.__pvKept = 1; else n.remove(); }
      back(U.removed);
    }
    const L = window.__pvLast; if (!L) return;
    // An attribute the framework wrote on its own part is the framework's to write back, for the same reason.
    for (const [e, d] of L.ch.concat(L.rest || [])) { if (owned(e)) continue; for (const a in d) { if (isLate(e, a)) continue; const v = d[a][0]; if (once && e.getAttribute(a) === v) continue; if (v === null) e.removeAttribute(a); else e.setAttribute(a, v); } }
    // What a hover added and the page itself hid again once the pointer left is the page's to take out: a menu drawn
    // by an app framework that keeps its panel in the page, or takes it out later itself. Taken out under it, the app
    // lost track of its own page and the next menus did nothing (ramp.com's header, 2026-12-12). Left in, marked, so
    // that the next hover taking it out is not "replacing part of the page".
    for (const n of L.added) if (n.isConnected) { if ((selfClosed && !n.checkVisibility({ visibilityProperty: true, opacityProperty: true })) || owned(n)) n.__pvKept = 1; else n.remove(); }
    back(L.removed || []);
    for (const [p, kids] of window.__pvTx || []) {
      if (!p.isConnected || owned(p) || kids.some(owned) || p.textContent === kids.map((k) => k.textContent).join('')) continue;
      const same = (a, b) => a === b || (a.nodeType === 1 && b.nodeType === 1 && a.tagName === b.tagName && a.className === b.className);
      if ([...p.children].every((c) => kids.some((k) => same(c, k)))) p.replaceChildren(...kids);
    }
    window.__pvTx = null;
  }, [selfClosed, otherPlatform() && !ruleOff('redrawnSameSlot'), otherPlatform() && !ruleOff('undoOnce'), otherPlatform() && !ruleOff('halfDrawn')]);
  const settle = () => within(page.evaluate(async () => {
    const t = performance.now();
    while (performance.now() - t < 1500) { const run = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming?.().iterations !== Infinity); if (!run.length) break; await new Promise((r) => setTimeout(r, 100)); }
  }), 4000);
  const hovIds = cands.filter((c) => c.hov).map((c) => c.i);
  // (Bringing a control into view also scrolls the clipped opening of a slideshow sideways when the control is on a slide
  // beside it. The site puts that back as the finger lands, the slide goes from under it, and the press opens nothing:
  // the last four of Little Big Bikes' six review films on a phone, 2026-12-27. The opening is put back where it stood,
  // and the slide is brought in by slideIn, below. PRESERVE_OFF=pressSlideAside)
  const whereNow = (i) => page.evaluate(([i, hovs, back, head, aside]) => {
    const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return null;
    const g = back && e.closest('[data-pv-gal]'), views = [];
    for (let a = g ? e.parentElement : null; a; a = a === g ? null : a.parentElement) if (/hidden|clip/.test(getComputedStyle(a).overflowX)) views.push([a, a.scrollLeft]);
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    for (const [a, x] of views) if (a.scrollLeft !== x) a.scrollTo({ left: x, behavior: 'instant' });
    // In a row that snaps to its cards, scrolling just far enough to show a button is undone at once by the snap: the row
    // had been moved on by its own arrow, its first card's "Quick shop" stood off to the left when its turn came, and it
    // opened nothing in the copy (Puntaloca, 2027-01-01). There the button's whole card is lined up. Other platforms.
    // PRESERVE_OFF=pressRowAside
    if (aside) for (let a = e.parentElement, it = e; a && a !== document.body; it = a, a = a.parentElement) {
      if (a.scrollWidth <= a.clientWidth + 40 || !/auto|scroll/.test(getComputedStyle(a).overflowX)) continue;
      const q = e.getBoundingClientRect(), v = a.getBoundingClientRect(), x = q.left + q.width / 2;
      if (x < Math.max(0, v.left) || x > Math.min(innerWidth, v.right)) a.scrollTo({ left: a.scrollLeft + it.getBoundingClientRect().left - v.left - (parseFloat(getComputedStyle(a).scrollPaddingLeft) || 0), behavior: 'instant' });
      break;
    }
    let r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null;
    // A part that opens within itself is pressed on its heading, the second time too: opened, the middle of a fold-out
    // row (or of a box that grew) is what it holds, the press that should shut it fell on the text there, and the row
    // opened in the copy and never shut (rows at the foot of Hikeep's, Murs du Temps' and SoccerMaxx's phone pages;
    // Shopify, 2026-12-29). PRESERVE_OFF=pressHeading
    if (head && !hovs.includes(i)) {
      const sm = e.tagName === 'DETAILS' ? [...e.children].find((x) => x.tagName === 'SUMMARY') : null;
      const q = () => { if (sm) return sm.getBoundingClientRect(); const b = e.getBoundingClientRect(); return e.__pvH0 && b.height > e.__pvH0 * 1.4 ? new DOMRect(b.left, b.top, b.width, e.__pvH0) : b; };
      if (!sm && !e.__pvH0) e.__pvH0 = r.height;
      const h = q(); if (h.height >= 4 && h.height < r.height) { if (h.top < 0 || h.bottom > innerHeight) scrollBy({ top: h.top + h.height / 2 - innerHeight / 2, behavior: 'instant' }); r = q(); }
    }
    // (One shown only while the part around it is pointed at takes the pointer once it is there: its middle.)
    if (hovs.includes(i)) { const x = r.left + r.width / 2, y = r.top + r.height / 2; return x < 0 || y < 0 || x >= innerWidth || y >= innerHeight ? null : { x, y }; }
    // A point on the element that the element itself gets (not something drawn over it).
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (top && (top === e || e.contains(top))) return { x, y };
    }
    { const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), t = document.elementFromPoint(x, y);
      window.__pvCoveredBy = (window.__pvCoveredBy || []).concat([t ? t.tagName.toLowerCase() + (t.id ? '#' + t.id : '') + '.' + String(t.className).trim().split(/\s+/).slice(0, 2).join('.') : 'nothing']).slice(-5); }
    return null;
  }, [i, hovIds, SHOP && !ruleOff('pressSlideAside'), SHOP && !ruleOff('pressHeading'), SHOP && !ruleOff('pressRowAside')]);
  // A header that slides back in after we scroll to an element can leave it covered for a moment: look again once.
  // Every platform but Squarespace: a control still covered may be under a pop-up that opened after the pass began.
  // Yellowbox Shoes' chat window (Re:amaze) opened over the whole phone page part way through: ten controls were
  // "covered", the menu button among them, and the copy's phone menu did not open (Shopify working set, 2026-12-23).
  // Pop-ups are looked for again (three times a pass at most), and one found goes out of the way like those found at
  // the start. Not on Squarespace until a site check. PRESERVE_OFF=coveredLatePopup
  let lateLooks = 0;
  // Nor the window the press being tried has just opened (`mine`), before it is numbered: looked for again as its button
  // was to be pressed a second time, Judge.me's film window was marked and hidden, so the site thought it still open and
  // the presses on the other five films opened nothing (Little Big Bikes, 2026-12-27). A known pop-up maker's layer that
  // came meanwhile is still marked, and so is a window that is only another site's frame. PRESERVE_OFF=ownLayerJustOpened
  const justOpened = () => {
    const L = window.__pvLast; if (!L) return 0; let n = 0; const mine = [...L.fresh, ...L.ch.map(([e]) => e)].filter((e) => e && e !== document.body && e !== document.documentElement);
    const film = (f) => { try { return !!(window.__pvFilm && window.__pvFilm(f)); } catch { return false; } };
    for (const e of document.querySelectorAll('[data-preserve-promo]')) {
      if (e.__pvPromoWas || !mine.some((m) => m === e || m.contains(e) || e.contains(m))) continue;
      // (The list of makers names our own mark too, so the mark is off while it is read.)
      let maker = false; e.removeAttribute('data-preserve-promo'); try { const o = window.__pvOvSel; maker = !!o && !!(e.closest(o) || e.querySelector(o)); } catch {} e.setAttribute('data-preserve-promo', ''); if (maker) continue;
      const fs = e.tagName === 'IFRAME' ? [e] : [...e.querySelectorAll('iframe')];
      if (fs.length && !fs.some(film) && (e.tagName === 'IFRAME' || (e.innerText || '').trim().length < 40)) continue;
      e.removeAttribute('data-preserve-promo'); if (/display:\s*none\s*!important/.test(e.getAttribute('style') || '')) e.style.removeProperty('display'); n++;
    }
    return n;
  };
  const latePopup = async (mine = false) => {
    if (!SHOP || ruleOff('coveredLatePopup') || lateLooks >= 3) return false; lateLooks++;
    // (Not a window of the site's own that one of our presses left open: see keepOwnLayers.)
    await page.evaluate(() => { for (const e of document.querySelectorAll('[data-preserve-promo]')) e.__pvPromoWas = 1; }).catch(() => {});
    let n = (await page.evaluate(markPromos).catch(() => 0)) - (await page.evaluate(keepOwnLayers, [false, true, !ruleOff('ownLayerByPress'), true, !ruleOff('frameWindowsOut')]).catch(() => 0));
    // (A look that found only that window is not one of the three.)
    if (mine && n > 0 && !ruleOff('ownLayerJustOpened')) { const own = await page.evaluate(justOpened).catch(() => 0); n -= own; if (own && n <= 0) lateLooks--; }
    if (n <= 0) return false;
    out.latePopups = (out.latePopups || 0) + n; await sleep(200); return true;
  };
  // Or under a window one of our own presses opened and that is up again, or never quite went, though it was seen to
  // close: Judge.me's review window on a busy machine, which stayed after the third review and covered every control
  // tried after it, so half the review films opened nothing in the copy (Little Big Bikes, 2026-12-26). Closed as a
  // visitor would, with Escape, then by its own close button. Only a pinned layer that was not showing when the
  // pass began. PRESERVE_OFF=coveredOwnWindow
  // (A window can stand inside a component's own tree, whose box on the page is only its icon: Shopify's account window,
  // opened by a press of ours, lay over 34 of Tote Label's 36 controls and was not seen here, 2026-12-27.
  // window.__pvNoDeepPin / PRESERVE_OFF=ownWindowInside)
  const pinnedOver = ([i, first]) => {
    const at = (x, y) => { let t = document.elementFromPoint(x, y); while (!window.__pvNoDeepPin && t && t.shadowRoot) { const d = t.shadowRoot.elementFromPoint(x, y); if (!d || d === t) break; t = d; } return t; };
    const pin = (t) => { for (let a = t; a && a !== document.documentElement; a = a.parentElement || (a.getRootNode() instanceof ShadowRoot ? a.getRootNode().host : null)) if (getComputedStyle(a).position === 'fixed') return a; return null; };
    if (first) { window.__pvPinned0 = new Set([...document.querySelectorAll('body *')].filter((n) => getComputedStyle(n).position === 'fixed' && n.checkVisibility({ visibilityProperty: true, opacityProperty: true }))); return false; }
    const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return false; const r = e.getBoundingClientRect();
    const a = pin(at(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))));
    if (!a || a.contains(e) || (window.__pvPinned0 && window.__pvPinned0.has(a))) return false;
    // (One the browser holds as modal covers the page whatever its size.)
    let modal = false; try { modal = !window.__pvNoDeepPin && a.matches(':modal'); } catch {}
    const q = a.getBoundingClientRect(); if (!modal && q.width * q.height < innerWidth * innerHeight * 0.3) return false;
    const c = [...a.querySelectorAll('button,[role="button"],a')].find((b) => /close|dismiss/i.test(`${b.getAttribute('aria-label') || ''} ${b.className} ${b.title || ''}`) && b.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    const k = c && c.getBoundingClientRect(); return k ? { x: k.left + k.width / 2, y: k.top + k.height / 2 } : {};
  };
  const ownWin = SHOP && !ruleOff('coveredOwnWindow'); let ownTries = 0;
  if (ruleOff('ownWindowInside')) await page.evaluate(() => { window.__pvNoDeepPin = 1; }).catch(() => {});
  if (ownWin) await page.evaluate(pinnedOver, [null, true]).catch(() => {});
  // A <dialog> the site opens as a modal stands over the page because the browser lifts it there, not by any style or
  // mark: only its "open" was kept, and the copy's opened as a plain box where it stands in the page, thousands of
  // pixels down. Shopify's newest themes open their search window, cart drawer and quick-add this way (Cranks and
  // Coffee, Vino Disco, 2026-12-27). Which dialogs were opened so, and the dimmer behind each, are noted for the
  // stand-in ("data-pv-modal"). Other platforms. PRESERVE_OFF=modalDialogs
  if (SHOP && !ruleOff('modalDialogs')) await page.evaluate(() => {
    if (window.__pvModalOn) return; window.__pvModalOn = 1;
    const note = (d) => { d.__pvModal = d.__pvModal || {}; setTimeout(() => { try { if (!d.matches(':modal')) return; const c = getComputedStyle(d, '::backdrop'); const o = +c.opacity; if (c.display !== 'none') d.__pvModal = { b: c.backgroundColor, ...(o < 1 ? { o } : {}), ...(c.backdropFilter && c.backdropFilter !== 'none' ? { f: c.backdropFilter } : {}) }; } catch {} }, 600); };
    const show = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { const r = show.apply(this, arguments); note(this); return r; };
    document.addEventListener('toggle', (e) => { const d = e.target; try { if (d && d.tagName === 'DIALOG' && d.matches(':modal') && !d.__pvModal) note(d); } catch {} }, true);
  }).catch(() => {});
  // A panel the site opens with the browser's own popover is shown by the browser too, with no class, style or attribute
  // on it that changes: the press was kept with nothing of the panel in it, and the phone menu, the cart and the
  // language list of a whole theme opened nothing in the copy (Kerimé Ataker, Dos Foxes, 2026-12-30). While the browser
  // has one open it carries a mark ("preserve-pop"), which the recorder sees come and go like any other, and the dimmer
  // behind it is noted for the stand-in ("data-pv-pop"). Other platforms. PRESERVE_OFF=popovers
  if (SHOP && !ruleOff('popovers')) await page.evaluate(() => {
    if (window.__pvPopOn || !HTMLElement.prototype.showPopover) return; window.__pvPopOn = 1;
    const mark = (d) => { try { if (d.matches(':popover-open')) { if (!d.hasAttribute('preserve-pop')) d.setAttribute('preserve-pop', ''); } else if (d.hasAttribute('preserve-pop')) d.removeAttribute('preserve-pop'); } catch {} };
    const dim = (d) => setTimeout(() => { try { if (!d.matches(':popover-open')) return; const c = getComputedStyle(d, '::backdrop'), o = +c.opacity, clear = /^(transparent|rgba\(0, 0, 0, 0\))$/.test(c.backgroundColor) && (!c.backdropFilter || c.backdropFilter === 'none'); d.__pvPop = c.display === 'none' || clear ? {} : { b: c.backgroundColor, ...(o < 1 ? { o } : {}), ...(c.backdropFilter && c.backdropFilter !== 'none' ? { f: c.backdropFilter } : {}) }; if (d.getAttribute('popover') === 'manual') d.__pvPop.m = 1; } catch {} }, 600);
    const on = (e) => { const d = e.target; if (!d || !d.hasAttribute || !d.hasAttribute('popover') || d.closest('[data-preserve-promo]')) return; queueMicrotask(() => mark(d)); if (e.newState === 'open') dim(d); };
    for (const n of ['beforetoggle', 'toggle']) document.addEventListener(n, on, true);
  }).catch(() => {});
  const ownWindow = async (i) => {
    if (!ownWin || ownTries >= 8) return false;
    let w = await page.evaluate(pinnedOver, [i, false]).catch(() => false);
    if (!w && process.env.PV_DEBUG_IA) console.log('own window', i, 'none:', await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return 'gone'; const r = e.getBoundingClientRect(), o = []; for (let a = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.position === 'fixed' || !o.length) o.push(`${a.tagName}.${String(a.className).slice(0, 40)} ${c.position} ${a.contains(e)} before:${window.__pvPinned0?.has(a)} ${a.clientWidth}x${a.clientHeight}`); } return JSON.stringify([Math.round(r.left), Math.round(r.top), o]); }, i).catch((x) => String(x.message).slice(0, 80)));
    if (!w) return false; ownTries++;
    await page.keyboard.press('Escape').catch(() => {}); await sleep(700); await settle();
    w = await page.evaluate(pinnedOver, [i, false]).catch(() => false);
    if (w && w.x) { if (prof === 'mobile') await page.touchscreen.tap(w.x, w.y).catch(() => {}); else await page.mouse.click(w.x, w.y).catch(() => {}); await sleep(700); await settle(); w = await page.evaluate(pinnedOver, [i, false]).catch(() => false); }
    if (process.env.PV_DEBUG_IA) console.log('own window', i, w ? 'still over ' + JSON.stringify(w) : 'closed');
    if (w) return false; out.ownWindows = (out.ownWindows || 0) + 1; return true;
  };
  // Or on a slide that stands beside its slideshow's opening at that moment: Judge.me's review row plays by itself, three
  // of its six film buttons were on slides off to the left when their turn came, and those films opened nothing in the
  // copy once the row brought them round (Little Big Bikes, 2026-12-27). The row is shifted by a style rule of ours, with
  // nothing written on the site's own parts, until the next control's turn. PRESERVE_OFF=pressSlideAside
  const slideIn = async (i) => {
    if (!SHOP || ruleOff('pressSlideAside')) return false;
    const dx = await page.evaluate((i) => {
      const e = i == null ? null : document.querySelector(`[data-preserve-ic~="${i}"]`);
      document.getElementById('pv-slide-in')?.remove(); document.querySelector('[data-preserve-slide-in]')?.removeAttribute('data-preserve-slide-in');
      const g = e && e.closest('[data-pv-gal]'); if (!g) return 0;
      let strip = e, view = e.parentElement; while (view && !/hidden|clip/.test(getComputedStyle(view).overflowX)) { if (view === g) return 0; strip = view; view = view.parentElement; }
      // (Past boxes that only crop a picture inside the slide: the strip is the one whose content runs on beside its opening.)
      while (view && view !== g && view.scrollWidth <= view.clientWidth + 20 && Math.abs(strip.getBoundingClientRect().left - view.getBoundingClientRect().left) < 20) { strip = view; view = view.parentElement; while (view && view !== g && !/hidden|clip/.test(getComputedStyle(view).overflowX)) { strip = view; view = view.parentElement; } }
      if (!view || strip === e) return 0;
      const v = view.getBoundingClientRect(), r = e.getBoundingClientRect(), x = r.left + r.width / 2; if (v.width < 100 || (x > Math.max(0, v.left) && x < Math.min(innerWidth, v.right))) return 0;
      const d = Math.round(v.left + v.width / 2 - x); strip.setAttribute('data-preserve-slide-in', '');
      const st = document.createElement('style'); st.id = 'pv-slide-in'; st.textContent = `[data-preserve-slide-in]{translate:${d}px 0!important}`; document.head.appendChild(st); return d;
    }, i).catch(() => 0);
    if (process.env.PV_DEBUG_IA) console.log('slide in', i, dx);
    if (dx) { out.slidIn = (out.slidIn || 0) + 1; await sleep(300); } return !!dx;
  };
  let dialogsShut = 0; const leftDialogs = SHOP && !ruleOff('leftDialogs');
  const dialogAside = async (i) => { const n = leftDialogs && dialogsShut < 12 ? await shutLeftDialogs(page, i) : 0; dialogsShut += n; if (n) out.dialogsShut = dialogsShut; return n; };
  const where = async (i, own = false, mine = false) => (await whereNow(i)) || (await sleep(600), await settle(), await whereNow(i)) || (own && (await dialogAside(i)) ? await whereNow(i) : null) || (own && (await slideIn(i)) ? await whereNow(i) : null) || (own && (await ownWindow(i)) ? await whereNow(i) : null) || ((await latePopup(mine)) ? whereNow(i) : null);
  // The pointer rests on the spot a moment before it presses, as a visitor's does. A review card of Judge.me's starts its
  // film as the pointer arrives and swaps the play button out; pressed in the same instant, the button went between the
  // press and its release, the click fell to the box behind it, and two of three cards opened nothing (Little Big Bikes,
  // 2026-12-26). One that still falls off its button that way is made once more. Every platform but Squarespace. PRESERVE_OFF=pressSettled
  const settled = SHOP && !ruleOff('pressSettled');
  const press = async (p) => { if (p.direct !== undefined) { await page.evaluate((i) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (t) { window.__pvOwnClickAt = performance.now(); t.click(); } }, p.direct).catch(() => {}); return; } if (prof === 'mobile') await page.touchscreen.tap(p.x, p.y); else if (settled) {
    await page.mouse.move(p.x, p.y); await sleep(250);
    await page.evaluate(() => {
      if (!window.__pvHitOn) { window.__pvHitOn = 1; addEventListener('pointerdown', (e) => { window.__pvHit = { d: e.target.closest && e.target.closest('button,a,[role="button"]') }; }, true); addEventListener('click', (e) => { if (window.__pvHit && e.isTrusted) window.__pvHit.c = e.target; }, true); }
      window.__pvHit = null;
    }).catch(() => {});
    await page.mouse.click(p.x, p.y);
    const fell = await page.evaluate(([x, y]) => { const h = window.__pvHit; if (!h || !h.d || !h.c || h.d.contains(h.c)) return false; const t = document.elementFromPoint(x, y); return !!t && h.c.contains(t); }, [p.x, p.y]).catch(() => false);
    if (fell) { await sleep(500); await page.mouse.click(p.x, p.y); }
  } else await page.mouse.click(p.x, p.y); };

  const { vw, vh } = await page.evaluate(() => ({ vw: innerWidth, vh: innerHeight }));
  // What the page writes into the styles a hover changed, frame by frame, as the pointer arrives ([1]) and leaves ([0]):
  // { id: [leaving, arriving] }, each { d: ms, k: [property], f: [[ms, [value]]] } or null when it changes in one go.
  const movement = async (trig, p, away, byPress = null) => {
    const watch = (phase) => page.evaluate(([trig, phase, byPress]) => {
      const t = document.querySelector(`[data-preserve-ic~="${trig}"]`); if (!t) return false;
      const probe = document.createElement('i');
      const decl = (txt) => { probe.style.cssText = txt || ''; const o = {}; for (const k of probe.style) o[k] = probe.style.getPropertyValue(k); return o; };
      const els = [];
      for (const [e, d] of window.__pvLast.ch) {
        if (!d.style || !e.isConnected || !e.hasAttribute('data-pv-at')) continue;
        const x = decl(d.style[0]), y = decl(d.style[1]);
        const k = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((n) => x[n] !== y[n] && !/^(transition|animation|will-change|pointer-events|display|visibility|z-index)/.test(n) && !/url\(/.test((x[n] || '') + (y[n] || '')));
        // A press that shows a part by sliding it open (a script takes "display: none" off and writes the part's
        // height, padding and margins frame by frame, then takes them off again): none of those is in the change
        // the press ends with, so they are watched by name.
        if (byPress && (x.display || '') !== (y.display || '')) for (const n of ['height', 'padding-top', 'padding-bottom', 'margin-top', 'margin-bottom', 'opacity', 'overflow']) if (!k.includes(n)) k.push(n);
        if (k.length) els.push([e, k.slice(0, 12), []]);
      }
      if (!els.length) return false;
      const R = window.__pvHm = { els: els.slice(0, 40), t0: null, last: performance.now(), on: true };
      const mark = () => { if (R.t0 === null) R.t0 = performance.now(); };
      t.addEventListener(byPress ? 'click' : phase ? 'mouseenter' : 'mouseleave', mark, { once: true });
      const read = () => {
        if (!R.on) return; const now = performance.now();
        for (const [e, k, f] of R.els) { const v = k.map((n) => e.style.getPropertyValue(n)); const l = f[f.length - 1]; if (!l || l[1].join('\u0001') !== v.join('\u0001')) { f.push([now, v]); if (l) R.last = now; } }
        requestAnimationFrame(read);
      };
      read(); return true;
    }, [trig, phase, !!byPress]);
    const done = () => within(page.evaluate(async () => {
      const R = window.__pvHm, s = performance.now();
      while (performance.now() - Math.max(R.last, s) < 300 && performance.now() - s < 3000) await new Promise((r) => requestAnimationFrame(r));
      R.on = false; const o = {};
      for (const [e, k, f] of R.els) {
        if (f.length < 4) continue;
        const z = R.t0 === null ? f[1][0] - 16 : Math.min(R.t0, f[1][0] - 16), fr = f.map(([t, v]) => [Math.max(0, Math.round(t - z)), v]);
        const d = fr[fr.length - 1][0]; if (d < 80 || d > 2600) continue;
        // At most 24 frames, the first and the last always among them.
        const n = fr.length, pick = n <= 24 ? fr : Array.from({ length: 24 }, (_, i) => fr[Math.round(i * (n - 1) / 23)]);
        o[e.getAttribute('data-pv-at')] = { d, k, f: pick };
      }
      return o;
    }), 5000, {});
    if (!(await watch(1))) return null;
    // By a press: the opening is kept, pressed once more to see it; the second press, which closed it before, closes
    // it again (the copy takes the part away at once on closing, as it did before).
    if (byPress) {
      await byPress(p); const open = await done(); await sleep(150); await settle(); await byPress(p); await sleep(700); await settle();
      const mv = {}; for (const id in open) if (open[id].f.some(([, v]) => v.some((w, j) => w && open[id].k[j] !== 'overflow'))) mv[id] = [null, open[id]];
      return mv;
    }
    await page.mouse.move(p.x, p.y, { steps: 4 }); const inn = await done();
    await watch(0);
    await page.mouse.move(away.x, away.y, { steps: 3 }); const out = await done();
    await sleep(200); await settle();
    const mv = {};
    for (const id of new Set([...Object.keys(inn), ...Object.keys(out)])) mv[id] = [out[id] || null, inn[id] || null];
    return mv;
  };
  const states = [];
  // Hovers go first, all of them, then the presses; a control is not pressed where its hover already opens something
  // (with a mouse the visitor gets there by hovering). Pressed first, ramp.com's menu bar was left holding parts of
  // the pressed menu (its framework's own, which we leave in place): "Products" then kept no hover state at all and
  // the other menus were recorded over that leftover, one laid over another in the copy (2026-12-14).
  // (The hovers a sweep of the pointer found come last: effects, where the others are the menus a visitor needs.)
  let order = [...cands.filter((c) => c.k === 'h' && c.why !== 'sweep'), ...cands.filter((c) => c.k !== 'h'), ...cands.filter((c) => c.k === 'h' && c.why === 'sweep')]; const hoverKept = new Set();
  // The builder's own "scroll down" arrows go before the other presses: they move the page and are put back, and leave
  // nothing behind. After them they could find the site's phone menu standing open, which nothing had closed, and the
  // template's arrow does nothing while its menu is open: the copy's arrow was dead on phones only (first-copy cause
  // list, 2026-12-30). PRESERVE_OFF=scrollArrowFirst
  if (!ruleOff('scrollArrowFirst')) { const go = order.filter((c) => c.why === 'own-scroll'), at = order.findIndex((c) => c.k !== 'h'); if (go.length) { const G = new Set(go); order = [...order.slice(0, at), ...go, ...order.slice(at).filter((c) => !G.has(c))]; } }
  // The presses given a place because they say what they open (pressOpenersFirst, above) are tried right after the
  // hovers at the top of the page, each behind its own hover if it has one: with its place alone SoccerMaxx's button
  // was the 28th try, 236 s into a pass of 120 s. Other platforms.
  if (SHOP && !ruleOff('pressOpenersFirst')) {
    const ops = cands.filter((c) => c.k === 'c' && c.op && !c.top), first = [];
    for (const c of ops) { const h = c.pair >= 0 ? cands[c.pair] : null; if (h && h.k === 'h' && !h.top && h.why !== 'sweep') first.push(h); first.push(c); }
    if (first.length) { const F = new Set(first), tops = order.filter((c) => c.k === 'h' && c.why !== 'sweep' && c.top && !F.has(c)); const T = new Set(tops); order = [...tops, ...first, ...order.filter((c) => !F.has(c) && !T.has(c))]; }
  }

  // The site's own router moving the page elsewhere in place (see the end of each press below), and sending it back.
  const routedAway = () => page.evaluate(() => location.pathname !== window.__pvPath0).catch(() => false);
  const routeBack = async () => {
    await page.evaluate(() => history.back()).catch(() => {});
    for (let k = 0; k < 25 && await routedAway(); k++) await sleep(200);
    await sleep(800); await settle();
    return !(await routedAway());
  };
  const kindOf = (c) => c.k + ' ' + c.tag + '.' + c.cls, triedKinds = new Set();
  // A kind of part (same gesture, tag and class names) of which one was already kept is no guess either: the row
  // beside one that works. Capital Group's three service rows each change the picture beside them under the pointer;
  // the first was kept and the other two were left out for time, so in the copy one row answered and two did not
  // (2026-12-23). Up to five more of a kept kind are tried past the hovers' share and into the extra half.
  // PRESERVE_OFF=keptKindMore
  const keptKinds = new Set(), kindTries = new Map(), more = (c) => SHOP && !ruleOff('keptKindMore') && keptKinds.has(kindOf(c)) && (kindTries.get(kindOf(c)) || 0) < 6;
  // Points at the member of a row that stands open at rest, then takes the pointer out of the row sideways.
  const restRow = async (c) => {
    const ids = await page.evaluate((i) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`), g = t && t.getAttribute('data-preserve-grp'); return g == null ? [] : [...document.querySelectorAll(`[data-preserve-grp="${g}"]`)].filter((e) => e !== t).flatMap((e) => (e.getAttribute('data-preserve-ic') || '').split(/\s+/).map(Number)); }, c.i).catch(() => []);
    const rest = cands.find((x) => x.row === 'rest' && x.k === 'h' && ids.includes(x.i)), q = rest && await where(rest.i); if (!q) return null;
    const x = await page.evaluate(([i, y]) => { const row = document.querySelector(`[data-preserve-ic~="${i}"]`).parentElement; for (const x of [3, innerWidth - 20]) { const e = document.elementFromPoint(x, y); if (e && ![...row.children].some((m) => m.contains(e))) return x; } return null; }, [rest.i, q.y]).catch(() => null);
    await page.mouse.move(x ?? q.x, q.y); await page.mouse.move(q.x, q.y, { steps: 3 }); await sleep(400); if (x != null) await page.mouse.move(x, q.y, { steps: 2 });
    return { rest: rest.i, x: x ?? 3 };
  };
  for (const c of order) {
    if (out.slidIn) await slideIn(null);
    const kept0 = states.length; last = null;
    if (c.k === 'c' && c.pair >= 0 && hoverKept.has(c.pair)) { skip('opens on hover already'); continue; }
    // (A dot that turns a row beside it has its own player, row-dots.mjs; what the pointer does to it is still recorded.)
    if (c.k === 'c' && SHOP && await page.evaluate((i) => !!document.querySelector(`[data-preserve-ic~="${i}"][data-pv-rdj]`), c.i).catch(() => false)) { skip('a dot of a row'); continue; }
    if (c.row === 'rest') { skip('stands open already'); continue; }
    if (otherPlatform() && !ruleOff('timerClicks')) await page.evaluate(() => { if (window.__pvTimerClicksOff) window.__pvTimerClicksUntil = performance.now() + 30000; }).catch(() => {});
    if (process.env.PV_DEBUG_IA) console.log('interact try', c.i, c.k, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(out.skipped));
    // Hovers go first, and below the top of the page they are effects (a card's second picture) where the presses
    // still waiting are controls: once six tenths of the time is spent such a hover gives way to them. Glacier PC
    // Gaming's hovers took 125 of 120 s and its floating "Reviews" tab, a press, was reached two seconds too late
    // (2026-12-23). Not on Squarespace until a site check. PRESERVE_OFF=hoversLeaveTime
    if (SHOP && c.k === 'h' && !c.top && c.why !== 'ix2' && !c.row && !more(c) && Date.now() - t0 > budgetMs * 0.6 && !ruleOff('hoversLeaveTime') && order.some((x) => x.k !== 'h')) { skip('out of time'); continue; }
    // Past the time allowed, the first control of each kind is still pressed (for half as long again), so a long run of
    // one kind (a product's fourteen thumbnails) does not cost the page its one "scroll down" arrow.
    // (A part Webflow's own list names as starting an interaction is no guess: it gets the extra half too.)
    if (Date.now() - t0 > budgetMs && !c.wentOnce && !(SHOP && ((!ruleOff('firstOfKind') && !triedKinds.has(kindOf(c))) || c.why === 'ix2' || more(c)) && Date.now() - t0 < budgetMs + (overMs ?? budgetMs * 0.5))) { skip('out of time'); continue; }
    triedKinds.add(kindOf(c)); kindTries.set(kindOf(c), (kindTries.get(kindOf(c)) || 0) + 1);
    // A film's own play / pause or sound control is not pressed at all: the copy's films play by themselves, and a
    // framework's own swap of its two marks can't be put back by hand (Altos Labs' hero, see "film" below). Known by
    // what it says it does. Other platforms only. PRESERVE_OFF=filmControls
    // Only a control that belongs to a film in the page: one within a few parts of it, or lying over it. A play
    // button on a picture, with films elsewhere on the page, opens a window with its film in it, and left unpressed
    // it did nothing in the copy (Hikeep's review films and Little Big Bikes' customer films, Shopify working set,
    // 2026-12-23). PRESERVE_OFF=filmControlsNear
    if (c.k === 'c' && otherPlatform() && !ruleOff('filmControls') && await page.evaluate(([i, near]) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e || !document.querySelector('video')) return false; const say = ((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.innerText || '')).trim(); if (!(say.length < 40 && /\b(play|pause|mute|unmute|sound)\b/i.test(say))) return false;
      if (!near) return true;
      for (let n = e.parentElement, k = 0; n && n !== document.body && k < 5; n = n.parentElement, k++) { if (n.hasAttribute('data-pv-gal') || n.querySelectorAll('[data-pv-gi]').length > 1) break; if (n.querySelector('video')) return true; }   // (a film on another slide of a recorded slideshow is not this button's)
      const r = e.getBoundingClientRect(); for (const v of document.querySelectorAll('video')) { const b = v.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) return true; }
      return false; }, [c.i, !ruleOff('filmControlsNear')]).catch(() => false)) { skip('starts or stops a film'); continue; }
    if (!(await alive())) { out.error = 'the page started over while we clicked'; break; }
    // (A script-only link that can't be reached with the pointer, a card further along a row that slides, is pressed
    // through the page instead: on a phone only one or two of Capstones' six cards are in the window.)
    // The pointer leaves the page before the next part is brought into view, and "far from it" is never a place on
    // something the window carries along. A part in the middle of the window had its far place 45 px from the top,
    // in the middle of a header that stays put: SoccerMaxx's hover menu ("APPAREL") opened under our resting pointer
    // each time the page was scrolled, the recorder took the open menu for how the page stood, wrote it open again
    // when undoing a later hover, and the copy was saved with the menu open over every screen (ten findings, Shopify,
    // 2026-12-23). Other platforms, desktop. PRESERVE_OFF=awayClear
    const clear = otherPlatform() && prof !== 'mobile' && !ruleOff('awayClear');
    if (clear) { await parkPointer(page); await sleep(120); }
    // One of a row of which one stands open (pointedRows): every try begins with the resting one open and the pointer
    // beside the row, since a pointer that crosses or rests on another member opens that one.
    const aside = c.row && c.k === 'h' ? await restRow(c) : null;
    const p = (await where(c.i, true)) || (c.why === 'script-link' ? { x: Math.round(vw / 2), y: Math.round(vh / 2), direct: c.i } : null); if (!p) { skip('covered or off screen'); continue; }
    // Somewhere far from it (not the top corner: that is often the header, with menus of its own).
    let away = { x: Math.round(vw / 2), y: p.y < vh / 2 ? vh - 3 : Math.max(3, Math.round(p.y - vh * 0.45)) };
    if (clear) away = await page.evaluate(([p, a0, i]) => {
      const me = document.querySelector(`[data-preserve-ic~="${i}"]`);
      const held = (x, y) => { for (let e = document.elementFromPoint(x, y); e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e).position; if (s === 'fixed' || s === 'sticky') return true; } return false; };
      if (!held(a0.x, a0.y)) return a0;
      for (const [x, y] of [[3, innerHeight / 2], [innerWidth - 3, innerHeight / 2], [innerWidth / 2, innerHeight - 3], [3, innerHeight - 3], [innerWidth - 3, innerHeight - 3]]) {
        if (Math.hypot(x - p.x, y - p.y) < Math.min(innerWidth, innerHeight) * 0.3 || held(x, y)) continue;
        const top = document.elementFromPoint(x, y); if (me && top && me.contains(top)) continue;
        return { x: Math.round(x), y: Math.round(y) };
      }
      return a0; }, [p, away, c.i]).catch(() => away);
    // That place can lie on a part that answers the pointer: in a large card itself, so the pointer never left it and nothing
    // changed when it "arrived", or in the card beside it, whose own effect going off was then saved as this one's.
    if (c.k === 'h' && c.why === 'sweep' && !ruleOff('sweepNearest')) away = await page.evaluate(([a0, p, ids]) => {
      const R = ids.map((i) => document.querySelector(`[data-preserve-ic~="${i}"]`)).filter(Boolean).map((e) => e.getBoundingClientRect()), on = ([x, y]) => R.some((r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2);
      if (!on([a0.x, a0.y])) return a0;
      const q = [[3, innerHeight / 2], [innerWidth - 3, innerHeight / 2], [innerWidth / 2, innerHeight - 3], [innerWidth / 2, 3], [3, innerHeight - 3], [innerWidth - 3, innerHeight - 3]].filter((z) => Math.hypot(z[0] - p.x, z[1] - p.y) > 40).find((z) => !on(z));
      return q ? { x: Math.round(q[0]), y: Math.round(q[1]) } : a0; }, [away, p, order.filter((o) => o.k === 'h').map((o) => o.i)]).catch(() => away);
    if (process.env.PV_DEBUG_IA && c.why === 'sweep') console.log('sweep try', JSON.stringify([p, away, await page.evaluate((i) => { const r = document.querySelector(`[data-preserve-ic~="${i}"]`).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerHeight].map(Math.round); }, c.i)]));
    if (aside) away = { x: aside.x, y: Math.round(p.y) };
    if (c.k === 'h') await page.mouse.move(away.x, away.y);
    // A click with a mouse arrives over the element first. When a plugin opens something on hover too (a "Book now"
    // button that opens a panel on hover, and toggles it on click), the hover would open it and the click close it
    // again, so the click looked like it did nothing. The pointer rests on the element first, so the hover's part
    // counts as the starting point and only what the click itself changes is measured (the hover is its own candidate).
    else if (prof === 'desktop' && c.hover) { await page.mouse.move(p.x, p.y, { steps: 4 }); await sleep(450); await settle(); }
    await sleep(350);
    out.tried++;
    // What changes by itself, first, so it doesn't count.
    await start(); const sya = await page.evaluate(() => scrollY).catch(() => 0); const a = await shot(); await sleep(500); const b = await shot(); await stop(false); await markNoise();
    await start();
    // Where the bars the control sits in end, as the press starts: a theme that writes its header's foot into a setting
    // as its menu opens (Shopify's own free themes: "--header-bottom-position") measures it then and there, so the copy
    // does too. Glacier's phone menu was sized by the foot the header had part way down the page, and at the top, under
    // its message strip, it ran 55 px past the window (Shopify, 2026-12-28; st.feet below, build.mjs ACT_SCRIPT).
    // Every platform but Squarespace. PRESERVE_OFF=barFoot
    if (c.k === 'c' && otherPlatform() && !ruleOff('barFoot')) await page.evaluate((i) => { const L = window.__pvBars = []; const t = document.querySelector(`[data-preserve-ic~="${i}"]`);
      for (let e = t && t.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) { const r = e.getBoundingClientRect(); if (r.width >= innerWidth * 0.8 && r.height >= 24 && r.height <= innerHeight * 0.4 && r.bottom > 0 && r.bottom <= innerHeight * 0.5) L.push([e, r.bottom, r.top]); } }, c.i).catch(() => {});
    const films0 = c.k === 'c' && otherPlatform() && !ruleOff('filmControls') ? await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.paused)).catch(() => null) : null;
    const fp0 = films0 ? await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.hasAttribute('data-pv-fplay'))).catch(() => null) : null;
    // (Which of them could be seen before the press: a film that only shows once the press has opened the window it
    // sits in is not what the press is for, see "film" below.)
    const filmsSeen0 = films0 && !ruleOff('filmOpensWithPress') ? await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => { const r = v.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; for (let e = v; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; })).catch(() => null) : null;
    const nav0 = navs + (await page.evaluate(() => window.__pvNavs));
    // What of the hovered part is not showing yet (see "over a moving picture" below).
    const overMoving = SHOP && !ruleOff('openedOverMoving') && (c.k === 'h' || !ruleOff('openedByStyle'));
    // (A press too, in the fold it belongs to: the press marks the fold, and the theme's rules then show the list, which
    // nothing was written on. Never the whole page, nor a slideshow beside it, whose next slide is its own doing.
    // PRESERVE_OFF=openedByStyle)
    if (overMoving) await page.evaluate(([i, press]) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`); let root = t; if (t && press) { root = t.closest('details') || t.parentElement; if (root === document.body) root = null; } const plays = (e) => { const g = press && e.closest('[data-pv-gal], [data-pv-cycle], .swiper-initialized, .slick-initialized, .flickity-enabled, .splide.is-initialized'); return !!g && !g.contains(t); }; window.__pvHid0 = !root ? [] : [...root.querySelectorAll('*')].slice(0, 600).filter((e) => !plays(e) && !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })); }, [c.i, c.k === 'c']).catch(() => {});
    // What a tap would land on at a grid of spots, before the press and once it has opened (see "undone" below).
    await page.evaluate(() => { window.__pvHits = () => { const o = []; for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.15, 0.4, 0.65, 0.9]) o.push(document.elementFromPoint(innerWidth * fx, innerHeight * fy)); return o; }; window.__pvHit0 = window.__pvHits(); window.__pvHit1 = null; }).catch(() => {});
    const sy0 = c.k === 'c' ? await page.evaluate(() => scrollY).catch(() => 0) : 0;
    const net0 = c.why === 'script-link' ? await page.evaluate(() => (window.__pvNet ? window.__pvNet.seq : 0)).catch(() => 0) : 0;
    // A hover whose doing is a short show that ends looking as it began (a link's arrow slides out as its twin slides
    // in; zalcore.com's "Learn More" links, Fondation Rilke's arrows) shows nothing once it has settled: one look
    // part way through, too, so it is not left out as "nothing visible changed" (hoverPassing).
    let eshot = null;
    if (c.k === 'h') { await page.mouse.move(p.x, p.y, { steps: 4 }); if (!ruleOff('hoverPassing')) { await sleep(150); eshot = await shot().catch(() => null); await sleep(300); } else await sleep(450); } else { await press(p); await sleep(450); }
    await settle();
    // The pointer has to end on the part it was sent to. On its way there it can cross another part that opens on
    // hover and pushes this one away from under it: Merchantxporter's four rows open as the mouse comes over them and
    // push the rows below down, the pointer came from above, the row above opened, and that was saved as this row's
    // doing, so in the copy the third row opened the second and the fourth the third (control-does-nothing; Webflow
    // working set, 2026-12-25). Where the part is no longer under the pointer because it has moved, the pointer follows
    // it, as a hand would (three times at most). Not on Squarespace until a site check. PRESERVE_OFF=hoverLands
    if (c.k === 'h' && otherPlatform() && !ruleOff('hoverLands')) for (let k = 0; k < 3; k++) {
      const q = await page.evaluate(([i, x, y]) => {
        const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return null;
        const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null;
        // (Still within the part's box: whatever is drawn over it there is the hover's own doing.)
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return null;
        for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]]) {
          const X = r.left + r.width * fx, Y = r.top + r.height * fy; if (X < 0 || Y < 0 || X >= innerWidth || Y >= innerHeight) continue;
          const top = document.elementFromPoint(X, Y); if (top && (top === e || e.contains(top))) return { x: X, y: Y };
        }
        return null; }, [c.i, p.x, p.y]).catch(() => null);
      if (!q) break;
      p.x = q.x; p.y = q.y; out.hoverFollowed = (out.hoverFollowed || 0) + 1;
      await page.mouse.move(p.x, p.y, { steps: 4 }); await sleep(450); await settle();
      // (What the pointer opened in passing is given time to close again: until the part and the page's length have
      // stood still for two looks, three seconds at most.)
      let last = null; for (let w = 0; w < 10; w++) { const at = await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.top) + ':' + Math.round(r.height) + ':' + document.documentElement.scrollHeight; }, c.i).catch(() => null); if (at === null || at === last) break; last = at; await sleep(300); }
    }
    // A script-only link's window may be filled from another address: measured once that has arrived and been drawn
    // (Capstones' third window was measured empty, read as "does not close", and its content landed in the next one).
    if (c.why === 'script-link') { for (let k = 0; k < 12 && (await page.evaluate((n) => !!window.__pvNet && [...window.__pvNet.open].some((id) => id > n), net0).catch(() => false)); k++) await sleep(400); await sleep(600); await settle(); }
    // A press whose doing is to take the visitor somewhere else on the page (a banner's "scroll down" arrow, wired up
    // by the site's own script): nothing opens, so nothing was kept and the control did nothing in the copy (four
    // sightings on one site, 2026-12-14). Where the page comes to rest is kept with the control (pressScroll).
    const pins = c.k === 'c' && otherPlatform() && !ruleOff('pinKeepsPlace') ? await page.evaluate((box) => { window.__pvPinBox = null; if (getComputedStyle(document.body).position === 'fixed') return 1;
      // (Or the box that holds the whole page is fixed, and the page under it has no length left: Premiata's. 2027-01-02, PRESERVE_OFF=pinBox)
      if (!box || document.documentElement.scrollHeight > innerHeight + 4) return 0;
      for (const e of document.querySelectorAll('body>*,body>*>*')) if (getComputedStyle(e).position === 'fixed' && e.scrollHeight > innerHeight * 1.5 && e.getBoundingClientRect().width > innerWidth * 0.9 && e.querySelector('main,section,footer,[role=main]')) { window.__pvPinBox = e; return 2; }
      return 0; }, !ruleOff('pinBox')).catch(() => 0) : 0;   // (see "pin" below)
    let went = c.k === 'c' && !ruleOff('pressScroll') ? await page.evaluate(pressScroll, [c.i, sy0, p.y]).catch(() => false) : false;
    // An older Squarespace template's "scroll down" arrow takes presses only while the page stands at the top: brought
    // into view for the press, the page has scrolled, the site has put the arrow away, and the press landed on what
    // lies under it, so the copy's arrow did nothing (two sites on the first-copy cause list and one in the 60-site
    // test, 2026-12-29). Such a control is pressed once more through the page, with the page back at the top.
    // PRESERVE_OFF=scrollArrowAtTop
    let fromTop = false;   // (what else changed then, the site's bar and the arrow itself coming back, is not the press's doing)
    if (!went && c.why === 'own-scroll' && sy0 > 0 && !ruleOff('scrollArrowAtTop')) {
      await page.evaluate(() => scrollTo({ top: 0, left: scrollX, behavior: 'instant' })).catch(() => {}); await sleep(900);
      await press({ x: p.x, y: p.y, direct: c.i }); await sleep(450);
      fromTop = went = await page.evaluate(pressScroll, [c.i, 0]).catch(() => false);
      await page.evaluate((y) => scrollTo({ top: y, left: scrollX, behavior: 'instant' }), sy0).catch(() => {});
      if (went) await sleep(600);
    }
    if (went) { await sleep(300); await settle(); }
    await page.evaluate(() => { window.__pvHit1 = window.__pvHits(); }).catch(() => {});
    // (For a builder's own button: whether a window now lies over most of the page. A tap at most of the grid's spots
    // lands on something new, held in place over the page.)
    const overPage = c.why === 'own-open' && await page.evaluate(() => { const h0 = window.__pvHit0 || [], h1 = window.__pvHit1 || []; let n = 0; for (let k = 0; k < h1.length; k++) { const e = h1[k]; if (!e || e === h0[k] || (h0[k] && h0[k].contains(e))) continue; let fixed = false; for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') { fixed = true; break; } if (fixed) n++; } return n >= h1.length * 0.7; }).catch(() => false);
    // What is still changing two seconds on, with nothing pressing it, is a drawing that animates itself and happened
    // to start or pause around the press (AI Fringe's pulsing circles, a Lottie: its paths were taken for the click's
    // doing, the whole section became "a press", and the link inside it lost its "snapshot" note; first Webflow
    // round, 2026-12-10). It doesn't count, and neither does the rest of the same drawing. Other platforms only
    // until a Squarespace site check.
    if (SHOP) await page.evaluate(async () => {
      const M = window.__pvM; if (!M || !M.at.size) return;
      const snap = () => new Map([...M.at.keys()].filter((e) => e.isConnected).map((e) => [e, Object.keys(M.at.get(e)).map((a) => a + '=' + e.getAttribute(a)).join('\u0001')]));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      let prev = snap(), moving = [];
      for (let k = 0; k < 5; k++) {
        await wait(400); const now = snap();
        moving = [...now.keys()].filter((e) => prev.get(e) !== now.get(e));
        if (!moving.length) return; prev = now;
      }
      const svgs = new Set(moving.map((e) => e.closest('svg')).filter(Boolean));
      for (const e of moving) e.setAttribute('data-preserve-noise', '');
      for (const e of M.at.keys()) { const g = e.closest && e.closest('svg'); if (g && svgs.has(g)) e.setAttribute('data-preserve-noise', ''); }
    }).catch(() => {});
    // Neither does a slideshow that plays by itself and happened to move on around the press (its slides' tabindex
    // and aria marks change with every step): on Detour Coffee the whole header box became "a press" whose only
    // changes were the hero's, and every link in the header, the search icon first, lost its "snapshot" note
    // (Shopify round 3). Other platforms only.
    // Where such a slideshow stands in the window is left out of "what changed on screen" too.
    // (A Swiper that plays by itself gets its mark, data-pv-swiper, only as the page is saved: here the site's own instance
    // is asked. Sharge's two stood in the press that opens its
    // phone menu, slides, dots and all, and stepped back with it as the menu shut. Not where the pressed control is inside
    // it: what that does to its own slide is the press's doing; Shopify working set, 2026-12-29. PRESERVE_OFF=swiperSelf)
    const selfMoved = !SHOP ? [] : await page.evaluate(([i, sw]) => {
      const M = window.__pvM; if (!M || !M.at.size) return [];
      const plays = new Map(), auto = (g) => { if (!plays.has(g)) { let v = false; try { v = JSON.parse(g.getAttribute('data-pv-gal')).auto > 0; } catch {} plays.set(g, v); } return plays.get(g); };
      const hit = new Set();
      for (const e of M.at.keys()) { const g = e.closest && e.closest('[data-pv-gal]'); if (g && auto(g)) { e.setAttribute('data-preserve-noise', ''); hit.add(g); } }
      if (sw) { const at = document.querySelector(`[data-preserve-ic~="${i}"]`), own = new Map();
        const runs = (g) => { if (!own.has(g)) { let v = false; const w = g.swiper, ap = w && w.params && w.params.autoplay; v = !!ap && (ap === true || ap.enabled !== false) && !g.contains(at); own.set(g, v); } return own.get(g); };
        for (const e of M.at.keys()) { let g = e.closest && e.closest('.swiper-initialized,.swiper-container-initialized,.swiper,swiper-container'); while (g && !g.swiper) g = g.parentElement; if (g && runs(g)) { e.setAttribute('data-preserve-noise', ''); hit.add(g); } } }
      return [...hit].map((g) => { const r = g.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    }, [c.i, !ruleOff('swiperSelf')]).catch(() => []);
    // Parts the capture already found moving on their own timer (a set stepping between places, a ticker) are left out
    // of what changed on screen too, on every platform: ramp.com's hero fan stepped while a header menu was hovered,
    // and the menu was judged "does not close" (2026-12-12).
    // (Not a turning part that cannot be seen: a theme's loading bar is a hidden box as large as the window with a spinner
    // in it, so nothing at all counted as changed on screen and Puntaloca's header menus were left out as "nothing
    // visible changed"; Shopify, 2027-01-01. Other platforms. PRESERVE_OFF=tickShown)
    selfMoved.push(...await page.evaluate((shown) => [...document.querySelectorAll('[data-pv-cycle],[data-pv-tick]')].filter((g) => !shown || g.closest('[data-pv-cycle]') || g.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((g) => { const r = (g.closest('[data-pv-cycle]') ? g : g.parentElement || g).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), otherPlatform() && !ruleOff('tickShown')).catch(() => []));
    // So are the parts of a round the capture recorded (timed-parts.mjs): what the site's own timer does to them is not
    // the press's doing. AEO Conf's hero took its next photo while a control was being tried, and the press was kept
    // as "gives this picture that alt text and hides it", which then held in the copy for good.
    if (!ruleOff('timedParts')) selfMoved.push(...await page.evaluate(() => [...document.querySelectorAll('html[data-pv-tparts] [data-pv-tp]')].map((g) => { g.setAttribute('data-preserve-noise', ''); const r = g.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }).filter((m) => m.w > 2 && m.h > 2)).catch(() => []));
    // What the press itself changed and now shows over such a part still counts: TAILG's hero is a slideshow that
    // plays by itself and fills the first screen, its header menu and its phone menu open over it, and both presses
    // read as "nothing visible changed", so neither menu opened in the copy (Webflow baseline, 2026-12-21). Not the
    // self-moving part's own pieces, nor a box that holds it.
    const shownOver = !selfMoved.length ? [] : await page.evaluate((sw) => {
      const M = window.__pvM; if (!M) return [];
      const SELF = '[data-pv-gal],[data-pv-cycle],[data-pv-tick],[data-pv-tp]' + (sw ? ',.swiper-initialized,.swiper-container-initialized' : ''), out = [];
      for (const e of [...M.at.keys(), ...M.added]) {
        if (!e.isConnected || e.nodeType !== 1 || e.hasAttribute('data-preserve-noise') || e.closest(SELF) || e.querySelector(SELF)) continue;
        const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
        const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight) continue;
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      }
      return out.slice(0, 60);
    }, SHOP && !ruleOff('swiperSelf')).catch(() => []);
    // A press that restyles a part tied to the scroll would fight that part's own stand-in: not kept.
    // Every platform but Squarespace: what a press writes into the style of a part that follows the scroll is left out
    // of its record, and the press is judged by the rest. The scroll's stand-in writes that style itself in the copy.
    // Primitive Skate's phone header grows shorter as the page scrolls, and its code writes the header's height again
    // as the menu opens: the menu button's press was thrown out for that, and the phone menu did not open in the copy
    // (Shopify working set, 2026-12-23). Anything else the press changes on the scroll-tied part it sits in still
    // throws it out, as does any change to a sideways track (data-pv-htrack); another scroll-tied part it changes by
    // class or attribute (a search button it reveals) is part of its record. PRESERVE_OFF=tiedStyleAside
    const tiedHit = await page.evaluate(([i, aside]) => { const M = window.__pvM, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!M || !t || !t.closest('[data-pv-scroll],[data-pv-htrack]')) return false;
      if (aside) for (const [e, o] of [...M.at]) if (e.nodeType === 1 && e.matches('[data-pv-scroll]') && !e.matches('[data-pv-htrack]') && 'style' in o) { delete o.style; if (!Object.keys(o).length) M.at.delete(e); }
      for (const e of M.at.keys()) if (e.nodeType === 1 && e.matches('[data-pv-scroll],[data-pv-htrack]') && (!aside || e.matches('[data-pv-htrack]') || e.contains(t))) return true; return false; }, [c.i, SHOP && !ruleOff('tiedStyleAside')]).catch(() => false);
    // A class name the scroll alone puts on the page's bar, or takes off it, is the scroll's doing, not the press's: the
    // page is scrolled to reach each control, and a header that hides on the way down was hiding while the control was
    // tried. SoccerMaxx's "All" products tab was recorded as giving the header its "header-hidden", so tapping it in
    // the copy took the header off the top of the page (Shopify, 2026-12-28). The names are noted by the recorder of
    // that bar's movement (capture.mjs scrollDirection, window.__pvScrollNames). A press inside the bar itself may well
    // change its look by such a name (a menu that gives a clear header its solid ground), so there it stays.
    // Every platform but Squarespace. PRESERVE_OFF=barNamesAside
    if (otherPlatform() && !ruleOff('barNamesAside')) await page.evaluate((i) => {
      const M = window.__pvM, N = window.__pvScrollNames, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!M || !N || !t || t.closest('[data-pv-dir]')) return;
      for (const [e, o] of [...M.at]) {
        const names = N.get(e); if (!names || !('class' in o) || !(e.matches('[data-pv-dir]') || e.closest('[data-pv-dir]') || e.querySelector('[data-pv-dir]'))) continue;
        const was = new Set((o.class || '').split(/\s+/).filter(Boolean)), now = new Set(e.classList);
        for (const x of names) if (was.has(x) !== now.has(x)) { if (now.has(x)) was.add(x); else was.delete(x); }
        if (was.size === now.size && [...was].every((x) => now.has(x))) { delete o.class; if (!Object.keys(o).length) M.at.delete(e); } else o.class = [...was].join(' ');
      }
    }, c.i).catch(() => {});
    const s = await stop(true);
    // A press that starts or stops a film is the film's own control (a hero film's play / pause button): the copy's
    // films play by themselves, and a stopped film can't be undone by hand. Altos Labs' pause button was kept with no
    // way back, the page was saved paused, and the copy showed both its play and pause marks over the hero (custom-
    // built sites, round 4, 2026-12-23). Left out, and the film set going again by the same control. Other platforms
    // only. PRESERVE_OFF=filmControls
    // Not a press that opens a window and starts the film inside it: that film could not be seen before the press
    // (its window stood clear), so the press is the window's, and left out it did nothing in the copy (Capital
    // Group's "watch the film" button, 2026-12-23). PRESERVE_OFF=filmOpensWithPress
    const film = !!films0 && await page.evaluate(([was, seen]) => [...document.querySelectorAll('video')].some((v, k) => k < was.length && v.paused !== was[k] && (!seen || seen[k] !== false)), [films0, filmsSeen0]).catch(() => false);
    // A film the press set going that could not be seen before it (the film in the window it opened) is noted,
    // data-pv-fplay, here and once more before the press is undone (a film can take a moment to start): the copy's
    // player starts it when the window shows. Noted while it plays, since the site's own closing stops it again.
    const noteFplay = () => (films0 && filmsSeen0 && !film && !ruleOff('filmPlaysOnOpen') ? page.evaluate(([was, seen]) => [...document.querySelectorAll('video')].forEach((v, k) => { if (k < was.length && seen[k] === false && was[k] && !v.paused) v.setAttribute('data-pv-fplay', ''); }), [films0, filmsSeen0]).catch(() => {}) : null);
    await noteFplay();
    const cshot = await shot();
    // A click that sends the visitor to another page: the "snapshot" note covers it, whatever else it did on the way.
    // A press the site's own router has already taken to another page in place counts as one that leaves at once:
    // none of the presses below that would close it are tried, and the router is sent back before our own undo (see
    // there).
    const left = c.k === 'c' && (navs + (await page.evaluate(() => window.__pvNavs)) > nav0 || await routedAway());
    let seen = changedPixels(a, b, cshot, selfMoved, shownOver);
    // Over a moving picture: what changes by itself between the two looks before the hover is left out, and where a film
    // or a slideshow lies behind a small menu and turned just then, that is the menu's whole place. It read as "nothing
    // visible changed", or not, by when the picture turned (the check on Tote Label's and Little Big Bikes' menus went
    // both ways, 2026-12-27). What was not showing inside the hovered part and now lies on top counts wherever it
    // lies. Other platforms. PRESERVE_OFF=openedOverMoving
    if (overMoving && seen < 0.0015) {
      const up = await page.evaluate(() => { const now = (window.__pvHid0 || []).filter((e) => e.isConnected && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        return now.filter((e) => !now.some((x) => x !== e && x.contains(e))).map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => { if (r.width < 40 || r.height < 20) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (e === t || e.contains(t)); }).slice(0, 10).map(({ r }) => ({ x: r.left, y: r.top, w: r.width, h: r.height })); }).catch(() => []);
      for (const box of up) seen += changedIn(b, b, cshot, box) * box.w * box.h / (vw * vh);
    }
    // ... and a small part's hover is measured against the part itself, not the window: an arrow sliding a few pixels
    // inside a link is a sliver of the window and a few parts in a thousand of the link (script restyled it, and it shows).
    if (seen < 0.0015 && c.k === 'h' && (s.n || s.added) && !s.removed && !ruleOff('hoverPassing')) {
      const box = await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, c.i).catch(() => null);
      if (process.env.PV_DEBUG_IA) console.log('  small hover', JSON.stringify(box), box && changedIn(a, b, cshot, box), box && eshot && changedIn(a, b, eshot, box));
      if (box && box.w * box.h < vw * vh * 0.1 && Math.max(changedIn(a, b, cshot, box), eshot ? changedIn(a, b, eshot, box) : 0) >= 0.003) seen = 0.0015;
    }
    if (process.env.PV_DEBUG_IA) console.log('interact', c.k, c.tag, String(c.cls || '').slice(0, 40), JSON.stringify({ n: s.n, added: s.added, removed: s.removed, seen: +seen.toFixed(4), left }));
    // A press that also opened something (a panel that opens and is scrolled into view) is that opening, as before:
    // with the page back where it was, what it opened still shows.
    if (went && (left || (!fromTop && (s.n || s.added) && seen >= 0.0015))) {
      went = false;
      // Where the control itself went up the window with the page, the press does both: Little Amps' phone header stands
      // at the foot of the first screen, and its menu opens under it as the page moves up to fill the window with it. In
      // the copy the menu opened below the window's edge (Shopify, 2026-12-30). The copy opens it and moves too ("a"),
      // until the control stands where it came to stand ("v").
      // Every platform but Squarespace. PRESERVE_OFF=opensAndGoes
      c.goesToo = await page.evaluate(([i, on]) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`), g = t && t.getAttribute('data-pv-goto'); if (!g) return false;
        const o = JSON.parse(g); if (on && !o.top && t.__pvRose?.[0] >= 60) { t.setAttribute('data-pv-goto', JSON.stringify({ a: 1, v: t.__pvRose[1] })); return true; } t.removeAttribute('data-pv-goto'); return false; }, [c.i, !left && otherPlatform() && !ruleOff('opensAndGoes')]).catch(() => false);
    }
    // (Believed when it does so a second time. A window an earlier step left half open had put the page away at the place
    // it was then; the first press anywhere shut it and the page went back there, so Guests on Earth's menu button was
    // kept as one that scrolls down the page and its menu was never recorded; Shopify, 2026-12-29. PRESERVE_OFF=goesTwice)
    if (went && SHOP && !c.wentOnce && !ruleOff('goesTwice')) {
      c.wentOnce = 1; order.splice(order.indexOf(c) + 1, 0, c); out.goneOnce = (out.goneOnce || 0) + 1;
      await page.evaluate((i) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (t) t.removeAttribute('data-pv-goto'); }, c.i).catch(() => {});
    } else if (went) out.goto = (out.goto || 0) + 1;
    // A press that tells the page it opened something (its own aria-expanded now "true") opens that, whatever share of
    // the window it showed by the time we looked: Boom Supersonic's phone menu slides in over the films it pauses, and
    // in a full capture it had shown less than the share above when the shot was taken (round 6, 2026-12-24).
    // PRESERVE_OFF=filmPressExpands
    const expands = film && !ruleOff('filmPressExpands') && await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); return !!e && e.getAttribute('aria-expanded') === 'true'; }, c.i).catch(() => false);
    const filmOnly = film && (ruleOff('filmPressShows') || !(((s.n || s.added) && seen >= 0.08) || (expands && (s.n || s.added))));   // PRESERVE_OFF=filmPressShows: a film-changing press is left out even when it shows more
    if (left) skip('goes to another page');
    else if (went) { skip('scrolls the page'); }
    // (Not one that also opens something over much of the window: Boom Supersonic's phone menu pauses the films behind
    // it as it opens, was skipped as a film's control, and the copy's menu did not open; custom-built sites, round 5,
    // 2026-12-23. That is a menu, and stays one.)
    else if (filmOnly) { skip('starts or stops a film'); }
    else if (c.why === 'own-scroll') { skip('not a control that scrolls the page'); }
    else if (c.why === 'own-open' && !overPage) { skip('not a control that opens a window'); }
    else if (tiedHit) { skip('changes a part tied to the scroll'); }
    // A close button that takes its own box off the page, and nothing else: an add-on's badge pinned over the page
    // with an "x" (a reviews badge on Keysafe, clean test of never-seen Webflow sites, 2026-12-23: it closed on the
    // live page and did nothing in the copy). Nothing was restyled, so this read as "nothing changed". The box goes
    // back in with the rest (revert, below) and is then marked, with its button: in the copy a press hides it
    // (build.mjs DISMISS_SCRIPT). Only a pinned box, only a control that says it closes, and only where the eye saw
    // it go. Other platforms only. PRESERVE_OFF=pressDismiss
    else if (!s.n && !s.added && c.k === 'c' && seen >= 0.0015 && otherPlatform() && !ruleOff('pressDismiss')
      && await page.evaluate(() => { window.__pvDis = (window.__pvLast?.removed || []).map(([n]) => n); return window.__pvDis.length; }).catch(() => 0)) { dismiss = c.i; }
    // (The window can also come back between the look at the control and the press, which then lands on the window: the
    // control is tried once more at the end.)
    else if (!s.n && !s.added && ownWin && c.k === 'c' && !c.over && await page.evaluate(pinnedOver, [c.i, false]).catch(() => false)) { c.over = 1; order.push(c); }
    // A part the sweep saw change is tried once more: an owner's script that works its cards out again every four
    // seconds took the effect off just as the picture was taken (2026-12-29). PRESERVE_OFF=sweepNearest
    else if (!s.n && !s.added && c.why === 'sweep' && !c.again && !ruleOff('sweepNearest')) { c.again = true; order.push(c); }
    // A header link's menu that said nothing, or that came while something else on the page was taken out (a reviews row an
    // add-on draws late), is tried once more at the end: Primitive Skate's Shop menu was kept in one copy and left out of
    // the next as "replaces part of the page", and a menu missing from the header is the first thing a visitor finds
    // (Shopify, 2027-01-02). Other platforms only. PRESERVE_OFF=menuTwice
    else if (c.k === 'h' && !c.twice && otherPlatform() && !ruleOff('menuTwice') && (s.removed || (!s.n && !s.added)) && await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`);
      return !!e && !!e.closest('header,nav,[role=navigation],[class*=header i],[id*=header i]') && (e.matches('[aria-haspopup],[aria-expanded],[class*=sub-menu i],[class*=submenu i],[class*=dropdown i],[class*=mega i],[class*=has-child i]') || !!e.querySelector('[aria-haspopup],[aria-expanded]')); }, c.i).catch(() => false)) { c.twice = true; order.push(c); }
    else if (!s.n && !s.added) { skip('nothing changed'); }
    else if (seen < 0.0015) { skip('nothing visible changed'); }
    // One that takes elements out of the page (swaps them for others) is not something our stand-in can play: the page
    // goes back to how it was, whole, and the press does nothing in the copy.
    else if (s.removed) { skip('replaces part of the page'); if (process.env.PV_DEBUG_IA) console.log('  took out', await page.evaluate(() => JSON.stringify([(window.__pvLast.removed || []).filter(([n]) => !n.isConnected).slice(0, 4).map(([n, t]) => [n.outerHTML.slice(0, 120), t.outerHTML.slice(0, 120), t.isConnected]), window.__pvM.added.slice(0, 6).map((n) => [n.isConnected, window.__pvM.first.get(n), n.outerHTML.slice(0, 90)])])).catch(() => '')); }
    let keep = !left && !went && !filmOnly && c.why !== 'own-scroll' && !(c.why === 'own-open' && !overPage) && !tiedHit && (s.n || s.added) && seen >= 0.0015 && !s.removed;
    // How it closes again, as the visitor would close it.
    const undo = {};
    // Closed again = most of what changed on screen is back as it was (attributes such as tabindex can stay changed).
    // Or, when the picture can't tell (a slideshow behind a menu drawer has moved on by the time the drawer shuts, so
    // the screen never looks as it did): a tap anywhere lands on what it landed on before the press again, where
    // while it was open it landed on what had opened. Tote Label's phone menu closed on a second tap, and was left
    // out as "does not close" (first Shopify round, 2026-12-09). Shopify only until a Squarespace site check.
    const undone = () => page.evaluate((look) => {
      const H = window.__pvHit0, now = window.__pvHits(), open = window.__pvHit1; if (!H || !open) return false;
      // The slideshow may show another slide by now: a spot also counts when what is there no longer belongs to the
      // layer that had opened over it.
      const layer = (e) => { let l = null; for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/fixed|absolute/.test(getComputedStyle(e).position)) l = e; return l; };
      // (Not where a layer that came since lies over what had opened, still there under it: a sign-up window an app shows
      // some seconds in, over an open search panel, read as the panel closed by Escape; 2027-01-02. PRESERVE_OFF=undoneUnder)
      const before = new Set(H.map((e) => e && layer(e))), under = (n, lo) => { const top = layer(n); if (!look || !top || before.has(top) || getComputedStyle(top).position !== 'fixed' || top.contains(lo)) return false; const r = lo.getBoundingClientRect(), x = Math.max(0, Math.min(innerWidth - 1, r.left + r.width / 2)), y = Math.max(0, Math.min(innerHeight - 1, r.top + r.height / 2)); return document.elementsFromPoint(x, y).some((e) => lo.contains(e)); };
      let was = 0, back = 0; for (let k = 0; k < H.length; k++) if (open[k] !== H[k]) { was++; const lo = open[k] && layer(open[k]); if (now[k] === H[k] || (lo && now[k] && layer(now[k]) !== lo && !under(now[k], lo))) back++; }
      return was >= 2 && back >= was * 0.8;
    }, !ruleOff('undoneUnder')).catch(() => false);
    // Menus that close after a short delay and then fade out (ramp.com's, about a second) get up to three looks.
    // (Looked at where the page stood before the press: a window that closes can leave the page a pixel or two (or a lot) further down,
    // and Capstones' taller windows then read as "does not close".)
    // For a script-only link's window, also: what the press put in the page no longer shows. The picture alone
    // misjudged it on a phone, where the page behind a window that has closed can sit differently (two to five of
    // Capstones' six windows read as "does not close", and the tries that followed opened one again).
    const backAsWas = () => page.evaluate(() => {
      const L = window.__pvLast; if (!L || !L.fresh.length) return false;
      return L.fresh.every((n) => !n.isConnected || !n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    }).catch(() => false);
    // And for a hover whose panel is too small to lie under two of the points: every mark the hover set (all but inline
    // styles, which end where a script leaves them) is off again, and nothing it put in the page still shows. Little Big
    // Bikes' "About us" menu, two lines over a playing film, was left out while its two larger neighbours were kept.
    // (A mark that was not there before and now says no counts as off.)
    const marksBack = () => page.evaluate(() => {
      const L = window.__pvLast; if (!L) return false; let n = 0;
      for (const [e, d] of L.ch) for (const a in d) { if (a === 'style') continue; n++; const v = e.getAttribute(a); if (e.isConnected && v !== d[a][0] && !(d[a][0] === null && /^(0|false|closed)?$/.test(v))) return false; }
      return n > 0 && L.fresh.every((x) => !x.isConnected || !x.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    }).catch(() => false);
    // (For a hover too: Tote Label's three header menus open over a slideshow that plays by itself, the picture never
    // matched again once the pointer had left, and the copy's header opened nothing; Shopify, 2026-12-27.
    // PRESERVE_OFF=hoverUndoneByPoints)
    // And for a press, at the last look: the marks it set on the part that holds the control, and inside that part, are
    // all off again and nothing it put in the page shows. Endless August's "Shop" row at the foot of its phone page
    // folds out just under a review slideshow that plays by itself: the picture never matched, too few points lay on
    // what it opened, and the row was dead in the copy while the two below it worked (Shopify, 2026-12-29).
    // Other platforms only. PRESERVE_OFF=pressMarksBack
    const ownMarksBack = () => page.evaluate((i) => {
      const L = window.__pvLast, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!L || !t) return false; let n = 0;
      const root = (e) => e === document.body || e === document.documentElement;
      const hold = L.ch.map(([e]) => e).filter((e) => !root(e) && e.contains(t)), own = L.ch.filter(([e]) => hold.some((h) => h.contains(e)));
      for (const [e, d] of own) for (const a in d) { if (a === 'style') continue; n++; const v = e.getAttribute(a); if (!e.isConnected || (v !== d[a][0] && !(d[a][0] === null && /^(0|false|closed)?$/.test(v)))) return false; }
      return n > 0 && L.fresh.every((x) => !x.isConnected || !x.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    }, c.i).catch(() => false);
    const closed = async () => { for (let k = 0; k < 3; k++) { await sleep(500); await settle(); if (c.k === 'c' && !went) await page.evaluate((y) => { if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' }); }, sya).catch(() => {}); const px = changedPixels(a, b, await shot(), selfMoved); if (px < seen * 0.3 || (SHOP && (c.k === 'c' || !ruleOff('hoverUndoneByPoints')) && (await undone() || (c.k === 'h' && await marksBack()))) || (c.why === 'script-link' && await backAsWas()) || (k === 2 && SHOP && c.k === 'c' && !ruleOff('pressMarksBack') && await ownMarksBack())) return true; } return false; };
    // A window drawn round the page's content in a sealed part (Shopify themes' <quick-buy-modal>, <cart-drawer>,
    // <header-menu-drawer>: a white box, a dimmer and a close button in the shadow tree, the content in its slot) is
    // noted as it stands open; shut, it is not drawn, and was left out of the saved page: Mackage's phone menu and
    // "Choose options" panel opened with no box, on top of the page (2026-12-27). capture.mjs shadowStills keeps it.
    // PRESERVE_OFF=shadowOpened
    // Nor one with no piece of 40 px: Shopify's account button as a plain 20 px icon at the top of Dos Foxes' phone
    // menu lost the 8 px round it, and stood nearer its neighbours (eleven stores have it, 2026-12-30). PRESERVE_OFF=shadowSmall
    if (keep && SHOP && c.k === 'c' && !ruleOff('shadowOpened')) await page.evaluate(slottedHelper).then(() => page.evaluate((small) => {
      for (const e of document.querySelectorAll('*')) {
        const sr = e.shadowRoot; if (!sr || !sr.querySelector('slot') || getComputedStyle(e).display === 'none') continue;
        if ([...sr.querySelectorAll('*')].some((x) => { const r = x.getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && x.checkVisibility({ visibilityProperty: true, opacityProperty: true }); })) { e.__pvShOpen = sr.innerHTML; e.__pvShByOpen = e.hasAttribute('open'); if (!e.hasAttribute('open')) e.__pvSlotOpen = window.__pvSlotted(e); }
        // One smaller than that, with no window to keep: only how its content stands (shadowSmall below).
        else if (small && !e.hasAttribute('open') && e.getBoundingClientRect().width >= 8) e.__pvSlotOpen = window.__pvSlotted(e);
      }
    }, !ruleOff('shadowSmall'))).catch(() => {});
    const findClose = () => page.evaluate(([i, shop, sticky, menu, px, py, words, inside]) => {
            const CLOSES = /(^|\s)(chiud(i|ere)|ferme(r|z)|schlie(ß|ss)en|cerrar|cierra|fechar|sluit(en)?|luk|lukk|stäng|sulje|zamknij|zavřít|zatvoriť|bezárás|închide|kapat|закрыть|закрити|κλείσιμο|閉じる|닫기|关闭|關閉|إغلاق|סגור|סגירה)(?![a-zà-ÿ])/i;
            const L = window.__pvLast, roots = [...L.fresh, ...L.ch.map(([e]) => e)].filter((e) => e !== document.body && e !== document.documentElement);
            // A drawer that was in the page all along and slides in when the page itself is given a class has changed
            // nothing of its own: what now lies over the middle of the window is looked through too (Little Howdy's
            // phone menu, closed by an "x" at its top; first Shopify round, 2026-12-09). Every platform but Squarespace for now.
            if (shop) { let lay = null; for (let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/fixed|absolute/.test(getComputedStyle(e).position)) lay = e; 
              // (Or in a bar that sticks to the window's top: MTR Studio's phone menu unfolds inside its sticky header when
              // the page is given a class, with "close" at its top, and was left out as "does not close"; 2026-12-27.
              // PRESERVE_OFF=stickyDrawer)
              if (!lay && sticky) for (let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).position === 'sticky') lay = e;
              if (lay && !roots.some((r) => r.contains(lay))) roots.push(lay); }
            const opener = document.querySelector(`[data-preserve-ic~="${i}"]`);
            // A menu button of the builder's own (own-menu): its menu opens by a class on the page, so nothing that
            // opened is a part to look in, and its close button can sit beside it in the same pinned bar. That bar and
            // what now lies over the middle of the window are looked through.
            if (menu && opener) {
              // First of all a close button of the menu's own, wherever it is in the page: a template can hide its
              // menu button while the menu is open and show a close button beside where it was, outside the menu.
              // One that names itself both "close" and a menu ("nav-toggle-close-label"), small, and on top where it
              // is drawn; the nearest to the press when there are several.
              let best = null;
              for (const e of document.querySelectorAll('[id*="close" i],[class*="close" i],[aria-label*="close" i]')) {
                if (e === opener || opener.contains(e)) continue;
                const lab = ((e.getAttribute('aria-label') || '') + ' ' + (e.id || '') + ' ' + ((e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || '')).toLowerCase();
                if (!/close/.test(lab) || !/nav|menu|toggle|burger/.test(lab)) continue;
                const b = e.getBoundingClientRect(); if (b.width < 6 || b.height < 6 || b.width * b.height > innerWidth * innerHeight * 0.05) continue;
                const x = b.left + b.width / 2, y = b.top + b.height / 2, top = document.elementFromPoint(x, y); if (!top || !(top === e || e.contains(top))) continue;
                const d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { e, x, y, d };
              }
              if (best) { best.e.setAttribute('data-preserve-close', ''); return { x: best.x, y: best.y }; }
              for (let e = opener.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) { if (!roots.some((r) => r.contains(e))) roots.push(e); break; }
              let lay = null; for (let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/fixed|absolute/.test(getComputedStyle(e).position)) lay = e; if (lay && !roots.some((r) => r.contains(lay))) roots.push(lay);
            }
            const kin = new Set(opener && opener.className ? opener.className.toString().split(/\s+/).filter((c) => c && !/^(preserve|pv-|data-pv)/.test(c)) : []);
            const same = (e) => e !== opener && (/^(BUTTON|A)$/.test(e.tagName) || e.getAttribute('role') === 'button') && !!e.className && e.className.toString().split(/\s+/).some((c) => kin.has(c));
            // One that says "close" wins over one that only says "toggle", wherever each sits (every platform but
            // Squarespace for now): Fjallraven Australia's menu drawer has a currency picker, "popout__toggle", ahead
            // of its close button, and pressing that opened the picker instead (Shopify measuring batch e, 2026-12-10).
            let second = null;
            for (const r of roots) for (let e of [r, ...r.querySelectorAll('*')]) {
              const lab = ((e.getAttribute('aria-label') || '') + ' ' + (e.className && e.className.toString()) + ' ' + (e.children.length ? '' : e.textContent)).toLowerCase();
              // (And a button whose only words are "Close", kept in a box for screen readers beside a drawn x: the same menu.)
              // (In the page's own language too, or by the name of a mark on it: Premiata's X is <div role="button"
              // aria-label="chiudere" data-off-canvas--close>, and its phone menu could be shut by the Escape key only; Shopify
              // working set, 2026-12-29. PRESERVE_OFF=closeWords)
              const theirs = shop && words && ([e.getAttribute('aria-label'), e.getAttribute('title'), e.children.length ? '' : e.textContent].some((t) => t && t.length < 40 && CLOSES.test(t.trim())) || (/^(BUTTON|A)$/.test(e.tagName) || e.getAttribute('role') === 'button') && e.getAttributeNames().some((n) => /^data-(.*[-_])?close$/.test(n)));
              const says = theirs || /(^|[\s_-])close|^\s*[×✕✖x]\s*$|dismiss/.test(lab) || (sticky && shop && /^(BUTTON|A)$/.test(e.tagName) && /^\s*close( (the )?(menu|navigation|drawer))?\s*$/i.test(e.textContent));
              if (!says && !/(^|[\s_-])toggle/.test(lab) && !same(e)) continue;
              // (A box that only has the name, round the one button that closes: the button is pressed, not the middle of the
              // box. Alias Mae's search panel has its x at the left of a wider "search__predictive__close"; each press fell
              // beside it, and Search was left out as "does not close"; 2027-01-02. PRESERVE_OFF=closeInside)
              if (inside && says && !/^(BUTTON|A|INPUT|SUMMARY)$/.test(e.tagName) && !/^(button|link)$/.test(e.getAttribute('role') || '')) {
                const own = [...e.querySelectorAll('button,a,[role="button"]')].filter((q) => q.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && q.getBoundingClientRect().width >= 6);
                if (own.length === 1) e = own[0];
              }
              const b = e.getBoundingClientRect(); if (b.width < 6 || b.height < 6) continue;
              const x = b.left + b.width / 2, y = b.top + b.height / 2, top = document.elementFromPoint(x, y);
              if (top && (top === e || e.contains(top))) { if (shop && !says) { second = second || { e, x, y }; continue; } e.setAttribute('data-preserve-close', ''); return { x, y }; }
            }
            if (second) { second.e.setAttribute('data-preserve-close', ''); return { x: second.x, y: second.y }; }
            return null;
    }, [c.i, SHOP, !ruleOff('stickyDrawer'), c.why === 'own-menu', p.x, p.y, !ruleOff('closeWords'), SHOP && !ruleOff('closeInside')]).catch(() => null);
    if (keep) {
      if (c.k === 'h') {
        await page.mouse.move(away.x, away.y, { steps: 3 }); undo.leave = await closed();
        // A panel that covers the spot the pointer was moved away to is still under the pointer, so it rightly stays
        // open: an owner's mega menu as tall as the window (kerstinmartin's "More", spot check 4, 2026-12-18) was left
        // out as "does not undo", and never opened in the copy. The pointer is moved to a spot nothing that opened
        // or changed lies under, or out of the window where there is none; failing that, a close button is tried.
        if (!undo.leave) {
          const free = await page.evaluate(() => {
            const L = window.__pvLast; if (!L) return null;
            const parts = [...L.fresh, ...L.ch.map(([x]) => x)].filter((e) => e !== document.body && e !== document.documentElement && e.isConnected);
            for (const fy of [0.97, 0.75, 0.5, 0.25, 0.03]) for (const fx of [0.5, 0.03, 0.97, 0.25, 0.75]) {
              const x = Math.round(innerWidth * fx), y = Math.round(innerHeight * fy), top = document.elementFromPoint(x, y);
              if (top && !parts.some((e) => e.contains(top))) return { x, y };
            }
            return null;
          }).catch(() => null);
          const out = free || { x: -2, y: Math.round(vh / 2) };
          await page.mouse.move(out.x, out.y, { steps: 3 }); undo.leave = await closed();
          // A menu the site's framework drew for the hover is taken out by the site a moment after the pointer goes, later
          // on a busy machine than the wait above. Taken for one that never closes, it was hidden for good and lost:
          // Lucid Motors' "Gravity" menu (custom-built sites, round 13, 2026-12-28). While such a part still shows it
          // is waited for, up to five seconds more (three were too few on a quick machine). Other platforms. PRESERVE_OFF=leaveLate
          if (!undo.leave && otherPlatform() && !ruleOff('leaveLate')) {
            const showing = () => page.evaluate(() => (window.__pvLast ? window.__pvLast.added : []).some((n) => n.isConnected && Object.keys(n).some((k) => (k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')) && n.checkVisibility({ visibilityProperty: true, opacityProperty: true }))).catch(() => false);
            const had = await page.evaluate(() => (window.__pvLast ? window.__pvLast.added : []).some((n) => Object.keys(n).some((k) => (k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')))).catch(() => false);
            const t1 = Date.now(); while (Date.now() - t1 < 5000 && await showing()) await sleep(250);
            // (Gone between the wait above and this look counts too: on a slow machine it was lost, 2026-12-29.)
            if (had && !(await showing())) undo.leave = await closed();
          }
          // A header menu that stays open wherever the pointer goes on the page, and shuts once it passes over the header
          // again: Fiesta Factory's "Dinnerware" opened nothing in the copy, and its neighbours shut by Dinnerware's own
          // link, taken for their close button (Shopify, 2027-01-01). The pointer is put on the header above the link,
          // off every part that opened and every other link that opens something. PRESERVE_OFF=hoverHeader
          if (!undo.leave && SHOP && c.top && !ruleOff('hoverHeader')) {
            const spots = await page.evaluate((i) => {
              const t = document.querySelector(`[data-preserve-ic~="${i}"]`), L = window.__pvLast; if (!t || !L) return [];
              const r = t.getBoundingClientRect(), out = [], parts = [...L.fresh, ...L.ch.map(([x]) => x)].filter((e) => e.isConnected && !e.contains(t));
              for (const y of [r.top - 6, r.top - 30, r.top - 60, r.top + r.height / 2]) for (const x of [r.left + r.width / 2, innerWidth * 0.03, innerWidth * 0.3, innerWidth * 0.97]) {
                if (y < 2) continue; const e = document.elementFromPoint(x, y);
                if (!e || e === t || t.contains(e) || parts.some((p) => p.contains(e)) || e.closest('[aria-haspopup],[aria-expanded],summary')) continue;
                const box = e.closest('li'); if (box && (box.contains(t) || box.querySelector('[aria-haspopup],[aria-expanded],summary'))) continue;
                out.push({ x, y });
              }
              return out.length > 2 ? [out[0], out[out.length - 1]] : out;
            }, c.i).catch(() => []);
            for (const q of spots) { await page.mouse.move(q.x, q.y, { steps: 3 }); if (await closed()) { undo.head = true; break; } }
          }
          if (!undo.leave && !undo.head) { const btn = await findClose(); if (btn) { await press(btn); undo.close = await closed(); } }
          await page.mouse.move(away.x, away.y);
        }
        // One that stays changed once the pointer has gone isn't a hover effect we can tell apart from noise: left out.
        // Unless the hovered part itself went back as it was, and only something it shows elsewhere stays: a list of
        // project links whose headings slide over as each is hovered, beside a picture of the project that stays until
        // another link is hovered (AvroKO's Selected Work). Every link but one was left out, and in the copy their
        // headings never moved (Jeremy's review, 2026-12-23). The hover is kept; in the copy the picture goes back
        // with the heading. A part no bigger than four tenths of the window. Back by half counts: text slid back ends a
        // fraction of a pixel off, and its edges read as changed. PRESERVE_OFF=hoverOwnUndone
        if (!undo.leave && !undo.head && !undo.close && !ruleOff('hoverOwnUndone')) {
          // (Read over the parts inside it that changed, where there are such: a link as wide as the row also covers
          // what the picture beside it does.)
          const box = await page.evaluate((i) => { const e = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!e) return null; const L = window.__pvLast;
            const own = L ? [...(L.ch || []).map(([x]) => x), ...(L.fresh || [])].filter((x) => x && x !== e && e.contains(x)) : [];
            let r = e.getBoundingClientRect(), x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
            if (own.length) { x0 = y0 = 1e9; x1 = y1 = -1e9; for (const o of own) { const q = o.getBoundingClientRect(); x0 = Math.min(x0, q.left); y0 = Math.min(y0, q.top); x1 = Math.max(x1, q.right); y1 = Math.max(y1, q.bottom); } }
            return { x: x0 - 40, y: y0 - 4, w: x1 - x0 + 80, h: y1 - y0 + 8, big: r.width * r.height }; }, c.i).catch(() => null);
          if (box && box.big < vw * vh * 0.4) {
            const was = changedIn(a, b, cshot, box), now = changedIn(a, b, await shot(), box);
            if (process.env.PV_DEBUG_IA) console.log('  own undone?', was, now);
            if (was >= 0.003 && now < was * 0.5) { undo.leave = true; undo.own = true; out.ownUndone = (out.ownUndone || 0) + 1; }
          }
        }
        // One of a row of which one always stands open (pointedRows): undone by pointing at the one that was open before.
        if (!undo.leave && !undo.head && !undo.close && c.row) {
          const back = await restRow(c); if (back && await closed()) undo.sib = back.rest;
        }
        if (!undo.leave && !undo.head && !undo.close && undo.sib === undefined) {
          // A header menu gets a second try: where a slideshow behind it moved on by itself while the menu stood open,
          // neither the picture nor the marks match again, though the menu shut. Little Big Bikes' first header menu
          // opened nothing in the copy and its next two did (Shopify, 2026-12-27). PRESERVE_OFF=hoverTwice
          keep = false;
          if (SHOP && c.top && !c.twice && !ruleOff('hoverTwice')) {
            c.twice = 1; order.splice(order.indexOf(c) + 1, 0, c);
            await page.evaluate(() => { window.__pvOnce = new Map((window.__pvLast?.ch || []).map(([e, d]) => [e, { ...d }])); }).catch(() => {});
          }
          else skip('hover that does not undo');
        }
        // A hover's doing is undone when the pointer leaves. What a rotating set of tabs or a sliding strip elsewhere
        // on the page changed on its own timer while the pointer rested here is not: hovering a product card on
        // Lachenaie was recorded as hiding a text panel, switching a tab and shifting a strip of logos two sections
        // away, and did all that in the copy. A change outside the hovered part's own section that has not gone back
        // (and is not inside something that has, such as a menu panel's lazily loaded pictures) is left out of the
        // state, still put back with the rest; a hover with nothing left is not kept. Other platforms only.
        // (The panel around a list the hover brought in is the hover's too, wherever it stands: see sharedMenuPanel.)
        else if (SHOP) {
          const rep = await page.evaluate(([i, shared, place]) => {
            const L = window.__pvLast, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!L || !t) return null;
            const home = t.closest('.shopify-section[id],section,header,footer,nav,[data-section-id],[id^="block-"],.sqs-block,[data-block-id]'); if (!home) return null;
            const root = (e) => e === document.body || e === document.documentElement;
            // (Where a menu was put can stay written on it once it has shut: its other marks going back is enough.)
            const back = ([e, d], a) => e.getAttribute(a) === d[a][0];
            const undone = (x) => { const k = Object.keys(x[1]), n = k.filter((a) => back(x, a)); return n.length === k.length || (place && n.length === k.length - 1 && n.length > 0 && !n.includes('style') && k.includes('style')); };
            const good = L.ch.filter((x) => root(x[0]) || x[0].contains(t) || home.contains(x[0]) || undone(x) || (shared && L.fresh.some((n) => x[0].contains(n))));
            const holders = [...good.map((x) => x[0]).filter((e) => !root(e) && !e.contains(t)), ...L.fresh];
            const rest = L.ch.filter((x) => !good.includes(x) && !holders.some((h) => h.contains(x[0])));
            if (!rest.length) return { lost: 0 };
            L.ch = L.ch.filter((x) => !rest.includes(x)); L.rest = rest;
            return { left: L.ch.length, lost: rest.length, added: L.fresh.length };
          }, [c.i, !ruleOff('sharedMenuPanel'), !ruleOff('twiceKeepsPlace')]).catch(() => null);
          if (rep && rep.lost) { out.notUndone = (out.notUndone || 0) + rep.lost; if (!rep.left && !rep.added) { skip('hover changes elsewhere that do not undo'); keep = false; } }
        }
        // And what the pointer did by LEAVING the spot it waited on is not this hover's: a card of a film row lay there,
        // playing while pointed at, and its stopping was recorded as a part of Mini Mad Things' header menu. In the copy
        // the menu then stayed open for as long as the pointer stood on that card (Shopify, 2027-01-01). Told by taking
        // the pointer from that spot out of the window: what changes the same way again is left out. Other platforms.
        // PRESERVE_OFF=hoverLeftSpot
        if (keep && undo.leave && SHOP && !ruleOff('hoverLeftSpot')) {
          const there = (drop) => page.evaluate(([i, x, y, drop]) => {
            const L = window.__pvLast, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!L || !t) return 0;
            const root = (e) => e === document.body || e === document.documentElement;
            if (!drop) { const at = document.elementFromPoint(x, y); window.__pvSpot = at ? L.ch.filter(([e]) => !root(e) && !e.contains(t) && !t.contains(e) && e.contains(at)) : []; return window.__pvSpot.length; }
            const theirs = window.__pvSpot.filter(([e, d]) => Object.keys(d).every((a) => e.getAttribute(a) === d[a][1]));
            L.ch = L.ch.filter((c) => !theirs.includes(c)); if (theirs.length) L.rest = [...(L.rest || []), ...theirs];
            return theirs.length;
          }, [c.i, away.x, away.y, drop]).catch(() => 0);
          if (await there(false)) { await page.mouse.move(-2, away.y, { steps: 2 }); await sleep(500); const n = await there(true); if (n) out.leftSpot = (out.leftSpot || 0) + n; await page.mouse.move(away.x, away.y); await sleep(200); }
        }
        // The pointer resting on a large part rests on whatever lies inside it there too. Where that is a part with
        // a hover turn of its own, what changed inside it is its own hover's doing, not the large part's: Cranks and
        // Coffee's product row listens for the pointer (to show its arrows) and so does each card (to slide to its
        // second picture). The row's turn, with the pointer on its fourth card, recorded that card's pictures sliding
        // on, from where the card's own turn had left them, and in the copy pointing anywhere at the row, its arrows
        // included, slid the fourth card to its third picture and back to its second (Shopify working set,
        // 2026-12-23). Such changes are left out of the large part's state; one with nothing left is not kept. The
        // inner parts are the ones kept as hovers of their own above (two or more of a kind inside the large part),
        // tried or not. Other platforms only. PRESERVE_OFF=hoverInnerOwn
        if (keep && SHOP && !ruleOff('hoverInnerOwn')) {
          const inn = await page.evaluate((i) => {
            const L = window.__pvLast, t = document.querySelector(`[data-preserve-ic~="${i}"]`); if (!L || !t) return null;
            const inner = [...(window.__pvHin || [])].filter((e) => e.isConnected && e !== t && t.contains(e));
            if (!inner.length) return null;
            const own = (e) => inner.some((x) => x === e || x.contains(e)), n0 = L.ch.length + (L.sc || []).length;
            // (Left out of the state, still put back with the rest: dropped without that, a menu the large part's
            // turn had opened was opened again by our own undo of what followed, after the store had shut it, and
            // SoccerMaxx's copy was saved with its Apparel menu open over every screen, 2026-12-23.)
            L.rest = (L.rest || []).concat(L.ch.filter((x) => own(x[0])));
            L.ch = L.ch.filter((x) => !own(x[0])); if (L.sc) L.sc = L.sc.filter((x) => !own(x[0]));
            return { lost: n0 - L.ch.length - (L.sc || []).length, left: L.ch.length + (L.sc || []).length + L.fresh.length };
          }, c.i).catch(() => null);
          if (inn && inn.lost && !inn.left) { skip('hover belongs to a part inside'); keep = false; }
          // What the inner part's turn marked outside itself (on the page's body: "a menu is open") is still in the
          // state, and may be the large part's own (a header that turns solid wherever it is pointed at) or not. The
          // page is asked: with the pointer on a spot of the large part where no inner part lies, what does not come
          // is the inner part's. SoccerMaxx's and Sharge's page dimmed with the pointer on the logo or the cart
          // (Shopify working set, 2026-12-29). PRESERVE_OFF=hoverOwnSpot
          else if (inn && inn.lost && !ruleOff('hoverOwnSpot')) {
            const spot = await page.evaluate((i) => {
              const t = document.querySelector(`[data-preserve-ic~="${i}"]`), inner = [...(window.__pvHin || [])].filter((e) => e.isConnected && e !== t && t.contains(e)), r = t.getBoundingClientRect();
              const x0 = Math.max(4, r.left), x1 = Math.min(innerWidth - 4, r.right), y0 = Math.max(2, r.top), y1 = Math.min(innerHeight - 2, r.bottom);
              for (const fy of [0.5, 0.25, 0.75]) for (let k = 1; k < 40; k++) { const x = x0 + (x1 - x0) * k / 40, y = y0 + (y1 - y0) * fy, e = document.elementFromPoint(x, y); if (e && t.contains(e) && !inner.some((n) => n.contains(e) || e.contains(n) && e !== t && n.getBoundingClientRect().width > 0 && e.getBoundingClientRect().width < r.width / 2) && !e.closest('summary,[aria-expanded],[aria-haspopup]')) return { x, y }; }
              return null;
            }, c.i).catch(() => null);
            if (spot) {
              await page.mouse.move(spot.x, spot.y); await sleep(900);
              if (process.env.PV_DEBUG_IA) console.log('  own spot', JSON.stringify(spot));
              const own = await page.evaluate(() => { const L = window.__pvLast; if (!L) return null; const came = ([e, d]) => Object.keys(d).some((a) => e.getAttribute(a) !== d[a][0]);
                const not = L.ch.filter((x) => !came(x));
                // (One element can hold both kinds of mark in its class names: each name on its own.)
                let cut = 0; for (const x of L.ch) { const d = x[1]; if (not.includes(x) || !d.class) continue; const T = (v) => String(v || '').split(/\s+/).filter(Boolean), was = T(d.class[0]), then = T(d.class[1]), now = T(x[0].getAttribute('class'));
                  const next = [...was.filter((n) => then.includes(n) || now.includes(n)), ...then.filter((n) => !was.includes(n) && now.includes(n))]; if (next.length !== then.length || next.some((n) => !then.includes(n))) { cut++; d.class = [d.class[0], next.join(' ')]; } } L.rest = (L.rest || []).concat(not); L.ch = L.ch.filter((x) => !not.includes(x)); return { lost: not.length + cut, left: L.ch.length + (L.sc || []).length + L.fresh.length }; }).catch(() => null);
              await page.mouse.move(away.x, away.y, { steps: 3 }); await closed();
              if (own && own.lost) { out.notOwnSpot = (out.notOwnSpot || 0) + own.lost; if (!own.left) { skip('hover belongs to a part inside'); keep = false; } }
            }
          }
        }
        // What the first of two tries wrote on the menu and the site has left there or written again since (where the
        // menu stands) is no change the second time round: it is taken from the first. Little Big Bikes' menu was kept
        // without its place and opened in the corner of the page, not under its link (Shopify, 2026-12-28).
        // PRESERVE_OFF=twiceKeepsPlace
        if (keep && c.twice && !ruleOff('twiceKeepsPlace')) await page.evaluate(() => {
          const L = window.__pvLast, was = window.__pvOnce; if (!L || !was) return;
          for (const [e, d] of L.ch) { const o = was.get(e); if (o) for (const a in o) if (!(a in d) && e.getAttribute(a) === o[a][1] && o[a][1] !== null) d[a] = o[a]; }
        }).catch(() => {});
      }
      else {
        // Pick one of several (tabs): a press on one control of a set is undone by a press on another, the one whose
        // content showed before. That one is the set's resting control; the others each get a state, and in the copy a
        // press on one shows its content and puts the others away (build.mjs ACT_SCRIPT "set").
        const grp = await page.evaluate((i) => { const t = document.querySelector(`[data-preserve-ic~="${i}"]`), g = t && t.getAttribute('data-preserve-grp'); if (g == null) return null; return { g, sibs: [...document.querySelectorAll(`[data-preserve-grp="${g}"]`)].filter((e) => e !== t).map((e) => (e.getAttribute('data-preserve-ic') || '').split(/\s+/).map(Number)) }; }, c.i).catch(() => null);
        if (grp) {
          const sibs = grp.sibs.map((ids) => cands.find((x) => x.k === 'c' && ids.includes(x.i))).filter(Boolean).map((x) => x.i);
          const first = setRest.get(grp.g); if (first !== undefined && sibs.includes(first)) { sibs.splice(sibs.indexOf(first), 1); sibs.unshift(first); }
          // (The pointer leaves the other control before the look is compared: its tint under the pointer is not the page's state.)
          for (const j of sibs.slice(0, 4)) { const qj = await where(j); if (!qj) continue; await press(qj); await page.mouse.move(away.x, away.y, { steps: 3 }); if (await closed()) { undo.sib = j; setRest.set(grp.g, j); break; } }
        }
        await noteFplay();
        if (undo.sib === undefined) {
        // (Not a second press for a script-only link's window: what is under that spot now is the window itself, and
        // a press there can follow a link in it or open the next one.)
        const q = c.why === 'script-link' ? null : await where(c.i, false, true);
        if (q) { await press(q); undo.again = await closed(); }
        // A fold-out row of the browser's own (<details>) the second press shut again says so itself, however slowly the
        // theme's code folds it and whatever else has moved on the page: Glacier's footer row "More Info" opened in the
        // copy and stayed open for good (Shopify, 2026-12-29). Other platforms only. PRESERVE_OFF=foldShut
        if (q && !undo.again && SHOP && c.k === 'c' && !ruleOff('foldShut')) for (let k = 0; k < 6 && !undo.again; k++) {
          const st = await page.evaluate((i) => {
            const t = document.querySelector(`[data-preserve-ic~="${i}"]`), d = t && t.closest('details'), L = window.__pvLast;
            if (!d || !L || !(t === d || t.closest('summary')?.parentElement === d)) return null;
            const m = L.ch.find(([e]) => e === d)?.[1].open; return m && m[0] === null && m[1] !== null ? !d.open : null;
          }, c.i).catch(() => null);
          if (st === null) break; if (st) undo.again = true; else await sleep(500);
        }
        if (!undo.again) { await page.keyboard.press('Escape'); undo.esc = await closed(); }
        // A close button in what opened (a slide-out's "x"), then a click well away from it.
        if (!undo.again && !undo.esc) {
          // Also a "Toggle menu" button, or a button of the same kind as the one pressed (a class name in common): Lantern's
          // phone menu opens with one burger button and closes with another inside the menu (2026-12-08).
          // (A sign-up window an app shows some seconds in can come while the panel is open, and takes the press meant for
          // its x: Alias Mae's search panel again, 2027-01-02. It is put away first, and a look that finds none does not
          // count as one of the three. PRESERVE_OFF=latePopupAtClose)
          if (SHOP && !ruleOff('latePopupAtClose') && lateLooks < 3 && !(await latePopup(true))) lateLooks--;
          const btn = await findClose();
          if (btn) { await press(btn); undo.close = await closed(); }
          if (!undo.close) { await press(away); undo.out = await closed(); }
          // A drawer as tall as the window leaves the page showing only beside it: the edges are tried too.
          if (SHOP && !undo.close && !undo.out) for (const q of [{ x: vw - 4, y: Math.round(vh / 2) }, { x: 4, y: Math.round(vh / 2) }]) { if (undo.out) break; await press(q); undo.out = await closed(); }
        }
        // One that can't be closed again and covers much of the screen would trap the visitor: left out.
        }
        // One that only adds to the page where it stands opens nothing over it: a "Load more" or "+ 22 more" under a
        // list (Bridgewater's news, Boom Supersonic's people, custom-built sites, round 3,
        // 2026-12-23). Live it stays pressed, the items shown; kept so, one way (the copy's press shows them and
        // nothing hides them again). Not when anything it added or changed lies over the page.
        if (undo.sib === undefined && !undo.again && !undo.esc && !undo.close && !undo.out && seen > 0.1 && c.k === 'c') {
          const grows = await page.evaluate((i) => {
            const L = window.__pvLast; if (!L) return false;
            // (A list laid out by its own code can place its items "absolute" inside itself, Bridgewater's masonry
            // of news: only a part lifted over the page, fixed or sticky, counts.)
            const over = (e) => { for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
            const shown = L.fresh.filter((n) => n.isConnected && n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
            const tall = shown.reduce((h, n) => h + n.getBoundingClientRect().height, 0);
            // Or a part already in the page that the control names and now says it has opened (aria-controls,
            // aria-expanded): Boom Supersonic's "+ 22 more" shows the rest of its open roles, there all along but hidden
            // (round 4, 2026-12-23).
            const me = document.querySelector(`[data-preserve-ic~="${i}"]`);
            const named = me && me.getAttribute('aria-expanded') === 'true' && me.getAttribute('aria-controls') ? document.getElementById(me.getAttribute('aria-controls')) : null;
            const opened = !!named && named.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && named.getBoundingClientRect().height > 80 && !over(named) && !over(me);
            return (tall > 80 || opened) && shown.every((n) => !over(n)) && L.ch.every(([e]) => e === document.body || e === document.documentElement || !over(e));
          }, c.i).catch(() => false);
          if (grows) undo.grow = true;
        }
        if (undo.sib === undefined && !undo.again && !undo.esc && !undo.close && !undo.out && !undo.grow && seen > 0.1) { skip('opens over the page and does not close'); keep = false; }
        // A link that names nothing, changes a little and has no way back is a dead or scroll-only link, not an opener
        // (Ontario Lacrosse's four "#insta" icons were kept as a state of three small changes, 2026-12-15).
        if (keep && c.why === 'script-link' && !undo.esc && !undo.close && !undo.out) { skip('link that opens nothing'); keep = false; }
      }
    }
    if (keep && !(await alive())) { out.error = 'the page started over while we clicked'; break; }
    let st = null;
    if (keep) {
      // Number what took part, keep the change (the elements a plugin added stay aside until the end).
      st = await page.evaluate(([trig, kind, why, sib, moves, toPage, strips, headLeft, pinPlace]) => {
        const S = window.__pvActs ||= { n: 0, states: [], hold: [] };
        const id = (e) => { if (!e.hasAttribute('data-pv-at')) e.setAttribute('data-pv-at', String(S.n++)); return e.getAttribute('data-pv-at'); };
        const t = document.querySelector(`[data-preserve-ic~="${trig}"]`); if (!t) return null;
        if (kind === 'h') t.__pvOn = window.__pvLast.on;
        const ch = window.__pvLast.ch.map(([e, d]) => [id(e), d]);
        for (const [e, d] of window.__pvLast.ch) if (e.tagName === 'DIALOG' && e.__pvModal && d.open && d.open[1] != null) e.setAttribute('data-pv-modal', JSON.stringify(e.__pvModal));
        for (const [e, d] of window.__pvLast.ch) if (d['preserve-pop'] && d['preserve-pop'][1] != null) e.setAttribute('data-pv-pop', JSON.stringify(e.__pvPop || {}));
        // The icon a press traded inside its control (see stop): the one showing now, while closed, is hidden while open.
        for (const [tag, p] of window.__pvLast.swap || []) if (p.isConnected) for (const x of p.children) if (x.tagName === tag && !window.__pvLast.fresh.includes(x)) { const s0 = x.getAttribute('style'); ch.push([id(x), { style: [s0, (s0 ? s0.replace(/;?\s*$/, '; ') : '') + 'display: none !important'] }]); }
        const tags = Object.fromEntries(window.__pvLast.ch.map(([e]) => [e.getAttribute('data-pv-at'), e.tagName.toLowerCase()]));
        if (window.__pvShared) for (const n of window.__pvLast.fresh) { const d = (window.__pvLast.ch.find(([e]) => e === n) || [])[1], w = d && d.style && /(?:^|;)\s*display\s*:\s*([a-z-]+)/i.exec(d.style[1] || ''); if (w && w[1] !== 'none') n.__pvShown = w[1]; }
        let feet = null;
        if (kind === 'c') for (const [x, d] of ch) for (const m of d.style && window.__pvBars && window.__pvBars.length ? (d.style[1] || '').matchAll(/(?:^|;)\s*(--[\w-]+)\s*:\s*([\d.]+)px\s*(?=;|$)/g) : []) {
          // (Or where the bar begins, "t", and what is left of the window under it, "l": Milu's phone menu was sized by both,
          // as they stood part way down the page, and at the top, under the message strip, ran 41 px past the window;
          // Shopify, 2027-01-01. A beginning is often 0, as many settings are: only one named for a place counts.
          // PRESERVE_OFF=barHeadLeft)
          let how = '', bar = window.__pvBars.find(([e, y]) => e.isConnected && Math.abs(y - +m[2]) <= 1);
          if (!bar && headLeft) {
            bar = +m[2] > 100 && window.__pvBars.find(([e, y]) => e.isConnected && Math.abs(innerHeight - y - +m[2]) <= 1); if (bar) how = 'l';
            else if (/head|nav|top|bottom|position|offset/i.test(m[1]) && !/scroll|width/i.test(m[1]) && (bar = window.__pvBars.find(([e, , y]) => e.isConnected && Math.abs(y - +m[2]) <= 1))) how = 't';
          }
          if (bar && !(d.style[0] || '').includes(m[0].replace(/^;?\s*/, ''))) ((feet ||= {})[x] ||= {})[m[1]] = how + id(bar[0]);
        }
        const added = window.__pvLast.fresh.map((n) => { S.hold.push(n); return S.hold.length - 1; });
        const cb = document.querySelector('[data-preserve-close]'); const close = cb ? id(cb) : null; if (cb) cb.removeAttribute('data-preserve-close');
        // Other links that name the same address open the same thing (a row that repeats its cards).
        const also = why === 'script-link' ? [...document.querySelectorAll('a[href]')].filter((e) => e !== t && e.getAttribute('href') === t.getAttribute('href')).map(id) : [];
        const rs = sib == null ? null : document.querySelector(`[data-preserve-ic~="${sib}"]`);
        // Whether all that changed is the control's own look (its colour under the pointer), nothing beside it.
        // (and how much of the window the control itself takes, to tell a tint from something that opens out of it).
        const tr = t.getBoundingClientRect(), own = !added.length && window.__pvLast.ch.every(([e]) => e === t || t.contains(e)) ? (tr.width * tr.height) / (innerWidth * innerHeight) : -1;
        // (A box the pointer left scrolled along, and only one inside what is pointed at: a hover's own doing.)
        // (And a strip one of a set of presses moves along: the dots under SoccerMaxx's product photos scroll the strip they
        // stand for, which no attribute records, so in the copy the dot lit up and the photo stayed; Shopify, 2026-12-29.
        // (Only from where the page had it at first: a strip an earlier press of ours had left further on came back with the
        // next one, Glacier's product tabs.)
        // As a share of the way it can go as well, since a wider phone has wider photos. PRESERVE_OFF=pressStrips)
        // (Not the arrows of a row, which move it on from wherever it stands: scrollers.mjs has those.)
        const dot = !t.closest('[data-pv-scr-by]') && (/^(true|page|step|location)$/.test(t.getAttribute('aria-current') || '') || ['aria-selected', 'aria-pressed'].some((k) => t.getAttribute(k) === 'true')
          || document.querySelectorAll(`[data-preserve-grp="${CSS.escape(t.getAttribute('data-preserve-grp') || '')}"]`).length >= 3);
        const share = (e, x) => { const w = e.scrollWidth - e.clientWidth; return w > 0 ? Math.round(Math.min(1, Math.max(0, x / w)) * 1e4) / 1e4 : 0; };
        const sc = kind === 'h' ? (window.__pvLast.sc || []).filter(([e]) => t.contains(e)).map(([e, a, b]) => [id(e), a, b])
          : strips && rs && dot ? (window.__pvLast.sc || []).filter(([e, a, b]) => !e.contains(t) && !t.contains(e) && Math.abs(b[0] - a[0]) >= 40 && Math.abs(a[0] - (window.__pvScrAt?.get(e) ?? 0)) < 4 && e.clientWidth >= 100 && /auto|scroll|hidden/.test(getComputedStyle(e).overflowX) && !e.closest('[data-pv-gal],[data-pv-swiper]')).map(([e, a, b]) => [id(e), a, b, [share(e, a[0]), share(e, b[0])]]) : [];
        // (And where each stood, for the end of the pass: see movedBackHome.)
        if (moves) for (const [n] of window.__pvLast.moved || []) { const was = window.__pvLast.removed.find((x) => x[0] === n); if (was) (S.home ||= []).push([n, was[1], was[2]]); }
        // A part lifted out onto the page itself is as well off where it was, unless something round its home holds what
        // is pinned to the window (a header with a shift on it): there the open menu was as tall as its header, with its
        // links cut off (Element Matcha, Shopify, 2026-12-28). Then it is moved in the copy too. PRESERVE_OFF=movesToPage
        const boxedAtHome = (n) => {
          const was = toPage && window.__pvLast.removed.find((x) => x[0] === n);
          for (let e = was && was[1]; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
            const c = getComputedStyle(e); if (c.transform !== 'none' || c.translate !== 'none' || c.scale !== 'none' || c.rotate !== 'none' || c.filter !== 'none' || (c.backdropFilter || 'none') !== 'none' || c.perspective !== 'none' || /paint|layout|strict|content/.test(c.contain) || /transform|filter/.test(c.willChange)) return true;
          }
          return false;
        };
        const re = moves ? (window.__pvLast.moved || []).filter(([n, p]) => n.isConnected && p.isConnected && (p !== document.body || boxedAtHome(n))).map(([n, p, x]) => [id(n), p === document.body ? -1 : id(p), x && x.isConnected && x.parentElement === p ? id(x) : null]) : [];
        // The parts just numbered join the marks the capture keeps (capture.mjs noteMarks), so that a part the site draws
        // again later gets its number back: Pluto's phone menu button and the eight parts its press changes were drawn
        // again by Framer after the press, their numbers went with them, and the copy's menu button did nothing
        // (custom-built sites, round 1, 2026-12-22).
        const N = window.__pvMarks;
        if (N) { const had = new Set(N.map((m) => m.e)); for (const e of document.body.querySelectorAll('[data-pv-at]')) if (!had.has(e)) N.push(window.__pvNote(e)); }
        // A press that pins the page under what it opens (the body fixed, "top" as far up as the page was scrolled): recorded
        // with the page at the top, the copy pinned it there, and closing the menu part way down left the visitor at the top
        // (Little Big Bikes, Shopify, 2027-01-01). Said with the state; the player works the place out at each press.
        // PRESERVE_OFF=pinKeepsPlace
        const pin = pinPlace && window.__pvLast.ch.some(([e, d]) => (e === document.body || e === document.documentElement || e === window.__pvPinBox) && (d.class || d.style)) ? pinPlace : 0;
        return { t: id(t), k: kind, ch, sc, added, tags, close, also, own, re, ...(feet ? { feet } : {}), ...(pin ? { pin } : {}), set: rs ? t.getAttribute('data-preserve-grp') : null, rest: rs ? id(rs) : null };
      }, [c.i, c.k, c.why, undo.sib === undefined ? null : undo.sib, !ruleOff('pressMoves'), SHOP && !ruleOff('movesToPage'), otherPlatform() && !ruleOff('pressStrips'), otherPlatform() && !ruleOff('barHeadLeft'), pins]);
      if (!st) { skip('trigger replaced'); keep = false; }
    }
    // The whole movement, not only where it ends: a hover a script plays by writing styles frame by frame (a card's
    // arrow that glides across, a line that draws itself) snapped to its end in the copy. The pointer goes over it
    // once more and away again, and what the page wrote on each frame is kept with its times (Fondation Rilke's
    // arrows, 2026-12-12). Hovers whose change is class names only already move by the site's own transitions.
    if (keep && c.k === 'h' && undo.leave && !ruleOff('hoverMovement') && Date.now() - t0 < budgetMs) {
      const mv = await movement(c.i, p, away).catch(() => null);
      if (mv && Object.keys(mv).length) st.mv = mv;
      // That second visit is a short one, and a menu can ignore a pointer that leaves while it is still opening: it
      // then stays open, our undo takes its "open" marks off, and what its own script animation holds in view is left
      // lying over the header, so every other menu link reads as covered (Jubilee Housing's menu, gap row 220:
      // one of three menus kept). The pointer goes back, stays as long as a visitor reading it would, and leaves.
      if (!ruleOff('hoverReleave') && !(await closed())) {
        await page.mouse.move(p.x, p.y, { steps: 4 }); await sleep(1200); await settle();
        await page.mouse.move(away.x, away.y, { steps: 3 }); out.releave = (out.releave || 0) + ((await closed()) ? 1 : 100);
      }
    }
    // The same for a press that a second press undoes, where the press shows a part by taking "display: none" off
    // it: an answer under a question slid open over 0.4 s on the live page and appeared at once in the copy
    // (60-site test, Jeremy's review, 2026-12-27). PRESERVE_OFF=pressMovement
    if (keep && st && c.k === 'c' && undo.again && !ruleOff('pressMovement') && Date.now() - t0 < budgetMs) {
      const mv = await movement(c.i, p, away, press).catch(() => null);
      if (mv && Object.keys(mv).length) st.mv = mv;
    }
    if (keep) {
      if (undo.close && st.close) undo.close = st.close; else delete undo.close;
      if (undo.sib !== undefined) { delete undo.sib; if (st.set != null) { undo.set = st.set; undo.rest = st.rest; out.sets = (out.sets || 0) + 1; } }
      // A hover that only changes the control's own look opens nothing, so its press is still tried: a row of side
      // tabs that tint under the pointer and open their panels on a press had every press left out as "opens on
      // hover already", and the copy's tabs did nothing (gap row 232).
      const ownLook = st.own >= 0 && seen <= st.own * 1.1 + 0.002; delete st.own;
      // Nor does one that only brings up a label: Rosie Ray's header shows "Search" in a small box under the pointer and
      // opens its search panel on a press, which was never tried (Shopify working set, 2027-01-02). Smaller than a
      // button or two (six thousandths of the window). Other platforms only. PRESERVE_OFF=pressAfterLabel
      const label = seen < 0.006 && otherPlatform() && !ruleOff('pressAfterLabel');
      if (c.k === 'h' && ((!ownLook && !label) || ruleOff('pressAfterOwnHover'))) hoverKept.add(c.i);
      if (c.why === 'script-link') out.scriptLinks = (out.scriptLinks || 0) + 1;
      states.push({ ...st, u: undo, why: c.why, what: `${c.tag}.${c.cls}`.slice(0, 70), seen: Math.round(seen * 1000) / 1000 }); keptKinds.add(kindOf(c));
    }
    if (!keep && c.goesToo) await page.evaluate((i) => document.querySelector(`[data-preserve-ic~="${i}"]`)?.removeAttribute('data-pv-goto'), c.i).catch(() => {});
    // What an app framework drew for this hover or press and still shows is closed the visitor's way before anything is
    // put back by hand, since revert leaves such parts to the page (see there): the pointer leaves, then Escape, the
    // same press again, a press away from it. A menu we were not keeping (it swaps parts of the page) stayed open
    // otherwise, and was saved open over the top of the page (flora.ai's two header menus, gap row 194).
    {
      const open = () => page.evaluate(() => {
        const owned = (n) => { try { for (const k of Object.keys(n)) if ((k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')) return true; } catch {} return false; };
        const L = window.__pvLast;
        return (L ? L.added : []).filter((n) => n.isConnected && owned(n) && n.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length;
      }).catch(() => 0);
      // Not when the visitor's way already closed it above: another press would open it again.
      if (!Object.values(undo).some(Boolean) && await open()) {
        await page.mouse.move(away.x, away.y, { steps: 3 }); await sleep(600); await settle();
        if (c.k === 'c') {
          if (await open()) { await page.keyboard.press('Escape'); await sleep(500); await settle(); }
          if (await open()) { const q = await where(c.i); if (q) { await press(q); await sleep(600); await settle(); } }
          if (await open()) { await press(away); await sleep(600); await settle(); }
        }
        // Still showing: hidden where it is (not taken out, the framework owns it). A press we did not keep left
        // Gensler's page-wide dimming layer in the phone page, and the copy opened dimmed under it, the hero's words
        // gone (custom-built sites, round 3, 2026-12-23).
        if (await open()) {
          out.leftOpen = (out.leftOpen || 0) + 1;
          await page.evaluate(() => {
            const owned = (n) => { try { for (const k of Object.keys(n)) if ((k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')) return true; } catch {} return false; };
            const L = window.__pvLast;
            for (const n of (L ? L.added : [])) if (n.isConnected && owned(n) && n.checkVisibility({ visibilityProperty: true, opacityProperty: true })) { n.style.setProperty('display', 'none', 'important'); n.setAttribute('data-pv-leftopen', ''); }
          }).catch(() => {});
        }
      }
    }
    // Sent back before our own undo, when the press already counts as leaving (above): putting the first page's parts
    // back into the page the router had drawn, and only then sending the router back, set insitro.com's script
    // running without end and froze the tab (custom-built sites, round 1, 2026-12-22). The router then draws the
    // first page itself, and our undo only puts back what is still ours to put back.
    if (left && await routedAway() && !(await routeBack())) { out.error = 'the page went to another page while we clicked'; out.leftBy = sigOf(c); break; }
    // The film is set going again by the site's own control first, so its marks stay the site's (see "film" above);
    // failing that, by hand.
    if (filmOnly) {
      const q = await where(c.i); if (q) { await press(q); await sleep(500); await settle(); }
      await page.evaluate((was) => [...document.querySelectorAll('video')].forEach((v, k) => { if (k < was.length && v.paused !== was[k]) { if (was[k]) v.pause(); else v.play().catch(() => {}); } }), films0).catch(() => {});
    }
    await revert(c.k === 'h' && !!undo.leave); await page.mouse.move(away.x, away.y); await sleep(250);
    // (A film the press started in a window it opened is stopped again with the window put back by hand: nothing of
    // the site's shut it, so nothing stopped it.)
    // (And noted, data-pv-fplay: live the press starts the film with its window, so the copy's player starts it too once
    // the window shows, and stops it when the window closes; the saved film stood there waiting for its own play
    // button. PRESERVE_OFF=filmPlaysOnOpen)
    if (!film && films0 && filmsSeen0) await page.evaluate(([was, seen, note]) => [...document.querySelectorAll('video')].forEach((v, k) => { if (k < was.length && seen[k] === false && v.paused !== was[k]) { if (was[k]) { if (note) v.setAttribute('data-pv-fplay', ''); v.pause(); } else v.play().catch(() => {}); } }), [films0, filmsSeen0, !ruleOff('filmPlaysOnOpen')]).catch(() => {});
    // (Only for a press that is kept: one left out has no window in the copy to start the film, which stood still
    // for good. Gensler's phone hero, whose arrow presses were left out, kept two of its slide films waiting so; custom-
    // built sites, round 6, 2026-12-24. PRESERVE_OFF=fplayKeptOnly)
    if (!keep && fp0 && !ruleOff('fplayKeptOnly')) await page.evaluate((fp0) => [...document.querySelectorAll('video')].forEach((v, k) => { if (k < fp0.length && !fp0[k]) v.removeAttribute('data-pv-fplay'); }), fp0).catch(() => {});
    if (dismiss != null) {
      const ok = await page.evaluate((i) => {
        const t = document.querySelector(`[data-preserve-ic~="${i}"]`), gone = window.__pvDis || []; window.__pvDis = null;
        if (!t || !t.isConnected) return false;
        const lab = ((t.getAttribute('aria-label') || '') + ' ' + (t.className && t.className.toString()) + ' ' + (t.textContent || '').trim().slice(0, 20)).toLowerCase();
        if (!/(^|[\s_-])close|^\s*[×✕✖x]\s*$|dismiss/.test(lab)) return false;
        let box = null; for (const n of gone) if (n.isConnected && n.contains(t) && (!box || n.contains(box))) box = n;
        if (!box || box === document.body || box.querySelector('main,nav,header,footer')) return false;
        let pinned = false; for (let a = t; a && a !== document.body && a !== document.documentElement; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') pinned = true;
        if (!pinned) return false;
        box.setAttribute('data-pv-dismissed', ''); t.setAttribute('data-pv-dismiss', ''); return true;
      }, dismiss).catch(() => false);
      if (ok) out.dismiss = (out.dismiss || 0) + 1; else skip('nothing changed');
      dismiss = null;
    }
    // A press the site's own router took over (a Next.js link or button: the address and the whole page change in
    // place, no new document, seconds later once the other page's data has come). Left like that, the page was saved
    // as the other page: Altos Labs' home was saved as its Featured page (custom-site round 0, 2026-12-21). The router
    // is sent back, and the press is left out as one that goes to another page.
    if (c.k === 'c' && await routedAway()) {
      if (states.length > kept0) { states.length = kept0; } else if (out.skipped[last] > 0) out.skipped[last]--;
      skip('goes to another page');
      if (!(await routeBack())) { out.error = 'the page went to another page while we clicked'; out.leftBy = sigOf(c); break; }
    }
    await page.evaluate(() => document.querySelectorAll('[data-preserve-noise]').forEach((e) => e.removeAttribute('data-preserve-noise')));
  }

  // A router that answered the last press late.
  if (!out.error) { await sleep(2000); if (await routedAway()) { skip('goes to another page'); if (!(await routeBack())) out.error = 'the page went to another page while we clicked'; } }
  // An empty part our undo put back that the page has made anew by now (see __pvUntwin) goes again.
  await page.evaluate(() => { for (const n of window.__pvPutBack || []) { const p = n.parentElement; if (n.isConnected && p && [...p.children].some((x) => x !== n && x.tagName === n.tagName && x.className === n.className && !x.firstElementChild && !(x.textContent || '').trim())) n.remove(); } }).catch(() => {});
  if (leftDialogs && !out.error) { const n = await shutLeftDialogs(page); if (n) out.dialogsShut = (out.dialogsShut || 0) + n; }
  // What lay over the last few we couldn't press, for the record.
  if (out.slidIn) await slideIn(null);
  if (out.skipped['covered or off screen']) out.coveredBy = await page.evaluate(() => window.__pvCoveredBy || null).catch(() => null);
  if (out.error) { await page.evaluate(() => (window.__pvTimerClicksOff ? window.__pvTimerClicksOff() : 0)).catch(() => {}); return out; }
  // Into the page: the states as data for our stand-in (one change list per state, same triggers merged), elements a
  // plugin added back in their place, hidden.
  // HOLDER_ATTRS: a holder of what a state adds that differs now from how it was while the state was open (hidden,
  // inert or aria-hidden on any holder, the direct holder's style) gets that change in the state.
  const held = await page.evaluate((adds) => {
    const S = window.__pvActs; if (!S) return [];
    const id = (e) => { if (!e.hasAttribute('data-pv-at')) e.setAttribute('data-pv-at', String(S.n++)); return e.getAttribute('data-pv-at'); };
    return adds.map((list) => {
      const out = {};
      for (const h of list) { const n = S.hold[h]; for (const [e, was] of (n && n.__pvAnc) || []) {
        if (!e.isConnected) continue;
        for (const a in was) { const now = e.getAttribute(a); if (now === was[a]) continue; const o = (out[id(e)] ||= {}); if (!(a in o)) o[a] = [now, was[a]]; } } }
      return Object.entries(out);
    });
  }, states.map((s) => s.added)).catch(() => []);
  states.forEach((s, i) => { for (const [eid, d] of held[i] || []) { const e = s.ch.find(([x]) => x === eid); if (!e) s.ch.push([eid, d]); else for (const a in d) if (!(a in e[1])) e[1][a] = d[a]; } });
  const data = [], permanent = {};
  for (const s of states) {
    const ch = {};
    for (const [id, d] of s.ch) for (const [attr, [ov, nv]] of Object.entries(d)) {
      // A picture the state brought in (a lazy image in a menu that opens) loads with the page instead: its address
      // must be one the copy saves, and the state's data never reaches the step that swaps addresses for saved ones.
      if (LAZY_ATTR.test(attr) && /^(img|source|video|picture)$/.test(s.tags[id] || '')) { (permanent[id] ||= {})[attr] = nv; continue; }
      // Any other change that points at an address, before or after (a background picture swapped on hover, product
      // data a quick view clears): left out for now, since the state's data never reaches the step that swaps addresses
      // for saved ones (Takamo, 2026-12-08 check).
      if (/https?:|url\(/i.test(nv || '') || /https?:|url\(/i.test(ov || '')) { out.skipped['change with an address'] = (out.skipped['change with an address'] || 0) + 1; continue; }
      const x = splitChange(attr, ov, nv); if (!x) continue;
      const o = (ch[id] ||= {});
      if (x.c) o.c = x.c; if (x.s) o.s = { ...(o.s || {}), ...x.s }; if (x.a) o.a = { ...(o.a || {}), ...x.a };
    }
    // A setting the press measured off the bar it sits in: f = the setting -> that bar, measured again at each press.
    for (const id in s.feet || {}) for (const k in s.feet[id]) if (ch[id] && ch[id].s && ch[id].s[k]) (ch[id].f ||= {})[k] = s.feet[id][k];
    // Where a hover left a box scrolled inside itself: x = [left, top] at rest, [left, top] while pointed at.
    // (For a strip a press moves along, also xf = the share of the way it stands at, at rest and pressed.)
    for (const [id, a, b, f] of s.sc || []) { (ch[id] ||= {}).x = [a[0], a[1], b[0], b[1]]; if (f) ch[id].xf = f; }
    if (!Object.keys(ch).length && !s.added.length) continue;
    const sig = s.k + JSON.stringify(ch) + s.added.length;
    if (s.mv) for (const id in s.mv) if (ch[id] && ch[id].s) ch[id].m = s.mv[id];
    const same = data.find((x) => x.sig === sig && !s.added.length);
    if (same) { same.t.push(s.t); continue; }
    data.push({ sig, k: s.k, t: [s.t, ...(s.also || [])], ch, add: s.added, u: s.u, what: s.what, seen: s.seen, ...(s.pin ? { pin: s.pin } : {}), ...(s.re && s.re.length ? { re: s.re } : {}) });
  }
  const kept = await page.evaluate(([data, permanent, home, leftNew, lists, hovUndone, np]) => {
    const S = window.__pvActs; if (!S) return [];
    // A part a kept press moves that the site has since thrown away goes back where it stood. Tenn Travel's drawer is
    // shared: its menu button moves the menu in, its cart button the cart, and closing the cart after our presses wrote
    // the cart over the place the menu had come from, so the copy's menu opened as a blank sheet (Shopify, 2026-12-27).
    // Other platforms. PRESERVE_OFF=movedBackHome
    if (home) for (const [n, p, next] of S.home || []) if (!n.isConnected && p && p.isConnected) p.insertBefore(n, next && next.parentNode === p ? next : null);
    for (const id in permanent) { const e = document.querySelector(`[data-pv-at="${id}"]`); if (e) for (const a in permanent[id]) { const v = permanent[id][a]; if (v === null) e.removeAttribute(a); else e.setAttribute(a, v); } }
    const res = [];
    for (const d of data) {
      const add = [];
      for (const h of d.add) {
        const n = S.hold[h]; if (!n || !n.__pvParent) continue;
        // A holder the site drew anew after the press (Altos Labs' phone header, redrawn by its app framework once the
        // menu closed, 2026-12-23: the menu panel had nowhere to go back, and the copy's burger turned into a cross
        // over nothing) is found again: the element of the same tag at the same path (its class names can differ: the
        // header was open then), else the one element in the page with its tag and class names. Its next sibling is not kept: the part goes in last.
        if (!n.__pvParent.isConnected) {
          const w = n.__pvPWhere; let q = null;
          if (w && w.path) { q = document.body; for (const [tag, i] of w.path) { q = q && q.children[i]; if (!q || q.tagName !== tag) { q = null; break; } } }
          if (!q && w && w.cls) { const all = [...document.getElementsByTagName(w.tag)].filter((e) => (e.getAttribute('class') || '') === w.cls); if (all.length === 1) q = all[0]; }
          if (!q) continue;
          n.__pvParent = q; n.__pvNext = null;
        }
        // Emptied since it was open: what is missing goes back in, in its place (what is still there keeps its numbers).
        if (n.__pvSnap && n.getElementsByTagName('*').length < n.__pvFull) {
          const cls = (e) => e.getAttribute('class') || '';
          const fill = (live, snap) => {
            const lk = [...live.children]; let li = 0;
            for (const sc of [...snap.children]) {
              let j = -1; for (let k = li; k < lk.length; k++) if (lk[k].tagName === sc.tagName && cls(lk[k]) === cls(sc)) { j = k; break; }
              if (j < 0) live.insertBefore(document.importNode(sc, true), lk[li] || null); else { fill(lk[j], sc); li = j + 1; }
            }
          };
          const t = document.createElement('template'); t.innerHTML = n.__pvSnap; fill(n, t.content);
        }
        n.__pvParent.insertBefore(n, n.__pvNext && n.__pvNext.parentNode === n.__pvParent ? n.__pvNext : null);
        if (!n.hasAttribute('data-pv-at')) n.setAttribute('data-pv-at', String(S.n++));
        // Hidden by its own inline style (our stylesheet step reads rules, not inline styles); its own display kept.
        // Only the first time: an element several states add (a mega menu's page dimmer, added on hovering each of its
        // links) would else keep our own "none" as its display and never show (Field Theory, gap 103).
        if (!n.hasAttribute('data-pv-hide')) n.setAttribute('data-pv-hide', n.style.getPropertyValue('display') + (n.style.getPropertyPriority('display') ? '!' : ''));
        // A display the page wrote on it only once it was in (a list put in the panel, then shown) went when the change
        // was undone; without it the part stays under its stylesheet's "none" in the copy. Other platforms.
        // PRESERVE_OFF=sharedMenuPanel
        if (n.__pvShown && n.getAttribute('data-pv-hide') === '') n.setAttribute('data-pv-hide', n.__pvShown);
        n.style.setProperty('display', 'none', 'important');
        // (Put out of sight by its own style since, by a later press: a label box the site uses again each time.)
        if (n.__pvSeenVis && n.style.visibility === 'hidden') n.style.visibility = 'visible';
        add.push(n.getAttribute('data-pv-at'));
      }
      // (np: recorded on a site that is not Squarespace; the shared player does some things for those only)
      res.push({ k: d.k, t: d.t, ch: d.ch, add, u: d.u, ...(np ? { np: 1 } : {}), ...(d.pin ? { pin: d.pin } : {}), ...(d.re ? { re: d.re } : {}) });
    }
    // LEFTOVERS: in a holder that kept states fill and that is unseen when the page is saved, another part of the
    // same kind as one a state adds (same tag and class names) is a copy the page drew earlier and kept: it is hidden
    // in the copy the same way state parts are until their state. The holder's own content stays as it is.
    // flora.ai's menus keep the last groups they showed inside their shared panel (left there by our pointer sweeps
    // and tests, hidden with the panel on live); once a state showed the panel again in the copy, Product opened
    // with Resources' links and a second Product group beside it (2026-12-14).
    const mine = new Set(), holders = new Set(), kind = (e) => e.tagName + '|' + e.getAttribute('class');
    for (const d of data) for (const h of d.add) { const n = S.hold[h]; if (n) { mine.add(n); if (n.parentElement) holders.add(n.parentElement); } }
    for (const p of holders) {
      // (A panel can also be shut by its height alone, its lists still drawn inside: Primitive Skate's.)
      let shut = false; if (lists) for (let a = p; a && a !== document.body; a = a.parentElement) if (a.getBoundingClientRect().height <= 1 && getComputedStyle(a).overflowY !== 'visible') { shut = true; break; }
      if (p === document.body || (!shut && p.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) continue;
      const kinds = new Set([...p.children].filter((c) => mine.has(c)).map(kind));
      // (Also a part of a kind the page did not hold anywhere before our presses, that no kept state brought: Outpace's
      // menu shares the strip at its foot with its search, which draws "View all products" there once it has results.
      // The strip was empty as the page opened; in the copy the menu came up with that button over its last row
      // (Shopify working set, 2026-12-28). Not Squarespace. PRESERVE_OFF=leftNewPart)
      const stray = (c) => leftNew && window.__pvBase && window.__pvBaseSig && !window.__pvBase.has(c) && !c.hasAttribute('data-pv-at') && !c.querySelector('[data-pv-at]') && !window.__pvBaseSig.has(c.tagName + '.' + (c.getAttribute('class') || ''));
      // (Or the same list but for a mark the page sets on it as it draws it, and takes off again: "measuring" on
      // Primitive Skate's, whose Shop list was hidden in every menu as a leftover.)
      const cls = (e) => [...e.classList], like = (c) => lists && c.classList.length > 0 && [...p.children].some((m) => mine.has(m) && m.tagName === c.tagName && m.classList.length > 0 && (cls(c).every((x) => m.classList.contains(x)) || cls(m).every((x) => c.classList.contains(x))));
      for (const c of p.children) {
        if (mine.has(c) || c.hasAttribute('data-pv-hide') || !(kinds.has(kind(c)) || like(c) || stray(c))) continue;
        // A list of this kind that stood open in a kept menu is that menu's own, in the page already when the menu was
        // tried: it goes with that menu, and out of sight in the others. Primitive Skate's Collections menu came up
        // with the Shop list above its own, and in a panel hidden when shut the Shop menu would come up empty
        // (Shopify, 2027-01-02). Other platforms only. PRESERVE_OFF=listsBesideEachOther
        const own = lists && (kinds.has(kind(c)) || like(c)) ? res.filter((r) => { const on = r.k === 'h' && !r.add.some((a) => c.parentElement.querySelector(`:scope > [data-pv-at="${a}"]`)) && document.querySelector(`[data-pv-at="${r.t[0]}"]`)?.__pvOn; return on && (on.has(c) || [...on].some((x) => x.tagName === c.tagName && x.textContent === c.textContent)); }) : [];
        if (own.length) { if (!c.hasAttribute('data-pv-at')) c.setAttribute('data-pv-at', String(S.n++)); const a = c.getAttribute('data-pv-at'); for (const r of own) { delete r.ch[a]; r.add.push(a); } for (const r of res) if (!own.includes(r) && r.ch[a] && Object.keys(r.ch[a]).length === 1 && r.ch[a].s) delete r.ch[a]; }
        c.setAttribute('data-pv-hide', c.style.getPropertyValue('display')); if (!own.length) c.setAttribute('data-pv-left', ''); c.style.setProperty('display', 'none', 'important');
      }
    }
    // What a press only takes back from the hover of its own control (a label under the pointer that goes as the opened
    // panel covers the button) is the hover's: put back as the panel closed, the label stood there with the pointer
    // elsewhere (Shopify, 2027-01-02). Class names alone. Other platforms only. PRESERVE_OFF=hoverOwnUndone
    if (hovUndone) for (const r of res) if (r.k === 'c') for (const h of res) if (h.k === 'h' && h.t.some((t) => r.t.includes(t))) for (const id of Object.keys(r.ch)) {
      const a = r.ch[id], b = h.ch[id]; if (b && a.c && b.c && Object.keys(a).length === 1 && JSON.stringify([a.c[1], a.c[0]]) === JSON.stringify(b.c)) delete r.ch[id];
    }
    let el = document.getElementById('preserve-acts-data');
    if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-acts-data'; document.body.appendChild(el); }
    el.textContent = JSON.stringify(res);
    return res.map((r) => ({ k: r.k, triggers: r.t.length, changes: Object.keys(r.ch).length, added: r.add.length, u: r.u }));
  }, [data, permanent, SHOP && !ruleOff('movedBackHome'), otherPlatform() && !ruleOff('leftNewPart'), SHOP && !ruleOff('listsBesideEachOther'), otherPlatform() && !ruleOff('hoverOwnUndone'), otherPlatform()]);
  out.kept = kept.length;
  out.states = kept.map((k, i) => ({ ...k, what: data[i].what, seen: data[i].seen }));
  { const n = await page.evaluate(() => (window.__pvTimerClicksOff ? window.__pvTimerClicksOff() : 0)).catch(() => 0); if (n) out.timerClicks = n; }

  if (otherPlatform() && !ruleOff('leftOpenNew')) await page.mouse.move(-2, Math.round((page.viewportSize() || { height: 800 }).height / 2)).catch(() => {});
  await page.evaluate((y) => scrollTo(0, y), y0); await sleep(400);
  // LEFT OVER: a layer an app framework drew during our presses and still shows once all of them are undone (none of
  // ours: what we keep is out of the page until it goes back in hidden, below) is hidden where it is. A menu the
  // framework draws while the pointer travels to its button is new to the page before the press starts, so the press
  // never counted it as its own and nothing closed it: Harvey's Login menu was saved open over the desktop copy's
  // header (custom-built sites, round 4, 2026-12-23). Looked for after the last scroll, with the
  // pointer moved off the page first: that menu opens on hover, and the page scrolled back under the resting pointer
  // opened it again after everything else was done. A layer is a part drawn over the page
  // (placed absolutely or fixed, stacked 10 or higher), smaller than most of the window, with no film or drawing
  // surface in it. Other platforms only.
  if (otherPlatform() && !ruleOff('leftOpenNew')) {
    await sleep(400);
    // (Also a menu hanging from a bar the window holds: stacked lower than 10 itself, but inside a pinned bar that is,
    // and inside a part one of our kept presses changes. Amby's Resources menu, a Framer site, hangs at stacking 9
    // from a header that its other menus' presses change; the pointer passing on its way to them opened it, and it was
    // saved open over the top of every screen of the desktop copy (custom-built sites, round 8, 2026-12-24). A part
    // we keep is out of the page here, so only what the site drew around it is looked at. PRESERVE_OFF=leftPinnedDrop)
    const n = await page.evaluate(([faintOk, pinOk, ruleOff_leftNewKind]) => {
      const base = window.__pvBase; if (!base) return 0;
      const owned = (n) => { try { for (const k of Object.keys(n)) if ((k.startsWith('__') || k.startsWith('$$')) && !k.startsWith('__pv')) return true; } catch {} return false; };
      const fresh = (e) => !base.has(e) && !(e.parentElement && !base.has(e.parentElement) && e.parentElement !== document.body);
      let k = 0;
      for (const e of document.body.querySelectorAll('*')) try {
        // (Or a part of a kind the page did not hold before any press, though what it hangs from is new too: a framework
        // that draws its header anew for a hover draws the menu inside the new one, and Amby's Resources menu, its
        // parent new as well, was passed over and saved open with a card lit. A part redrawn as it was, a logo in a
        // header drawn again, is of a kind the page held. With the menu rule below. PRESERVE_OFF=leftNewKind)
        const newKind = pinOk && !ruleOff_leftNewKind && window.__pvBaseSig && !window.__pvBaseSig.has(e.tagName + '.' + (e.getAttribute('class') || ''));
        if (base.has(e) || !(fresh(e) || newKind) || !owned(e) || e.closest(pinOk ? '[data-pv-hide],[data-preserve-promo],[data-preserve-busy]' : '[data-pv-at],[data-pv-hide],[data-preserve-promo],[data-preserve-busy]') || (e.getAttribute('id') || '').startsWith('preserve')) continue;
        // (Parts of ours inside it do not keep it: the cards in Amby's open menu had hovers of their own recorded, which
        // play only while the menu shows, and the copy opened with the menu out and one card lit.)
        if (pinOk && e.hasAttribute('data-pv-at')) continue;
        const s = getComputedStyle(e); if (!/^(absolute|fixed)$/.test(s.position)) continue;
        const pinZ = () => { let z = -1; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const q = getComputedStyle(x); if (/^(fixed|sticky)$/.test(q.position)) z = Math.max(z, parseInt(q.zIndex, 10) || 0); } return z; };
        // (Also, at any stacking, a layer faded all the way out that still takes taps: the header Pluto Aerospace's
        // menu draws over its own, left at opacity 0 in front of the menu button once our presses had closed the menu
        // (live it goes when the menu closes), so in the copy the button under it could not be pressed; custom-built
        // sites, round 8, 2026-12-24. PRESERVE_OFF=leftFaintNew)
        const faint = faintOk && +s.opacity < 0.05 && s.pointerEvents !== 'none' && !!e.querySelector('a[href],button,[role=button]');
        if (!faint && !(parseInt(s.zIndex, 10) >= 10) && !(pinOk && pinZ() >= 10 && !!e.querySelector('a[href],button,[role=button]'))) continue;
        // (Fading in still counts: under load the menu was at opacity 0 here, and fully in by the time the page was saved.)
        if (!e.checkVisibility({ visibilityProperty: true })) continue;
        const r = e.getBoundingClientRect(); if (r.width * r.height < 400 || r.width * r.height > innerWidth * innerHeight * 0.6) continue;
        if (e.querySelector('video,canvas')) continue;
        e.style.setProperty('display', 'none', 'important'); e.setAttribute('data-pv-leftopen', ''); k++;
      } catch {}
      return k;
    }, [!ruleOff('leftFaintNew'), !ruleOff('leftPinnedDrop'), ruleOff('leftNewKind')]).catch(() => 0);
    if (n) out.leftOpenNew = n;
  }
  return out;
  }
}

// The marks a hover state sets that were absent before the pointer came: [part, attribute, the values it takes open].
// The page can be saved with such a mark still on, left by one of our own passes with the pointer. Nothing shows by
// it on the page itself, where opening takes more than the mark, but our own stylesheet keys the open look on that
// mark, and Cranks and Coffee's "Workshop" menu then stood open for good (Shopify working set, 2026-12-27). Only what
// every state touching the part agrees was absent at rest, and never a class or a style, which have rest values of
// their own. PRESERVE_OFF=hoverMarksOff
export function hoverRestMarks(acts) {
  const seen = new Map();
  for (const a of acts || []) for (const [t, c] of Object.entries(a.ch || {})) for (const [n, v] of Object.entries(c.a || {})) {
    const k = `${t} ${n}`; if (!seen.has(k)) seen.set(k, { t, n, ok: true, open: new Set() });
    const s = seen.get(k);
    if (a.k !== 'h' || v[0] !== null || v[1] == null || n === 'class' || n === 'style') s.ok = false; else s.open.add(v[1]);
  }
  return [...seen.values()].filter((s) => s.ok).map((s) => [s.t, s.n, [...s.open]]);
}
// Run in the page, once now and once more as the last thing before the page is written down: putting our presses back
// (PUT_BACK_TAPS) comes in between, and what it holds as "before the first press" can itself be a menu still open from
// the pointer step before it, so it wrote the mark back on (the same store again, 2026-12-28).
export const HOVER_MARKS_OFF = () => {
  let n = 0;
  for (const [t, a, open] of window.__pvHoverMarks || []) for (const e of document.querySelectorAll(`[data-pv-at="${t}"]`)) if (e.hasAttribute(a) && open.includes(e.getAttribute(a))) { e.removeAttribute(a); n++; }
  return n;
};
// Takes them off the page as it is saved; the number taken off.
export async function hoverMarksOff(page) {
  const acts = await page.evaluate(() => { try { return JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch { return []; } });
  const list = hoverRestMarks(acts); if (!list.length) return 0;
  return page.evaluate(`(window.__pvHoverMarks = ${JSON.stringify(list)}, (${HOVER_MARKS_OFF})())`);
}
