// A drawing that is slow to make is filmed picture by picture, on a clock stepped one thirtieth of a second at a
// time, so the film is smooth however slow the machine: filmed as time passes, a heavy drawing on a machine with no
// graphics card gave a film with each picture three times over, and the copy's background moved in jerks (a template's
// swirling hero background, spot check 4, 2026-12-19). A drawing that does not go by frame callbacks is filmed as
// time passes, as before. Afterwards the page's clock never runs backwards and its frames keep coming.
// Usage: node test-canvas-film-stepped.mjs   (needs Playwright's Chromium; the stepped part needs ffmpeg)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch } from './lib.mjs';
import { canvasStills, canvasFilms } from './capture.mjs';

let ff = true; try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ff = false; }
// Canvas a: a bar that crosses by the clock, never repeating within the film; each drawing takes a while to make and
// then waits five milliseconds by reading the clock over and over (which must not hang on a stepped clock).
// Canvas b: the same bar, drawn from a timer, not from frame callbacks.
const PAGE = `<!doctype html><html><body style="margin:0;background:#fafafa"><div style="height:200px"></div>
<canvas id="a" width="320" height="200" style="width:320px;height:200px"></canvas><canvas id="b" width="320" height="200" style="width:320px;height:200px"></canvas>
<script>var a=document.getElementById('a').getContext('2d'),b=document.getElementById('b').getContext('2d');window.__back=0;window.__last=0;
function bar(x,t){x.fillStyle='#fff';x.fillRect(0,0,320,200);x.fillStyle='#c33';x.fillRect((t/20)%300,0,20,200);x.fillStyle='#246';x.fillRect(0,(t/97)%190,320,10)}
(function f(){var t=performance.now();if(t<window.__last)window.__back++;window.__last=t;var z=0;for(var i=0;i<4e7;i++)z+=i%7;var e=performance.now()+5;while(performance.now()<e){}bar(a,t);requestAnimationFrame(f)})();
setInterval(function(){bar(b,performance.now())},40)</script></body></html>`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcfs-'));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.setContent(PAGE);
  await page.waitForTimeout(500);
  const info = {};
  await canvasStills(page, out, 'desktop', info);
  const r = await canvasFilms(page, out, 'desktop', info, { maxSeconds: 4 });
  assert.equal(r.kept, 2, 'both drawings are filmed: ' + JSON.stringify(r));
  const [fa, fb] = r.films;
  assert.ok(!fb.stepped, 'a drawing made from a timer is filmed as time passes: ' + JSON.stringify(fb));
  // The page carries on: time never ran backwards, and frames keep coming.
  const after = await page.evaluate(() => new Promise((res) => { const t0 = performance.now(); let n = 0; const f = () => { n++; if (n >= 3) res({ back: window.__back, frames: n, ok: performance.now() >= t0, date: Math.abs(Date.now() - new Date().getTime()) < 50 }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  assert.deepEqual(after, { back: 0, frames: 3, ok: true, date: true }, 'the page carries on after the film: ' + JSON.stringify(after));
  if (!ff) { console.log('canvas film, stepped: only the fallback checked (no ffmpeg here)'); process.exit(0); }
  assert.ok(fa.stepped >= 110 && fa.stepped <= 121, 'the slow drawing is filmed picture by picture, about 120 of them for four seconds: ' + JSON.stringify(fa));
  // Every picture of the film differs from the one before.
  const mark = await page.evaluate(() => document.getElementById('a').getAttribute('data-preserve-film'));
  const mp4 = path.join(out, 'stills', mark.replace(/\.webm$/, '.mp4'));
  assert.ok(fs.statSync(path.join(out, 'stills', mark)).size > 3000 && fs.statSync(mp4).size > 3000, 'both files are saved');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcfs-f-'));
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', mp4, '-vf', 'scale=160:100,format=gray', '-f', 'rawvideo', path.join(dir, 'f.raw')]);
  const raw = fs.readFileSync(path.join(dir, 'f.raw')), n = raw.length / 16000; let moved = 0;
  for (let k = 1; k < n; k++) { let d = 0; for (let j = 0; j < 16000; j++) d += Math.abs(raw[k * 16000 + j] - raw[(k - 1) * 16000 + j]); if (d / 16000 > 0.5) moved++; }
  assert.equal(n, fa.stepped, 'the film holds every picture');
  assert.ok(moved >= (n - 1) * 0.95, `each picture differs from the one before (${moved} of ${n - 1})`);
  console.log('canvas film, stepped: ok ' + JSON.stringify({ pictures: n, moved }));
} finally { await browser.close(); }
process.exit(0);
