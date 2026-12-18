// A slideshow that changes photos by fading keeps that fade in the copy, and plays it once.
// 1. A fade slider (Slick's kind) takes its fade off the photo at rest, so the photo coming in carried none: it showed
//    at once and the change read as a cut, and a photo from earlier flashed back for a moment.
// 2. A slideshow that moves the next photo to the end of its list and fades it in with the stylesheet: our player put
//    every photo back in place on each change, which started that fade a second time a second later.
// Both from spot check 3 (2026-12-17). Made-up pages, steps written by hand.
// Usage: node test-gallery-fade.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GALLERY_SCRIPT } from './build.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  // 1. Fade slider: three photos stacked; the one at rest has no transition, the others have one.
  {
    const rest = 'position: absolute; inset: 0px; z-index: 999; opacity: 1;', off = 'position: absolute; inset: 0px; z-index: 998; opacity: 0; transition: opacity 500ms linear;';
    const steps = [0, 1, 2].map((c) => [0, 1, 2].map((j) => ['slide' + (j === c ? ' on' : ''), j === c ? rest : off, 'data-i=' + j, j]));
    const cfg = { id: 0, auto: 0, w: 800, steps };
    const html = `<!doctype html><body style="margin:0;background:#fff"><div data-pv-gal='${JSON.stringify(cfg)}' style="position:relative;width:800px;height:300px">
${[0, 1, 2].map((j) => `<div class="${steps[0][j][0]}" data-pv-gi="${j}" data-i="${j}" style="${steps[0][j][1]}background:hsl(${j * 110},60%,40%)"></div>`).join('')}
<button data-pv-gal-next="0" style="position:absolute;z-index:2000;left:10px;top:10px">next</button></div>${GALLERY_SCRIPT}</body>`;
    const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const op = () => page.evaluate(() => [...document.querySelectorAll('.slide')].map((e) => +getComputedStyle(e).opacity));
    for (const [from, to, idle] of [[0, 1, 2], [1, 2, 0]]) {
      await page.click('button'); await page.waitForTimeout(220);
      const mid = await op();
      assert.ok(mid[to] > 0.1 && mid[to] < 0.9, `the photo coming in is part way through its fade, not shown at once: ${JSON.stringify(mid)}`);
      assert.ok(mid[from] > 0.1 && mid[from] < 0.9, `the photo going out is part way through its fade: ${JSON.stringify(mid)}`);
      assert.ok(mid[idle] < 0.05, `a photo that takes no part stays hidden: ${JSON.stringify(mid)}`);
      await page.waitForTimeout(700);
      const end = await op();
      assert.ok(end[to] > 0.99 && end[from] < 0.01 && end[idle] < 0.01, `the change ends on the new photo alone: ${JSON.stringify(end)}`);
    }
    await page.close();
  }
  // 2. Photo moved to the end and faded in by the stylesheet; a second step a moment later only retires the old one.
  {
    const A = (a, i, n) => `data-active=${a}\u001fdata-in=${i}\u001fdata-next=${n}`;
    const on = A('true', 'true', 'true'), out = A('true', 'false', 'false'), no = A('false', 'false', 'false');
    // elements 0,1,2; at rest 0 is last in the list and showing.
    const steps = [
      [['it', '', on, 2], ['it', '', no, 0], ['it', '', no, 1]],
      [['it', '', out, 1], ['it', '', on, 2], ['it', '', no, 0]],
      [['it', '', no, 1], ['it', '', on, 2], ['it', '', no, 0]],
    ];
    const cfg = { id: 0, auto: 0, w: 800, steps };
    const attrs = (s) => s.split('\u001f').map((x) => x.replace('=', '="') + '"').join(' ');
    const html = `<!doctype html><style>@keyframes in{from{opacity:0}to{opacity:1}}
.it{position:absolute;inset:0;visibility:hidden}.it[data-active="true"]{visibility:visible}.it[data-in="true"]{animation:in 1s linear both}</style>
<body style="margin:0;background:#fff"><div data-pv-gal='${JSON.stringify(cfg)}' style="position:relative;width:800px;height:300px">
<div class="it" data-pv-gi="1" id="s1" ${attrs(no)} style="background:#373"></div> <div class="it" data-pv-gi="2" id="s2" ${attrs(no)} style="background:#337"></div> <div class="it" data-pv-gi="0" id="s0" ${attrs(on)} style="background:#733"></div>
<button data-pv-gal-next="0" style="position:absolute;z-index:2000;left:10px;top:10px">next</button></div>${GALLERY_SCRIPT}</body>`;
    const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await page.setContent(html); await page.waitForTimeout(1300);
    const o1 = () => page.evaluate(() => +getComputedStyle(document.getElementById('s1')).opacity);
    await page.click('button'); await page.waitForTimeout(600);
    const a = await o1();
    assert.ok(a > 0.3 && a < 0.9, `the new photo is fading in: ${a}`);
    assert.equal(await page.evaluate(() => document.querySelector('[data-pv-gal]').lastElementChild.previousElementSibling.id), 's1', 'and it was moved to the end of the list');
    await page.click('button'); await page.waitForTimeout(150);
    const b = await o1();
    assert.ok(b > a, `the step that retires the old photo does not start the new one's fade over: ${a} then ${b}`);
    await page.close();
  }
  console.log('gallery fade: ok');
} finally { await browser.close(); }
