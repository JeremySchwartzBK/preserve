// A press recorded on a carousel's own arrow is the carousel's to answer. Kept as a recorded state as well, it wrote
// the row back to where the capture's single press had left it: after a finger swipe, the first tap on the arrow did
// nothing (Art Explora's news row on phones, Webflow round 2, 2026-12-11). The build drops such states
// (build.mjs dropCarouselArrowActs); a press recorded on anything else stays.
// Usage: node test-acts-carousel-arrow.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { chromium } from 'playwright';
import { ACT_SCRIPT, dropCarouselArrowActs } from './build.mjs';

const acts = [
  { k: 'c', t: ['5'], ch: { 6: { s: { transform: ['translate3d(0px, 0px, 0px)', 'translate3d(-100px, 0px, 0px)'] } } }, add: [], u: { again: false, esc: false, out: false } },
  { k: 'c', t: ['7'], ch: { 8: { c: [['open'], []] } }, add: [], u: { again: true } },
];
// The site's own carousel code, kept in the copy: each press of the arrow moves the row on by one slide.
const code = `<script>var at = 0, row = document.querySelector('.row'); function go(n) { at = n; row.style.transform = 'translate3d(' + (-100 * at) + 'px, 0px, 0px)'; }
document.querySelector('.right').addEventListener('click', function () { go(at + 1); }); window.swipe = function () { go(at + 1); };</script>`;
const html = `<!doctype html><html><body><div class="car" data-pv-swiper='{"id":0}'><div class="row" data-pv-at="6" style="transform: translate3d(0px, 0px, 0px)"><div>1</div><div>2</div><div>3</div><div>4</div></div>
<div class="right" data-pv-at="5" data-pv-swiper-next="0">next</div></div><button class="more" data-pv-at="7">more</button><div class="panel" data-pv-at="8">panel</div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${code}</body></html>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const run = async (page) => { await p.setContent(page); await p.waitForTimeout(100); await p.evaluate(() => window.swipe()); await p.locator('.right').click(); await p.waitForTimeout(100);
    return p.evaluate(() => document.querySelector('.row').style.transform); };
  // As it was: the recorded press writes the row back to the first step.
  let $ = cheerio.load(html); $('body').append(ACT_SCRIPT);
  assert.equal(await run($.html()), 'translate3d(-100px, 0px, 0px)', 'the fault shows without the fix');
  $ = cheerio.load(html);
  assert.equal(dropCarouselArrowActs($), 1, 'the arrow\'s recorded press is dropped');
  assert.equal(JSON.parse($('#preserve-acts-data').html()).length, 1); $('body').append(ACT_SCRIPT);
  assert.equal(await run($.html()), 'translate3d(-200px, 0px, 0px)', 'after a swipe, the arrow moves the row on by one');
  await p.locator('.more').click(); await p.waitForTimeout(100);
  assert.ok(await p.evaluate(() => document.querySelector('.panel').classList.contains('open')), 'a press recorded on another control still works');
  console.log('acts carousel arrow: ok');
} finally { await browser.close(); }
