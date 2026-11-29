// Markup kept as text inside an attribute gets the same class renames as the page: Field Theory's image link carries its
// caption as HTML in data-description (class="sqsrte-large"), and the platform check held the copy for a Squarespace
// class left in it (58-site re-run m6, 2026-11-29). Usage: node test-own-css-attr-markup.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoca-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif} .sqsrte-large{font-size:30px} .sqs-block{padding:20px}</style></head><body>
<div class="sqs-block"><a class="sqs-block-image-link" href="#" data-description="<p class=&quot;sqsrte-large&quot; style=&quot;white-space:pre-wrap;&quot;>forgaing<br>mushrooms</p>"><span class="sqsrte-large">Shop</span></a></div>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
assert.ok(!/sqsrte-|sqs-/.test(out), `no Squarespace class names left: ${out.match(/.{40}(sqsrte-|sqs-).{40}/)?.[0]}`);
assert.ok(/class=&quot;rte-large&quot;/.test(out), 'the caption markup keeps its renamed class');
console.log('own-css attribute markup: ok');
