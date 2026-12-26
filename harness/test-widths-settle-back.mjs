// Back at the top after the width check's scroll through the page, a part the site eases back to where the scroll
// puts it is given time to get there before the photos (resize.mjs SETTLE_BACK, PRESERVE_OFF=widthsSettleBack):
// apear.nl's hero wall was photographed still flat in the copy against a tilted wall on the live page (28.8% of the
// first screen at 1024; Webflow thread, 2026-12-26). A part that never stops is waited on three seconds at most.
// Usage: node test-widths-settle-back.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { SETTLE_BACK } from './resize.mjs';

const page = `<!doctype html><body style="margin:0"><div id="w" style="height:300px;background:#36c;transform:rotate(20deg)"></div><div style="height:4000px"></div>
<script>var w=document.getElementById('w'),a=20;(function f(){var t=Math.max(0,20-scrollY/20);a+=(t-a)*0.06;w.style.transform='rotate('+a.toFixed(3)+'deg)';requestAnimationFrame(f)})();</script></body>`;
const spin = `<!doctype html><body style="margin:0"><div id="w" style="height:300px;background:#36c"></div>
<script>var w=document.getElementById('w'),a=0;(function f(){a+=1;w.style.transform='rotate('+a+'deg)';requestAnimationFrame(f)})();</script></body>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1024, height: 800 } });
  await p.setContent(page); await sleep(300);
  await p.evaluate(() => scrollTo(0, 2000)); await sleep(1500); await p.evaluate(() => scrollTo(0, 0)); await sleep(100);
  const at = () => p.evaluate(() => parseFloat(/rotate\(([-\d.]+)/.exec(document.getElementById('w').style.transform)[1]));
  const early = await at();
  await p.evaluate(SETTLE_BACK);
  const late = await at();
  assert.ok(early < 10, 'just back at the top the part is still nearly flat: ' + early);
  assert.ok(late > 19, 'after the wait it has eased back to its tilt: ' + late);
  await p.setContent(spin); await sleep(200);
  const t0 = Date.now(); await p.evaluate(SETTLE_BACK); const took = Date.now() - t0;
  assert.ok(took >= 2900 && took < 4000, 'a part that never stops is waited on three seconds at most: ' + took);
  console.log('widths settle back: ok');
} finally { await b.close(); }
process.exit(0);
