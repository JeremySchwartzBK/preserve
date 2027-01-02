// A row of cards that only holds the cards near the one in front: a popular reviews add-on draws each card as it comes
// near and empties it again once it is past, and adds further cards while the visitor goes along. Saved as it stood, the
// copy's row had empty cards, and one press of its arrow, kept as a recorded press, drew some of them twice
// (2027-01-01, two sites of the cause list). Here the row is walked once to its end on the live page, before any recorder
// presses anything, and what each card held at its fullest is remembered; it goes back to its first card, and just before
// the page is saved the cards that stand emptier than they were get that back (window.__pvFillSlides). Our slider then
// moves the row like any other (build.mjs), so its arrows are left out of the recorded presses (window.__pvRowArrows,
// interact.mjs). By how the row behaves, never by the add-on's name: a running Swiper row that does not go round, and has
// an empty card beside full ones or cards a framework draws. PRESERVE_OFF=lazySlides
import { ruleOff } from './rules.mjs';

const WALK = async ({ max, wait }) => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  // (A picture counts for more once it has come: a card can keep its portrait see-through until then.)
  const pics = (e) => [...e.querySelectorAll('img')], come = (i) => i.complete && i.naturalWidth > 0;
  const full = (e) => e.textContent.trim().length + 40 * e.querySelectorAll('img,video,picture,iframe').length + 40 * pics(e).filter(come).length;
  const rows = [], out = [], arrows = window.__pvRowArrows = new WeakSet();
  for (const el of document.querySelectorAll('.swiper,.swiper-container,.swiper-initialized,.swiper-container-initialized')) {
    const w = el.swiper, p = w && w.params; if (!p || !w.slides || w.slides.length < 3 || p.loop || (p.virtual && p.virtual.enabled) || typeof w.slideNext !== 'function') continue;
    const S = () => [...w.slides], drawn = (e) => Object.keys(e).some((k) => k.startsWith('__react'));
    const sizes = S().map(full); if (!sizes.some((n) => n > 20) || !(sizes.some((n) => !n) || S().every(drawn))) continue;
    const at = w.activeIndex, best = [], n0 = S().length;
    const look = () => S().forEach((e, i) => { const n = full(e); if (n && n >= (best[i] ? best[i].n : 0)) best[i] = { n, html: e.innerHTML }; });
    const ready = async () => { const L = S().flatMap(pics); for (const i of L) if (i.loading === 'lazy') i.loading = 'eager'; for (let t = 0; t < 15 && L.some((i) => i.isConnected && !i.complete); t++) await nap(100); await nap(80); };
    await ready(); look();
    for (let k = 0, still = 0; k < max && still < 2; k++) { const a = w.activeIndex; w.slideNext(0); await nap(wait); await ready(); look(); still = w.activeIndex === a ? still + 1 : 0; }
    w.slideTo(at, 0); await nap(wait * 2); look();
    rows.push({ w, best }); out.push({ cards: S().length, first: n0, held: best.filter((b) => b && b.n).length });
    for (let a = el, k = 0; a && k < 5 && a !== document.body; a = a.parentElement, k++) {
      if (a !== el && a.querySelectorAll('.swiper-initialized,.swiper-container-initialized').length > 1) break;
      for (const b of a.querySelectorAll('button,[role="button"]')) if (/\b(next|prev(ious)?)\b/i.test(b.getAttribute('aria-label') || '') && !S().some((s) => s.contains(b))) arrows.add(b);
    }
  }
  // (The add-on can start its row afresh when the window changes, with its first few cards only: those it had added by
  // the end of the walk are put back behind them.)
  window.__pvFillSlides = () => { let n = 0; for (const { w, best } of rows) {
    const L = [...(w.slides || [])]; L.forEach((e, i) => { const b = best[i]; if (b && full(e) < b.n) { e.innerHTML = b.html; n++; } });
    let last = L[L.length - 1]; if (!last || !last.isConnected) continue;
    for (let i = L.length; i < best.length; i++) { if (!best[i] || !best[i].n) continue; const c = last.cloneNode(false); for (const k of ['swiper-slide-active', 'swiper-slide-next', 'swiper-slide-prev', 'swiper-slide-visible', 'swiper-slide-fully-visible']) c.classList.remove(k); c.removeAttribute('data-pv-at'); c.innerHTML = best[i].html; last.after(c); last = c; n++; } } return n; };
  return out;
};
// -> what was walked: [{cards, first: cards there at first, held: cards something is known of}], or null.
export async function lazySlides(page, { max = 40, wait = 400 } = {}) {
  if (ruleOff('lazySlides')) return null;
  const r = await page.evaluate(WALK, { max, wait });
  return r.length ? r : null;
}
export const fillSlides = (page) => page.evaluate(() => (window.__pvFillSlides ? window.__pvFillSlides() : 0)).catch(() => 0);
