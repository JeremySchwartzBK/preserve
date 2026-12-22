// An icon drawn with a variable in a presentation attribute (stroke-width="var(--icon-stroke-width)", Shopify's
// Horizon theme): the variable is declared in the site's stylesheet, which the copy does not keep, so our stylesheet
// step writes the attribute with the value it has on that element. Arrow icons came out with a thinner line in the
// copy (Cranks and Coffee, Vanna, Shopify round 4, 2026-12-22). Usage: node test-own-css-attr-var.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoav-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;background:#fff}:root{--icon-stroke-width:1.5px}.thick{--icon-stroke-width:3px}
svg{width:40px;height:40px;color:#000}</style></head><body>
<svg id="a" viewBox="0 0 20 20" fill="none"><path d="M7 3l7 7-7 7" stroke="currentColor" stroke-width="var(--icon-stroke-width)"></path></svg>
<span class="thick"><svg id="b" viewBox="0 0 20 20" fill="none"><path d="M7 3l7 7-7 7" stroke="currentColor" stroke-width="var(--icon-stroke-width)"></path></svg></span>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
const w = await p.evaluate(() => [...document.querySelectorAll('path')].map((e) => getComputedStyle(e).strokeWidth));
await b.close();
assert.deepEqual(w, ['1.5px', '3px'], 'each icon keeps its line: ' + JSON.stringify(w));
console.log('own-css attr var: ok');
