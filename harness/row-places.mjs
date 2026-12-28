// Where a sideways-scrolling row stands as the page opens. A store's script can open a row further along than its
// start: Rawls' row of short films opens with its second film in the middle and a slice of the first beside it, and the
// copy, which keeps no scroll position, opened on the first with a gap at its left (Shopify held-back run 2, 2026-12-27).
// The place is noted before anything on the page is touched, as "this child stands in the middle" or "this child stands
// so far from the edge", so it holds at other window widths; before the page is saved the row is put back there, which
// also lets the store's own script light the right child; and the copy puts it there as it opens.
// Every platform but Squarespace. PRESERVE_OFF=rowPlaces
import { otherPlatform, sleep } from './lib.mjs';
import { ruleOff } from './rules.mjs';

const on = () => otherPlatform() && !ruleOff('rowPlaces');

export async function noteRowPlaces(page) {
  if (!on()) return 0;
  return page.evaluate(() => {
    const out = window.__pvRowAt = [];
    for (const e of document.body.querySelectorAll('*')) {
      if (Math.abs(e.scrollLeft) <= 4 || e.scrollWidth <= e.clientWidth + 8 || !/auto|scroll/.test(getComputedStyle(e).overflowX) || e.closest('[data-preserve-promo]')) continue;
      const b = e.getBoundingClientRect(); if (b.width < 60 || b.height < 20) continue;
      // The children that make up the row: the box's own, or those of the one part that holds them.
      let h = e, way = []; while (h.children.length === 1 && way.length < 4) { h = h.children[0]; way.push(0); }
      const K = [...h.children].map((k) => k.getBoundingClientRect()); if (K.length < 2) continue;
      const mid = b.left + e.clientLeft + e.clientWidth / 2, near = (f) => K.reduce((m, r, i) => (r.width > 8 && (m < 0 || Math.abs(f(r)) < Math.abs(f(K[m]))) ? i : m), -1);
      const c = near((r) => r.left + r.width / 2 - mid), l = near((r) => r.left - b.left);
      if (c < 0) continue;
      const off = K[c].left + K[c].width / 2 - mid;
      out.push({ e, x: e.scrollLeft, c: { d: way.length, ...(Math.abs(off) < 3 ? { m: c } : { k: l, o: Math.round((K[l].left - b.left) * 10) / 10 }) } });
      if (out.length > 20) break;
    }
    return out.length;
  }).catch(() => 0);
}

// Just before the page is saved. A row that a slideshow record of ours moves is left to it.
export async function markRowPlaces(page) {
  if (!on()) return 0;
  const n = await page.evaluate(() => {
    let n = 0;
    for (const { e, x, c } of window.__pvRowAt || []) {
      if (!e.isConnected || e.closest('[data-pv-gal],[data-pv-swiper]') || e.querySelector('[data-pv-gal],[data-pv-swiper]')) continue;
      e.setAttribute('data-pv-row-at', JSON.stringify(c)); n++;
      const sb = e.style.scrollBehavior; e.style.scrollBehavior = 'auto'; e.scrollLeft = x; e.style.scrollBehavior = sb; if (!e.getAttribute('style')) e.removeAttribute('style');
    }
    return n;
  }).catch(() => 0);
  if (n) await sleep(500);
  return n;
}

// Placed as the page is read, and again as its fonts and pictures settle, until a visitor touches the row.
export const ROW_PLACES_SCRIPT = `<script id="preserve-row-places">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-row-at]'),function(e){
var c,held=0;try{c=JSON.parse(e.getAttribute('data-pv-row-at'))}catch(x){return}
function put(){if(held||!e.clientWidth)return;var h=e;for(var i=0;i<c.d;i++)h=h&&h.children[0];var k=h&&h.children[c.m!=null?c.m:c.k];if(!k)return;
var b=e.getBoundingClientRect(),r=k.getBoundingClientRect(),d=c.m!=null?r.left+r.width/2-(b.left+e.clientLeft+e.clientWidth/2):r.left-b.left-c.o;
if(Math.abs(d)<1)return;var sb=e.style.scrollBehavior;e.style.scrollBehavior='auto';e.scrollLeft+=d;e.style.scrollBehavior=sb}
function hold(){held=1}
['pointerdown','touchstart','wheel','keydown'].forEach(function(t){e.addEventListener(t,hold,{passive:true})});
document.addEventListener('click',hold,true);
put();addEventListener('load',function(){put();setTimeout(function(){put();held=1},400)});
})})();</script>`;
