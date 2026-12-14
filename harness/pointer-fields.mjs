// Parts that shift as the pointer comes near (flora.ai's hero, 2026-12-14: thirteen small app icons each lean away
// from the pointer when it is within about 180 px, by a script writing two values on the icon that its style reads;
// the script is dropped, so in the copy they sat still). Found by what the page does, whatever built it: the pointer
// is swept over each screen and the parts whose written style or class names change with it, and not by themselves,
// are looked at one by one. For each, the pointer is put at rings of spots around the part and its look read at
// every spot (its transform, its place, its opacity: whatever the browser works out, so a value the style reads from
// a custom property is kept as what it comes to). A part whose look changes step by step with how near the pointer
// is, and is back at rest once the pointer is far, is kept: the part's data-pv-pf is its number in
// script#preserve-pf-data, which holds the rings, the look at each spot and the look at rest. Our stand-in
// (POINTER_FIELD_SCRIPT, below) then gives the part the look for wherever the pointer is, between the spots kept.
// The part's own transition, kept by our stylesheet, eases it as on the live page; where the site's code did the
// easing itself, ours does.
// Desktop only: phones have no pointer. Left alone: a part that follows the pointer wherever it is on the page (a
// whole picture drifting with the mouse), which this does not record yet, and a hover effect, which interact.mjs does.
import { sleep } from './lib.mjs';

const RINGS = [5, 12, 28, 48, 72, 100, 135, 175, 225, 285], ANGLES = 8;

