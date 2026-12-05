// An accordion item opens and closes on the live curve: slow at both ends over 0.25 s (measured on Breathpod and
// Gucha Gucha, Dec 4), not our old 0.3 s slide that was fastest at the start.
// Usage: node test-accordion-curve.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MOTION_SCRIPT } from './build.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1000, height: 800 } });
await page.setContent(`<style>.accordion-item__dropdown{overflow:hidden;height:0}.accordion-item__dropdown--open{height:auto}</style>
<ul class="accordion-items-container"><li class="accordion-item"><button class="accordion-item__click-target">Q</button>
<div class="accordion-item__dropdown"><p style="margin:0;height:200px">A</p></div></li></ul>${MOTION_SCRIPT}`);
const at = (open) => page.evaluate(async (open) => {
  document.querySelector('.accordion-item__click-target').click();
  const d = document.querySelector('.accordion-item__dropdown'); const a = d.getAnimations()[0]; a.pause();
  const t = a.effect.getTiming(); const out = { duration: t.duration, f: [] };
  for (const ms of [25, 62.5, 125, 187.5, 225]) { a.currentTime = ms; const h = d.getBoundingClientRect().height / 200; out.f.push(+(open ? h : 1 - h).toFixed(3)); }
  a.finish(); await new Promise((r) => setTimeout(r, 400)); return out;
}, open);
for (const open of [true, false]) {
  const r = await at(open);
  assert.equal(r.duration, 250, `slides over 0.25 s (${open ? 'opening' : 'closing'})`);
  assert.ok(r.f[0] < 0.02 && r.f[1] < 0.1, `starts slowly: ${r.f}`);
  assert.ok(Math.abs(r.f[2] - 0.5) < 0.03, `halfway at the halfway mark: ${r.f}`);
  assert.ok(r.f[3] > 0.9 && r.f[4] > 0.98, `ends slowly: ${r.f}`);
}
await b.close();
console.log('accordion curve: ok');
process.exit(0);
