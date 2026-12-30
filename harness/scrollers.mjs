// Rows that scroll sideways by themselves: a box the browser scrolls (overflow-x auto or scroll, usually with scroll
// snapping) whose arrows, mouse drag and timer are the site's own code. Most Shopify themes build their product rows
// and many of their slideshows this way (<scroll-carousel>, <slider-component>, <grid-slider>...). A copy keeps the
// box, so a finger or a trackpad still scrolls it, but the arrows do nothing, a held mouse doesn't pull it and it no
// longer moves by itself: none of the site's code is kept. Nothing here knows a theme: the capture finds the boxes
// by how they behave (round 0 of the Shopify loop, 2026-12-09: Spence's product rows, Lindsay Letters' collections).
//
//   capture  recordScrollers(page): presses each likely arrow beside a box once and notes how far the box moved,
//            pulls it with the mouse, and watches whether it moves untouched. Written on the page:
//              data-pv-scr      on the box    {"id":0,"drag":1,"auto":5000,"autoBy":"n:1"}
//              data-pv-scr-by   on an arrow   "<id>:n:<items>" (so many of its items) or "<id>:f:<part of its width>"
//              data-pv-scr-st   on an arrow   how the site shows it with the row at its start, on its way and at
//                                             its end, where those differ: {"s":{"visibility":"hidden"},"a":{...},"e":{...}}
//              data-pv-scr-n    on a number that tells the item the row stands on ("1 / 3")
//              data-pv-scr-items on the element whose children are the items, when that is not the box itself
//   build    SCROLLER_SCRIPT plays it back with the browser's own smooth scrolling.
//   check    probeScrollArrows(page): the same finding on the live page and on the copy, for behavior.mjs.
import { sleep, OVERLAY_SELECTORS, otherPlatform, parkPointer } from './lib.mjs';
import { ruleOff } from './rules.mjs';

