// A carousel run by the owner's own code (Breathpod's credentials carousel, Nov 28 re-run): tapping a dot moves it to a
// later card. The recorder puts the page back afterwards, but the owner's code still thinks it is on that card and moves
// itself there again on the next resize, so the copy was saved on its second card. Just before saving, PUT_BACK_TAPS
// undoes a change our taps made that came back by itself, and leaves the page's own changes alone.
// Usage: node test-acts-carousel-state.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.shell{overflow:hidden;width:390px}
.track{display:flex;transition:none}.card{flex:0 0 300px;height:200px;margin-right:12px;background:#9ac}.card:nth-child(2){background:#c96}
.dot{width:20px;height:20px;margin:6px;background:#ccc;border:0}.dot.active{background:#333}.quiet{height:900px}</style></head><body>
<div class="shell"><div class="track" id="track"><div class="card"></div><div class="card"></div><div class="card"></div></div></div>
<div id="dots"><button class="dot active"></button><button class="dot"></button><button class="dot"></button></div>
<img id="pic" class="lazy" alt=""><div class="quiet"></div>
<script>(function(){var track=document.getElementById('track'),dots=document.querySelectorAll('#dots .dot'),current=0;
function goTo(i){current=i;track.style.transform='translateX(-'+(i*312)+'px)';dots.forEach(function(d,k){d.classList.toggle('active',k===i)})}
dots.forEach(function(d,i){d.addEventListener('click',function(){goTo(i)})});
window.addEventListener('resize',function(){goTo(current)})})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  await recordInteractions(page, 'desktop');
  const t = () => page.evaluate(() => document.getElementById('track').style.transform);
  assert.equal(await t(), '', 'the recorder put the carousel back');
  // The owner's code moves itself again on the next resize, and the page changes something of its own meanwhile.
  await page.setViewportSize({ width: 391, height: 700 }); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('pic').classList.replace('lazy', 'loaded'));
  assert.notEqual(await t(), '', 'the owner code moved the carousel again (else this test shows nothing)');
  const n = await page.evaluate(PUT_BACK_TAPS);
  assert.ok(n >= 1, 'something was put back');
  assert.ok(/^$|translateX\(-?0px\)/.test(await t()), `the carousel is saved on its first card (${await t()})`);
  assert.equal(await page.evaluate(() => document.querySelector('#dots .dot').classList.contains('active')), true, 'the first dot is the active one');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#dots .dot.active').length), 1, 'only one dot is active');
  assert.equal(await page.evaluate(() => document.getElementById('pic').className), 'loaded', "the page's own change stays");
} finally { await browser.close(); }
console.log('acts-carousel-state: ok');
process.exit(0);