export async function pointerFields(page, { maxScreens = 12, maxParts = 16, budgetMs = 100000 } = {}) {
  const t00 = Date.now(), out = { seen: 0, kept: 0, parts: [], left: [] };
  const { H, vw, vh } = await page.evaluate(() => ({ H: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight), vw: innerWidth, vh: innerHeight }));
  await page.evaluate(() => {
    const W = window.__pvPf = { base: new Map(), move: new Map(), ph: '' };
    W.mo = new MutationObserver((ms) => { const M = W[W.ph]; if (!M) return; for (const m of ms) M.set(m.target, (M.get(m.target) || 0) + 1); });
    W.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  });
  // The sweep: with the pointer away, what changes by itself; then what changes as it crosses the screen.
  for (let y = 0, s = 0; y < H && s < maxScreens; y += vh, s++) {
    await page.evaluate((y) => scrollTo(0, y), y); await page.mouse.move(3, 3); await sleep(250);
    await page.evaluate(() => { window.__pvPf.ph = 'base'; }); await sleep(300);
    await page.evaluate(() => { window.__pvPf.ph = 'move'; });
    for (let i = 0; i < 10; i++) { await page.mouse.move(Math.round(vw * (0.08 + 0.84 * ((i * 0.37) % 1))), Math.round(vh * (0.1 + 0.8 * (i / 9))), { steps: 3 }); await sleep(20); }
    await page.evaluate(() => { window.__pvPf.ph = ''; });
  }
  await page.mouse.move(3, 3);
  out.seen = await page.evaluate((maxParts) => {
    const W = window.__pvPf; W.mo.disconnect(); let k = 0;
    const L = [...W.move.entries()].filter(([e, n]) => n >= 3 && !W.base.has(e) && e.isConnected && !e.closest('[data-pv-pointer],[data-pv-tick],[data-pv-scene],[data-pv-cycle]') && e !== document.body && e !== document.documentElement).map(([e]) => e);
    // The innermost ones: a holder restyled along with what it holds is not the part.
    const C = [];
    for (const e of L) { if (L.some((o) => o !== e && e.contains(o))) continue; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.width > innerWidth * 0.6) continue; C.push(e); }
    // The sweep passes near only some of a set of like parts: the others of the same kind (same tag and class
    // names, same holder's holder) are looked at too.
    for (const e of C.slice()) { const cls = e.getAttribute('class'); if (!cls || !cls.trim()) continue; const box = (e.parentElement && e.parentElement.parentElement) || e.parentElement || document.body;
      for (const o of box.getElementsByTagName(e.tagName)) if (o.getAttribute('class') === cls && !C.includes(o) && C.length < maxParts * 2) { const r = o.getBoundingClientRect(); if (r.width >= 4 && r.height >= 4) C.push(o); } }
    for (const e of C) if (k < maxParts * 2) e.setAttribute('data-preserve-pf', String(k++));
    const st = document.createElement('style'); st.id = 'preserve-pf-hold'; st.textContent = '[data-preserve-pf],[data-preserve-pf] *{transition:none!important}'; document.head.appendChild(st);
    // A look as numbers: the transform's six, the place's two, and so on; null where it is of a kind not kept.
    W.read = (e) => { const cs = getComputedStyle(e), o = {};
      const t = cs.transform; if (t === 'none') o.transform = [1, 0, 0, 1, 0, 0]; else { const m = /^matrix\(([^)]+)\)$/.exec(t); o.transform = m ? m[1].split(',').map(Number) : null; }
      const tl = cs.translate; if (!tl || tl === 'none') o.translate = [0, 0]; else { const m = /^(-?[\d.e-]+)px(?:\s+(-?[\d.e-]+)px)?$/.exec(tl); o.translate = m ? [+m[1], +(m[2] || 0)] : null; }
      o.opacity = [+cs.opacity];
      const sc = cs.scale; if (!sc || sc === 'none') o.scale = [1, 1]; else { const p = sc.split(/\s+/).map(Number); o.scale = p.length <= 2 && p.every(isFinite) ? [p[0], p.length > 1 ? p[1] : p[0]] : null; }
      const ro = cs.rotate; if (!ro || ro === 'none') o.rotate = [0]; else { const m = /^(-?[\d.e-]+)deg$/.exec(ro); o.rotate = m ? [+m[1]] : null; }
      return o; };
    W.frames = (n) => new Promise((f) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : f()); go(); });
    return k;
  }, maxParts).catch(() => 0);
  const data = [];
  const far = async () => { await page.mouse.move(3, 3); };
  for (let i = 0; i < out.seen && data.length < maxParts; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time', from: i }); break; }
    const sel = `[data-preserve-pf="${i}"]`;
    // (the page may scroll smoothly: the part is measured once it has come to a stop)
    const at = await page.evaluate(async (sel) => { const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' });
      for (let k = 0, y = -1; k < 14; k++) { await new Promise((f) => setTimeout(f, 70)); const t = e.getBoundingClientRect().top; if (Math.abs(t - y) < 0.5) break; y = t; }
      const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.round(r.width), h: Math.round(r.height), py: Math.round(r.top + scrollY) }; }, sel).catch(() => null);
    if (!at) continue;
    await far(); await sleep(120);
    // Rest, twice (what changes by itself is not the pointer's doing), then with the pointer close by.
    const rest = await page.evaluate(async (sel) => { const W = window.__pvPf, e = document.querySelector(sel); await W.frames(2); const a = W.read(e); await new Promise((f) => setTimeout(f, 220)); const b = W.read(e); const r = e.getBoundingClientRect(); return { a, b, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel).catch(() => null);
    if (!rest) continue;
    const cx = at.x, cy = at.y;
    const look = async (dx, dy, wait = 0, frames = 2) => { const x = cx + dx, y = cy + dy; if (x < 1 || y < 1 || x > vw - 2 || y > vh - 2) return null; await page.mouse.move(x, y); if (wait) await sleep(wait); return page.evaluate(async ([sel, n]) => { const W = window.__pvPf; if (n) await W.frames(n); return W.read(document.querySelector(sel)); }, [sel, frames]).catch(() => null); };
    const props = Object.keys(rest.a).filter((k) => rest.a[k] && rest.b[k] && rest.a[k].every((v, j) => Math.abs(v - rest.b[k][j]) < 0.02));
    const near = await look(26, 17), near2 = near && await look(26, 17, 160);
    if (process.env.PV_DEBUG_PF) console.log('pf', i, JSON.stringify({ at, rest, near, near2, late: await look(26, 17, 500), late2: await look(26.5, 17, 300) }));
    if (!near || !near2) { out.left.push({ y: at.py, why: 'could not be reached' }); continue; }
    const differs = (a, b, k) => a[k] && b[k] && a[k].some((v, j) => Math.abs(v - b[k][j]) > (k === 'opacity' || k === 'scale' ? 0.01 : 0.15));
    const keys = props.filter((k) => differs(rest.a, near2, k));
    if (!keys.length) { await far(); out.left.push({ y: at.py, why: 'no change with the pointer near' }); continue; }
    // Still on its way after two frames with transitions off: the site's own code eases it. Each spot then waits.
    // (A small difference is not easing: a site that measures the part where it now is gets a slightly different
    // answer once the part has moved, and a part that also drifts by itself never reads quite the same twice.)
    const gone = (a, b, k) => a[k] && b[k] ? Math.max(...a[k].map((v, j) => Math.abs(v - b[k][j]))) : 0;
    const eased = keys.some((k) => differs(near, near2, k) && gone(near, near2, k) > Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, near2, k))), wait = eased ? 260 : 0;
    const flat = (o) => keys.flatMap((k) => o[k] || rest.a[k]), R0 = flat(rest.a), same = (v) => v.every((x, j) => Math.abs(x - R0[j]) < 0.12);
    // Not eased: the look is there as soon as the pointer is (read at once, no waiting for a frame). Checked once.
    const q0 = await look(-22, 19, 0, 0) || near, q1 = await look(-22, 19, 0, 2) || near;
    const quick = !eased && keys.every((k) => gone(q0, q1, k) <= Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, q1, k))), ok = (q) => keys.every((k) => gone(q, q1, k) <= Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, q1, k)));
    // (or after one frame, where the site's code waits for the next frame to act)
    await look(26, 17, 0, 2); const fr = quick ? 0 : !eased && ok(await look(-22, 19, 0, 1) || near) ? 1 : 2;
    const centre = await look(0, 0, wait, fr), rings = [], V = [];
    let calm = 0, broke = false;
    for (const r of RINGS) {
      const row = [];
      for (let a = 0; a < ANGLES; a++) { const th = a / ANGLES * 2 * Math.PI, o = await look(Math.round(r * Math.cos(th)), Math.round(r * Math.sin(th)), wait, fr); row.push(o ? flat(o) : null); }
      if (Date.now() - t00 > budgetMs + 15000) { broke = true; break; }
      rings.push(r); V.push(row);
      if (row.every((v) => !v || same(v))) { if (++calm >= 1 && rings.length >= 3) break; } else calm = 0;
    }
    await far();
    const all = V.flat().filter(Boolean), distinct = new Set(all.map((v) => v.map((x) => x.toFixed(1)).join())).size;
    const last = V[V.length - 1] || [];
    if (broke) { out.left.push({ y: at.py, why: 'out of time' }); continue; }
    if (distinct < 5) { out.left.push({ y: at.py, why: 'on or off only (a hover effect)', distinct }); continue; }
    if (!last.every((v) => !v || same(v))) { out.left.push({ y: at.py, why: 'follows the pointer from afar', rings: rings.length }); continue; }
    // Only the numbers that change are kept; the rest stand as at rest.
    const ix = R0.map((_, j) => j).filter((j) => all.some((v) => Math.abs(v[j] - R0[j]) > 0.05));
    const cut = (v) => (v ? ix.map((j) => +v[j].toFixed(2)) : null);
    const n = data.length;
    data.push({ k: keys, z: R0.map((x) => +x.toFixed(3)), ix, r: rings, n: ANGLES, c: cut(centre ? flat(centre) : R0), v: V.map((row) => row.map(cut)), ease: eased ? 1 : 0 });
    await page.evaluate(([sel, n]) => { document.querySelector(sel)?.setAttribute('data-pv-pf', String(n)); }, [sel, n]);
    out.kept++; out.parts.push({ y: at.py, w: at.w, props: keys, reach: rings[rings.length - 1], eased, frames: fr });
  }
  await far();
  await page.evaluate((data) => {
    document.getElementById('preserve-pf-hold')?.remove();
    document.querySelectorAll('[data-preserve-pf]').forEach((e) => e.removeAttribute('data-preserve-pf'));
    if (data.length) { let el = document.getElementById('preserve-pf-data'); if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-pf-data'; document.body.appendChild(el); } el.textContent = JSON.stringify(data); }
    delete window.__pvPf; scrollTo(0, 0);
  }, data).catch(() => {});
  await sleep(300);
  return out;
}

