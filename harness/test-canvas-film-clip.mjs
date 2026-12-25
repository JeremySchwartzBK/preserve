// A see-through drawing is filmed on the colour behind it, so the film is solid where the drawing was clear, and what
// the page shows through the clear part was hidden in the copy: Brandworks' hero draws a row of pictures over its own
// captions, arrows and progress line, and the copy lost all three under the film (Webflow working set, 2026-12-23).
// The recorder notes the edges nothing was ever drawn on (capture.mjs canvasFilms, data-preserve-film-clip), and the
// copy trims the film to the rest. A drawing that fills its canvas is not trimmed. PRESERVE_OFF=filmClip
// Usage: node test-canvas-film-clip.mjs   (needs Playwright's Chromium)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { canvasStills, canvasFilms } from './capture.mjs';

// Canvas a: a square moves across its upper half only, the lower half stays clear over a caption. Canvas b: the
// square bounces over the whole surface.
const PAGE = `<!doctype html><html><body style="margin:0;background:#f7f5f0"><div style="height:200px"></div>
<div style="position:relative;width:400px;height:300px"><p id="cap" style="position:absolute;left:20px;top:220px;margin:0">Caption under the drawing</p>
<canvas id="a" width="400" height="300" style="position:absolute;left:0;top:0;width:400px;height:300px"></canvas></div>
<canvas id="b" width="400" height="300" style="width:400px;height:300px"></canvas>
<script>var a=document.getElementById('a').getContext('2d'),b=document.getElementById('b').getContext('2d');
(function f(t){var p=(t%2000)/2000;a.clearRect(0,0,400,300);a.fillStyle='#c33';a.fillRect(10+p*300,20,80,80);
b.clearRect(0,0,400,300);b.fillStyle='#246';b.fillRect(p*320,Math.abs(Math.sin(p*6.283))*220,80,80);b.fillRect(0,0,400,4);b.fillRect(0,296,400,4);requestAnimationFrame(f)})(0)</script></body></html>`;
const browser = await launch();
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'filmClip'; else delete process.env.PRESERVE_OFF;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcfc-'));
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  await page.setContent(PAGE); await page.waitForTimeout(500);
  const info = {}; await canvasStills(page, out, 'desktop', info);
  const r = await canvasFilms(page, out, 'desktop', info);
  const marks = await page.evaluate(() => ['a', 'b'].map((i) => [document.getElementById(i).getAttribute('data-preserve-film'), document.getElementById(i).getAttribute('data-preserve-film-clip')]));
  await page.close(); return { r, marks };
};
try {
  const { r, marks } = await run(false);
  assert.equal(r.kept, 2, JSON.stringify(r));
  assert.ok(marks[0][0] && marks[1][0], 'both are filmed: ' + JSON.stringify(marks));
  const c = (marks[0][1] || '').split(' ').map(Number);
  assert.equal(c.length, 4, 'the half-clear drawing carries its clear edges: ' + JSON.stringify(marks));
  assert.ok(c[2] >= 55 && c[2] <= 66, 'the lower part (from 100 of 300 down) is trimmed, with a little room: ' + c);
  assert.ok(c[0] === 0 && c[1] === 0 && c[3] === 0, 'the other sides are not: ' + c);
  assert.equal(marks[1][1], null, 'a drawing that reaches every side is not trimmed');
  assert.deepEqual(r.films[0].clip, c);
  const old = await run(true);
  assert.equal(old.marks[0][1], null, 'nothing is noted with the rule off');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
console.log('ok: a film of a see-through drawing is trimmed to what was drawn');
process.exit(0);
