// A part with a scroll entrance of ours that also carries its theme's own entrance animation, playing as the page
// opens (the ".aos-animate" class saved on it): the copy played it at once, below the first screen where nobody saw
// it, and our record was left out because the part read as held unseen by its own styles (Spence, 2026-12-22). Off
// Squarespace the part now waits unseen and fades in when reached; one its styles hold unseen for good is still left
// alone. Usage: node test-reveal-own-entrance.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { revealScript } = await import('./build.mjs');
const mark = (f) => JSON.stringify({ a: [{ k: [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }], d: 500, dl: 0, e: 'linear', n: 1 }], f, st: 0 }).replace(/"/g, '&quot;');
const html = () => `<!doctype html><style>body{margin:0}@keyframes in{from{opacity:0}to{opacity:1}}.aos{opacity:0}.aos.on{opacity:1;animation:in .8s both}</style>
<div style="height:700px">first screen</div><p id="tab" class="aos on" data-pv-reveal="${mark(-0.02)}">MENS</p>
<div id="gone" style="opacity:0"><i id="in" data-pv-reveal="${mark(-0.02)}">held by its own styles</i></div>
<div id="sec" class="aos on" data-pv-reveal="${mark(0.01)}"><b id="card" style="display:block;margin-top:40px" data-pv-reveal="${mark(-0.1)}">a card in a section with both</b></div><div style="height:1500px"></div>${revealScript()}`;
const browser = await launch();
try {
  for (const off of [false, true]) {   // a card inside a section that carries both (Mini Mad Things, 2026-12-27)
    process.env.PRESERVE_OFF = off ? 'revealParentOwn' : '';
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(html()); await sleep(1300);
    assert.equal(await page.evaluate(() => +getComputedStyle(document.getElementById('card')).opacity), off ? 1 : 0, off ? 'rule off: as before, simply there' : 'the card waits too');
    await page.evaluate(() => scrollTo(0, 500)); await sleep(1500);
    assert.deepEqual(await page.evaluate(() => ['sec', 'card'].map((i) => +getComputedStyle(document.getElementById(i)).opacity)), [1, 1], 'both are there once reached');
    await page.close();
  }
  for (const off of [false, true]) {
    process.env.PRESERVE_OFF = off ? 'revealOwnEntrance' : '';
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(html()); await sleep(1300);
    const op = (id) => page.evaluate((id) => +getComputedStyle(document.getElementById(id)).opacity, id);
    const waiting = await op('tab');
    if (off) { assert.equal(waiting, 1, 'rule off: as before, already played out of sight'); await page.close(); continue; }
    assert.equal(waiting, 0, 'the part waits unseen below the first screen');
    assert.equal(await page.evaluate(() => document.getElementById('in').getAnimations().length), 0, 'one held unseen by its own styles is left alone');
    await page.evaluate(() => scrollTo(0, 300)); await sleep(250); const mid = await op('tab'); await sleep(600);
    assert.ok(mid > 0.1 && mid < 0.95, 'and fades in when reached: ' + mid);
    assert.equal(await op('tab'), 1);
    await page.close();
  }
  console.log('reveal own entrance: ok');
} finally { await browser.close(); }
