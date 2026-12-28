// Before-and-after pictures: two pictures lie on each other, the upper one cut off at a line, and dragging the line shows
// more of one or the other. Themes drive them with their own script, so in the copy the line stood still (Little Big
// Bikes' "drag the slider to see how LittleBig transforms"; Shopify working set, 2026-12-27). Both layouts, platforms
// other than Squarespace. PRESERVE_OFF=compareDrag turns the recording off.
//
//   capture  recordCompareDrag(page, { touch }): drags the line once across each such box and notes how every part in it
//            looks at eleven places on the way. data-pv-cmp on the box: x = 'x' or 'y', p = the places (shares of the
//            box), f = where the line rests, any = a press anywhere in the box moves it, hov = it follows a pointer
//            that isn't pressed, back = it goes back when let go, e = what changes: [part, property, text pieces,
//            numbers]. The parts carry data-pv-cmpi.
//   copy     COMPARE_DRAG_SCRIPT sets the same looks as the line is dragged, with a mouse, a finger or the arrow keys.
//            Where the cut has an opening of its own (data-pv-reveal: the upper picture slides in), the line goes with it.
import { sleep, otherPlatform, OVERLAY_SELECTORS } from './lib.mjs';
import { ruleOff } from './rules.mjs';

export const CMP_PLACES = [0.02, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.98];
const PROPS = ['clipPath', 'left', 'top', 'width', 'height', 'transform', 'opacity', 'maskImage'];
const NUM = /-?\d+(?:\.\d+)?(?:e-?\d+)?/g;

