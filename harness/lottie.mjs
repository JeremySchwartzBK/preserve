// A drawing that an animation player keeps redrawing (a Lottie: the designer's After Effects animation, saved as a
// data file and drawn into the page by the open-source lottie-web player, usually as an SVG). The site's code is
// dropped, so the copy showed the one frame the drawing stood at when the page was saved: Advalo's five animated
// figures and Jucas's ten stood still, and the check held both (Webflow round f3, 2026-12-22; 7 of the 42 Webflow
// home pages measured by then use them, Webflow has an element for it).
//
// No recorder can keep such a drawing as it plays: every frame rewrites hundreds of attributes. But the whole show
// is in the owner's data file, which the capture has, so the copy plays that file itself, with the same open-source
// player (lottie-web, MIT, shipped inside the Preserve; nothing is fetched from anywhere else).
//
// Found by what is in the page, whatever built it: an SVG the player drew (it numbers the parts it makes
// "__lottie_element_N"), whose box or a wrapper of that box alone names a .json or .lottie file, and which is seen
// changing by itself while in view. One that only moves with the scroll or under the pointer, or has ended, is left
// as it is. Kept on the box as data-pv-lottie; export-static.mjs turns the file into a script beside the page
// (a Preserve makes no connections) and build.mjs adds LOTTIE_SCRIPT, which starts each drawing as it comes near.
import zlib from 'node:zlib';
import fs from 'node:fs';
import { createRequire } from 'node:module';

export const LOTTIE_MARK = '[id^="__lottie_element_"]';
// The player itself, as published.
export const playerFile = () => createRequire(import.meta.url).resolve('lottie-web/build/player/lottie.min.js');
export const playerSource = () => fs.readFileSync(playerFile(), 'utf8');

// Capture step, in the page. Marks each such box; says what it left and why.
export async function drawnAnimations(page) {
  return page.evaluate(async (MARK) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = { found: 0, kept: 0, left: [] };
    const svgs = [...document.querySelectorAll('svg')].filter((s) => s.querySelector(MARK) && !s.closest('svg svg'));
    if (!svgs.length) return out;
    const y0 = scrollY;
    for (const s of svgs) {
      const box = s.parentElement; if (!box || box.hasAttribute('data-pv-lottie')) continue;
      out.found++;
      // The file: named on the box, or on a wrapper that holds this drawing and no other.
      const chain = []; for (let e = box, k = 0; e && e !== document.body && k < 3; e = e.parentElement, k++) { if (k && svgs.some((o) => o !== s && e.contains(o))) break; chain.push(e); }
      let src = null;
      for (const e of chain) { for (const a of e.attributes) { const v = a.value.trim(); if (!/^data-pv-/.test(a.name) && /\.(json|lottie)(\?[^\s]*)?$/i.test(v) && !/\s/.test(v)) { try { src = new URL(v, document.baseURI).href; } catch {} if (src) break; } } if (src) break; }
      if (!src) { out.left.push({ why: 'no file named' }); continue; }
      const r0 = box.getBoundingClientRect(); if (r0.width < 4 || r0.height < 4) { out.left.push({ why: 'not shown', src: src.slice(-48) }); continue; }
      // Does it play by itself? Looked at while it is in view and the page is still.
      box.scrollIntoView({ block: 'center' }); await sleep(700);
      let n = 0; const mo = new MutationObserver((m) => { n += m.length; });
      mo.observe(s, { subtree: true, attributes: true, childList: true }); await sleep(1300); mo.disconnect();
      if (n < 4) { out.left.push({ why: 'does not move by itself', src: src.slice(-48) }); continue; }
      const at = (names) => { for (const e of chain) for (const nm of names) { const v = e.getAttribute(nm); if (v != null) return v; } return null; };
      const loop = at(['data-loop', 'data-anim-loop', 'loop']), dir = at(['data-direction']);
      // How long one round is to take, in seconds, where the page says so (Webflow's "duration" setting, data-duration:
      // its code plays the file at its own length over this one; 0 is the file's own pace). A hint that only adds:
      // without it the file plays at its own pace.
      const dur = parseFloat(at(['data-duration']));
      box.setAttribute('data-pv-lottie', JSON.stringify({ src, loop: loop != null && /^(0|false)$/i.test(loop.trim()) ? 0 : 1, dir: dir != null && +dir === -1 ? -1 : 1, ...(dur > 0 && dur < 3600 ? { dur } : {}) }));
      out.kept++;
    }
    scrollTo(0, y0);
    return out;
  }, LOTTIE_MARK);
}

