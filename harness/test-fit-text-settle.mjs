// Squarespace's fit text that settles a hair too big on the live page (its last letter on a second line) is held on
// one line before the part check measures it; fitted text that already sits on one line keeps its size, and the
// page's own script can't move either while it is measured (Back Bipoc's footer name, Dec 7).
// Usage: node test-fit-text-settle.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { settleScaledText } from './layout.mjs';

const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(`<div style="width:400px;font-family:monospace">
<div><span class="sqsrte-scaled-text" id="a"><h1 style="margin:0;white-space:pre-wrap;overflow-wrap:break-word;font-size:inherit;line-height:1">abcdefghij</h1></span></div>
<div><span class="sqsrte-scaled-text" id="b" style="font-size:30px"><h1 style="margin:0;font-size:inherit;line-height:1">short</h1></span></div></div>`);
// Size #a so its ten letters just overflow the line by about half a percent.
await page.evaluate(() => {
  const a = document.getElementById('a'); a.style.fontSize = '100px';
  const w = a.querySelector('h1'); w.style.display = 'inline-block'; const per = w.getBoundingClientRect().width / 100; w.style.display = '';
  a.style.fontSize = `${(400 / per) * 1.005}px`;
});
const h = (id) => page.evaluate((id) => Math.round(document.querySelector(`#${id} h1`).getBoundingClientRect().height), id);
const fsA = await page.evaluate(() => parseFloat(document.getElementById('a').style.fontSize));
assert.ok(await h('a') > fsA * 1.5, 'the fitted heading starts on two lines');
assert.equal(await page.evaluate(settleScaledText), 1, 'one heading needed shrinking');
assert.ok(await h('a') < fsA * 1.2, 'it now sits on one line');
const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('a')).fontSize));
assert.ok(fs < fsA && fs > fsA * 0.98, `shrunk by under 2%: ${fs} from ${fsA}`);
// The page's script setting a size again changes nothing while it is measured.
await page.evaluate((v) => { document.getElementById('a').style.fontSize = `${v}px`; document.getElementById('b').style.fontSize = '40px'; }, fsA);
assert.ok(await h('a') < fsA * 1.2, 'still one line after the page resizes it');
assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('b')).fontSize), '30px', 'a heading on one line keeps its size');
await b.close();
console.log('fit text settle: ok');
process.exit(0);
