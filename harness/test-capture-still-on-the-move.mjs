// A web component in a row that glides never stands still, so the browser's own photo of one element waited its full
// time and gave up: mikom.fr's fifteen video players in gliding rows cost eleven minutes of one layout's capture and
// were left without a picture (second Webflow clean test, 2026-12-26). On other platforms the waits are short and a
// part that will not hold still is photographed as it stands in the window. PRESERVE_OFF=stillsOnTheMove
// Usage: node test-capture-still-on-the-move.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { shadowStills } = await import('./capture.mjs');

// Two players swing slowly left and right inside the window, one stands still. Two more wait off to the side, as a
// carousel's copies of its slides do: one plays what the first plays and takes its picture, the other has no twin
// and is left as it was (open kind: a player that never comes into the window gets no picture).
const PAGE = `<!doctype html><html><head><style>body{margin:0}@keyframes sw{from{transform:translateX(0)}to{transform:translateX(200px)}}
.row{display:flex;gap:20px;margin:40px;animation:sw 4s linear infinite alternate} x-player{display:block;width:160px;height:240px}</style></head><body>
<div style="height:200px"></div><div class="row"><x-player id="a" media-id="abc123"></x-player><x-player id="b" media-id="def456"></x-player></div><x-player id="c" media-id="ghi789" style="margin:40px"></x-player><div style="overflow:hidden;width:900px"><div id="row2" style="display:flex;transform:translateX(-3000px)"><x-player id="d" media-id="abc123"></x-player><x-player id="e" media-id="zzz999"></x-player></div></div><div style="height:600px"></div>
<script>(function f(){document.getElementById('row2').style.transform='translateX(-3000px)';requestAnimationFrame(f)})();customElements.define('x-player', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<div style="width:100%;height:100%;background:#274"><canvas width="10" height="10"></canvas></div>'; } });</script></body></html>`;
const browser = await launch();
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'stillsOnTheMove'; else delete process.env.PRESERVE_OFF;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsm-'));
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.setContent(PAGE); await page.waitForTimeout(300);
  const info = {}, t0 = Date.now(); await shadowStills(page, out, 'desktop', info);
  const marks = await page.evaluate(() => ['a', 'b', 'c', 'd', 'e'].map((i) => document.getElementById(i).getAttribute('data-preserve-still')));
  const room = await page.evaluate(() => ['a', 'c'].map((i) => document.getElementById(i).getAttribute('data-pv-still-room')));
  const side = await page.evaluate(() => ['a', 'c'].map((i) => document.getElementById(i).getAttribute('data-pv-still-side')));
  const end = await page.evaluate(() => getComputedStyle(document.getElementById('row2')).transform);
  const sizes = Object.values(info.shadowStills || {}).map((s) => s.w + 'x' + s.h);
  await page.close(); fs.rmSync(out, { recursive: true, force: true }); return { info, marks, room, side, sizes, end, ms: Date.now() - t0 };
};
try {
  const r = await run(false);
  assert.ok(r.marks.slice(0, 3).every((m) => /\.png$/.test(m || '')), 'all three have their picture, the moving ones too: ' + JSON.stringify(r));
  assert.equal(r.marks[3], r.marks[0], 'the one off to the side takes its twin\'s picture'); assert.equal(r.marks[4], null, 'one with no twin is left as it was, without a wait');
  assert.deepEqual(r.sizes, ['160x240', '160x240', '160x240'], 'each at its own size');
  assert.deepEqual(r.room, [null, '40 40'], 'the room one keeps above and below itself is noted for its picture');
  assert.deepEqual(r.side, [null, 'l 40'], 'and the side it stands at, where it has its line to itself');
  assert.ok(r.ms < 30000, 'without the long waits: ' + r.ms);
  if (!process.env.PV_TEST_QUICK) { const old = await run(true); assert.ok(old.marks.slice(0, 3).filter((m) => /\.png$/.test(m || '')).length < 3 && old.ms > r.ms, 'with the rule off the moving ones are left without (the test sees the difference): ' + JSON.stringify(old.marks) + ' ' + old.ms); }
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
console.log('ok: a web component that never holds still is photographed as it stands');
process.exit(0);
