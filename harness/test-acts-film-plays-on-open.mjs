// A film that the press starts live, in the window the press opens by restyling a layer, starts in the copy too
// (interact.mjs notes it as data-pv-fplay; build.mjs ACT_SCRIPT). Capital Group's "watch the film" button opened
// the window in the copy with the film standing still, waiting for its own play button (2026-12-23). Here: the
// press opens the window and the film plays from its start; the window's close box closes it and the film stops;
// another press that restyles the page (and so has the film among its parts) but leaves the film unseen does not
// start it. Usage: node test-acts-film-plays-on-open.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const film = fs.readFileSync(new URL('./fixtures/three-seconds.webm', import.meta.url));
const acts = [
  { k: 'c', t: ['b'], ch: { w: { s: { opacity: [null, '1'], 'pointer-events': [null, 'auto'] } }, body: { s: { overflow: [null, 'hidden'] } } }, add: [], u: { esc: true } },
  { k: 'c', t: ['m'], ch: { body: { s: { 'background-color': [null, 'rgb(240, 240, 255)'] } } }, add: [], u: { again: true } },
];
const PAGE = `<!doctype html><html><head><style>#w{opacity:0;pointer-events:none}</style></head><body data-pv-at="body" style="margin:0;height:1500px">
<div data-pv-at="b" style="position:absolute;left:20px;top:20px;width:120px;height:40px;background:#dd8">Watch</div>
<div data-pv-at="m" style="position:absolute;left:200px;top:20px;width:120px;height:40px;background:#8dd">Tint</div>
<div id="w" data-pv-at="w" style="position:fixed;inset:0;background:#000;z-index:50"><video id="v" data-pv-fplay="" muted playsinline loop controls src="/film.webm" style="position:absolute;left:100px;top:100px;width:400px"></video>
<div class="close_modal" style="position:absolute;right:20px;top:20px;width:40px;height:40px;background:#fff"></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.route('https://site.test/film.webm', (r) => r.fulfill({ contentType: 'video/webm', body: film }));
  await ctx.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await page.waitForTimeout(800);
  const look = () => page.evaluate(() => { const v = document.getElementById('v'); return { open: getComputedStyle(document.getElementById('w')).opacity === '1', paused: v.paused, t: +v.currentTime.toFixed(2) }; });
  let s = await look();
  assert.deepEqual([s.open, s.paused], [false, true], 'at rest the window is shut and the film waits: ' + JSON.stringify(s));
  await page.mouse.click(260, 40); await page.waitForTimeout(1500);
  s = await look();
  assert.deepEqual([s.open, s.paused, s.t], [false, true, 0], 'another press that leaves the film unseen does not start it: ' + JSON.stringify(s));
  await page.mouse.click(260, 40); await page.waitForTimeout(300);
  await page.mouse.click(80, 40); await page.waitForTimeout(1800);
  s = await look();
  assert.ok(s.open && !s.paused && s.t > 0.3, 'the press opens the window and the film plays: ' + JSON.stringify(s));
  await page.mouse.click(760, 40); await page.waitForTimeout(600);
  s = await look();
  assert.ok(!s.open && s.paused, 'the close box shuts the window and the film stops: ' + JSON.stringify(s));
  await page.mouse.click(80, 40); await page.waitForTimeout(1500);
  s = await look();
  assert.ok(s.open && !s.paused && s.t > 0.2 && s.t < 1.5, 'opened again, it plays from its start: ' + JSON.stringify(s));
  console.log('ok: a film a press starts in its window plays when the copy opens that window');
} finally { await browser.close(); }
process.exit(0);
