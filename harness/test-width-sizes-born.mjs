// A row that grows in a wide window: a reel keeps copies of its pictures to fill the window, makes more of them when
// the window is wide, and leaves them where it last put them when the window narrows again. The capture's tour of
// window widths (capture.mjs widthSizes) left such a copy lying over the slide at the reel's left edge, and the
// Preserve showed one picture twice at rest (Spartan Seal's reel, gap row 223). Parts that came into being during
// the tour beside two or more of their kind are saved hidden; a part that simply turned up meanwhile, on its own,
// is left as it is.
// Usage: node test-width-sizes-born.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { widthSizes } from './capture.mjs';

const SITE = `<!doctype html><body style="margin:0"><div id="reel" style="position:relative;height:300px;overflow:hidden">${[0, 1, 2, 3].map((i) => `<figure id="f${i}" data-pv-gi="${i}" style="position:absolute;margin:0;width:300px;height:300px;transform:translateX(${i * 300 - 30}px)"></figure>`).join('')}</div>
<script>addEventListener('resize',function(){var w=document.documentElement.clientWidth,r=document.getElementById('reel');
if(w>2000&&!document.getElementById('f4'))[4,5].forEach(function(i){var f=document.getElementById('f'+(i-4)).cloneNode(true);f.id='f'+i;f.style.cssText='position:absolute;margin:0;width:300px;height:300px;transform:translateX('+(i*300-30)+'px)';r.appendChild(f)});
if(w<2000&&document.getElementById('f5'))document.getElementById('f5').style.transform='translateX(-30px)'});
setTimeout(function(){var n=document.createElement('div');n.id='note';n.style.cssText='height:20px;background:#ddd';document.body.appendChild(n)},1500);</script>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await page.goto('https://site.test/'); await sleep(300);
  const info = await widthSizes(page, 'desktop');
  assert.equal(page.viewportSize().width, 1440, 'the window is back at its own width');
  const got = await page.evaluate(() => ({ n: document.querySelectorAll('#reel figure').length, shown: [...document.querySelectorAll('#reel figure')].filter((f) => getComputedStyle(f).display !== 'none').map((f) => f.id).join(','), note: document.getElementById('note') ? getComputedStyle(document.getElementById('note')).display : 'none yet' }));
  assert.equal(got.n, 6, 'the reel made two more copies in the wide window');
  assert.equal(info.born, 2, 'both are seen as made during the tour: ' + JSON.stringify(info));
  assert.equal(got.shown, 'f0,f1,f2,f3', 'and saved hidden, so none lies over the slides that were there: ' + got.shown);
  // A copy the site makes of a part carries that part's marks; saved hidden, it gives them up, or the gallery
  // player takes the hidden copy for the part and moves it in place of the real one (spot check 4: a card
  // carousel whose cards stood still under the arrows, the copies shown over them with doubled titles).
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#reel figure[data-pv-gi]')].map((f) => f.id).join(',')), 'f0,f1,f2,f3', 'the hidden copies do not keep their originals\' gallery numbers');
  assert.equal(got.note, 'block', 'a part that turned up on its own meanwhile stays as it is');
  console.log('ok');
} finally { await browser.close(); }
process.exit(0);
