// A canvas that keeps drawing by itself is kept as a short film of one round of what it shows, played in the place of
// its picture (capture.mjs canvasFilms, export-static.mjs). ramp.com's product walk-through is a Lottie animation on a
// canvas: the copy showed one frozen frame (2026-12-13). A canvas that does not move keeps its picture only.
// Usage: node test-canvas-film.mjs   (needs Playwright's Chromium)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { canvasStills, canvasFilms } from './capture.mjs';

// A square crosses in one second, then rests for two: a round every three seconds. The second canvas is drawn once.
const PAGE = `<!doctype html><html><body style="margin:0;background:#fafafa"><div style="height:300px"></div>
<canvas id="a" width="320" height="200" style="width:320px;height:200px"></canvas><canvas id="b" width="320" height="200" style="width:320px;height:200px"></canvas>
<script>var a=document.getElementById('a').getContext('2d'),b=document.getElementById('b').getContext('2d');b.fillStyle='#246';b.fillRect(40,40,90,90);b.fillStyle='#fc0';b.fillRect(150,60,60,60);
(function f(t){var p=(t%3000)/1000;a.fillStyle='#fff';a.fillRect(0,0,320,200);a.fillStyle='#c33';a.fillRect(20+Math.min(1,p)*220,70,60,60);requestAnimationFrame(f)})(0)</script></body></html>`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcf-'));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.setContent(PAGE);
  await page.waitForTimeout(500);
  const info = {};
  await canvasStills(page, out, 'desktop', info);
  const r = await canvasFilms(page, out, 'desktop', info);
  assert.equal(r.seen, 2, JSON.stringify(r));
  assert.equal(r.kept, 1, 'the moving canvas is filmed, the still one is not: ' + JSON.stringify(r));
  const f = r.films[0];
  assert.ok(f.looped && Math.abs(f.T - 3000) <= 150, 'one round of three seconds: ' + JSON.stringify(f));
  assert.deepEqual(r.left.map((x) => x.why), ['still']);
  const marks = await page.evaluate(() => ['a', 'b'].map((i) => document.getElementById(i).getAttribute('data-preserve-film')));
  assert.ok(/\.webm$/.test(marks[0]) && !marks[1], JSON.stringify(marks));
  const file = path.join(out, 'stills', marks[0]);
  assert.ok(fs.statSync(file).size > 3000, 'the film is saved');
  // It plays, and runs about as long as the round.
  const play = await browser.newPage();
  await play.goto('about:blank');
  const dur = await play.evaluate(async (b64) => { const v = document.createElement('video'); v.muted = true; v.src = 'data:video/webm;base64,' + b64; document.body.appendChild(v);
    await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('does not load')); });
    await v.play(); const t0 = performance.now(); await new Promise((r) => { v.onended = r; setTimeout(r, 6000); }); return [v.videoWidth, v.videoHeight, Math.round(performance.now() - t0)]; }, fs.readFileSync(file).toString('base64'));
  assert.deepEqual(dur.slice(0, 2), [320, 200]);
  assert.ok(Math.abs(dur[2] - 3000) < 500, 'plays for about three seconds: ' + dur[2]);
} finally { await browser.close(); }
console.log('canvas film: ok');
process.exit(0);