// The files in a zip (a .lottie file is one), by name. Stored and deflated entries, which is all a zip writer makes.
export function unzip(buf) {
  const files = {};
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return files;
  const count = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < count && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), at = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.slice(start, start + csize);
    try { files[name] = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null; } catch { files[name] = null; }
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
const dataUri = (name, bytes) => `data:${MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream'};base64,${bytes.toString('base64')}`;

// The animation a data file holds, as the player takes it, with the pictures it uses written into it. `other(path)`
// gives the bytes of a file the animation names beside itself (a plain .json with its pictures in a folder), or null.
// Null when the bytes are not an animation.
export async function animationData(buf, other = async () => null) {
  let data = null, pics = {};
  if (buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50) {
    const z = unzip(buf);
    let want = null;
    try { const m = JSON.parse(z['manifest.json'].toString('utf8')); const id = m.activeAnimationId || m.animations?.[0]?.id; if (id) want = [`animations/${id}.json`, `a/${id}.json`].find((n) => z[n]); } catch {}
    want ||= Object.keys(z).find((n) => /^(animations|a)\/[^/]+\.json$/.test(n) && z[n]);
    if (!want) return null;
    try { data = JSON.parse(z[want].toString('utf8')); } catch { return null; }
    for (const n in z) if (z[n] && /^(images|i)\//.test(n)) pics[n.split('/').pop()] = z[n];
  } else {
    try { data = JSON.parse(buf.toString('utf8')); } catch { return null; }
  }
  if (!data || !Array.isArray(data.layers) || !(data.op > data.ip) || !(data.fr > 0)) return null;
  for (const a of data.assets || []) {
    if (!a || typeof a.p !== 'string' || a.e === 1 || /^data:/.test(a.p) || a.layers) continue;
    const bytes = pics[a.p.split('/').pop()] || await other((a.u || '') + a.p).catch(() => null);
    if (bytes) { a.p = dataUri(a.p, bytes); a.u = ''; a.e = 1; }
  }
  return data;
}

// In the copy: each marked box plays its file once it comes near the window. The player and each file are scripts
// beside the page (a/…), asked for only then. The saved frame stays until the player has drawn its first.
export const LOTTIE_SCRIPT = `<script id="preserve-lottie">(function(){
var L=[].slice.call(document.querySelectorAll('[data-pv-lottie]'));if(!L.length)return;
var D={},W={},asked={},lib=0,Q=[];
window.__pvLottie=function(id,d){D[id]=d;(W[id]||[]).forEach(function(f){f()});W[id]=[]};
function add(src,ok){var s=document.createElement('script');s.src=src;if(ok)s.onload=ok;document.head.appendChild(s)}
function start(e){if(e.__pvL)return;var c;try{c=JSON.parse(e.getAttribute('data-pv-lottie'))}catch(x){return}if(!c||!c.f||!c.p)return;e.__pvL=1;
function go(){if(e.__pvL===2||!window.lottie||!D[c.id])return;e.__pvL=2;
[].slice.call(e.children).forEach(function(o){var t=o.tagName.toLowerCase();if(t==='svg'||t==='canvas')o.remove()});
var a;try{a=window.lottie.loadAnimation({container:e,renderer:'svg',loop:c.loop!==0,autoplay:false,animationData:JSON.parse(JSON.stringify(D[c.id]))})}catch(x){return}
if(c.dur>0)try{var n=a.getDuration();if(n>0&&Math.abs(n-c.dur)>.01)a.setSpeed(n/c.dur)}catch(x){}
if(c.dir===-1){a.setDirection(-1);a.goToAndStop(Math.max(0,a.totalFrames-1),true)}a.play();e.__pvAnim=a}
if(window.lottie)go();else{Q.push(go);if(!lib){lib=1;add(c.p,function(){Q.forEach(function(g){g()});Q=[]})}}
if(!D[c.id]){(W[c.id]=W[c.id]||[]).push(go);if(!asked[c.id]){asked[c.id]=1;add(c.f)}}}
if(!('IntersectionObserver' in window)){L.forEach(start);return}
var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){io.unobserve(x.target);start(x.target)}})},{rootMargin:'400px'});
L.forEach(function(e){io.observe(e)});
})();</script>`;
