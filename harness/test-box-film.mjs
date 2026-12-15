// A set of cards that trade places AND keep changing inside (each plays its own little show when its turn comes) is
// kept as a film of one round (box-films.mjs): ramp.com's hero moved its cards in the copy but showed each one frozen
// (2026-12-13). A set whose cards only trade places is left to the stand-in that moves them.
// Usage: node test-box-film.mjs   (needs Playwright's Chromium and ffmpeg)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch } from './lib.mjs';
import { boxFilms } from './box-films.mjs';

try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.log('box film: skipped (no ffmpeg here)'); process.exit(0); }
// Two sets, as the stepping-set recorder leaves them: a pause of half a second and four places, so a round of two seconds.
const cy = JSON.stringify({ T: 500, d: 100, m: [3, 0, 1, 2], keys: ['t'], places: [] });
const PAGE = `<!doctype html><html><body style="margin:0;background:#fafafa"><div style="height:200px"></div>
<div id="a" data-pv-cycle='${cy}' style="position:relative;width:640px;height:240px;background:#eee">${[0, 1, 2, 3].map((i) => `<div data-pv-cyc="${i}" style="position:absolute;left:${i * 160}px;top:20px;width:150px;height:200px;background:#369"><b>0</b></div>`).join('')}</div>
<div style="height:60px"></div>
<div id="b" data-pv-cycle='${cy}' style="width:640px;height:240px;background:#eee">${[0, 1, 2, 3].map((i) => `<div data-pv-cyc="${i}" style="display:inline-block;width:150px;height:200px;background:#963"><b>still</b></div>`).join('')}</div>
<script>var n=0;setInterval(function(){n++;document.querySelectorAll('#a b').forEach(function(b,i){b.textContent=String(n+i);b.parentElement.style.background=n%10<5?'#369':'#396'})},100)</script></body></html>`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvbf-'));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.setContent(PAGE);
  await page.waitForTimeout(300);
  const r = await boxFilms(page, out, 'desktop');
  assert.equal(r.seen, 2, JSON.stringify(r));
  assert.equal(r.kept, 1, 'the set whose cards change inside is filmed, the other is not: ' + JSON.stringify(r));
  assert.deepEqual(r.left.map((x) => x.why), ['the cards do not change inside']);
  const f = r.films[0];
  assert.equal(f.T, 2000); assert.deepEqual([f.w, f.h], [640, 240], 'the film is the box, no more: ' + JSON.stringify(f));
  const marks = await page.evaluate(() => ['a', 'b'].map((i) => { const e = document.getElementById(i); return [e.getAttribute('data-preserve-boxfilm'), e.hasAttribute('data-pv-cycle'), e.getAttribute('data-preserve-boxpos'), !!e.querySelector('[data-pv-cyc]')]; }));
  assert.deepEqual(marks[0], ['boxfilm-desktop-0.webm', false, null, false], 'the filmed set is marked and its stand-in steps aside: ' + JSON.stringify(marks));
  assert.deepEqual(marks[1], [null, true, null, true], 'the other keeps its stand-in: ' + JSON.stringify(marks));
  for (const ext of ['webm', 'mp4', 'jpg']) assert.ok(fs.statSync(path.join(out, 'stills', 'boxfilm-desktop-0.' + ext)).size > 800, ext + ' is saved');
  const secs = +execFileSync('ffprobe', ['-v', '0', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(out, 'stills', 'boxfilm-desktop-0.mp4')]).toString().trim();
  assert.ok(Math.abs(secs - 2) < 0.15, 'the film runs for the round, two seconds: ' + secs);
} finally { await browser.close(); }
console.log('box film: ok');
process.exit(0);
