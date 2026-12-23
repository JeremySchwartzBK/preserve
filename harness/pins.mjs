// The person's pinned issues on a refinement (Jeremy, 2026-10-27: refinements follow within minutes of the first
// capture, so they capture the live page again; the person never has to pin the same issue twice).
// The runner writes the open pins to a file and make-copy passes it on as PRESERVE_PINS. With pins, the capture takes
// more care where they point (each pinned block is scrolled to and given time: slideshows, animations, late images),
// and the quality check compares each pinned block with the live page, so each pin can say "looks fixed" or "still
// different" after the round.
import { ruleOff } from './rules.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './lib.mjs';
import { diffPct } from './check.mjs';

export function loadPins() {
  const f = process.env.PRESERVE_PINS;
  if (!f) return [];
  try { return (JSON.parse(fs.readFileSync(f, 'utf8')) || []).filter((p) => p && p.block_id); } catch { return []; }
}
// Every pin, including ones about the page as a whole (our page-wide findings have no block): refinement's own fix
// step (fix-pins.mjs) attempts those too.
export function loadAllPins() {
  const f = process.env.PRESERVE_PINS;
  if (!f) return [];
  try { return (JSON.parse(fs.readFileSync(f, 'utf8')) || []).filter((p) => p && (p.block_id || p.body)); } catch { return []; }
}
// A pin applies to its block on every layout, not just the one it was placed on (Jeremy, 2026-11-13: "a pinned issue on
// one view should be solved for both views"). Phone and desktop are the same page, so the block has the same id on both;
// where a layout hides it, the lookup finds nothing (or nothing visible) and that layout is skipped.
const LAYOUTS = ['desktop', 'mobile'];
const forLayout = (pins) => pins.map((p, i) => ({ ...p, i }));

// Same lookup as the review bridge (platform/worker/src/index.js find()): block ids, el:<selector>, section:<id>.
const FIND = (id) => {
  if (id.indexOf('el:') === 0) return document.querySelector(id.slice(3));
  if (id.indexOf('section:') === 0) return document.querySelector('section[data-section-id="' + id.slice(8) + '"]');
  return document.getElementById(id) || document.querySelector('[data-block-id="' + id + '"]');
};

// Capture: scroll each pinned block into view and wait there, so what the person pointed at has loaded and played.
export async function focusPins(page, prof, pins = loadPins(), wait = 3000) {
  let found = 0;
  for (const p of forLayout(pins)) {
    const ok = await page.evaluate(([find, id]) => { const el = eval(`(${find})`)(id); if (!el) return false; el.scrollIntoView({ block: 'center' }); return true; }, [FIND.toString(), p.block_id]).catch(() => false);
    // The pin's AI pick (ai-pins.mjs) can ask for much more time: something caught before it finished.
    if (ok) { found++; await sleep(p.ai?.action === 'wait-longer' ? Math.max(wait, 9000) : wait); }
  }
  return found;
}

// Pins whose AI pick is "still": mark the block so capture photographs it on the live site and the export shows that
// picture in its place (the same path as widgets that draw in a shadow root, capture.mjs shadowStills).
export async function markPinStills(page, prof, pins = loadPins()) {
  let n = 0;
  for (const p of forLayout(pins).filter((p) => p.ai?.action === 'still')) {
    if (await page.evaluate(([find, id]) => { const el = eval(`(${find})`)(id); if (!el) return false; el.setAttribute('data-preserve-pin-still', ''); return true; }, [FIND.toString(), p.block_id]).catch(() => false)) n++;
  }
  return n;
}

// Pins whose pick is about how a slideshow moves (fix-menu.mjs): after capture has recorded the galleries, change what
// it recorded for the galleries inside the pinned block. add-drag: they follow a drag or swipe even where capture's own
// test on the live page said they don't. play-on-timer: they play by themselves, on their recorded timing or every five
// seconds. Returns how many galleries changed.
export async function applyGalleryFixes(page, prof, pins = loadPins()) {
  let n = 0;
  for (const p of forLayout(pins).filter((p) => ['add-drag', 'play-on-timer'].includes(p.ai?.action))) {
    n += await page.evaluate(([find, id, act]) => {
      const el = eval(`(${find})`)(id); if (!el) return 0;
      const gs = [...el.querySelectorAll('[data-pv-gal]')]; if (el.hasAttribute('data-pv-gal')) gs.push(el);
      let k = 0;
      for (const g of gs) {
        let c; try { c = JSON.parse(g.getAttribute('data-pv-gal')); } catch { continue; }
        if (act === 'add-drag') { if (c.strip) c.strip.drag = true; else c.swipe = 1; }
        else if (!c.auto) c.auto = (c.dt && Math.max(...c.dt)) || 5000;
        g.setAttribute('data-pv-gal', JSON.stringify(c)); k++;
      }
      return k;
    }, [FIND.toString(), p.block_id, p.ai.action]).catch(() => 0);
  }
  return n;
}
// record-longer: the galleries are watched and stepped through for much longer (capture.mjs recordGalleries options).
export const recordLonger = (pins = loadPins()) => pins.some((p) => p.ai?.action === 'record-longer');

