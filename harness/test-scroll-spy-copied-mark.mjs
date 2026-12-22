// Sections that take a class while they are in view (a made-up page: the one in view gets "on", and a dark one shows
// its backdrop only then). A carousel on the page loops by keeping a copy of its first slide after the last, and the
// copy carries the same section mark as the slide it was copied from. The stand-in used to count the marked sections
// by their place, so the extra one pushed every later switch a section late and the dark section stayed white while
// it was on screen (2026-12-22). Each section is now found by its own number, and of two with one number the one
// that is not hidden from readers is used. Usage: node test-scroll-spy-copied-mark.mjs
import assert from 'node:assert/strict';
const { launch, sleep } = await import('./lib.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const spy = (b) => `data-pv-spy='${JSON.stringify({ v: ['on'], s0: [], b })}'`;
const page1 = (copyFirst) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
section{height:800px;position:relative}.bg{position:absolute;inset:0;visibility:hidden}section.on .bg{visibility:visible}
#c .bg{background:rgb(20,40,80)}.strip{display:flex;overflow:hidden;width:100vw}.slide{flex:0 0 100vw}</style></head><body>
<section id="a" ${spy([[0, -0.5, ['on'], 0], [1, -0.5, [], 400]])}><div class="bg" data-pv-spyt="0"></div>One</section>
<div class="strip">${copyFirst ? '<div class="slide" aria-hidden="true"><section><div class="bg" data-pv-spyt="1"></div>Copy</section></div>' : ''}
<div class="slide"><section id="b" ${spy([[1, -0.5, ['on'], 400], [2, -0.5, [], 1200]])}><div class="bg" data-pv-spyt="1"></div>Two</section></div>
${copyFirst ? '' : '<div class="slide" aria-hidden="true"><section><div class="bg" data-pv-spyt="1"></div>Copy</section></div>'}</div>
<section id="c" ${spy([[2, -0.5, ['on'], 1200], [3, -0.5, [], 2000]])}><div class="bg" data-pv-spyt="2"></div>Three</section>
<section id="d" ${spy([[3, -0.5, ['on'], 2000]])}><div class="bg" data-pv-spyt="3"></div>Four</section>
<section style="height:1200px">End</section>${SPY_SCRIPT}</body></html>`;

const browser = await launch();
try {
  for (const copyFirst of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.setContent(page1(copyFirst)); await sleep(200);
    const seen = [];
    for (const y of [0, 500, 1300, 1700, 2100]) {
      await page.evaluate((y) => scrollTo(0, y), y); await sleep(150);
      seen.push(await page.evaluate(() => ['a', 'b', 'c', 'd'].filter((i) => document.getElementById(i).classList.contains('on')).join('')));
    }
    assert.deepEqual(seen, ['a', 'b', 'c', 'c', 'd'], `each section is on while it is in view (copy ${copyFirst ? 'before' : 'after'} its slide): ${seen}`);
    await page.evaluate(() => scrollTo(0, 1500)); await sleep(150);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#c .bg')).visibility), 'visible', 'the dark section shows its backdrop while it is on screen');
    await page.close();
  }
  // the copy hidden from readers is not the one measured, wherever it sits
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.setContent(`<!doctype html><html><body style="margin:0"><div aria-hidden="true" style="height:300px"><i data-pv-spyt="0"></i></div><div style="height:900px"></div>
<section id="s" style="height:900px" data-pv-spy='{"v":["on"],"s0":[],"b":[[0,0,["on"],1200]]}'><i data-pv-spyt="0"></i></section><div style="height:2000px"></div>${SPY_SCRIPT}</body></html>`);
  const on = [];
  for (const y of [600, 1300]) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(150); on.push(await page.evaluate(() => document.getElementById('s').classList.contains('on'))); }
  assert.deepEqual(on, [false, true], 'measured from the page\'s own section, not the hidden copy: ' + on);
  console.log('scroll spy copied mark: ok');
} finally { await browser.close(); }
