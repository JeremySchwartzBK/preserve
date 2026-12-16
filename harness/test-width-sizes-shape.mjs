// A shape block (a rounded box behind some words) is drawn by the site's script in pixels for its block's size, and
// drawn again when the window changes. The copy keeps it right with its own shape script, from the box the capture
// gives the drawing. The width tour must leave it alone: with a per-width table on the path as well, a copy opened at
// another width drew that width's path inside the capture width's box, a panel a quarter too narrow (2026-12-16).
// Usage: node test-width-sizes-shape.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { widthSizes, fitShapes } from './capture.mjs';
import { WIDTH_SIZES_SCRIPT, SHAPE_FIT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><body style="margin:0"><div id="blk" style="position:relative;width:50%;height:300px">
<svg class="sqs-shape" style="width:100%;height:100%"><path id="p" fill="#a77"></path></svg></div>
<div id="bar"></div>
<script>
function rr(w,h,r){return 'M'+w/2+',0 H'+(w-r)+' A'+r+','+r+' 0 0 1 '+w+','+r+' V'+(h-r)+' A'+r+','+r+' 0 0 1 '+(w-r)+','+h+' H'+r+' A'+r+','+r+' 0 0 1 0,'+(h-r)+' V'+r+' A'+r+','+r+' 0 0 1 '+r+',0 Z'}
function lay(){var b=document.getElementById('blk');document.getElementById('p').setAttribute('d',rr(b.clientWidth,b.clientHeight,20));document.getElementById('bar').style.width=b.clientWidth+'px'}
lay();addEventListener('resize',lay);
</script></body>`;

const browser = await launch();
try {
  const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await live.goto('https://site.test/'); await sleep(300);
  await widthSizes(live, 'desktop');
  await live.evaluate(fitShapes);
  const marks = await live.evaluate(() => ({ path: document.getElementById('p').hasAttribute('data-pv-ws'), svg: document.querySelector('svg').hasAttribute('data-pv-ws'), bar: document.getElementById('bar').hasAttribute('data-pv-ws') }));
  assert.deepEqual(marks, { path: false, svg: false, bar: true }, 'the shape gets no table; a plain part beside it still does');
  const saved = await live.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.body.innerHTML; });
  // Opened at another width straight away, and at a width between the tour's stops: the drawing fills its block.
  for (const w of [1024, 1280, 1900]) {
    const copy = await browser.newPage({ viewport: { width: w, height: 900 } });
    await copy.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0">${saved}${SHAPE_FIT_SCRIPT}${WIDTH_SIZES_SCRIPT}</body>` }));
    await copy.goto('https://copy.test/'); await sleep(300);
    const got = await copy.evaluate(() => [document.getElementById('p').getBoundingClientRect().width, document.getElementById('blk').clientWidth]);
    assert.ok(Math.abs(got[0] - got[1]) < 1.5, `opened ${w} wide the drawing is as wide as its block: ${got}`);
    await copy.close();
  }
  console.log('width sizes shape: ok');
} finally { await browser.close(); }
process.exit(0);
