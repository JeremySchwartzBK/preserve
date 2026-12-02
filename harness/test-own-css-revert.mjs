// A block the page hides only at wide windows comes back as a block at narrow ones: our stylesheet used to undo the
// hiding with display:unset, which makes a div inline, so One Mag's carousel lost its padded box and its arrow sat
// at the left edge under 1024 wide (Jeremy's review, 2026-11-30).
// Usage: node test-own-css-revert.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocr-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.box{padding:0 17px}.inner{height:40px;background:#c33}
@media (min-width:1024px){.box{display:none!important}}</style></head><body>
<div class="box"><div class="inner"></div></div><p>after</p>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const out = {};
for (const w of [800, 1440]) {
  const p = await b.newPage({ viewport: { width: w, height: 600 } });
  await p.goto('file://' + path.join(stage, 'desktop.html'));
  out[w] = await p.evaluate(() => { const e = document.querySelector('.box'), r = e.getBoundingClientRect(); return { d: getComputedStyle(e).display, w: Math.round(r.width), x: Math.round(document.querySelector('.inner').getBoundingClientRect().left) }; });
  await p.close();
}
await b.close();
assert.equal(out[1440].d, 'none', `hidden when wide: ${JSON.stringify(out)}`);
assert.equal(out[800].d, 'block', `a block again when narrow: ${JSON.stringify(out)}`);
assert.equal(out[800].w, 800, `full width box: ${JSON.stringify(out)}`);
assert.equal(out[800].x, 17, `keeps its padding: ${JSON.stringify(out)}`);
console.log('own-css revert: ok');
process.exit(0);