// The stand-in: each part's look for where the pointer is, worked out between the spots kept (rings round the part's
// middle, as it rests). Past the last ring the part is given back to the stylesheet. Only where there is a pointer;
// held still for our own tools.
export const POINTER_FIELD_SCRIPT = `<script id="preserve-pf">(function(){
var D;try{D=JSON.parse(document.getElementById('preserve-pf-data').textContent)}catch(x){return}
if(!D||!D.length||window.__pvStill||!(window.matchMedia&&matchMedia('(hover: hover)').matches))return;
var P=[];D.forEach(function(d,i){var e=document.querySelector('[data-pv-pf="'+i+'"]');if(e)P.push({e:e,d:d,c:null,on:false,cur:null,goal:null,tm:0})});
if(!P.length)return;
var N={transform:6,translate:2,opacity:1,scale:2,rotate:1};
function str(k,v){return k==='transform'?'matrix('+v.join(',')+')':k==='translate'?v[0]+'px '+v[1]+'px':k==='rotate'?v[0]+'deg':k==='scale'?v[0]+' '+v[1]:String(v[0])}
function put(p,v){var d=p.d,z=d.z.slice(),o=0;d.ix.forEach(function(j,q){z[j]=v[q]});d.k.forEach(function(k){p.e.style.setProperty(k,str(k,z.slice(o,o+N[k])),'important');o+=N[k]});p.on=true}
function clear(p){if(!p.on)return;p.d.k.forEach(function(k){p.e.style.removeProperty(k)});p.on=false;p.cur=null;p.tm=performance.now()}
function mid(p){var r=p.e.getBoundingClientRect();p.c=[r.left+r.width/2+scrollX,r.top+r.height/2+scrollY]}
function mix(a,b,t){if(!a)return b;if(!b)return a;return a.map(function(x,j){return x+(b[j]-x)*t})}
function rest(p){return p.d.ix.map(function(j){return p.d.z[j]})}
function val(p,dx,dy){var d=p.d,R=d.r,n=d.n,r=Math.sqrt(dx*dx+dy*dy);if(r>=R[R.length-1])return null;
var th=Math.atan2(dy,dx);if(th<0)th+=2*Math.PI;var f=th/(2*Math.PI)*n,a0=Math.floor(f)%n,a1=(a0+1)%n,t=f-Math.floor(f),k=0;while(R[k]<=r)k++;
function ring(j){return j<0?d.c:mix(d.v[j][a0],d.v[j][a1],t)||rest(p)}
return mix(ring(k-1),ring(k),(r-(k?R[k-1]:0))/(R[k]-(k?R[k-1]:0)))}
var mx=0,my=0,raf=0,lt=0;
function step(now){raf=0;var more=false,dt=Math.min(100,now-(lt||now));lt=now;
P.forEach(function(p){if(!p.c||(!p.on&&now-p.tm>1500)){if(!p.on){mid(p);p.tm=now}}
var g=val(p,mx-p.c[0],my-p.c[1]);
if(!p.d.ease){if(g)put(p,g);else clear(p);return}
var z=rest(p),goal=g||z;p.cur=p.cur||z;var q=1-Math.exp(-dt/90),far=0;p.cur=p.cur.map(function(x,j){var y=x+(goal[j]-x)*q;far=Math.max(far,Math.abs(goal[j]-y));return y});
if(!g&&far<0.05){clear(p);return}put(p,p.cur.map(function(x){return Math.round(x*100)/100}));if(far>=0.05)more=true});
if(more)raf=requestAnimationFrame(step);else lt=0}
addEventListener('mousemove',function(e){mx=e.clientX+scrollX;my=e.clientY+scrollY;if(!raf)raf=requestAnimationFrame(step)},{passive:true});
document.documentElement.addEventListener('mouseleave',function(){mx=my=-1e6;if(!raf)raf=requestAnimationFrame(step)});
addEventListener('resize',function(){P.forEach(function(p){clear(p);p.c=null})});
})();</script>`;
