// A film that starts by itself when its window opens waits for the window in the copy (build.mjs ACT_SCRIPT).
// ramp.com's "Watch video" button opens a window whose film plays at once. Kept hidden in the copy, such a film must
// not start with the page (unseen, with its sound); it starts from its beginning when the press opens the window, and
// stops when the window closes.
// Usage: node test-acts-window-film.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const film = fs.readFileSync(new URL('./fixtures/three-seconds.webm', import.meta.url));
const acts = [{ k: 'c', t: ['b'], ch: {}, add: ['w'], u: { again: true } }];
const PAGE = `<!doctype html><html><body style="margin:0"><button data-pv-at="b" style="position:absolute;left:20px;top:20px;width:120px;height:40px">Watch</button>
<div id="w" data-pv-at="w" data-pv-hide="" style="display:none!important;position:fixed;left:0;top:100px;width:400px;height:300px"><video id="v" autoplay muted playsinline controls src="/film.webm" style="width:100%"></video><button aria-label="Close" style="position:absolute;right:0;top:0;width:30px;height:30px"><svg width="20" height="20"><path d="M2 2 18 18"></path></svg></button></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.route('https://site.test/film.webm', (r) => r.fulfill({ contentType: 'video/webm', body: film }));
  await ctx.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  await page.waitForTimeout(1200);
  const look = () => page.evaluate(() => { const v = document.getElementById('v'); return { shown: getComputedStyle(document.getElementById('w')).display !== 'none', paused: v.paused, t: +v.currentTime.toFixed(2) }; });
  let s = await look();
  assert.deepEqual([s.shown, s.paused, s.t], [false, true, 0], 'hidden with the page, the film waits: ' + JSON.stringify(s));
  await page.mouse.click(80, 40); await page.waitForTimeout(900);
  s = await look();
  assert.ok(s.shown && !s.paused && s.t > 0.2, 'the press opens the window and the film plays: ' + JSON.stringify(s));
  await page.mouse.click(80, 40); await page.waitForTimeout(1300);
  s = await look();
  assert.ok(!s.shown && s.paused, 'closed again, it stops: ' + JSON.stringify(s));
  await page.mouse.click(80, 40); await page.waitForTimeout(400);
  s = await look();
  assert.ok(s.shown && !s.paused && s.t < 0.9, 'and opens from its beginning the next time: ' + JSON.stringify(s));
  // The window's own X closes it too, though capture only noted the second press as the way to close it.
  await page.mouse.click(385, 115); await page.waitForTimeout(1300);
  s = await look();
  assert.ok(!s.shown && s.paused, 'its own close button closes it: ' + JSON.stringify(s));
} finally { await browser.close(); }
console.log('acts window film: ok');
