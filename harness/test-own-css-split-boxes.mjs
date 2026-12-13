// Boxes the owner's code makes inside a text it splits keep the site's rules that reach them, written with the plain
// values the site's own named values stand for: the copy does not keep those names (Fondation Rilke's quote lost its
// blue bands and white letters, colour and background given by name, 2026-12-12).
// Usage: node test-own-css-split-boxes.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocs-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>:root{--band:#173c91;--ink:var(--paper);--paper:#fff}body{margin:0;font:32px sans-serif;background:#fff;color:#222}
.band{background-color:var(--band);color:var(--ink);padding:0 var(--gap, 12px)}</style></head><body>
<h2 id="q" data-pv-split="">Here is glorious</h2>
<script data-pv-owner="0">{try{var q=document.getElementById('q'),s=document.createElement('span');s.className='band';s.textContent=q.textContent;q.textContent='';q.appendChild(s);}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
const look = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#q span')); return [s.backgroundColor, s.color, s.paddingLeft]; });
await b.close();
assert.deepEqual(look, ['rgb(23, 60, 145)', 'rgb(255, 255, 255)', '12px'], 'the band keeps its colours and padding: ' + JSON.stringify(look));
console.log('own-css split boxes: ok');
process.exit(0);
