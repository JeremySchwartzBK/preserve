// A list of courses: pressing one lights its link (the owner's code moves "lit" along), and the site's stylesheet
// colours the whole section by the lit link (.sec:has([href*="two"].lit) .bg). Each link sits four boxes inside its
// item beside another link, so only the course lit when the page was saved had its look written, and the section never changed colour in
// the copy (Jeremy's review of spot check 4, 2026-12-24, gap row 288). Made-up page.
// Usage: node test-own-css-owner-twins-deep.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const item = (k, lit) => `<div class="item"><div class="content"><div class="excerpt"><p></p><p><a href="/course/${k}">Read about ${k}</a></p><p><a href="#pick-${k}"${lit ? ' class="lit"' : ''}>Course ${k}</a></p></div></div></div>`;
const page = `<!doctype html><html><head><style>body{margin:0;font:20px sans-serif;background:#fff}
.sec{padding:40px;position:relative}.bg{position:absolute;inset:0;z-index:-1;background:rgb(236,234,227)}
.sec:has([href*="two"].lit) .bg{background:rgb(219,208,167)}.sec:has([href*="three"].lit) .bg{background:rgb(194,203,187)}
.item a{color:rgb(150,150,150);text-decoration:none}.item a.lit{color:rgb(20,20,20)}</style></head><body>
<section class="sec"><div class="bg"></div><div class="list">${item('one', true)}${item('two')}${item('three')}${item('four')}</div></section>
<script data-pv-owner="0">{try{
var links=[].slice.call(document.querySelectorAll('.item a[href^="#pick"]'));
links.forEach(function(a){a.addEventListener('click',function(ev){ev.preventDefault();links.forEach(function(x){x.classList.remove('lit')});a.classList.add('lit')})});
}catch(e){}}</script>
</body></html>`;
const run = async (off) => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvotd-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  if (off) process.env.PRESERVE_OFF = 'ownerTwinsDeep'; else delete process.env.PRESERVE_OFF;
  const r = await ownCss(stage);
  for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.goto('file://' + path.join(stage, 'desktop.html'));
    const look = () => p.evaluate(() => ({ bg: getComputedStyle(document.querySelector('.bg')).backgroundColor, lit: [...document.querySelectorAll('.item a[href^="#pick"]')].map((a) => getComputedStyle(a).color === 'rgb(20, 20, 20)' ? 1 : 0).join('') }));
    const out = [await look()];
    for (const k of ['two', 'three', 'four', 'one']) { await p.click(`a[href="#pick-${k}"]`); await p.waitForTimeout(150); out.push(await look()); }
    return out;
  } finally { await b.close(); }
};
const was = process.env.PRESERVE_OFF;
try {
  const old = await run(true);
  assert.ok(old.every((x) => x.bg === 'rgb(236, 234, 227)'), 'without the rule the section keeps one colour (the miss): ' + JSON.stringify(old));
  const got = await run(false);
  assert.deepEqual(got.map((x) => x.bg), ['rgb(236, 234, 227)', 'rgb(219, 208, 167)', 'rgb(194, 203, 187)', 'rgb(236, 234, 227)', 'rgb(236, 234, 227)'], 'the section takes each course\'s colour and goes back: ' + JSON.stringify(got));
  assert.deepEqual(got.map((x) => x.lit), ['1000', '0100', '0010', '0001', '1000'], 'and the pressed link is the one lit: ' + JSON.stringify(got));
  console.log('own-css owner twins deep: ok');
} finally { if (was == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = was; }