// In the page: the boxes, and the buttons beside them that may be their arrows. Marks them data-pv-scq / data-pv-scb
// (numbers) and returns their count. A button counts as a likely arrow by its name alone (class, label, attributes);
// whether it is one is only ever decided by pressing it and seeing a box move.
export function findScrollers(arg) {
  const max = Array.isArray(arg) ? arg[0] : arg, named = Array.isArray(arg) && !!arg[1], low = Array.isArray(arg) && !!arg[2];
  const BLOCK = '[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id]';
  const shown = (e) => { for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
  // An arrow can be see-through until the row is pointed at, and the back one hidden while the row rests at its start.
  const laid = (e) => { for (let a = e; a; a = a.parentElement) if (getComputedStyle(a).display === 'none') return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
  for (const e of document.querySelectorAll('[data-pv-scq],[data-pv-scb]')) { e.removeAttribute('data-pv-scq'); e.removeAttribute('data-pv-scb'); }
  const boxes = [], lows = [];
  // A row one line high that shows one message at a time, with its arrows beside it (the announcement line many
  // Shopify themes put above the header): Steeltown Garage's two arrows did nothing in the copy (held-back run 2,
  // 2026-12-27). Its items must each fill it, so a strip of small links is not one.
  const oneLine = (e, r) => low && r.width >= 120 && r.height >= 10 && e.childElementCount >= 2 && [...e.children].filter((c) => c.getBoundingClientRect().width >= r.width * 0.8).length >= 2
    && !!e.parentElement && [...e.parentElement.querySelectorAll('button,[role="button"]')].some((b) => !e.contains(b) && /next|prev(?!iew)/i.test((b.getAttribute('class') || '') + ' ' + (b.getAttribute('aria-label') || '')));
  for (const e of document.querySelectorAll('body *')) {
    if (e.scrollWidth <= e.clientWidth + 40) continue;
    const r = e.getBoundingClientRect(), one = (r.width < 200 || r.height < 60) && oneLine(e, r); if ((r.width < 200 || r.height < 60) && !one) continue;
    // Also a box that hides what overflows but snaps like a scrolling one: the theme moves it itself, by its arrows
    // and a pull (Horizon's collection list on a wide window, its product rows on phones: overflow-x hidden with
    // scroll-snap-type set; Light It Up's row followed a pull on the live page and not in the copy, 2026-12-10).
    const cs = getComputedStyle(e);
    if (!(/auto|scroll/.test(cs.overflowX) || (cs.overflowX === 'hidden' && cs.scrollSnapType && cs.scrollSnapType !== 'none')) || !shown(e)) continue;
    // Not a gallery our own player already plays, not a table or code listing that is merely too wide, not a menu.
    if (e.closest('[data-pv-gal],nav,[role="menu"],pre,table') || e.querySelector('[data-pv-gal]') || e.matches('pre,table,textarea')) continue;
    if (e.querySelectorAll(':scope > *, :scope > * > *').length < 2) continue;
    if (one) { if (lows.length < 2) lows.push(e); continue; }
    e.setAttribute('data-pv-scq', boxes.length); boxes.push(e); e.__pvScq0 = e.scrollLeft;
    if (boxes.length >= max) break;
  }
  for (const e of lows) { e.setAttribute('data-pv-scq', boxes.length); boxes.push(e); e.__pvScq0 = e.scrollLeft; }
  const HINT = /next|prev(?!iew)|forward|back|right|left|arrow|chevron|slider|carousel|scroll/i;
  // A button with nothing in its own name can still say what it is: by the only words it holds ("Next", "Previous",
  // for screen readers), or by the theme's own element it sits in alone (<carousel-next-button><button class=
  // "circle-button">: Mackage's journal row, whose arrows were never pressed and did nothing in the copy,
  // 2026-12-22). Not on Squarespace until a site check.
  const SAYS = /^(next|previous|prev|forward|back)\b/i;
  const hint0 = (b) => HINT.test([...b.attributes].filter((a) => !/^(style|href|src|data-pv-)/.test(a.name)).map((a) => a.name + ' ' + (a.value.length < 200 ? a.value : '')).join(' '));
  const hint = (b) => hint0(b) || (named && (SAYS.test((b.textContent || '').trim()) || (!!b.parentElement && b.parentElement.tagName.includes('-') && b.parentElement.querySelectorAll('button,[role="button"],a').length === 1 && HINT.test(b.parentElement.tagName))));
  let n = 0;
  const roots = new Set(boxes.map((e) => e.closest(BLOCK) || e.parentElement?.parentElement || e.parentElement));
  for (const root of roots) {
    let k = 0;
    for (const b of root.querySelectorAll('button,[role="button"],a:not([href]),a[href="#"]')) {
      // Never one inside a box (a product card's own buttons), one that could send something or open a window, or one with words to read.
      // A button that says whether something is open (aria-expanded) opens it: never an arrow.
      // (One inside a box that says the box itself is what it works, aria-controls naming it, is that row's arrow laid
      // over the row: Hikeep's "shop the feed" row and SoccerMaxx's collection list keep their arrows inside the
      // scrolling element, were never pressed, and the copy's arrows and dragging did nothing; Shopify working set,
      // 2026-12-23. Not on Squarespace until a site check.)
      const inBox = b.closest('[data-pv-scq]'), ownBox = named && !!inBox && !!inBox.id && (b.getAttribute('aria-controls') || '').split(/\s+/).includes(inBox.id) && !b.closest('form,[data-pv-gal],dialog');
      if (b.hasAttribute('data-pv-scb') || (!ownBox && b.closest('[data-pv-scq],form,[data-pv-gal],dialog')) || b.hasAttribute('aria-haspopup') || b.hasAttribute('aria-expanded') || b.hasAttribute('data-pv-gal-next') || b.hasAttribute('data-pv-gal-prev')) continue;
      // A back arrow taken out of the layout while its row rests at the start (display none until the row has moved:
      // Horizon's product rows) still counts when another likely arrow beside it is there. Cranks & Coffee's rows
      // went forward in the copy and never back (2026-12-10).
      const twin = () => !!b.parentElement && [...b.parentElement.children].some((s) => s !== b && s.matches('button,[role="button"],a:not([href]),a[href="#"]') && hint(s) && laid(s));
      if ((b.textContent || '').trim().length > 24 || !hint(b) || !(laid(b) || twin())) continue;
      b.setAttribute('data-pv-scb', n++);
      if (++k >= 28) break;
    }
  }
  return { boxes: boxes.length, buttons: n };
}

// Presses each likely arrow and reads which box moved and how far. Returns [{ box, button, dx, w, step, end }]: dx in
// pixels, w the box's width, step the distance from one item to the next (0 when unknown), end when the press
// reached the row's end (so dx may be shorter than a full press). Every box is put back where it was.
export async function pressArrows(page, autos = [], fromStart = false, undoOwn = !ruleOff('arrowOwnUndo')) {
  return page.evaluate(async ([autos, fromStart, undoOwn]) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const BLOCK = '[id^="block-"],.sqs-block,.ps-block,[data-block-id],section[data-section-id],.shopify-section[id]';
    const boxes = [...document.querySelectorAll('[data-pv-scq]')].sort((a, b) => a.getAttribute('data-pv-scq') - b.getAttribute('data-pv-scq'));
    const btns = [...document.querySelectorAll('[data-pv-scb]')];
    const at = () => boxes.map((e) => e.scrollLeft);
    const rest = async () => { let a = at(); for (let t = 0; t < 14; t++) { await sleep(120); const b = at(); if (a.every((x, i) => Math.abs(x - b[i]) < 0.5)) return b; a = b; } return a; };
    const put = (e, x) => { const sb = e.style.scrollBehavior, sn = e.style.scrollSnapType; e.style.scrollBehavior = 'auto'; e.style.scrollSnapType = 'none'; e.scrollLeft = x; e.style.scrollBehavior = sb; e.style.scrollSnapType = sn; };
    // The items, and the distance from one to the next: the children of the box, or of the one element it wraps them in.
    const itemsOf = (e) => { let p = e; for (let d = 0; d < 3 && p.children.length === 1; d++) p = p.children[0]; return p; };
    const stepOf = (e) => { const k = [...itemsOf(e).children].filter((c) => c.getBoundingClientRect().width > 8); if (k.length < 2) return 0; const d = k[1].getBoundingClientRect().left - k[0].getBoundingClientRect().left; return d > 8 ? d : 0; };
    // How the site shows an arrow (hidden or switched off at the row's ends), read with the row in three places.
    const look = (b) => { const c = getComputedStyle(b); return { visibility: c.visibility, display: c.display, 'pointer-events': c.pointerEvents, opacity: +c.opacity < 0.05 ? '0' : '', width: c.width === '0px' ? '0px' : '', disabled: b.disabled ? '1' : '', 'aria-disabled': b.getAttribute('aria-disabled') || '' }; };
    const can = (b) => { const l = look(b); return l.visibility !== 'hidden' && l.display !== 'none' && l['pointer-events'] !== 'none' && !l.disabled && l['aria-disabled'] !== 'true'; };
    const stop = (e) => { if (e.target.closest?.('a[href]')) e.preventDefault(); };
    addEventListener('click', stop, true);
    // A row an earlier step of the capture left at its far end is put at its start first (the copy opens there
    // too): at the end its forward arrow has nothing to do and was never found. Little Cup Coffee's Instagram row
    // kept its back arrow alone and the check held the copy for lost arrows (Shopify working set, 2026-12-23).
    // Capture's passes on other platforms. PRESERVE_OFF=rowsFromStart
    if (fromStart) { let any = false; boxes.forEach((e, i) => { const m = e.scrollWidth - e.clientWidth; if (!autos.includes(i) && m > 40 && e.scrollLeft >= m - 2 && getComputedStyle(e).direction !== 'rtl') { put(e, 0); e.dispatchEvent(new Event('scroll')); any = true; } }); if (any) await sleep(350); }
    const found = [], home = at(), looks = new Map(btns.map((b) => [b, { s: look(b) }]));
    // Its row is one in its own part of the page that set off as it was pressed (a slideshow elsewhere, or one
    // moving on its own timer a moment later, is not its doing). Read twice in the first moments and given a second
    // look once it rests: a row that goes round (Horizon's product pictures) slides a little way past its start,
    // stands still for a moment, then jumps to its far end.
    // The boxes' own inline styles and those of the one element each wraps its items in.
    const ownEls = () => boxes.flatMap((e) => (itemsOf(e) === e ? [e] : [e, itemsOf(e)]));
    const own = () => JSON.stringify(ownEls().map((e) => e.getAttribute('style') || ''));
    const ownPut = (was) => { const w = JSON.parse(was); ownEls().forEach((e, i) => { if ((e.getAttribute('style') || '') !== w[i]) { if (w[i]) e.setAttribute('style', w[i]); else e.removeAttribute('style'); } }); };
    const hit = async (b) => {
      const root = b.closest(BLOCK) || document.body;
      const xa = at(); b.click(); await sleep(120); const xm = at(); await sleep(180); const xe = at(); let x1 = await rest();
      await sleep(220); const xl = at(); if (xl.some((x, i) => Math.abs(x - x1[i]) > 0.5)) x1 = await rest();
      let best = -1; x1.forEach((x, i) => { if (Math.abs(x - xa[i]) > 8 && (Math.abs(xe[i] - xa[i]) > 2 || Math.abs(xm[i] - xa[i]) > 2) && root.contains(boxes[i]) && (best < 0 || Math.abs(x - xa[i]) > Math.abs(x1[best] - xa[best]))) best = i; });
      return [best, x1];
    };
    const press = async (b, sign) => {
      const x0 = await rest();
      b.scrollIntoView({ block: 'center', inline: 'nearest' }); await sleep(150);
      // One that also moves by itself must answer twice.
      const own0 = undoOwn ? own() : null;
      let [best, x1] = await hit(b);
      // No box scrolled, yet a box's own style changed: the arrow belongs to a carousel that the site moves itself
      // (a transform written on the list), which is the gallery recorder's to walk. The press is undone here, with
      // the back arrow beside it, so the page is not left a step in: a blog summary carousel was saved on its second
      // set of cards, where that site's own styles draw none at all (2026-12-28). PRESERVE_OFF=arrowOwnUndo
      if (best < 0 && own0) {
        await sleep(700);
        if (own() !== own0) {
          const root = b.closest(BLOCK) || document.body, back = [...root.querySelectorAll('*')].filter((x) => x !== b && /prev|back|left/i.test(`${x.getAttribute('class') || ''} ${x.getAttribute('aria-label') || ''}`) && !x.contains(b) && x.getBoundingClientRect().width > 4 && x.getBoundingClientRect().width < 200 && can(x));
          for (const x of back.slice(0, 4)) { const was = own(); x.click(); await sleep(900); if (own() === own0) break; if (own() !== was) break; }
          if (own() !== own0) ownPut(own0);
        }
      }
      if (best >= 0 && autos.includes(best)) { const first = x1[best] - x0[best]; put(boxes[best], x0[best]); await sleep(150); const [again, x2] = await hit(b); if (again !== best || Math.sign(x2[best] - x0[best]) !== Math.sign(first)) { if (again >= 0) put(boxes[again], x0[again]); return false; } x1 = x2; }
      if (best < 0) return false;
      const e = boxes[best], dx = x1[best] - x0[best];
      if (sign && Math.sign(dx) !== sign) { put(e, x0[best]); return false; }
      found.push({ box: best, button: +b.getAttribute('data-pv-scb'), name: `${b.getAttribute('class') || ''} ${b.getAttribute('aria-label') || ''}`.slice(0, 200), ...(getComputedStyle(e).direction === 'rtl' ? { rtl: 1 } : {}), dx: Math.round(dx * 10) / 10, w: e.clientWidth, step: Math.round(stepOf(e) * 10) / 10, end: e.scrollLeft >= e.scrollWidth - e.clientWidth - 2 || e.scrollLeft <= 1 });
      return true;
    };
    try {
      // Forward arrows first: every box rests at its start, where a back arrow has nothing to do.
      for (const b of btns) {
        if (!can(b)) continue; if (!await press(b, 0)) continue;
        const f = found[found.length - 1], e = boxes[f.box];
        // A press that took the row from its start straight to its far end is pressed once more there. Back at the
        // start: the row goes round. A step back from the end: the row goes round and this is its back arrow, which
        // went round the start (Horizon's product pictures; saved as a jump of four forward, the copy's back arrow
        // went nowhere after one press, and the forward one was never found: both stores held for lost arrows).
        if (f.dx > 0 && e.scrollLeft - f.dx <= 1 && e.scrollLeft >= e.scrollWidth - e.clientWidth - 2 && !autos.includes(f.box) && can(b)) {
          const xa = e.scrollLeft, [again, x2] = await hit(b);
          if (again === f.box && x2[f.box] <= 1) f.loop = true;
          else if (again === f.box && x2[f.box] < xa - 8) { f.loop = true; f.dx = Math.round((x2[f.box] - xa) * 10) / 10; f.end = false; }
          else if (again >= 0) put(boxes[again], home[again]);
        }
        put(e, home[f.box]); await sleep(150);
      }
      // Then the back arrows: each box that has a forward arrow is moved on by it, and the rest are pressed there.
      const fwd = new Map(); for (const f of found) if (f.dx > 0 && !fwd.has(f.box)) fwd.set(f.box, f);
      const left = btns.filter((b) => !found.some((f) => f.button === +b.getAttribute('data-pv-scb')));
      const byNo = (n) => btns.find((b) => +b.getAttribute('data-pv-scb') === n);
      for (const [box, f] of fwd) {
        byNo(f.button).click(); await sleep(180); await rest();
        if (Math.abs(boxes[box].scrollLeft - home[box]) < 8) continue;
        const there = boxes[box].scrollLeft;
        for (const b of [...left]) {
          if (!can(b)) continue;
          if (await press(b, -1)) { left.splice(left.indexOf(b), 1); put(boxes[box], there); await sleep(150); }
          else if (Math.abs(boxes[box].scrollLeft - there) > 8) { put(boxes[box], there); await sleep(150); }
        }
        // On its way, then at its end, then home again.
        const mine = found.filter((x) => x.box === box).map((x) => byNo(x.button));
        const e = boxes[box], mid = Math.min(there, Math.max(8, (e.scrollWidth - e.clientWidth) / 2));
        put(e, mid); await sleep(350); for (const b of mine) looks.get(b).a = look(b);
        put(e, e.scrollWidth - e.clientWidth); await sleep(350); for (const b of mine) looks.get(b).e = look(b);
        put(e, home[box]); await sleep(350);
      }
      for (const f of found) {
        const l = looks.get(byNo(f.button)); if (!l.a || !l.e) continue;
        const st = { s: {}, a: {}, e: {} };
        for (const k of Object.keys(l.s)) if (l.s[k] !== l.a[k] || l.e[k] !== l.a[k]) { st.s[k] = l.s[k]; st.a[k] = l.a[k]; st.e[k] = l.e[k]; }
        if (Object.keys(st.a).length) f.st = st;
      }
    } finally {
      removeEventListener('click', stop, true);
      boxes.forEach((e, i) => { if (Math.abs(e.scrollLeft - home[i]) > 1) put(e, home[i]); });
    }
    return found;
  }, [autos, fromStart, undoOwn]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// How far a press moves, in the copy's terms: a whole number of items where it was one, else a part of the box's width.
export function pressSize({ dx, w, step, end }) {
  const n = step ? dx / step : 0;
  if (step && Math.abs(n) >= 0.9 && Math.abs(n - Math.round(n)) < 0.08) return 'n:' + Math.round(n);
  // Stopped short by the row's end: a press goes a box's width, as far as the row allows.
  if (end && Math.abs(dx) < w * 0.9) return 'f:' + Math.sign(dx);
  return 'f:' + Math.round((dx / (w || 1)) * 1000) / 1000;
}

// An arrow its own name calls "next" that took the row back, or a "previous" that took it on, went round the row's end:
// a row of two messages turning by its own timer stood on its second as "next" was pressed. Both of Steeltown Garage's
// announcement arrows were saved as one step back, and on the first message neither did anything in the copy (phone,
// 2026-12-28; on the desktop both as one step on). Such an arrow goes the way it says, by as much as the row's other
// one or by one item, and the row goes round. Other platforms. PRESERVE_OFF=arrowSides
export function sidesByName(marks) {
  if (!otherPlatform() || ruleOff('arrowSides')) return marks;
  const side = (m) => { const n = /(^|[^a-z])next/i.test(m.name || ''), p = /(^|[^a-z])prev(?!iew)/i.test(m.name || ''); return m.rtl || n === p ? 0 : n ? 1 : -1; };
  const v = (m) => parseFloat(String(m.by).split(':')[1]) || 0;
  return marks.map((m) => {
    const d = side(m); if (!d || Math.sign(v(m)) !== -d) return m;
    const mate = marks.find((o) => o !== m && o.box === m.box && side(o) && Math.sign(v(o)) === side(o));
    const [kind, by] = mate ? [String(mate.by).split(':')[0], Math.abs(v(mate))] : [m.step ? 'n' : 'f', 1];
    return { ...m, by: `${kind}:${d * by}`, loop: true };
  });
}

// Marketing pop-ups (the copy drops them) are out of the way of the presses and the mouse drag while the rows are tried,
// the way they are for the slideshow swipe tests (capture.mjs recordGalleries) and the recorded presses (interact.mjs):
// a sign-up pop-up already marked as one still covered the whole window on Cranks & Coffee, Weingut Fuerst and
// SoccerMaxx, every drag landed on it, and rows that drag with the mouse on the live store were saved as not draggable
// (Shopify round 2, 2026-12-10). Hidden, not removed from the layout, so nothing on the page moves.
// (And everything inside one, as for the recorded presses: an email app's pop-up writes "visibility: visible" on its own
// parts, so with only its pinned holder marked and made unseen the form inside still filled the window and took the
// mouse. Every drag try on Vino Disco's product pictures landed on it and the copy's pictures could not be dragged
// where the live store's can (drag-lost, 2026-12-26; the holder alone is marked since the app's forms in the page stay).
// Other platforms. PRESERVE_OFF=passHidesInside)
export async function recordScrollers(page, opts = {}) {
  await page.evaluate((sel) => { const st = document.createElement('style'); st.id = 'pv-scroll-pass'; st.textContent = sel + '{visibility:hidden!important;pointer-events:none!important}'; document.head.appendChild(st); }, (otherPlatform() && !ruleOff('passHidesInside') ? OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']) : OVERLAY_SELECTORS).join(',')).catch(() => {});
  try { return await recordScrollersIn(page, opts); } finally { await page.evaluate(() => document.getElementById('pv-scroll-pass')?.remove()).catch(() => {}); }
}
// A row is left where the recorder found it. A theme that moves a product card's own picture row on by one as the
// pointer comes onto the card, and back by one as it leaves, counts from where the row stands: our drag put the row
// back at its first picture while the pointer was still on the card, the pointer's leaving then took it "back" from
// the first picture round to the last, and there it stayed. The hover recorded later began from the wrong picture,
// and Vino Disco's copy showed a card's last picture under the pointer and its second after it left (Shopify round
// 5, 2026-12-26). With the pointer away and the theme's own answer over, each row that is not on a timer goes back
// to where it stood when the recorder began. PRESERVE_OFF=rowsBackHome
async function rowsHome(page, autos = []) {
  await sleep(450);
  await page.evaluate((autos) => { for (const e of document.querySelectorAll('[data-pv-scq]')) {
    if (e.__pvScq0 == null || autos.includes(+e.getAttribute('data-pv-scq')) || Math.abs(e.scrollLeft - e.__pvScq0) <= 4) continue;
    const sb = e.style.scrollBehavior, sn = e.style.scrollSnapType; e.style.scrollBehavior = 'auto'; e.style.scrollSnapType = 'none'; e.scrollLeft = e.__pvScq0; e.style.scrollBehavior = sb; e.style.scrollSnapType = sn; } }, autos).catch(() => {});
  await sleep(150);
}
async function recordScrollersIn(page, { max = 14, watchMs = 6500, drag = true, cur = false } = {}) {
  const backHome = otherPlatform() && !ruleOff('rowsBackHome'); let autoIds = [];
  const res = { boxes: 0, arrows: 0, drag: 0, auto: 0 };
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  try {
    const n = await page.evaluate(findScrollers, [max, otherPlatform() && !ruleOff('arrowNames'), otherPlatform() && !ruleOff('lowRows')]);
    res.boxes = n.boxes; if (!n.boxes) return res;
    // Moving by themselves: every box watched at once from the top of the page (a hero slideshow), untouched.
    await page.evaluate(() => scrollTo(0, 0)); await sleep(300);
    // On other platforms a row that moved once in the watch is watched for up to 9.5 s more, and a row with a known
    // rhythm is then tried with the pointer resting on it, and a first move is waited for up to 9.8 s, not 3.5: Tilezone's hero (Dawn slideshow) changes every 5 s and
    // waits while pointed at. One move in 6.5 s read as "every 2 s" (the floor), and the copy's hero kept changing
    // under the pointer, also right after its arrow was pressed, where the live one stays (control-moves-differently;
    // Shopify held-back stores, 2026-12-23). Not Squarespace until a site check. PRESERVE_OFF=rowSecondMove,rowHoverHold
    const more = otherPlatform() && !ruleOff('rowSecondMove');
    if (more) await page.mouse.move(-1, -1).catch(() => {});
    const auto = await page.evaluate(async ([ms, watchHere, moreMs, wrapToo]) => {
      // (By their numbers, not by where they stand in the page: a low announcement row is numbered after the others and
      // stands above them, and Steeltown Garage's product row was given the bar's rhythm: the copy moved it on every
      // eight seconds, the live row never moves; Shopify, 2026-12-28.)
      const boxes = [...document.querySelectorAll('[data-pv-scq]')].sort((a, b) => a.getAttribute('data-pv-scq') - b.getAttribute('data-pv-scq')), t0 = performance.now(), seen = boxes.map(() => []);
      let last = boxes.map((e) => e.scrollLeft), moving = boxes.map(() => false);
      // How each row's items are named while it rests, for the name of the item it stands on (see "here" below): a
      // site that moves the row on its own timer gives the name by its own count, not by where the row has scrolled.
      // Read once, shortly after the row has come to rest: a name given to the slide about to leave, a moment before
      // the next move, is not the name of the slide that shows.
      const items = boxes.map((e) => { let p = e; for (let d = 0; d < 3 && p.children.length === 1; d++) p = p.children[0]; const k = [...p.children].filter((c) => c.getBoundingClientRect().width > 8); return k.length >= 2 && k.length <= 40 ? k : null; });
      const look = (i) => { const e = boxes[i], K = items[i], l = e.getBoundingClientRect().left; let b = 0, bd = Infinity; K.forEach((c, j) => { const d = Math.abs(c.getBoundingClientRect().left - l); if (d < bd) { bd = d; b = j; } }); return { at: b, cls: K.map((c) => String(c.getAttribute('class') || '')), att: K.map(AT) }; };
      const AT = (c) => { const o = {}; for (const a of c.attributes) { if (a.name === 'class' || a.name === 'style' || a.name === 'id' || /^data-(pv|preserve)-/.test(a.name) || a.value.length > 24) continue; o[a.name] = a.value; } return o; }, flips = (a0, a1, b0, b1) => { const t = []; for (const n of new Set([...Object.keys(a0), ...Object.keys(a1)])) { const on = a0[n] ?? null, off = a1[n] ?? null; if (on !== off && (b0[n] ?? null) === off && (b1[n] ?? null) === on) t.push([n, on, off]); } return t.length <= 4 ? t : []; };
      const rests = boxes.map(() => []), still = boxes.map(() => 0), now = boxes.map(() => null);
      // A row that has moved once is watched on until it moves again (to moreMs in all): its rhythm is the time
      // between two moves, and one move alone says only when the watching began.
      // The move back from the last item to the first counts as one of the two (wrapToo): a watch that began on the
      // last slide saw only that move, stopped there, and the row was saved as one that does not play (Tilezone's
      // hero on phones, Shopify working set, 2026-12-25). PRESERVE_OFF=rowWrapCounts
      const once = () => seen.some((s) => { const f = s.filter((m) => m.length === 3 && (wrapToo ? Math.abs(m[2] - m[1]) : m[2] - m[1]) > 8); return f.length === 1 || (f.length === 0 && s.some((m) => m.length === 2)); });
      const none = () => seen.every((s) => !s.length);
      while (performance.now() - t0 < ms || (performance.now() - t0 < moreMs && once()) || (moreMs && performance.now() - t0 < 9800 && none())) {
        await new Promise((r) => setTimeout(r, 100));
        boxes.forEach((e, i) => { const x = e.scrollLeft, m = Math.abs(x - last[i]) > 0.5; if (m && !moving[i]) seen[i].push([performance.now() - t0, last[i]]); if (!m && moving[i]) seen[i][seen[i].length - 1].push(x); moving[i] = m; last[i] = x;
          if (!watchHere || !items[i]) return;
          if (m) { if (now[i]) { rests[i].push(now[i]); now[i] = null; } still[i] = 0; } else if (++still[i] === 4) now[i] = look(i); });
        if (performance.now() - t0 > (moreMs ? 9800 : 3500) && none()) break;
      }
      const hereOf = (i) => { const R = now[i] ? [...rests[i], now[i]] : rests[i]; for (let k = 1; k < R.length; k++) { const a = R[k - 1], b = R[k]; if (a.at === b.at) continue;
          const T = (c) => new Set(c.split(/\s+/).filter(Boolean)), a0 = T(a.cls[a.at]), a1 = T(b.cls[a.at]), b0 = T(a.cls[b.at]), b1 = T(b.cls[b.at]);
          const t = [...a0].filter((c) => !a1.has(c) && b1.has(c) && !b0.has(c)); if (t.length && t.length <= 4) return t; } return null; };
      const hereAOf = (i) => { const R = now[i] ? [...rests[i], now[i]] : rests[i]; for (let k = 1; k < R.length; k++) { const a = R[k - 1], b = R[k]; if (a.at === b.at) continue; const t = flips(a.att[a.at], b.att[a.at], a.att[b.at], b.att[b.at]); if (t.length) return t; } return null; };
      const step = (e) => { let p = e; for (let d = 0; d < 3 && p.children.length === 1; d++) p = p.children[0]; const k = [...p.children].filter((c) => c.getBoundingClientRect().width > 8); if (k.length < 2) return 0; const d = k[1].getBoundingClientRect().left - k[0].getBoundingClientRect().left; return d > 8 ? d : 0; };
      return boxes.map((e, i) => ({ moves: seen[i].filter((m) => m.length === 3).map(([t, a, b]) => [Math.round(t), Math.round((b - a) * 10) / 10]), w: e.clientWidth, step: step(e), here: watchHere && items[i] ? hereOf(i) : null, hereA: watchHere === 2 && items[i] ? hereAOf(i) : null }));
    }, [watchMs, cur, more ? watchMs + 9500 : 0, more && !ruleOff('rowWrapCounts')]).catch(() => []);
    if (process.env.PV_DEBUG_ROWS) console.error('row moves', JSON.stringify(auto.map((a) => a.moves)));
    const autos = new Map();
    auto.forEach((a, i) => {
      const fw = a.moves.filter(([, d]) => d > 8); if (!fw.length) return;
      // Its rhythm: the time between two moves, else how long the first one took to come (never under two seconds).
      // With the move back to the first item among them, the rhythm is the time between any two moves in a row.
      const mv = more && !ruleOff('rowWrapCounts') ? a.moves.filter(([, d]) => Math.abs(d) > 8) : fw;
      const ms = mv.length >= 2 ? mv[1][0] - mv[0][0] : fw[0][0];
      autos.set(i, { ...(mv.length >= 2 ? { two: 1 } : {}), auto: Math.max(2000, Math.round(ms / 250) * 250), autoBy: pressSize({ dx: fw[0][1], w: a.w, step: a.step, end: false }), ...(a.here ? { cur: a.here } : {}), ...(a.hereA ? { curA: a.hereA } : {}) });
    });
    // Does it wait while the pointer rests on it? Only where two moves gave its rhythm, and the row is in the window.
    for (const [i, a] of autos) {
      const two = a.two; delete a.two;
      if (!two || !otherPlatform() || ruleOff('rowHoverHold')) continue;
      const at = () => page.evaluate((i) => { const e = document.querySelector(`[data-pv-scq="${i}"]`); if (!e) return null; const b = e.getBoundingClientRect(), h = Math.min(b.bottom, innerHeight) - Math.max(b.top, 0); return b.width > 40 && h > 20 ? { x: b.left + b.width / 2, y: Math.max(b.top, 0) + h / 2, l: e.scrollLeft } : null; }, i).catch(() => null);
      const r = await at(); if (!r) continue;
      await page.mouse.move(r.x, r.y, { steps: 4 }).catch(() => {}); await sleep(700);
      const r0 = await at(); let moved = !r0;
      for (const t0 = Date.now(); !moved && Date.now() - t0 < Math.min(11000, a.auto * 1.7 + 500);) { await sleep(200); const r1 = await at(); if (!r1 || Math.abs(r1.l - r0.l) > 8) moved = true; }
      await page.mouse.move(-1, -1).catch(() => {});
      if (!moved) a.hold = 1;
    }
    autoIds = [...autos.keys()];
    const found = await pressArrows(page, [...autos.keys()], otherPlatform() && !ruleOff('rowsFromStart'));
    if (found.error) { res.error = found.error; }
    // Pulled along with the mouse held down (a real pointer: only the site's own code makes a mouse scroll a box).
    const drags = new Set();
    // Tried at up to three heights: where the pointer lands on a picture or a link, the browser's own "drag this
    // picture away" can take the mouse before the site's code sees it (Spence's product row, read both ways on two runs).
    // One that also moves by itself must follow the mouse twice (a move of its own can fall inside one pull).
    for (let i = 0, hits = 0; drag && i < n.boxes; i++, hits = 0) for (const fy of [0.5, 0.15, 0.88]) {
      const at = await page.evaluate(async ([i, fy]) => {
        const e = document.querySelector(`[data-pv-scq="${i}"]`); if (!e) return null;
        e.scrollIntoView({ block: 'center', inline: 'nearest' }); await new Promise((r) => setTimeout(r, 350));
        const r = e.getBoundingClientRect(), x1 = Math.max(0, r.left), x2 = Math.min(innerWidth, r.right), y = Math.min(innerHeight - 5, Math.max(5, r.top + r.height * fy));
        const a = { x: x1 + (x2 - x1) * 0.7, y }, b = { x: x1 + (x2 - x1) * 0.3, y };
        const top = document.elementFromPoint(a.x, a.y); if (!top || !e.contains(top)) return null;
        // (Until the mouse is up again, not for a set time: on a busy machine a pull took 3.0 s against the 2.5 this
        // waited, its click landed on a photo and the shop's product window stayed open over the whole page, every
        // step after it recorded under it; Hikeep, Shopify working set, 2026-12-29.)
        const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); }; addEventListener('click', stop, { capture: true });
        window.__pvPullEnd = () => removeEventListener('click', stop, { capture: true });
        return { a, b, x: e.scrollLeft };
      }, [i, fy]).catch(() => null);
      if (!at) continue;
      await page.mouse.move(at.a.x, at.a.y); await page.mouse.down();
      await page.mouse.move(at.b.x, at.b.y, { steps: 10 }); await sleep(120);
      const x = await page.evaluate((i) => document.querySelector(`[data-pv-scq="${i}"]`).scrollLeft, i).catch(() => at.x);
      await page.mouse.move(at.a.x, at.a.y, { steps: 6 }); await page.mouse.up(); await sleep(350);
      await page.evaluate(() => window.__pvPullEnd?.()).catch(() => {});
      await page.evaluate(([i, x]) => { const e = document.querySelector(`[data-pv-scq="${i}"]`); const sb = e.style.scrollBehavior, sn = e.style.scrollSnapType; e.style.scrollBehavior = 'auto'; e.style.scrollSnapType = 'none'; e.scrollLeft = x; e.style.scrollBehavior = sb; e.style.scrollSnapType = sn; }, [i, at.x]).catch(() => {});
      if (x - at.x > 20 && ++hits >= (autos.has(i) ? 2 : 1)) { drags.add(i); break; }
    }
    // (Off the page where the pointer may rest there, lib.mjs parkPointer: the window's corner is over a site's top bar,
    // and Kidznbaby's phone bar, pointed at from here on, stayed pinned at every depth: the recorder of what the bar does
    // on scroll saw no change and the copy's bar scrolled away, three copies running, Shopify round 5, 2026-12-26.)
    await parkPointer(page, 0, 0);
    if (backHome) await rowsHome(page, [...autos.keys()]);
    const arrows = Array.isArray(found) ? found : [];
    res.arrows = arrows.length; res.drag = drags.size; res.auto = autos.size;
    // The class name the site gives the item its row stands on (a slideshow whose slides sit side by side in a
    // scrolling box, each one's picture see-through until its slide is "is-active": our player scrolled Opro
    // Mouthguards' hero from slide to slide and the picture stayed the one saved, the other slide an empty band;
    // Shopify held-back stores, 2026-12-22). Each row that gets a player is moved on by one item and read again: a name
    // the item left has lost and the item reached has gained is the row's "here" name. Not on Squarespace until a
    // site check.
    const marked = [...new Set([...arrows.map((f) => f.box), ...drags, ...autos.keys()])];
    // And the number beside the row that says where it stands ("1 / 3" between the two arrows, the way Shopify's own
    // free themes write it): one that read the item's place before the move and the next one's after it. The copy's
    // stayed as it was saved, or was taken for a figure that counts up once (Finishedge's hero went 1 to 2 and stood
    // still while its slides went round; Puntaloca, Milu; set 3, 2026-12-30).
    const curs = !cur ? [] : await page.evaluate(async ([ids, attrs, nums]) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
      const put = (e, x) => { const sb = e.style.scrollBehavior, sn = e.style.scrollSnapType; e.style.scrollBehavior = 'auto'; e.style.scrollSnapType = 'none'; e.scrollLeft = x; e.style.scrollBehavior = sb; e.style.scrollSnapType = sn; };
      for (const i of ids) {
        const e = document.querySelector(`[data-pv-scq="${i}"]`); if (!e) continue;
        let p = e; for (let d = 0; d < 3 && p.children.length === 1; d++) p = p.children[0];
        const K = [...p.children].filter((c) => c.getBoundingClientRect().width > 8); if (K.length < 2 || K.length > 40) continue;
        const at = () => { const l = e.getBoundingClientRect().left; let b = 0, bd = Infinity; K.forEach((c, j) => { const d = Math.abs(c.getBoundingClientRect().left - l); if (d < bd) { bd = d; b = j; } }); return b; };
        const cls = () => K.map((c) => new Set(String(c.getAttribute('class') || '').split(/\s+/).filter(Boolean)));
        const AT = (c) => { const o = {}; for (const a of c.attributes) { if (a.name === 'class' || a.name === 'style' || a.name === 'id' || /^data-(pv|preserve)-/.test(a.name) || a.value.length > 24) continue; o[a.name] = a.value; } return o; }, flips = (a0, a1, b0, b1) => { const t = []; for (const n of new Set([...Object.keys(a0), ...Object.keys(a1)])) { const on = a0[n] ?? null, off = a1[n] ?? null; if (on !== off && (b0[n] ?? null) === off && (b1[n] ?? null) === on) t.push([n, on, off]); } return t.length <= 4 ? t : []; };
        const A0 = K.map(AT);
        const said = (x) => { const m = x.textContent.match(/^\s*(\d{1,2})(\s*(\/|of|–|-)\s*\d{1,2})?\s*$/i); return m ? +m[1] : -1; };
        const near = []; if (nums) for (let a = e.parentElement, d = 0; a && a !== document.body && d < 4 && !near.length; a = a.parentElement, d++) for (const x of a.querySelectorAll('*')) if (!x.childElementCount && !e.contains(x) && !x.closest('button,a,svg,script,style') && said(x) === at() + 1) near.push(x);
        const home = e.scrollLeft, i0 = at(), C0 = cls(), j = i0 + 1 < K.length ? i0 + 1 : i0 - 1;
        put(e, home + K[j].getBoundingClientRect().left - K[i0].getBoundingClientRect().left); await wait(700);
        const i1 = at(), C1 = cls(), A1 = K.map(AT), tells = i1 === i0 ? [] : near.filter((x) => x.isConnected && said(x) === i1 + 1);
        for (const x of tells) x.setAttribute('data-pv-scr-nq', i);
        put(e, home); await wait(450);
        if (i1 === i0) continue;
        const t = [...C0[i0]].filter((c) => !C1[i0].has(c) && C1[i1].has(c) && !C0[i1].has(c)), ta = attrs ? flips(A0[i0], A1[i0], A0[i1], A1[i1]) : [];
        if ((t.length && t.length <= 4) || ta.length) out.push([i, t.length <= 4 ? t : [], ta]);
      }
      return out;
    }, [marked, cur === 2, !ruleOff('rowNumber')]).catch(() => []);
    const marks = sidesByName(arrows.map((f) => ({ ...f, by: pressSize(f) })));
    res.list = await page.evaluate(([marks, drags, autos, curs]) => {
      const out = []; let id = 0;
      const boxes = [...document.querySelectorAll('[data-pv-scq]')];
      boxes.forEach((e) => {
        const i = +e.getAttribute('data-pv-scq'), mine = marks.filter((m) => m.box === i), a = autos.find(([k]) => k === i);
        if (!mine.length && !drags.includes(i) && !a) return;
        // A box that hides what overflows (the theme moved it itself): in the copy a finger scrolls it as a scrolling box.
        const cfg = { id }; if (getComputedStyle(e).overflowX === 'hidden') cfg.clip = 1; if (drags.includes(i)) cfg.drag = 1; if (mine.some((m) => m.loop)) cfg.loop = 1; if (a) Object.assign(cfg, a[1]); { const c = curs.find(([k]) => k === i); if (c && !cfg.cur && c[1].length) cfg.cur = c[1]; if (c && !cfg.curA && c[2] && c[2].length) cfg.curA = c[2]; }
        e.setAttribute('data-pv-scr', JSON.stringify(cfg));
        let p = e; for (let d = 0; d < 3 && p.children.length === 1; d++) p = p.children[0];
        if (p !== e) p.setAttribute('data-pv-scr-items', id);
        for (const x of document.querySelectorAll(`[data-pv-scr-nq="${i}"]`)) { x.setAttribute('data-pv-scr-n', id); x.removeAttribute('data-pv-scr-nq'); }
        for (const m of mine) { const b = document.querySelector(`[data-pv-scb="${m.button}"]`); if (!b) continue; b.setAttribute('data-pv-scr-by', id + ':' + m.by); if (m.st) b.setAttribute('data-pv-scr-st', JSON.stringify(m.st)); }
        out.push({ ...cfg, kind: e.tagName.toLowerCase() + '.' + (e.getAttribute('class') || '').trim().split(/\s+/)[0], arrows: mine.map((m) => m.by) });
        id++;
      });
      return out;
    }, [marks, [...drags], [...autos], curs]).catch(() => []);
  } finally {
    if (backHome) { await parkPointer(page, 0, 0); await rowsHome(page, autoIds); }
    await page.evaluate((y) => { for (const e of document.querySelectorAll('[data-pv-scq],[data-pv-scb]')) { e.removeAttribute('data-pv-scq'); e.removeAttribute('data-pv-scb'); } for (const e of document.querySelectorAll('[data-pv-scr-nq]')) e.removeAttribute('data-pv-scr-nq'); scrollTo(0, y); }, y0).catch(() => {});
  }
  return res;
}

// For the check: which arrows scroll a row, on the live page or on the copy. { <part>: presses that moved a row }.
export async function probeScrollArrows(page, { max = 14 } = {}) {
  const n = await page.evaluate(findScrollers, [max, otherPlatform() && !ruleOff('arrowNames'), otherPlatform() && !ruleOff('lowRows')]).catch(() => null);
  if (!n || !n.boxes || !n.buttons) return {};
  const where = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pv-scq]')].map((e) => [e.getAttribute('data-pv-scq'), window.__preserveAnchor ? window.__preserveAnchor(e) : { blockId: 'page' }]))).catch(() => ({}));
  const found = await pressArrows(page);
  await page.evaluate(() => { for (const e of document.querySelectorAll('[data-pv-scq],[data-pv-scb]')) { e.removeAttribute('data-pv-scq'); e.removeAttribute('data-pv-scb'); } }).catch(() => {});
  const out = {};
  for (const f of Array.isArray(found) ? found : []) { const at = where[f.box]; if (!at) continue; const o = (out[at.blockId] ||= { n: 0, at }); o.n++; }
  return out;
}

// The copy's player. Arrows scroll their row the way the browser does (smoothly, to its snap points); a held mouse pulls
// a row the site let visitors pull; a row that moved by itself keeps its rhythm and goes back to its start from its end
// (still while our own tools read the copy, and for visitors who ask for less motion). A pulled row is let go onto
// the row's own stops where only some of its items are stops (the first of each group).
export const SCROLLER_SCRIPT = `<script id="preserve-scrollers">(function(){
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
[].forEach.call(document.querySelectorAll('[data-pv-scr]'),function(s){var c;try{c=JSON.parse(s.getAttribute('data-pv-scr'))}catch(e){return}
var holder=document.querySelector('[data-pv-scr-items="'+c.id+'"]')||s,tgt=null,tt=null,held=null,pulled=false;
if(c.clip&&window.matchMedia&&matchMedia('(pointer: coarse)').matches){s.style.setProperty('overflow-x','auto','important');s.style.setProperty('scrollbar-width','none')}
function max(){return Math.max(0,s.scrollWidth-s.clientWidth)}
function step(){var k=[].filter.call(holder.children,function(e){return e.getBoundingClientRect().width>8});if(k.length<2)return s.clientWidth;var d=k[1].getBoundingClientRect().left-k[0].getBoundingClientRect().left;return d>8?d:s.clientWidth}
function size(by){var p=String(by).split(':'),v=parseFloat(p[1])||0;return p[0]==='n'?v*step():v*s.clientWidth}
function to(x){x=Math.max(0,Math.min(max(),x));tgt=x;clearTimeout(tt);tt=setTimeout(function(){tgt=null},700);
try{s.scrollTo({left:x,behavior:reduce||window.__pvStill?'auto':'smooth'})}catch(e){s.scrollLeft=x}}
function go(by){var x=tgt!==null?tgt:s.scrollLeft,d=size(by),m=max();if(c.loop&&d>0&&x>=m-2)return to(0);if(c.loop&&d<0&&x<=2)return to(m);to(x+d)}
var btns=[].filter.call(document.querySelectorAll('[data-pv-scr-by]'),function(b){return b.getAttribute('data-pv-scr-by').split(':')[0]===String(c.id)});
function byOf(b){var v=b.getAttribute('data-pv-scr-by');return v.slice(v.indexOf(':')+1)}
var sts=btns.map(function(b){try{return JSON.parse(b.getAttribute('data-pv-scr-st')||'null')}catch(e){return null}});
function ends(){var x=tgt!==null?tgt:s.scrollLeft,m=max(),w=m<=1||x<=1?'s':x>=m-1?'e':'a';btns.forEach(function(b,i){var o=sts[i]&&sts[i][w];if(!o)return;
for(var k in o){if(k==='disabled')b.disabled=!!o[k];else if(k==='aria-disabled'){if(o[k])b.setAttribute(k,o[k]);else b.removeAttribute(k)}else b.style.setProperty(k,o[k],'important')}})}
btns.forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();e.stopImmediatePropagation();go(byOf(b));ends();auto()},true)});
var says=document.querySelectorAll('[data-pv-scr-n="'+c.id+'"]');
function here(){if(!c.cur&&!c.curA&&!says.length)return;var k=[].filter.call(holder.children,function(e){return e.getBoundingClientRect().width>8});if(k.length<2)return;var l=s.getBoundingClientRect().left,b=0,bd=Infinity;
k.forEach(function(e,i){var d=Math.abs(e.getBoundingClientRect().left-l);if(d<bd){bd=d;b=i}});[].forEach.call(says,function(e){var t=e.textContent,u=t.replace(/[0-9]+/,function(m){var v=String(b+1);while(v.length<m.length&&m.charAt(0)==='0')v='0'+v;return v});if(u!==t)e.textContent=u});k.forEach(function(e,i){(c.cur||[]).forEach(function(n){if(e.classList.contains(n)!==(i===b))e.classList.toggle(n,i===b)});(c.curA||[]).forEach(function(a){var v=i===b?a[1]:a[2];if(v===null){if(e.hasAttribute(a[0]))e.removeAttribute(a[0])}else if(e.getAttribute(a[0])!==v)e.setAttribute(a[0],v)})})}
var st;s.addEventListener('scroll',function(){here();clearTimeout(st);st=setTimeout(ends,80)},{passive:true});
addEventListener('load',ends);addEventListener('resize',ends);ends();here();
var timer=null,over=false;function auto(){clearTimeout(timer);if(!c.auto||reduce||window.__pvStill||over)return;
timer=setTimeout(function tick(){if(!document.hidden&&!held&&!window.__pvStill){if(s.scrollLeft>=max()-2)to(0);else go(c.autoBy||'f:1')}timer=setTimeout(tick,c.auto)},c.auto)}
auto();
if(c.hold){var zone=s;btns.forEach(function(b){while(zone&&!zone.contains(b))zone=zone.parentElement});zone=zone&&zone!==document.body&&zone!==document.documentElement?zone:s;
zone.addEventListener('mouseenter',function(){over=true;clearTimeout(timer)});zone.addEventListener('mouseleave',function(){over=false;auto()})}
if(c.drag){s.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse'||e.button)return;held={x:e.clientX,y:e.clientY,at:s.scrollLeft,on:false};pulled=false},true);
addEventListener('pointermove',function(e){if(!held)return;var dx=e.clientX-held.x;
if(!held.on){if(Math.abs(dx)<6)return;if(Math.abs(e.clientY-held.y)>Math.abs(dx)){held=null;return}held.on=true;pulled=true;held.snap=s.style.scrollSnapType;held.beh=s.style.scrollBehavior;s.style.scrollSnapType='none';s.style.scrollBehavior='auto';clearTimeout(timer)}
s.scrollLeft=held.at-dx},true);
var up=function(){if(!held)return;var h=held;held=null;if(!h.on)return;
var k=[].filter.call(holder.children,function(e){return e.getBoundingClientRect().width>8}),x=s.scrollLeft,best=x,bd=1e9,l0=s.getBoundingClientRect().left;
var sn=k.filter(function(e){return getComputedStyle(e).scrollSnapAlign.split(' ').pop()!=='none'});if(sn.length&&sn.length<k.length)k=sn;
var dir=x-h.at>40?1:h.at-x>40?-1:0;
if(x<max()-2)k.forEach(function(e){var p=x+e.getBoundingClientRect().left-l0-(parseFloat(getComputedStyle(s).scrollPaddingLeft)||0);if(dir&&(p-h.at)*dir<2)return;if(Math.abs(p-x)<bd){bd=Math.abs(p-x);best=p}});
s.style.scrollBehavior=h.beh;to(best);setTimeout(function(){s.style.scrollSnapType=h.snap},reduce?0:450);auto()};
addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);
s.addEventListener('click',function(e){if(pulled){e.preventDefault();e.stopImmediatePropagation();pulled=false}},true);
s.addEventListener('dragstart',function(e){e.preventDefault()},true)}
})})();</script>`;