// How one property reads at each place, as text pieces with numbers between them. A number that changes and is a length
// is kept as a share of the box plus what is left over, so the copy is right at other widths too.
export function compareTable(prop, vals, places, size) {
  const read = vals.map((v) => (prop === 'transform' && v === 'none' ? 'matrix(1, 0, 0, 1, 0, 0)' : String(v)));
  if (read.every((v) => v === read[0])) return null;
  const count = new Map(); for (const v of read) { const t = v.replace(NUM, '#'); count.set(t, (count.get(t) || 0) + 1); }
  const [form, n] = [...count].sort((a, b) => b[1] - a[1])[0];
  if (n < 5 || !form.includes('#')) return null;
  const rows = read.map((v) => (v.replace(NUM, '#') === form ? v.match(NUM).map(Number) : null));
  // (A place that reads in other words, "none" at the very end, takes its neighbour's.)
  for (let i = 0; i < rows.length; i++) rows[i] ||= rows.slice(i).find(Boolean) || rows.slice(0, i).reverse().find(Boolean);
  const pieces = form.split('#');
  const nums = pieces.slice(1).map((after, k) => {
    const col = rows.map((r) => r[k]), lo = Math.min(...col), hi = Math.max(...col);
    if (hi - lo < 0.002) return col[0];
    if (!(/^px/.test(after) || (prop === 'transform' && /^matrix\(/.test(form) && k >= 4))) return { t: col.map((v) => +v.toFixed(3)) };
    const last = places.length - 1, by = (col[last] - col[0]) / (places[last] - places[0]), at0 = col[0] - by * places[0];
    const even = col.every((v, i) => Math.abs(v - at0 - by * places[i]) < 2), c = even ? at0 - Math.round(at0 / size) * size : 0;
    return { s: col.map((v) => +((v - c) / size).toFixed(4)), c: +c.toFixed(1) };
  });
  return [pieces, nums];
}

export async function recordCompareDrag(page, { touch = false, maxBoxes = 6, budgetMs = 60000 } = {}) {
  const out = { boxes: 0, kept: 0, units: {} };
  if (!otherPlatform() || ruleOff('compareDrag')) return out;
  const t0 = Date.now();
  let cdp = null;
  const y0 = await page.evaluate((css) => { const st = document.createElement('style'); st.id = 'pv-cmp-pass'; st.textContent = css; document.head.appendChild(st); return scrollY; }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',') + '{visibility:hidden!important;pointer-events:none!important}');
  try {
    out.boxes = await page.evaluate((max) => {
      const pics = [...document.querySelectorAll('img,video,canvas')].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width >= 200 && r.height >= 120);
      const near = (a, b, t) => Math.abs(a.left - b.left) < t && Math.abs(a.top - b.top) < t && Math.abs(a.width - b.width) < t && Math.abs(a.height - b.height) < t;
      let n = 0;
      for (let i = 0; i < pics.length && n < max; i++) for (let j = i + 1; j < Math.min(pics.length, i + 4); j++) {
        const [a, ra] = pics[i], [b, rb] = pics[j];
        if (!near(ra, rb, ra.width * 0.04)) continue;
        let box = a.parentElement; while (box && !box.contains(b)) box = box.parentElement;
        if (!box || box === document.body || box.closest('[data-pv-gal],[data-pv-scr],[data-pv-tick],[data-pv-hs],[data-preserve-promo],[data-preserve-cmp]')) continue;
        const r = box.getBoundingClientRect(); if (r.width < 200 || r.width > ra.width * 1.3 || r.height > ra.height * 1.3) continue;
        // One of the two is cut off: by its own outline, or by a holder narrower (or lower) than the box.
        const cut = [a, b].some((p) => { for (let e = p; e && e !== box; e = e.parentElement) { const s = getComputedStyle(e), q = e.getBoundingClientRect(); if (s.clipPath !== 'none' || (s.clip && s.clip !== 'auto')) return true; if (e !== p && /hidden|clip/.test(s.overflow) && (q.width < r.width * 0.97 || q.height < r.height * 0.97)) return true; } return false; });
        if (!cut || !box.checkVisibility({ visibilityProperty: true })) continue;
        box.setAttribute('data-preserve-cmp', n++); break;
      }
      return n;
    }, maxBoxes);
    if (out.boxes && touch) cdp = await page.context().newCDPSession(page);
    const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const down = (x, y) => (touch ? finger('touchStart', x, y) : page.mouse.move(x, y).then(() => page.mouse.down()));
    const move = (x, y) => (touch ? finger('touchMove', x, y) : page.mouse.move(x, y));
    const up = () => (touch ? finger('touchEnd') : page.mouse.up());
    for (let i = 0; i < out.boxes && Date.now() - t0 < budgetMs; i++) {
      const read = () => page.evaluate(([i, P]) => { const b = document.querySelector(`[data-preserve-cmp="${i}"]`); return b ? [...b.querySelectorAll('*')].slice(0, 80).map((e) => { const s = getComputedStyle(e); return P.map((p) => s[p]); }) : null; }, [i, PROPS]);
      const settled = async (most = 1400) => { let a = JSON.stringify(await read()); for (const end = Date.now() + most; Date.now() < end;) { await sleep(120); const b = JSON.stringify(await read()); if (a === b) break; a = b; } return JSON.parse(a); };
      const box = await page.evaluate((i) => {
        const b = document.querySelector(`[data-preserve-cmp="${i}"]`); b.scrollIntoView({ block: 'center', behavior: 'instant' });
        window.__pvCmp = [b, ...b.querySelectorAll('*')].map((e) => [e, e.getAttribute('style'), e.getAttribute('class')]);
        const r = b.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };
      }, i);
      // (Its own opening first: the line of Little Big Bikes' waits a second and then slides to the middle.)
      await sleep(2200); const rest = await settled(4000); if (!rest) continue;
      // Where to take hold: the parts that look like the line or its button, then the middle.
      const holds = await page.evaluate((i) => {
        const b = document.querySelector(`[data-preserve-cmp="${i}"]`), r = b.getBoundingClientRect(), l = [];
        for (const e of b.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (!q.width || !q.height || e.closest('svg') !== null && e.tagName !== 'svg') continue; if (q.width > 90 && q.height > 90) continue; const x = q.left + q.width / 2, y = q.top + q.height / 2; if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue; l.push([/handle|drag|separator|divider|slider|line|knob|thumb/i.test((e.getAttribute('class') || '') + (e.getAttribute('role') || '')) || e.tagName === 'BUTTON' ? 0 : 1, x, y]); }
        l.sort((a, b) => a[0] - b[0]); l.splice(l.findIndex((h) => h[0]) < 0 ? 3 : Math.min(3, l.findIndex((h) => h[0])));
        return [...l.map((h) => [h[1], h[2]]), [r.left + r.width / 2, r.top + r.height / 2]].filter((h, k, a) => a.findIndex((g) => Math.hypot(g[0] - h[0], g[1] - h[1]) < 12) === k);
      }, i);
      const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
      let rec = null;
      for (const ax of ['x', 'y']) {
        const at = (f, h) => (ax === 'x' ? [box.x + box.w * f, h[1]] : [h[0], box.y + box.h * f]);
        for (const h of holds) {
          if (rec || Date.now() - t0 > budgetMs) break;
          let hov = false;
          if (!touch) { await page.mouse.move(...at(0.3, h)); const a = await settled(); await page.mouse.move(...at(0.7, h)); hov = differs(a, await settled()); }
          if (!hov) await down(...h);
          const looks = [];
          for (const f of CMP_PLACES) { await move(...at(f, h)); await sleep(60); looks.push(await settled()); if (looks.length === 4 && !differs(looks[0], looks[3])) break; }
          if (looks.length === CMP_PLACES.length) {
            const size = ax === 'x' ? box.w : box.h, e = [];
            looks[0].forEach((_, k) => PROPS.forEach((p, q) => { const t = looks.every((l) => l[k]) && compareTable(p, looks.map((l) => l[k][q]), CMP_PLACES, size); if (t) e.push([k, p, ...t]); }));
            // Only one whose cut moves: a part of it that merely lights up under the pointer is not this.
            if (e.some(([, p]) => p === 'clipPath' || p === 'width' || p === 'height' || p === 'left' || p === 'top' || p === 'transform')) {
              const f = +(ax === 'x' ? (h[0] - box.x) / box.w : (h[1] - box.y) / box.h).toFixed(3);
              const last = looks[looks.length - 1]; if (!hov) await up(); else await page.mouse.move(2, 2); await sleep(300);
              const back = differs(last, await settled());
              let any = false; if (!hov) { const a = await settled(); await down(...at(0.25, h)); await sleep(60); await up(); await sleep(200); any = differs(a, await settled()); }
              rec = { x: ax, p: CMP_PLACES, f, ...(hov ? { hov: 1 } : {}), ...(any ? { any: 1 } : {}), ...(back ? { back: 1 } : {}), e };
              if (!hov && !back) { const now = any ? 0.25 : 0.98; await down(...at(now, h)); await move(...at((now + f) / 2, h)); await move(...at(f, h)); await sleep(100); await up(); }
            }
          }
          if (!rec && !hov) await up();
        }
      }
      if (!touch) await page.mouse.move(2, 2);
      await sleep(200);
      // Everything back as it stood, then the marks.
      await page.evaluate(([i, rec]) => {
        const put = (e, n, v) => { if (e.getAttribute(n) === v) return; if (v === null) e.removeAttribute(n); else e.setAttribute(n, v); };
        for (const [e, s, c] of window.__pvCmp || []) { put(e, 'style', s); put(e, 'class', c); } delete window.__pvCmp;
        const b = document.querySelector(`[data-preserve-cmp="${i}"]`); if (!rec || !b) return;
        const parts = b.querySelectorAll('*'); for (const [k] of rec.e) parts[k]?.setAttribute('data-pv-cmpi', k);
        b.setAttribute('data-pv-cmp', JSON.stringify(rec));
      }, [i, rec]);
      if (rec) out.kept++;
      // (For the check, which numbers the page's sections: how many work in each. See behavior.mjs.)
      const unit = await page.evaluate((i) => document.querySelector(`[data-preserve-cmp="${i}"]`)?.closest('[data-pv-unit]')?.getAttribute('data-pv-unit'), i);
      if (unit) out.units[unit] = (out.units[unit] || 0) + (rec ? 1 : 0);
    }
  } catch (e) { out.error = String(e.message).split('\n')[0].slice(0, 160); } finally {
    if (!touch) await page.mouse.move(0, 0).catch(() => {});
    await cdp?.detach().catch(() => {});
    await page.evaluate((y) => { document.getElementById('pv-cmp-pass')?.remove(); for (const e of document.querySelectorAll('[data-preserve-cmp]')) e.removeAttribute('data-preserve-cmp'); scrollTo(0, y); }, y0).catch(() => {});
  }
  out.ms = Date.now() - t0;
  return out;
}

