// Product cards whose photo follows the pointer: as the mouse crosses the card the picture strip in it goes to the
// first, second, third photo by where the pointer stands, and back once it leaves. SoccerMaxx's Latest Drops do this
// (a Flickity strip its theme drives; Shopify working set, 2026-12-27); in the copy the cards stood still under the
// pointer, and a drag across one did nothing. Desktop layout, platforms other than Squarespace.
// PRESERVE_OFF=hoverScrub turns the recording off.
//
//   capture  recordHoverScrub(page): crosses each small picture strip once and notes, for twenty places across the
//            card, which way along the strip stands (data-pv-hs on the strip: b = twenty places, d = where a drag to
//            the left leaves it; all as shares of the card's width).
//   copy     HOVER_SCRUB_SCRIPT moves the strip the same way.
import { sleep, otherPlatform, OVERLAY_SELECTORS } from './lib.mjs';
import { ruleOff } from './rules.mjs';

export const HS_PLACES = 20;
// (A strip still easing its last hair stands at its picture.)
const whole = (v) => (Math.abs(v - Math.round(v)) < 0.03 ? Math.round(v) : +v.toFixed(2)) || 0;

export async function recordHoverScrub(page, { maxCards = 60, budgetMs = 90000 } = {}) {
  const out = { cards: 0, tried: 0, kept: 0 };
  if (!otherPlatform() || ruleOff('hoverScrub')) return out;
  const y0 = await page.evaluate((css) => { const st = document.createElement('style'); st.id = 'pv-hs-pass'; st.textContent = css; document.head.appendChild(st); return scrollY; }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',') + '{visibility:hidden!important;pointer-events:none!important}');
  const t0 = Date.now();
  try {
    const list = await page.evaluate((max) => {
      const found = [];
      for (const v of document.querySelectorAll('body *')) {
        const w = v.clientWidth; if (w < 100 || w > innerWidth * 0.5 || v.clientHeight < 80) continue;
        if (!/hidden|clip/.test(getComputedStyle(v).overflowX) || v.closest('[data-pv-gal],[data-pv-scr],[data-pv-tick],[data-preserve-promo]') || !v.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const s = [...v.children].find((c) => c.children.length >= 2 && c.children.length <= 16 && [...c.children].every((k) => k.querySelector('img') || k.tagName === 'IMG'));
        if (!s) continue;
        const r = v.getBoundingClientRect(), xs = [...s.children].map((k) => k.getBoundingClientRect().left - r.left);
        // One picture fills the card and the others stand beside it, out of sight.
        if (Math.abs(s.children[0].getBoundingClientRect().width - r.width) > r.width * 0.1 || !xs.some((x) => Math.abs(x) >= r.width * 0.9)) continue;
        s.setAttribute('data-preserve-hs', found.length); found.push(`${v.parentElement.className}|${s.children.length}`); if (found.length >= max) break;
      }
      return found;
    }, maxCards);
    out.cards = list.length;
    // By the strip's own shift, not by where a picture stands: a strip that goes round moves its first picture to the end.
    const place = (i) => page.evaluate((i) => { const s = document.querySelector(`[data-preserve-hs="${i}"]`); if (!s) return null; const t = getComputedStyle(s).transform; return t === 'none' ? 0 : new DOMMatrix(t).m41 / s.parentElement.clientWidth; }, i);
    const settled = async (i) => { let a = await place(i), same = 0; for (let k = 0; k < 24 && same < 2; k++) { await sleep(60); const b = await place(i); same = a != null && b != null && Math.abs(a - b) < 0.004 ? same + 1 : 0; a = b; } return a; };
    // One of a kind (same holder classes, same number of pictures) is crossed in full; the others take its places.
    const kinds = new Map();
    for (let i = 0; i < list.length && Date.now() - t0 < budgetMs; i++) {
      const known = kinds.get(list[i]);
      if (known) { if (known.b) { await mark(i, known); out.kept++; } else if (known.no < 2) known.no = await cross(i) || known.no + 1; continue; }
      const got = await cross(i); if (typeof got !== 'object' || !got) kinds.set(list[i], { no: 1 });
    }
    // (The strip is this player's alone. pointer-fields.mjs, for parts that glide with the pointer, had noted the same strip,
    // and in the copy its glide wrote over ours: the card fell back to its first picture after a drag, 2026-12-27.)
    async function mark(i, rec) { await page.evaluate(([i, t]) => { const s = document.querySelector(`[data-preserve-hs="${i}"]`); if (s) { s.setAttribute('data-pv-hs', t); s.removeAttribute('data-pv-pf'); } }, [i, JSON.stringify({ b: rec.b, ...(rec.d != null ? { d: rec.d } : {}) })]); }
    async function cross(i) {
      out.tried++;
      const box = await page.evaluate((i) => { const s = document.querySelector(`[data-preserve-hs="${i}"]`); if (!s) return null; s.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = s.parentElement.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, i);
      if (!box) return null;
      const y = box.y + box.h / 2, at = (f) => page.mouse.move(box.x + box.w * f, y, { steps: 3 });
      await page.mouse.move(2, 2); await sleep(250);
      const p0 = await settled(i); if (p0 == null) return null;
      let moves = false; for (const f of [0.35, 0.85]) { await at(f); await sleep(250); if (Math.abs((await settled(i)) - p0) > 0.5) moves = true; }
      if (moves) {
        const b = []; for (let k = 0; k < HS_PLACES; k++) { await at((k + 0.5) / HS_PLACES); await sleep(120); b.push(whole(await settled(i))); }
        // A drag to the left: the theme's strip answers it too, and can come to rest on another picture than the pointer's.
        await at(0.25); await sleep(120); const rest = await settled(i);
        await at(0.75); await page.mouse.down(); for (let k = 1; k <= 8; k++) await page.mouse.move(box.x + box.w * (0.75 - 0.5 * k / 8), y); await page.mouse.up(); await sleep(250);
        const d = whole(await settled(i));
        await page.mouse.move(2, 2); await sleep(400);
        const back = await settled(i);
        // Only one that comes back once the pointer leaves, and that shows more than one place.
        if (Math.abs(back - p0) < 0.05 && new Set(b).size > 1) { const rec = { b, ...(Math.abs(d - rest) > 0.5 ? { d } : {}) }; kinds.set(list[i], rec); await mark(i, rec); out.kept++; return rec; }
      }
      await page.mouse.move(2, 2);
      return null;
    }
  } catch (e) { out.error = String(e.message).split('\n')[0].slice(0, 160); } finally {
    await page.mouse.move(0, 0).catch(() => {});
    await page.evaluate((y) => { document.getElementById('pv-hs-pass')?.remove(); for (const e of document.querySelectorAll('[data-preserve-hs]')) e.removeAttribute('data-preserve-hs'); scrollTo(0, y); }, y0).catch(() => {});
  }
  out.ms = Date.now() - t0;
  return out;
}

export const HOVER_SCRUB_SCRIPT = `<script id="preserve-hover-scrub">(function(){
if(!matchMedia('(hover:hover)').matches)return;
[].forEach.call(document.querySelectorAll('[data-pv-hs]'),function(s){
var v=s.parentElement,c;try{c=JSON.parse(s.getAttribute('data-pv-hs'))}catch(e){return}
if(!v)return;
var h=v.parentElement||v,t0=s.style.transform,on=false,down=null,last=null;
function go(p){if(p===last)return;last=p;s.style.transition='transform .45s cubic-bezier(.2,.6,.3,1)';s.style.transform=p===null?t0:'translateX('+p*v.clientWidth+'px)'}
function start(){if(on)return;on=true;
[].forEach.call(s.querySelectorAll('img[loading=lazy]'),function(i){i.loading='eager'})}
function place(e){var r=v.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;return c.b[Math.max(0,Math.min(c.b.length-1,Math.floor(x*c.b.length)))]}
h.addEventListener('mousemove',function(e){var r=v.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;start();go(place(e))});
h.addEventListener('mouseleave',function(){if(on){on=false;down=null;go(null)}});
h.addEventListener('mousedown',function(e){down=e.clientX});
h.addEventListener('mouseup',function(e){if(down!==null&&down-e.clientX>v.clientWidth*.2&&c.d!==undefined){start();go(c.d)}down=null});
h.addEventListener('dragstart',function(e){e.preventDefault()});
})})();</script>`;
