// A drawing the site keeps as a still while it is off screen and swaps for a live one when it comes into view
// (Squarespace's moving section backgrounds; a template's footer of drifting cubes stood still in the copy, spot
// check 4, 2026-12-19): off screen a plain canvas holds the last picture; in view that one is hidden and a new canvas
// beside it draws the motion, slowly. The photograph is taken of the still one; the film must be of the live one, and
// stand where the photograph does. Two made-up sections: one hides its still at once, one a second and a half late.
// Usage: node test-canvas-film-swapped.mjs   (needs Playwright's Chromium)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { canvasStills, canvasFilms } from './capture.mjs';

const PAGE = `<!doctype html><html><body style="margin:0"><div style="height:1500px"></div>
<div class="bg" data-late="0" style="position:relative;height:300px"><canvas class="still" width="600" height="300" style="display:block;position:absolute;inset:0;width:100%;height:100%"></canvas></div>
<div style="height:1500px"></div>
<div class="bg" data-late="1500" style="position:relative;height:300px"><canvas class="still" width="600" height="300" style="display:block;position:absolute;inset:0;width:100%;height:100%"></canvas></div>
<div style="height:1500px"></div>
<script>document.querySelectorAll('.bg').forEach(function(box){var still=box.querySelector('.still'),sx=still.getContext('2d'),live=null,on=false,late=+box.dataset.late;
function draw(x,t){var g=x.createLinearGradient(0,0,600,0);var a=(Math.sin(t/4000)+1)/2;g.addColorStop(0,'rgb('+Math.round(40+a*160)+',80,160)');g.addColorStop(1,'rgb(200,'+Math.round(60+a*150)+',40)');x.fillStyle=g;x.fillRect(0,0,600,300)}
draw(sx,0);
new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&!on){on=true;setTimeout(function(){if(!on)return;still.style.display='none';live=document.createElement('canvas');live.width=600;live.height=300;live.style.cssText='position:absolute;inset:0;width:100%;height:100%';box.appendChild(live);var x=live.getContext('2d');(function f(t){if(!live)return;draw(x,t);requestAnimationFrame(f)})(0)},late)}
else if(!e.isIntersecting&&on){on=false;if(live){sx.drawImage(live,0,0);live.remove();live=null}still.style.display='block'}})}).observe(box)});</script></body></html>`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcfs-'));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.setContent(PAGE);
  await page.waitForTimeout(500);
  const info = {};
  await canvasStills(page, out, 'desktop', info);
  const tagged = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.className + ':' + (c.getAttribute('data-preserve-canvas') || '')));
  assert.equal(tagged.filter((t) => /^still:.*\.png$/.test(t)).length, 2, 'both stills are photographed off screen: ' + JSON.stringify(tagged));
  const r = await canvasFilms(page, out, 'desktop', info, { maxSeconds: 4 });
  assert.equal(r.kept, 2, 'both live drawings are filmed: ' + JSON.stringify({ ...r, films: r.films.length }));
  const marks = await page.evaluate(() => [...document.querySelectorAll('canvas.still')].map((c) => c.getAttribute('data-preserve-film')));
  assert.ok(marks.every((m) => /\.webm$/.test(m || '')), 'each film stands where its photograph does: ' + JSON.stringify(marks));
  for (const m of marks) assert.ok(fs.statSync(path.join(out, 'stills', m)).size > 3000, 'the film is saved');
} finally { await browser.close(); }
console.log('canvas film, swapped for a live one in view: ok');
process.exit(0);
