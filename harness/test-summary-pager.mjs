// A summary block in carousel design that the capture never saw working (hidden at the capture width: One Mag's "ONE
// Online" shows only below 1024 wide) pages its cards with Next/Previous, the end arrow greyed out, as live (Jeremy's
// review 2026-11-30). A carousel the capture recorded keeps its own player. Usage: node test-summary-pager.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { SUMMARY_PAGER_SCRIPT } from './build.mjs';

const block = (rec) => `<div class="summary-block-setting-design-carousel"><div class="summary-item-list-container" style="position:relative;width:600px;overflow:hidden">
<div class="summary-item-list"${rec ? ' data-pv-gal="{}"' : ''} style="display:flex;margin-left:-2%">${[0, 1, 2, 3, 4, 5].map(() => '<div class="summary-item" style="flex:0 0 200px;height:80px;background:#ccc"></div>').join('')}</div>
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
await b.close();
console.log('summary pager: ok');
process.exit(0);
