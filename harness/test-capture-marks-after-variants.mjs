// An app that throws its row away and draws it afresh at every change of window width (an Instagram feed app's row)
// loses our marks each time. The other-widths pass changes the width too, and puts the marks back itself only when
// it has something to write; where it found nothing they stayed off, and the copy's row arrows did nothing (Little
// Cup Coffee, Shopify working set, 2026-12-23). The capture now puts them back after that pass whenever the pass
// has not; this shows the pass leaving them off and the same call putting them back.
// Usage: node test-capture-marks-after-variants.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { noteMarks, restoreMarks, widthVariants } = await import('./capture.mjs');

const PAGE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.track{display:flex;overflow:auto}.track li{flex:0 0 300px;height:200px;list-style:none;background:#ccd;margin:4px}</style></head><body>
<h1>Shop</h1><div id="feed"></div><p>More of the page, the same at every width.</p>
<script>function draw(){var f=document.getElementById('feed');f.innerHTML='<ul class="track">'+[1,2,3,4,5,6,7,8].map(function(i){return '<li>Post '+i+'</li>'}).join('')+'</ul>'}
draw();var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(draw,100)});</script></body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(PAGE); await sleep(300);
  await page.evaluate(() => document.querySelector('.track').setAttribute('data-pv-scr', '{"id":0}'));
  assert.equal(await page.evaluate(noteMarks), 1);
  let put = 0;
  const found = await widthVariants(page, 'desktop', { beforePut: async () => { put++; await page.evaluate(restoreMarks, true); } });
  await sleep(400);
  assert.ok(!found && !put, 'the page has no part that differs at other widths, so the pass puts nothing back itself: ' + JSON.stringify([found, put]));
  assert.equal(await page.evaluate(() => document.querySelector('.track').getAttribute('data-pv-scr')), null, 'the row was drawn again without our mark');
  assert.equal(await page.evaluate(() => !!window.__pvMarks), true, 'and the marks noted before the pass are still waiting');
  const r = await page.evaluate(restoreMarks, true);
  assert.deepEqual([r.gone, r.back], [1, 1], JSON.stringify(r));
  assert.equal(await page.evaluate(() => document.querySelector('.track').getAttribute('data-pv-scr')), '{"id":0}', 'put back on the row drawn in its place');
  console.log('capture marks after variants: ok');
} finally { await browser.close(); }
