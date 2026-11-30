// Text set to fill its box fills it at the capture width too when its font isn't the owner's: the size written for the
// owner's font left Myrtle Green's "Village" short of its box in a substitute (58-site run m8, 2026-11-30). A line that
// already fills its box keeps its size.
// Usage: node test-fit-capture-width.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { fitScript } from './build.mjs';
const line = (id, px) => `<div style="width:600px"><p id="${id}" class="rte-scaled-text" style="font:${px}px monospace;margin:0;display:inline-block">Village</p></div>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
await p.setContent('<body style="margin:0">' + line('short', 60) + line('full', 80) + '</body>');
// The "full" line gets the size that fills its box exactly, as Squarespace would have written it.
await p.evaluate(() => { const s = document.getElementById('full'); for (let i = 0; i < 4; i++) s.style.fontSize = (parseFloat(s.style.fontSize) * 599 / s.getBoundingClientRect().width) + 'px'; });
const before = await p.evaluate(() => document.getElementById('full').style.fontSize);
await p.addScriptTag({ content: fitScript(1000).replace(/^<script[^>]*>|<\/script>$/g, '') });
await p.waitForTimeout(200);
const r = await p.evaluate(() => ['short', 'full'].map((id) => { const s = document.getElementById(id); return [Math.round(s.scrollWidth), s.style.fontSize]; }));
assert.ok(Math.abs(r[0][0] - 600) <= 2, `a short line fills its box: ${JSON.stringify(r)}`);
assert.equal(r[1][1], before, 'a line that fills its box keeps its size');
await b.close();
console.log('fit-capture-width: ok');
