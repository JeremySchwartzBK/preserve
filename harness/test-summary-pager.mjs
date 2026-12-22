// A summary block in carousel design that the capture never saw working (hidden at the capture width: One Mag's "ONE
// Online" shows only below 1024 wide) pages its cards with Next/Previous, the end arrow greyed out, as live (Jeremy's
// review 2026-11-30). A carousel the capture recorded keeps its own player. Usage: node test-summary-pager.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { SUMMARY_PAGER_SCRIPT } from './build.mjs';

const block = (rec, n = 6) => `<div class="summary-block-setting-design-carousel"><div class="summary-item-list-container" style="position:relative;width:600px;overflow:hidden">
<div class="summary-item-list"${rec ? ' data-pv-gal="{}"' : ''} style="display:flex;margin-left:-2%">${Array.from({ length: n }, () => '<div class="summary-item" style="flex:0 0 200px;height:80px;background:#ccc"></div>').join('')}</div>
<div><button class="summary-carousel-pager-prev">&lt;</button><button class="summary-carousel-pager-next">&gt;</button></div></div></div>`;
const html = `<!doctype html><body style="margin:0"><div id="a">${block(false)}</div><div id="b">${block(true)}</div>${SUMMARY_PAGER_SCRIPT}</body>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
await p.setContent(html); await p.waitForTimeout(200);
const x = (id) => p.evaluate((id) => Math.round(document.querySelector('#' + id + ' .summary-item').getBoundingClientRect().left), id);
const a0 = await x('a'), b0 = await x('b');
await p.click('#a .summary-carousel-pager-next'); await p.click('#b .summary-carousel-pager-next'); await p.waitForTimeout(700);
assert.ok(await x('a') < a0 - 500, 'the unrecorded carousel moved a page');
assert.equal(await x('b'), b0, 'the recorded one is left to its own player');
assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#a .summary-carousel-pager-next')).opacity), '0.4', 'the end arrow greys out');
await p.click('#a .summary-carousel-pager-prev'); await p.waitForTimeout(700);
assert.equal(await x('a'), a0, 'and back');
// Saved on its third and last page (the live one had moved on by itself before the capture): Previous goes back one page from
// there, and Next does not jump back to the first (spot check 3, 2026-12-17).
{
  const q = await b.newPage({ viewport: { width: 1000, height: 800 } });
  await q.setContent(`<!doctype html><body style="margin:0"><div id="c">${block(false, 9).replace('margin-left:-2%', 'margin-left:-2%;transform:translateX(-204%)')}</div>${SUMMARY_PAGER_SCRIPT}</body>`); await q.waitForTimeout(200);
  const xc = () => q.evaluate(() => Math.round(document.querySelector('#c .summary-item').getBoundingClientRect().left));
  const c0 = await xc();
  await q.click('#c .summary-carousel-pager-next'); await q.waitForTimeout(700);
  assert.ok(await xc() >= c0 - 1 && await xc() <= c0 + 1, 'Next on the last page stays there: ' + c0 + ' then ' + await xc());
  await q.click('#c .summary-carousel-pager-prev'); await q.waitForTimeout(700);
  assert.ok(await xc() > c0 + 500, 'Previous goes back one page from where it was saved');
}
// Saved part way along, but the owner's own code presses Next on a timer and runs in the copy too (marked at build,
// data-pv-first): the copy opens on the first page, as the live page does for a visitor (first-copy fix, 2026-12-17).
{
  const q = await b.newPage({ viewport: { width: 1000, height: 800 } });
  await q.setContent(`<!doctype html><body style="margin:0"><div id="d">${block(false, 9).replace('margin-left:-2%', 'margin-left:-2%;transform:translateX(-204%)').replace('class="summary-item-list"', 'class="summary-item-list" data-pv-first')}</div>${SUMMARY_PAGER_SCRIPT}</body>`); await q.waitForTimeout(200);
  assert.equal(await q.evaluate(() => document.querySelector('#d .summary-item-list').hasAttribute('data-pv-first')), true, 'the made-up list carries the mark');
  assert.equal(await q.evaluate(() => document.querySelector('#d .summary-item-list').style.transform), 'translateX(0%)', 'it opens on its first page');
  assert.equal(await q.evaluate(() => getComputedStyle(document.querySelector('#d .summary-carousel-pager-prev')).opacity), '0.4', 'with Previous greyed out');
  const xd = () => q.evaluate(() => Math.round(document.querySelector('#d .summary-item').getBoundingClientRect().left));
  const d0 = await xd();
  await q.click('#d .summary-carousel-pager-next'); await q.waitForTimeout(700);
  assert.ok(await xd() < d0 - 500, 'and Next goes on from there');
}
await b.close();
console.log('summary pager: ok');
process.exit(0);
