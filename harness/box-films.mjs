// A box that plays a show the recorders cannot replay is kept as a film of one round, played in its place: the last
// resort, after the scene recorder, the swap recorder and the stepping sets (capture.mjs). ramp.com's hero is a fan of
// cards that trade places every three seconds, and the card in the middle then plays its own little demo (numbers
// counting up, words typed, shapes drawn: 12,000 changes a round, with elements put in and taken out); the copy moved
// the cards and showed each one frozen (2026-12-13).
//
// Looked for where a stepping set's cards keep changing inside. Its round is known (the pause times the number of
// places), so the film is cut to exactly that and loops without a seam. The frames are the browser's own (the
// screencast it sends its debugger), cut to the box; putting them together needs ffmpeg, which the runner has. A box
// something else lies over, or that does not fit the window, is left as it was.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { sleep } from './lib.mjs';

const run = (bin, args) => new Promise((resolve, reject) => execFile('nice', ['-n', '10', bin, ...args], { timeout: 240000, maxBuffer: 1 << 20 }, (e, so) => (e ? reject(e) : resolve(String(so)))));
const ffmpeg = (args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

export async function boxFilms(page, outDir, prof, { maxFilms = 2, maxSeconds = 45, budgetMs = 150000 } = {}) {
  const t00 = Date.now(), out = { seen: 0, kept: 0, films: [], left: [] };
  const n = await page.evaluate(() => { let k = 0; for (const p of document.querySelectorAll('[data-pv-cycle]')) { if (p.closest('[data-pv-scene],[data-pv-tick],[data-preserve-swapbox]')) continue; p.setAttribute('data-preserve-bf', String(k++)); } return k; }).catch(() => 0);
  if (!n) return out;
  const clear = (y) => page.evaluate((y) => { document.querySelectorAll('[data-preserve-bf]').forEach((e) => e.removeAttribute('data-preserve-bf')); if (y != null) scrollTo(0, y); }, y).catch(() => {});
  if (!await ffmpeg(['-version']).then(() => true, () => false)) { await clear(null); return { ...out, left: [{ why: 'no ffmpeg' }] }; }
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  fs.mkdirSync(path.join(outDir, 'stills'), { recursive: true });
  for (let i = 0; i < n && out.kept < maxFilms; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    out.seen++;
    // Does anything inside the cards change by itself (other than the cards' own places)? Watched a few seconds.
    const look = await page.evaluate(async (i) => {
      const g = document.querySelector(`[data-preserve-bf="${i}"]`); if (!g) return null;
      g.scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 700));
      let cy; try { cy = JSON.parse(g.getAttribute('data-pv-cycle')); } catch { return { why: 'no round' }; }
      const T = cy.T * (cy.m || []).length; if (!(T > 0)) return { why: 'no round' };
      let inner = 0; const mo = new MutationObserver((ms) => { for (const m of ms) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (e && e !== g && e.parentElement !== g) inner++; } });
      mo.observe(g, { subtree: true, attributes: true, childList: true, characterData: true });
      await new Promise((r) => setTimeout(r, Math.min(Math.max(4000, cy.T * 1.5), 8000))); mo.disconnect();
      const r = g.getBoundingClientRect(), x = Math.max(0, r.left), y = Math.max(0, r.top), w = Math.min(innerWidth, r.right) - x, h = Math.min(innerHeight, r.bottom) - y;
      if (inner < 12) return { why: 'the cards do not change inside', inner };
      if (r.height > innerHeight + 2 || w < 120 || h < 80) return { why: 'does not fit the window' };
      // Nothing else may lie over it: the film would hold that too.
      let over = 0, all = 0; for (let a = 1; a < 6; a++) for (let b = 1; b < 4; b++) { all++; const e = document.elementFromPoint(x + w * a / 6, y + h * b / 4); if (!e || !(e === g || g.contains(e))) over++; }
      if (over > all * 0.15) return { why: 'something lies over it', over };
      return { T, inner, x, y, w, h, vw: innerWidth, pos: getComputedStyle(g).position };
    }, i).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (!look) continue;
    if (!look.T) { out.left.push(look); continue; }
    if (look.T > maxSeconds * 1000) { out.left.push({ why: 'round too long', T: look.T }); continue; }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pvbf-'));
    try {
      await page.mouse.move(2, 2).catch(() => {});
      const cdp = await page.context().newCDPSession(page), frames = [];
      cdp.on('Page.screencastFrame', (f) => { const file = path.join(tmp, frames.length + '.jpg'); frames.push([f.metadata.timestamp, file]); fs.writeFileSync(file, Buffer.from(f.data, 'base64')); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 });
      await sleep(look.T + 400);
      await cdp.send('Page.stopScreencast').catch(() => {}); await cdp.detach().catch(() => {});
      if (frames.length < 20 || frames[frames.length - 1][0] - frames[0][0] < look.T / 1000 * 0.9) { out.left.push({ why: 'too few frames', frames: frames.length }); continue; }
      // The frames come at the pace the page drew them, each with its own moment: put back at those moments, cut to
      // the round, at thirty a second.
      let list = ''; frames.forEach(([t, f], k) => { list += `file '${f}'\nduration ${(k + 1 < frames.length ? frames[k + 1][0] - t : 0.033).toFixed(4)}\n`; });
      fs.writeFileSync(path.join(tmp, 'list.txt'), list);
      const dim = await run('ffprobe', ['-v', '0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', frames[0][1]]).then((so) => so.trim().split(',').map(Number), () => null);
      if (!dim || !(dim[0] > 0)) { out.left.push({ why: 'frames not read' }); continue; }
      const k = dim[0] / look.vw, even = (v) => Math.max(2, Math.floor(v / 2) * 2);
      const cx = Math.round(look.x * k), cy = Math.round(look.y * k), cw = even(Math.min(look.w * k, dim[0] - cx)), ch = even(Math.min(look.h * k, dim[1] - cy)), crop = `crop=${cw}:${ch}:${cx}:${cy}`;
      const name = 'boxfilm-' + prof + '-' + i, full = path.join(outDir, 'stills', name + '.webm'), mp4 = path.join(outDir, 'stills', name + '.mp4'), still = path.join(outDir, 'stills', name + '.jpg'), secs = (look.T / 1000).toFixed(3);
      const src = ['-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-t', secs, '-an'];
      await ffmpeg([...src, '-vf', crop + ',fps=30', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'medium', '-movflags', '+faststart', mp4]);
      await ffmpeg([...src, '-vf', crop + ',fps=30', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', full]);
      await ffmpeg(['-i', frames[0][1], '-vf', crop, '-q:v', '3', still]);
      // The box keeps its place and size; our stand-in for the cards steps aside (export-static.mjs puts the film in).
      await page.evaluate(([i, f, pos]) => { const g = document.querySelector(`[data-preserve-bf="${i}"]`); if (!g) return; g.setAttribute('data-preserve-boxfilm', f); if (pos === 'static') g.setAttribute('data-preserve-boxpos', 'static');
        g.removeAttribute('data-pv-cycle'); for (const c of g.children) c.removeAttribute('data-pv-cyc'); }, [i, name + '.webm', look.pos]).catch(() => {});
      out.kept++; out.films.push({ T: look.T, w: cw, h: ch, frames: frames.length, inner: look.inner, webm: fs.statSync(full).size, mp4: fs.statSync(mp4).size });
    } catch (e) { out.left.push({ why: 'error: ' + String(e.message).split('\n')[0].slice(0, 160) }); }
    finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  await clear(y0);
  if (out.seen) await sleep(300);
  return out;
}

// The film is a picture of the box at the width of the capture. Where the box follows the window it is laid over the
// box and keeps its proportions. A box of a set size that the site's own code shrank and centred for a narrower
// window (ramp.com: a 1440-wide stage inside a strip that cuts it off, scaled by a script that is gone) no longer
// follows anything: the film then takes the height of the part that cuts it off and sits in its middle, as the stage
// did (Jeremy's review, 2026-12-14: the film stayed full size at the left edge).
export const BOX_FILM_FIT = `<script id="preserve-boxfilm">(function(){
var vs=[].slice.call(document.querySelectorAll('[data-pv-boxfilm]>video[data-pv-film]'));if(!vs.length)return;
function clip(b){var p=b.parentElement;for(var i=0;i<8&&p&&p!==document.documentElement;i++,p=p.parentElement){if(getComputedStyle(p).overflowX!=='visible')return p}return null}
function fit(){vs.forEach(function(v){var b=v.parentElement,c=v.__pvc||(v.__pvc=clip(b)),W=b.offsetWidth,H=b.offsetHeight;
if(!c||!W||!H||W<=c.clientWidth+1){v.style.transform='';return}
var cw=c.clientWidth,ch=c.clientHeight,s=ch>0&&ch<H-1?ch/H:1,br=b.getBoundingClientRect(),cr=c.getBoundingClientRect(),k=br.width/W||1;
v.style.transformOrigin='0 0';v.style.transform='translate('+(((cw-W*s)/2-(br.left-cr.left-c.clientLeft))/k)+'px,0) scale('+s/k+')'})}
fit();addEventListener('resize',fit);addEventListener('load',fit);
if('ResizeObserver' in window){var ro=new ResizeObserver(fit);vs.forEach(function(v){if(v.__pvc)ro.observe(v.__pvc)})}
})();</script>`;