// A picture of each pinned block on this page (live or copy), at most 1500 px tall.
export async function shootPins(page, prof, dir, prefix, pins = loadPins()) {
  for (const p of forLayout(pins)) {
    const file = path.join(dir, `${prefix}-pin${p.i}-${prof}.png`);
    fs.rmSync(file, { force: true });
    const box = await page.evaluate(([find, id]) => { const el = eval(`(${find})`)(id); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }, [FIND.toString(), p.block_id]).catch(() => null);
    if (!box || box.w < 4 || box.h < 4) continue;
    await sleep(1500);
    await page.screenshot({ path: file, fullPage: true, clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: Math.min(box.h, 1500) } }).catch(() => {});
  }
}

// One layout's result for one pin, from the two pictures. A block the page varies by itself (self) gets that much more
// leeway.
async function compareOne(dir, i, prof, limitPct, self) {
  const live = path.join(dir, `live-pin${i}-${prof}.png`), copy = path.join(dir, `copy-pin${i}-${prof}.png`);
  if (!fs.existsSync(copy)) return { result: 'not-found' };
  if (!fs.existsSync(live)) return { result: 'no-live-block' };
  const diff = (await diffPct(live, copy, null, [], 1, null, { shift: 40 }))?.pct ?? null;
  const allowed = limitPct + (self[prof]?.fullPage?.pct || 0);
  return { diff, result: diff != null && diff <= allowed ? 'looks-fixed' : 'still-different' };
}

// Each pin's result. The layout it was placed on decides "not found"; it looks fixed only when it looks fixed on every
// layout that shows the block (diff is the worst of them), and "layouts" says how each one came out.
export async function comparePins(dir, limitPct, self = {}, pins = loadPins()) {
  const out = [];
  for (const [i, p] of pins.entries()) {
    const prof = p.layout || 'desktop';
    const base = { block_id: p.block_id, layout: prof, at: p.at, from: p.from || 'person', ...(p.ai ? { ai: p.ai } : {}) };
    const layouts = {};
    for (const l of [prof, ...LAYOUTS.filter((x) => x !== prof)]) layouts[l] = await compareOne(dir, i, l, limitPct, self);
    const own = layouts[prof];
    if (own.result === 'not-found' || own.result === 'no-live-block') { out.push({ ...base, ...own, layouts }); continue; }
    const judged = Object.values(layouts).filter((r) => r.diff !== undefined);
    const diffs = judged.map((r) => r.diff).filter((d) => d != null);
    const diff = judged.some((r) => r.diff == null) ? null : Math.max(...diffs);
    out.push({ ...base, diff, result: judged.every((r) => r.result === 'looks-fixed') ? 'looks-fixed' : 'still-different', layouts });
  }
  return out;
}

// A pin whose own fix this round was checked and kept (fix-pins.mjs: the model compared the copy with the live page and
// said they match, and the pictures got no worse) counts as fixed. Still pictures of a part that changes by itself (a
// slideshow mid-step) differ by chance, so the picture compare alone read every fixed pin on Marine Federal's slideshow
// "still different" (2026-12-03). A movement test that still found the movement broken has the last word.
export function trustCheckedFixes(pins, pinFixes = []) {
  if (!pins?.length || !pinFixes?.length) return pins;
  return pins.map((p) => {
    if ((p.from || 'person') !== 'person' || p.result === 'not-found' || p.result === 'looks-fixed') return p;
    if (p.how === 'tried-movement') return p;
    const f = pinFixes.find((x) => x.block_id === p.block_id && x.at === p.at)?.fixed;
    return f?.kept && f.matches ? { ...p, result: 'looks-fixed', how: 'fix-checked' } : p;
  });
}

// A pin about what a press does (the person's words read as "menu-or-clicks", ai-pins.mjs) is not judged by still
// pictures: the part looked the same as the live page before the round too, so the pictures said "looks fixed" for a
// round that changed nothing (three arrows that all led to one page, 2026-12-23: the fix step wrote "no change was
// made", and the review would have listed the pin as fixed). It counts as fixed only when its own fix was checked
// against the live page and kept, or a movement test tried it.
export function pressesNeedAFix(pins, pinFixes = []) {
  if (!pins?.length || ruleOff('pinPressNeedsFix')) return pins;
  return pins.map((p) => {
    if ((p.from || 'person') !== 'person' || p.result !== 'looks-fixed' || p.how || p.ai?.kind !== 'menu-or-clicks') return p;
    const f = pinFixes.find((x) => x.block_id === p.block_id && x.at === p.at)?.fixed;
    return f?.kept ? p : { ...p, result: 'still-different', how: 'no-change' };
  });
}
