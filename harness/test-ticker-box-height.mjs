// A ticker's box keeps up with its slides (build.mjs GALLERY_SCRIPT, cfg.strip.vh): Flickity sized Naughty Nancy's
// viewport to its slides' height at the capture width (an inline pixel height); at 1280 wide the slides are shorter,
// and the box must shrink with them, or what follows (the Portfolio button) sits lower than live (Jeremy 2026-11-30).
// Usage: node test-ticker-box-height.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const slides = Array.from({ length: 6 }, (_, j) => `<li data-pv-gi="${j}" style="position:absolute;left:${j * 480}px;width:32vw;aspect-ratio:465/653;background:#${j % 2 ? 'c33' : '33c'}"></li>`).join('');
const cfg = { id: 0, auto: 0, w: 1440, strip: { sl: [0, 1, 2, 3, 4, 5], gap: 15, al: 's', x0: 0, pw: 1440, by: 1, inf: true, cur: [0], max: 0, drift: -40, vh: 653.4 }, steps: [Array.from({ length: 6 }, () => ['', '', '', 0])] };
const html = `<!doctype html><html><body style="margin:0"><div data-pv-gal='${JSON.stringify(cfg)}'><div class="viewport" style="position:relative;overflow:hidden;height:653.391px"><ul style="margin:0;padding:0;list-style:none;position:relative">${slides}</ul></div></div><a id="after" style="display:block;height:50px">Portfolio</a>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const at = async (w) => { const p = await browser.newPage({ viewport: { width: w, height: 900 } }); await p.setContent(html); await p.waitForTimeout(300); const r = await p.evaluate(() => [document.querySelector('.viewport').getBoundingClientRect().height, document.querySelector('li').getBoundingClientRect().height, document.getElementById('after').getBoundingClientRect().top]); await p.close(); return r; };
  for (const w of [1280, 1440, 1728]) {
    const [box, slide, after] = await at(w);
    assert.ok(Math.abs(box - slide) < 1 && Math.abs(after - slide) < 1, `${w} wide: the box is as tall as its slides (${box} vs ${slide}) and what follows starts right after (${after})`);
  }
  // Without the slides' height recorded (a copy made before), the box is left as saved.
  const old = await browser.newPage({ viewport: { width: 1280, height: 900 } }); await old.setContent(html.replace(',"vh":653.4', '')); await old.waitForTimeout(300);
  assert.equal(Math.round(await old.evaluate(() => document.querySelector('.viewport').getBoundingClientRect().height)), 653);
  console.log('ticker box height: ok');
} finally { await browser.close(); }
