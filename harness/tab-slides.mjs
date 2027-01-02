// TABS WHOSE PANELS STAND SIDE BY SIDE: pressing a tab slides one strip (the panels' parent) along by whole panels.
// The presses are recorded like any other (interact.mjs), but a recorded slide is a distance in px, right only at the
// window width it was recorded at: on a popular Squarespace tabs add-on, tabs two and three opened 243 px off to the
// side in a wider window and 286 px cut off in a narrower one (2027-01-01). And such a strip often follows a swipe,
// which no press shows: one swipe is tried on the live page, and the copy answers swipes only where the live page did.
//   recordTabSlides   on the live page once the presses are recorded: marks each strip with data-pv-slide
//   TAB_SLIDE_SCRIPT  in the copy: stands the strip at the panel's own place at any width, and answers a swipe
// Nothing here knows an add-on or a platform: a strip is found by what the recorded presses did. PRESERVE_OFF=tabSlides
import { sleep } from './lib.mjs';

const px = /^translate(?:X|3d)?\(\s*(-?[\d.]+)px/;

// What the recorded presses say: [{ id, rest, states: [[offset text, offset, trigger]], lit }], one for each part
// that two looks of one or more presses move sideways. `lit` is the control that is pressed in at rest.
export function slidesIn(D) {
  const by = new Map();
  for (const d of D || []) {
    if (d.k !== 'c' || !d.t?.length) continue;
    for (const [id, c] of Object.entries(d.ch || {})) {
      const t = c.s?.transform; if (!t) continue;
      const a = px.exec(t[0] || ''), b = px.exec(t[1] || '');
      if (!b || (t[0] && t[0] !== 'none' && !a) || +b[1] === (a ? +a[1] : 0)) continue;
      const g = by.get(id) || { id, restText: t[0] ?? '', rest: a ? +a[1] : 0, states: [], lit: null };
      if (g.restText !== (t[0] ?? '') || g.states.some((s) => s[1] === +b[1])) continue;
      g.states.push([t[1], +b[1], d.t[0], c.s.height?.[1] ?? null]); by.set(id, g);
      // The control lit at rest loses a class name (or a "selected" mark) that the pressed one gains.
      const own = d.ch[d.t[0]], gains = own?.c?.[0] || [];
      for (const [o, x] of Object.entries(d.ch)) {
        if (o === d.t[0] || g.lit) continue;
        if (x.a?.['aria-selected']?.[0] === 'true' && x.a['aria-selected'][1] !== 'true') g.lit = o;
        else if (!own?.a?.['aria-selected'] && gains.length && gains.some((n) => x.c?.[1]?.includes(n)) && Object.keys(x).every((k) => k !== 's')) g.lit = o;
      }
    }
  }
  return [...by.values()];
}

export async function recordTabSlides(page, prof) {
  const D = await page.evaluate(() => { try { return JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch { return []; } });
  const found = slidesIn(D).slice(0, 4), out = { strips: 0, swipes: 0 };
  if (!found.length) return out;
  const y0 = await page.evaluate(() => scrollY);
  for (const g of found) {
    // Which panel each look shows: the offset has to be that panel's own distance from the first one, to 3 px.
    const m = await page.evaluate((g) => {
      const e = document.querySelector(`[data-pv-at="${g.id}"]`), P = e ? [...e.children].filter((c) => c.offsetWidth > 40) : [];
      if (P.length < 2 || P.length !== e.children.length) return null;
      const x0 = P[0].getBoundingClientRect().left, far = P.map((p) => p.getBoundingClientRect().left - x0);
      const k = (v) => far.findIndex((f) => Math.abs(f + v) <= 3);
      const s = g.states.map((q) => [q[0], k(q[1]), q[2], q[3]]), r = k(g.rest);
      if (r < 0 || s.some((q) => q[1] < 0 || q[1] === r) || new Set(s.map((q) => q[1])).size !== s.length) return null;
      // Is the strip's written height the shown panel's own?
      const h = e.style.height, al = e.style.alignItems; e.style.height = 'auto'; e.style.alignItems = 'flex-start';
      const tall = P.map((p) => p.getBoundingClientRect().height); e.style.height = h; e.style.alignItems = al;
      const asPanel = /px$/.test(h) && Math.abs(parseFloat(h) - tall[r]) <= 3 && s.every((q) => q[3] && Math.abs(parseFloat(q[3]) - tall[q[1]]) <= 3);
      return { r, rt: g.restText, lit: g.lit, s: s.map((q) => q.slice(0, 3)), ...(asPanel ? { h: 1 } : {}), n: P.length };
    }, g).catch(() => null);
    if (!m) continue;
    const at = () => page.evaluate((id) => { const e = document.querySelector(`[data-pv-at="${id}"]`), P = [...e.children], x = new DOMMatrix(getComputedStyle(e).transform).m41, x0 = P[0].getBoundingClientRect().left; return P.findIndex((p) => Math.abs(p.getBoundingClientRect().left - x0 + x) <= 3); }, g.id).catch(() => -1);
    // One swipe towards a neighbour that a press reaches too, begun on something that is no link, button or picture.
    const to = [m.r + 1, m.r - 1].find((k) => m.s.some((q) => q[1] === k));
    if (to !== undefined && await at() === m.r) {
      const spot = () => page.evaluate(async ([id, dir]) => {
        const e = document.querySelector(`[data-pv-at="${id}"]`), box = e.parentElement; e.scrollIntoView({ block: 'start', behavior: 'instant' }); scrollBy({ top: -innerHeight * 0.3, behavior: 'instant' });
        await new Promise((s) => setTimeout(s, 500));
        const r = box.getBoundingClientRect(), l = Math.max(0, r.left), w = Math.min(innerWidth, r.right) - l, t = Math.max(0, r.top, e.getBoundingClientRect().top), b = Math.min(innerHeight, r.bottom);
        for (const fx of [0.8, 0.7, 0.88, 0.6]) for (let y = t + 16; y < b - 16; y += 24) {
          const x = l + w * (dir < 0 ? fx : 1 - fx), n = document.elementFromPoint(x, y);
          if (n && e.contains(n) && !n.closest('a,button,input,textarea,select,img,video,iframe,summary,[role=button],[role=tab]')) return { x, y, by: w * 0.5 };
        }
        return null;
      }, [g.id, dir]).catch(() => null);
      let dir = -1;
      const swipe = async (d) => {
        dir = d; const p = await spot(); if (!p) return false;
        await page.evaluate(() => { const stop = (e) => { if (e.isTrusted) { e.preventDefault(); e.stopPropagation(); } }; addEventListener('click', stop, true); window.__pvTabPull = () => removeEventListener('click', stop, true); });
        if (prof === 'mobile') {
          const cdp = await page.context().newCDPSession(page), pt = (x) => [{ x, y: p.y }];
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(p.x) });
          for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(p.x + d * p.by * k / 8) }); await sleep(25); }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach().catch(() => {});
        } else { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + d * p.by, p.y, { steps: 10 }); await page.mouse.up(); }
        await sleep(1000); await page.evaluate(() => { window.__pvTabPull?.(); getSelection()?.removeAllRanges(); }).catch(() => {});
        return true;
      };
      const d = to > m.r ? -1 : 1;
      if (await swipe(d).catch(() => false) && await at() === to) { m.sw = 1; out.swipes++; await swipe(-d).catch(() => false); }
      // The page is saved at rest: whatever the swipes left is put back with the control that was lit.
      if (await at() !== m.r && m.lit) { await page.evaluate((id) => document.querySelector(`[data-pv-at="${id}"]`)?.click(), m.lit).catch(() => {}); await sleep(1000); }
      if (await at() !== m.r) out.left = (out.left || 0) + 1;
    }
    await page.evaluate(([id, v]) => document.querySelector(`[data-pv-at="${id}"]`).setAttribute('data-pv-slide', v), [g.id, JSON.stringify({ r: m.r, rt: m.rt, lit: m.lit, s: m.s, ...(m.h ? { h: 1 } : {}), ...(m.sw ? { sw: 1 } : {}) })]).catch(() => {});
    out.strips++;
  }
  await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y0).catch(() => {});
  return out;
}

