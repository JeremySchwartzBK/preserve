// A list whose rows show a drawing while the mouse is over them (the page's code fades the drawing in and the resting
// picture out, writing the look on the parts themselves). The step before the scroll record leaves the pointer in
// the middle of the window; as the page then scrolled under it, each row it passed counted as pointed at, the fades
// were written down as tied to the scroll, and the copy showed a drawing in place of the resting picture part-way
// down the page (first-copy fix, 2026-12-22). The scroll record is now made with the pointer on nothing; a part that
// truly follows the scroll is still recorded. Made-up page. Usage: node test-scroll-linked-pointer-off.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

const html = `<!doctype html><html><head><style>body{margin:0;font:20px sans-serif}.row{height:160px;border-bottom:1px solid #ccc;position:relative}
.rest,.draw{position:absolute;right:40px;top:20px;width:120px;height:120px}.rest{background:#eec}.draw{background:#36c;opacity:0}
#bar{width:300px;height:200px;background:#c33;margin:100px}</style></head><body>
<div style="height:500px"><div id="bar"></div></div>
${Array.from({ length: 12 }, (_, i) => `<div class="row" id="r${i}">Service ${i}<div class="rest"></div><div class="draw"></div></div>`).join('')}
<div style="height:1500px"></div>
<script>[].forEach.call(document.querySelectorAll('.row'),function(r){var a=r.querySelector('.rest'),b=r.querySelector('.draw');
r.addEventListener('mouseenter',function(){a.style.opacity='0';b.style.opacity='1'});r.addEventListener('mouseleave',function(){a.style.opacity='1';b.style.opacity='0'})});
var bar=document.getElementById('bar');function f(){bar.style.transform='translateY('+(Math.min(600,scrollY)*0.3).toFixed(1)+'px)'}addEventListener('scroll',f,{passive:true});f();</script></body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  await page.mouse.move(600, 400, { steps: 3 }); // where a press or a drag in the step before left it
  await scrollLinked(page);
  const got = await page.evaluate(() => ({ rows: document.querySelectorAll('.row [data-pv-scroll]').length, bar: !!document.getElementById('bar').getAttribute('data-pv-scroll') }));
  assert.equal(got.rows, 0, 'a fade that only happens under the mouse is not written down as a scroll effect');
  assert.ok(got.bar, 'a part that follows the scroll is still recorded');
  console.log('scroll linked pointer off: ok');
} finally { await browser.close(); }
process.exit(0);
