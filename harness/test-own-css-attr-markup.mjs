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
<div class="sqs-video" data-config-native-video="{&quot;recordTypeLabel&quot;:&quot;sqsp-hosted-video&quot;,&quot;id&quot;:&quot;6af&quot;}"></div><img alt="" elementtiming="sqs-section-background">
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
assert.ok(!/sqsrte-|sqs-/.test(out), `no Squarespace class names left: ${out.match(/.{40}(sqsrte-|sqs-).{40}/)?.[0]}`);
assert.ok(!/elementtiming/.test(out) && /ps-hosted-video&quot;,&quot;id&quot;:&quot;6af/.test(out), 'a setting keeps its shape, with our naming in it');
assert.ok(/class=&quot;rte-large&quot;/.test(out), 'the caption markup keeps its renamed class');
// A top bar the scroll turns by an attribute and a height it writes ("~height=90px" in the marks): the scrolled look's
// rules ask for the attribute alone (B2B Lifelikes, 2026-12-27).
const st2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoca-')); fs.mkdirSync(path.join(st2, 'a'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st2, `${l}.html`), `<!doctype html><html><head><style>body{margin:0;height:3000px} header{position:relative;height:90px;background:#abc} [data-on="true"] header{position:fixed;top:0;left:0;right:0}</style></head><body><div class="wrap" data-on="false" data-pv-hscroll='[["~height=90px",120],["@data-on=true",120]]'><header>Shop</header></div><p>Words</p></body></html>`);
await ownCss(st2);
const bar = fs.readFileSync(path.join(st2, 'desktop.html'), 'utf8'), rule = bar.match(/[^{}]*\{[^{}]*position:\s*fixed[^{}]*\}/)?.[0] || '';
assert.ok(/data-on="true"/.test(rule) && !/height/.test(rule.split('{')[0]), 'the pinned bar goes by the attribute alone: ' + rule);
assert.ok(!/class="[^"]*~height/.test(bar) && !/<div[^>]*style="[^"]*height/.test(bar), 'and nothing of the look is left on the page at rest');
console.log('own-css attribute markup: ok');
