// A shorthand that changes at another width must not wipe out a longhand that stays the same: Sisu Bar's sign-up note
// has margin:1rem 0 then margin-bottom:0 (last paragraph); under 364 wide the margin becomes 14px 0, and our stylesheet
// wrote only that changed shorthand into the width rule, so the paragraph gained a 14px bottom margin and the block
// came out 14px taller than live (58-site run, 2026-12-07).
// Usage: node test-own-css-shorthand.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocs-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif;background:#fff}
.note p{margin:1rem 0;background:#c33}.note p:last-child{margin-bottom:0}
@media (max-width:363px){.note p{margin:14px 0}}
.box{border:3px solid #333;border-bottom:0}
@media (max-width:363px){.box{border:5px solid #333}}</style></head><body>
<div class="note"><p>one</p><p>two</p></div><div class="box">x</div><p>after</p>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const orig = path.join(stage, 'orig.html'); fs.writeFileSync(orig, page);
const look = (p) => p.evaluate(() => { const s = (e) => getComputedStyle(e); const ps = document.querySelectorAll('.note p'); return { mt: s(ps[1]).marginTop, mb: s(ps[1]).marginBottom, mb0: s(ps[0]).marginBottom, bb: s(document.querySelector('.box')).borderBottomWidth }; });
const b = await launch();
const want = {};
for (const w of [340, 390]) { const p = await b.newPage({ viewport: { width: w, height: 600 } }); await p.goto('file://' + orig); want[w] = await look(p); await p.close(); }
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
for (const w of [340, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 600 } });
  await p.goto('file://' + path.join(stage, 'mobile.html'));
  assert.deepEqual(await look(p), want[w], `at ${w} wide`);
  await p.close();
}
await b.close();
console.log('own-css shorthand: ok');
process.exit(0);