export const TAB_SLIDE_SCRIPT = `<script id="preserve-tab-slide">(function(){[].forEach.call(document.querySelectorAll('[data-pv-slide]'),function(e){
var c;try{c=JSON.parse(e.getAttribute('data-pv-slide'))}catch(x){return}var P=e.children,cur=c.r,box=e.parentElement;if(P.length<2||!box)return;
var say={};c.s.forEach(function(s){say[s[0]]=s[1]});if(c.rt)say[c.rt]=c.r;
function far(k){return P[k]?P[k].getBoundingClientRect().left-P[0].getBoundingClientRect().left:0}
function tall(k){var h=e.style.height,a=e.style.alignItems;e.style.height='auto';e.style.alignItems='flex-start';var t=P[k].getBoundingClientRect().height;e.style.height=h;e.style.alignItems=a;return t}
function put(still){var t=e.style.transition;if(still)e.style.transition='none';e.style.transform='translate('+(-far(cur))+'px, 0px)';if(c.h&&cur!==c.r)e.style.height=Math.ceil(tall(cur))+'px';if(still){void e.offsetWidth;e.style.transition=t}mo.takeRecords()}
// A press writes the place it was recorded at: read as "panel k", and stood where that panel is in this window.
var mo=new MutationObserver(function(){var k=say[e.style.transform];if(k===undefined&&!e.style.transform&&!c.rt)k=c.r;if(k===undefined)return;cur=k;put()});
mo.observe(e,{attributes:true,attributeFilter:['style']});
var rt;addEventListener('resize',function(){if(cur!==c.r)put(1);clearTimeout(rt);rt=setTimeout(function(){if(cur!==c.r)put(1)},300)});
if(!c.sw)return;
function press(k){var id=k===c.r?c.lit:null;c.s.forEach(function(s){if(s[1]===k)id=s[2]});var b=id!=null&&document.querySelector('[data-pv-at="'+id+'"]');if(!b)return false;b.click();return true}
var g=null;
function down(x,y,t,sel){if(t&&t.closest&&t.closest(sel)||t&&t.closest&&t.closest('[data-pv-slide]')!==e)return;g={x:x,y:y,d:0,on:0}}
function move(x,y,ev){if(!g)return;var dx=x-g.x,dy=y-g.y;if(!g.on){if(Math.abs(dx)<10&&Math.abs(dy)<10)return;if(Math.abs(dy)>=Math.abs(dx)){g=null;return}g.on=1;g.t=e.style.transition;e.style.transition='none'}
if(ev.cancelable)ev.preventDefault();g.d=dx;e.style.transform='translate('+(dx-far(cur))+'px, 0px)';mo.takeRecords()}
function up(){if(!g)return;var q=g;g=null;if(!q.on)return;void e.offsetWidth;e.style.transition=q.t;try{getSelection().removeAllRanges()}catch(x){}
var k=cur+(q.d<0?1:-1);if(Math.abs(q.d)>50&&k>=0&&k<P.length&&press(k))return;put()}
box.addEventListener('touchstart',function(v){if(v.touches.length===1)down(v.touches[0].clientX,v.touches[0].clientY,v.target,'a,button,input,textarea,select')},{passive:true});
box.addEventListener('touchmove',function(v){move(v.touches[0].clientX,v.touches[0].clientY,v)},{passive:false});
box.addEventListener('touchend',up);box.addEventListener('touchcancel',function(){if(g&&g.on){g.d=0;up()}g=null});
if(matchMedia('(hover: hover)').matches){box.addEventListener('mousedown',function(v){if(v.button===0)down(v.clientX,v.clientY,v.target,'a,button,input,textarea,select,img')});
addEventListener('mousemove',function(v){if(g)move(v.clientX,v.clientY,v)});addEventListener('mouseup',up)}
})})();</script>`;
