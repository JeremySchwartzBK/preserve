// An accordion item opens and closes on the live curve: slow at both ends over 0.25 s (measured on Breathpod and
// Gucha Gucha, Dec 4), not our old 0.3 s slide that was fastest at the start.
// And under our own stylesheet a row the page opens with closes and opens again, as does one it opens closed
// (own-css.mjs accordionShut). Usage: node test-accordion-curve.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { MOTION_SCRIPT } from './build.mjs';
import { ownCss } from './own-css.mjs';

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

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvacc-')); fs.mkdirSync(path.join(stage, 'a'));
const row = (n, open) => `<li class="accordion-item"${open ? ' data-is-open="true"' : ''}><h3 style="margin:0"><button class="accordion-item__click-target" aria-expanded="${open}">Q${n}<i class="plus__vertical-line"></i></button></h3><div class="accordion-item__dropdown${open ? ' accordion-item__dropdown--open' : ''}" id="d${n}"><p style="margin:0;height:200px">A${n}</p></div></li>`;
const doc = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}.accordion-item__dropdown{display:none;overflow:hidden}.accordion-item__dropdown--open{display:block}
.plus__vertical-line{display:inline-block;width:2px;height:10px;background:#000}.accordion-item[data-is-open="true"] .plus__vertical-line{transform:rotate(90deg)}</style></head><body><ul class="accordion-items-container">${row(1, true)}${row(2, false)}</ul>${MOTION_SCRIPT}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), doc);
const rep = await ownCss(stage);
for (const l of ['desktop', 'mobile']) {
  assert.ok(!rep.layouts[l].error, rep.layouts[l].error); assert.equal(rep.layouts[l].diffPct, 0);
  const p = await b.newPage(); await p.goto(`file://${stage}/${l}.html`);
  const look = () => p.evaluate(() => [...document.querySelectorAll('li')].map((li) => { const m = getComputedStyle(li.querySelector('i')).transform; return `${li.querySelector('div').offsetHeight} ${m === 'none' ? 'upright' : 'turned'}`; }).join(', '));
  const press = async (n) => { await p.evaluate((n) => document.querySelectorAll('button')[n - 1].click(), n); await p.waitForTimeout(500); return look(); };
  assert.equal(await look(), '200 turned, 0 upright', `${l}: as the page opens`);
  assert.equal(await press(1), '0 upright, 0 upright', `${l}: the row open at first closes`);
  assert.equal(await press(1), '200 turned, 0 upright', `${l}: and opens again`);
  assert.equal(await press(2), '0 upright, 200 turned', `${l}: the other row opens and the first closes`);
}
await b.close();
console.log('accordion curve: ok');
process.exit(0);