export const COMPARE_DRAG_SCRIPT = `<script id="preserve-compare-drag">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-cmp]'),function(b){
var c;try{c=JSON.parse(b.getAttribute('data-pv-cmp'))}catch(e){return}
var X=c.x!=='y',P=c.p,now=c.f,on=false,own=false,E=c.e.map(function(r){return [b.querySelector('[data-pv-cmpi="'+r[0]+'"]'),r[1].replace(/[A-Z]/g,function(m){return '-'+m.toLowerCase()}),r[2],r[3]]}).filter(function(r){return r[0]});
if(!E.length)return;
var keep=E.map(function(r){return [r[0].style.getPropertyValue(r[1]),r[0].style.getPropertyPriority(r[1])]});
function mix(t,f){if(f<=P[0])return t[0];for(var i=1;i<P.length;i++)if(f<=P[i])return t[i-1]+(t[i]-t[i-1])*(f-P[i-1])/(P[i]-P[i-1]);return t[P.length-1]}
function go(f){f=Math.max(0,Math.min(1,f));now=f;var r=b.getBoundingClientRect(),S=X?r.width:r.height;
if(!own){own=true;E.forEach(function(e){(e[0].getAnimations?e[0].getAnimations():[]).forEach(function(a){try{a.cancel()}catch(x){}});e[0].style.setProperty('transition','none','important')})}
E.forEach(function(e){var s=e[2][0];e[3].forEach(function(n,i){s+=(typeof n==='number'?n:n.t?+mix(n.t,f).toFixed(3):+(mix(n.s,f)*S+n.c).toFixed(2))+e[2][i+1]});e[0].style.setProperty(e[1],s,'important')})}
function rest(){now=c.f;E.forEach(function(e,i){if(keep[i][0])e[0].style.setProperty(e[1],keep[i][0],keep[i][1]);else e[0].style.removeProperty(e[1])})}
function at(e){var r=b.getBoundingClientRect();return X?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height}
function near(e){var r=b.getBoundingClientRect();return Math.abs(at(e)-now)*(X?r.width:r.height)<40}
b.style.touchAction=X?'pan-y':'pan-x';
var lead=E.filter(function(e){return e[0].hasAttribute('data-pv-reveal')&&/clip|mask|width|height/.test(e[1])})[0];
if(lead&&E.length>1&&window.IntersectionObserver){var li=-1;lead[3].forEach(function(n,i){if(li<0&&typeof n!=='number')li=i});
var others=E.filter(function(e){return e[0]!==lead[0]}),N=/-?\\d+(?:\\.\\d+)?(?:e-?\\d+)?/g,moved=false,t0=0;
var lay=function(f){var S=X?b.getBoundingClientRect().width:b.getBoundingClientRect().height;others.forEach(function(e){var s=e[2][0];e[3].forEach(function(n,i){var T=n.t||n.s,v=typeof n==='number'?n:T[0]+(T[T.length-1]-T[0])*(f-P[0])/(P[P.length-1]-P[0]);s+=(typeof n==='number'||n.t?+v.toFixed(3):+(v*S+n.c).toFixed(2))+e[2][i+1]});e[0].style.setProperty('transition','none','important');e[0].style.setProperty(e[1],s,'important')})};
var step=function(){if(own)return;var m=getComputedStyle(lead[0]).getPropertyValue(lead[1]).match(N),n=lead[3][li];
if(!m||m.length!==lead[3].length||Date.now()-t0>8000)return end();
var S=X?b.getBoundingClientRect().width:b.getBoundingClientRect().height,T=n.t||n.s.map(function(v){return v*S+n.c}),l=T.length-1,f=P[0]+(m[li]-T[0])*(P[l]-P[0])/(T[l]-T[0]);
f=Math.max(0,Math.min(1,f));if(Math.abs(f-c.f)<.004){if(moved)return end()}else moved=true;if(moved)lay(f);requestAnimationFrame(step)};
var end=function(){if(!own)others.forEach(function(e){var i=E.indexOf(e);e[0].style.removeProperty('transition');if(keep[i][0])e[0].style.setProperty(e[1],keep[i][0],keep[i][1]);else e[0].style.removeProperty(e[1])})};
var io=new IntersectionObserver(function(r){if(r.some(function(x){return x.isIntersecting})){io.disconnect();t0=Date.now();step()}});io.observe(b)}
if(c.hov){b.addEventListener('pointermove',function(e){go(at(e))});if(c.back)b.addEventListener('pointerleave',rest);return}
b.addEventListener('pointerdown',function(e){if(e.button||!(c.any||near(e)))return;on=true;try{b.setPointerCapture(e.pointerId)}catch(x){}if(c.any&&!near(e))go(at(e))});
b.addEventListener('pointermove',function(e){if(on)go(at(e))});
['pointerup','pointercancel'].forEach(function(n){b.addEventListener(n,function(){if(!on)return;on=false;if(c.back)rest()})});
b.addEventListener('dragstart',function(e){e.preventDefault()});
b.addEventListener('keydown',function(e){var k={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];if(!k||(/Left|Right/.test(e.key))!==X)return;e.preventDefault();go(now+k*.05)});
})})();</script>`;
