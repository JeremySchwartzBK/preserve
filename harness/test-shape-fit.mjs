// Shape blocks keep their proportions at every width (gap row 135): a circle the capture saw fitted into its cell stays a
// circle when the cell changes shape; a rectangle meant to fill its cell keeps filling it.
// Usage: node test-shape-fit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { buildVariant } from './build.mjs';
import { launch } from './lib.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-shape-'));
fs.mkdirSync(path.join(dir, 'raw'));
fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
const cell = (id, svg) => `<div id="${id}" class="cell" style="display:flex;justify-content:center;align-items:center">${svg}</div>`;
const page = `<html><head><style>.cell{width:50vw;height:300px}</style></head><body>
${cell('circle', '<svg class="sqs-shape" viewBox="0 0 100 100" preserveAspectRatio="none" style="width: 100%; height: 300px;"><circle cx="50" cy="50" r="49.5"/></svg>')}
${cell('wide', '<svg class="sqs-shape" viewBox="0 0 150 100" preserveAspectRatio="none" style="height: 100%; width: 450px;"><ellipse cx="75" cy="50" rx="74" ry="49"/></svg>')}
${cell('round', '<svg class="sqs-shape sqs-shape-rectangle" viewBox="0 0 379 384" preserveAspectRatio="none" style="width: 100%; height: 100%;"><path d="M189.5,0 H279 A100,100 0 0 1 379,100 V379 A5,5 0 0 1 374,384 H5 A5,5 0 0 1 0,379 V5 A5,5 0 0 1 5,0 Z"/></svg>')}
${cell('rect', '<svg class="sqs-shape sqs-shape-rectangle" viewBox="0 0 720 598" preserveAspectRatio="none" style="width: 100%; height: 100%;"><rect width="720" height="598"/></svg>')}
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `rendered-${l}.html`), page);
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://www.site.com/', finalUrl: 'https://www.site.com/' }));
buildVariant(dir, 'frozen-opt', { hosts: [], siteHost: 'www.site.com' });
const file = path.join(dir, 'variants', 'frozen-opt', 'desktop.html');
assert.ok(/id="preserve-shape-fit"/.test(fs.readFileSync(file, 'utf8')), 'the page gets the shape script');

const browser = await launch();
try {
  for (const w of [600, 1200, 1800]) {
    const p = await browser.newPage({ viewport: { width: w, height: 900 } });
    await p.goto('file://' + file); await p.waitForTimeout(200);
    const r = await p.evaluate(() => Object.fromEntries(['circle', 'wide', 'rect'].map((id) => { const s = document.querySelector(`#${id} svg`).getBoundingClientRect(), c = document.getElementById(id).getBoundingClientRect(); return [id, { w: s.width, h: s.height, cw: c.width, ch: c.height }]; })));
    assert.ok(Math.abs(r.circle.w - r.circle.h) < 1, `${w}: the circle stays round (${r.circle.w}x${r.circle.h})`);
    assert.ok(r.circle.w <= r.circle.cw + 0.5 && r.circle.h <= r.circle.ch + 0.5, `${w}: the circle fits its cell`);
    assert.ok(Math.abs(r.circle.w - Math.min(r.circle.cw, r.circle.ch)) < 1, `${w}: and fills it one way`);
    assert.ok(Math.abs(r.wide.w / r.wide.h - 1.5) < 0.01, `${w}: the wide shape keeps its proportions`);
    // The rounded rectangle (Bowen's tour cards, gap row 142): drawn for its box, so its corners stay 100 and 5 pixels.
    const round = await p.evaluate(() => { const s = document.querySelector('#round svg'), b = s.getBoundingClientRect(); return { vb: s.getAttribute('viewBox'), d: s.querySelector('path').getAttribute('d'), w: b.width, h: b.height }; });
    const rw = Math.round(round.w * 100) / 100, rh = Math.round(round.h * 100) / 100;
    assert.equal(round.vb, `0 0 ${rw} ${rh}`, `${w}: the rounded rectangle is drawn for its box`);
    assert.ok(round.d.includes(`H${Math.round((rw - 100) * 100) / 100} A100,100 0 0 1 ${rw},100`), `${w}: its big corner keeps its size: ${round.d}`);
    assert.ok(round.d.endsWith('A5,5 0 0 1 5,0 Z'), `${w}: and its small ones: ${round.d}`);
    assert.ok(Math.abs(r.rect.w - r.rect.cw) < 1 && Math.abs(r.rect.h - r.rect.ch) < 1, `${w}: the rectangle fills its cell`);
    await p.close();
  }
} finally { await browser.close(); }
console.log('shape fit: ok');
process.exit(0);
