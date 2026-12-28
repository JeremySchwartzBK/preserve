// A picture the site builder's script fits to its box is fitted once, when the page loads: a list that drops open
// in the page (a <details>) makes the section taller and live the picture stays as it was. In the copy, where the
// browser fits the picture, it grew with the section and the hero zoomed in (60-site test, 2026-12-27). build.mjs
// FIT_HOLD_SCRIPT holds the picture's size while the list is open. PRESERVE_OFF=fitHeldOnDetails leaves the script out.
// Usage: node test-fit-held.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { load } from 'cheerio';
import { FIT_HOLD_SCRIPT, dropFitActStyles } from './build.mjs';

// A px fit the site's script made while a press was tried is not replayed on a picture the browser fits.
{
  const $ = load(`<body><img data-pv-fit="cover 50 50" data-pv-at="3"><p data-pv-at="4"></p><script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], ch: { 3: { s: ['width:100%', 'width: 1964px'] }, 4: { s: ['', 'color: red'], c: [['on'], []] } } }])}</script></body>`);
  assert.equal(dropFitActStyles($), 1, 'one style change dropped');
  const D = JSON.parse($('#preserve-acts-data').html());
  assert.ok(!D[0].ch[3] && D[0].ch[4].s && D[0].ch[4].c, 'the picture\'s only; other parts keep theirs: ' + JSON.stringify(D));
}

const PAGE = `<!doctype html><body style="margin:0"><section style="position:relative;overflow:hidden">
<figure style="position:absolute;inset:0;margin:0"><img id="pic" data-pv-fitted style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover"></figure>
<div style="position:relative;padding:100px 40px"><details id="d"><summary id="s">Explore by category</summary><ul style="height:400px;margin:0">List</ul></details></div>
</section>${FIT_HOLD_SCRIPT}</body>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(PAGE); await sleep(200);
  const size = () => page.evaluate(() => { const p = document.getElementById('pic'), s = document.querySelector('section'); return [p.offsetHeight, s.offsetHeight]; });
  const [h0, s0] = await size();
  assert.equal(h0, s0, 'at rest the picture fills its section');
  await page.click('#s'); await sleep(200);
  const [h1, s1] = await size();
  assert.ok(s1 >= s0 + 390, 'the open list makes the section taller: ' + s0 + ' to ' + s1);
  assert.equal(h1, h0, 'and the picture stays the size it was');
  await page.click('#s'); await sleep(200);
  assert.deepEqual(await size(), [h0, s0], 'closed again, all is as it was');
  await page.click('#s'); await sleep(200);
  await page.setViewportSize({ width: 1000, height: 800 }); await sleep(200);
  const [h2, s2] = await size();
  assert.equal(h2, s2, 'a change of the window fits the picture to its box again, as the site\'s script does');
  console.log('fit held: ok');
} finally { await browser.close(); }
