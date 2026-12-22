// A part the owner's code fills afresh with many like pieces gets each rule for those pieces once. The owner's code
// writes such pieces again in front of every visitor, so their look is written under the names they carry, inside
// their parent (see own-css.mjs, "adopted"). That was done once per piece: a backdrop of 4,608 squares in one picture
// put the same rule into the copy 4,608 times, and twice over with the rule for selected text. Every square then
// answered to every copy of the rule, and each restyle of the page took seconds: the copy scrolled in jerks and its
// check ran out its hour (mark01.design, Webflow round f3, 2026-12-22).
// Usage: node test-own-css-adopted-once.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const N = 240;
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoca-'));
fs.mkdirSync(path.join(stage, 'a'));
// The saved page holds the pieces as they stood at capture; the owner's code clears the row and makes them again.
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff} .grid{display:flex;flex-wrap:wrap;width:480px} .grid i{display:block;width:20px;height:20px;background:#246}</style></head><body>
<h1>Backdrop</h1><div class="grid">${'<i></i>'.repeat(N)}</div>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var g=document.querySelector('.grid');g.innerHTML='';for(var k=0;k<${N};k++)g.appendChild(document.createElement('i'));
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) {
  assert.ok(!x.error, `${l}: ${x.error}`);
  assert.equal(x.diffPct, 0, `${l}: the two stylesheets look the same (${x.diffPct}%)`);
}
const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
const css = (html.match(/<style id="pv-css">([\s\S]*?)<\/style>/) || [])[1] || '';
const rules = css.split('\n').filter((x) => /^\.u\d+>i[{:]/.test(x));
assert.ok(rules.length >= 1, 'the pieces\' look is written under their parent: ' + css.slice(0, 300));
assert.equal(new Set(rules).size, rules.length, `no rule is written twice (${rules.length} rules, ${new Set(rules).size} different)`);
assert.ok(rules.length <= 4, `a few rules, not one per piece: ${rules.length}`);
console.log('ok: like pieces the owner\'s code makes share one rule each');
