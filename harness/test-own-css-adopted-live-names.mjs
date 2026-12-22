// Quotes the owner's own code builds afresh and moves an "on" name along by itself, every moment or two. The page was
// saved with "on" on one quote; when our stylesheet is written the code has rebuilt them and "on" sits on another.
// The looks were written under the saved names: the lit look went to quotes at rest and the look at rest to the lit
// one, so no quote showed. They are now written under the names each piece carries when its look is read.
// Usage: node test-own-css-adopted-live-names.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvaln-'));
fs.mkdirSync(path.join(stage, 'a'));
// As saved: the third quote was "on" at that moment.
const saved = [0, 1, 2, 3].map((i) => `<figure class="q${i === 2 ? ' on' : ''}"><p>Quote ${i}</p></figure>`).join('');
const page = `<!doctype html><html><head><style>body{margin:0;font:20px sans-serif;background:#fff}
.box{display:grid}.q{grid-area:1/1;margin:0;opacity:0;pointer-events:none}.q.on{opacity:1;pointer-events:auto}.q p{color:rgb(10,20,30)}.q.on p{color:rgb(200,0,0)}</style></head><body>
<div class="box" id="box">${saved}</div>
<script data-pv-owner="0">{try{
var box=document.getElementById('box'),n=4,at=0;
box.innerHTML=[0,1,2,3].map(function(i){return '<figure class="q'+(i===0?' on':'')+'"><p>Quote '+i+'</p></figure>'}).join('');
setInterval(function(){var q=box.children;q[at].classList.remove('on');at=(at+1)%n;q[at].classList.add('on')},250);
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
try {
  const p = await b.newPage();
  await p.goto('file://' + path.join(stage, 'desktop.html'));
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(110);
    const s = await p.evaluate(() => [...document.querySelectorAll('#box figure')].map((e, i) => ({ i, on: e.classList.contains('on'), shown: getComputedStyle(e).opacity === '1', red: getComputedStyle(e.querySelector('p')).color === 'rgb(200, 0, 0)' })));
    const shown = s.filter((x) => x.shown), on = s.filter((x) => x.on);
    assert.equal(on.length, 1, 'the owner code keeps one quote on');
    assert.deepEqual(shown.map((x) => x.i), on.map((x) => x.i), `the quote that is on is the one shown: ${JSON.stringify(s)}`);
    assert.ok(on[0].red && s.filter((x) => x.red).length === 1, `the words inside take the lit look with it: ${JSON.stringify(s)}`);
    seen.add(on[0].i);
  }
  assert.ok(seen.size >= 2, 'the quotes keep changing');
} finally { await b.close(); }
console.log('own-css adopted live names: ok');
process.exit(0);
