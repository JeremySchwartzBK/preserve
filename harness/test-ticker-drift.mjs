// A ticker strip keeps drifting in the Preserve (build.mjs GALLERY_SCRIPT, cfg.strip.drift): its in-view flag once
// shared a name with the player's helper that marks slides visible (#215), so the first drift step threw and the strip
// stood still (Naughty Nancy's client list, Dec 7).
// Usage: node test-ticker-drift.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const slides = Array.from({ length: 6 }, (_, j) => `<li data-pv-gi="${j}" data-visible="false" style="position:absolute;left:${j * 480}px;width:465px;height:300px;background:#${j % 2 ? 'c33' : '33c'}"></li>`).join('');
const cfg = { id: 0, auto: 0, w: 1440, strip: { sl: [0, 1, 2, 3, 4, 5], gap: 15, al: 's', x0: 0, pw: 1440, by: 1, inf: true, cur: [0], max: 0, drift: 40, vh: 300 }, steps: [Array.from({ length: 6 }, () => ['', '', '', 0])] };
const html = `<!doctype html><html><body style="margin:0"><div data-pv-gal='${JSON.stringify(cfg)}'><div style="position:relative;overflow:hidden;height:300px"><ul style="margin:0;padding:0;list-style:none;position:relative">${slides}</ul></div></div>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html); await p.waitForTimeout(500);
  const x = () => p.evaluate(() => document.querySelector('[data-pv-gi="1"]').getBoundingClientRect().left);
  const a = await x(); await p.waitForTimeout(1500); const b = await x();
  assert.deepEqual(errors, [], 'the player runs without errors');
  assert.ok(Math.abs(a - b) > 20, `the strip drifts by itself (${a} then ${b})`);
  console.log('ticker drift: ok');
} finally { await browser.close(); }
