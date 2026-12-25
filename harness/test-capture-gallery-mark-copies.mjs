// A carousel that makes copies of its cards anew after it was recorded (at a change of the window's width) does not
// hand its record's numbers to the copies: one site's projects carousel came out with a second set of its three
// cards on top of the first (spot check 4 rerun, 2026-12-23). capture.mjs stampGalleryParts stamps the numbered parts
// when the recording ends; dropMarkCopies saves a later copy hidden and without the marks. Made-up page.
// Usage: node test-capture-gallery-mark-copies.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { stampGalleryParts, dropMarkCopies } from './capture.mjs';

const html = `<!doctype html><body>
<ul id="g" data-pv-gal="{}"><li data-pv-gi="0"><a data-pv-at="7">One</a></li><li data-pv-gi="1">Two</li><li data-pv-gi="2">Three</li></ul>
<ul id="h" data-pv-gal="{}"><li data-pv-gi="0">A</li><li data-pv-gi="1">B</li></ul>
<ul id="r" data-pv-gal="{}"><li data-pv-gi="0">x</li><li data-pv-gi="1">y</li></ul></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage(); await page.setContent(html);
await page.evaluate(stampGalleryParts);
await page.evaluate(() => {
  // The first carousel makes its copies anew, before and after its cards, as its page does at a change of width.
  const g = document.getElementById('g'), L = [...g.children];
  g.append(L[0].cloneNode(true), L[1].cloneNode(true)); g.prepend(L[2].cloneNode(true));
  // The third is drawn afresh altogether, and its marks were put back on the new parts: none is stamped.
  const r = document.getElementById('r'); r.innerHTML = r.innerHTML + r.innerHTML;
});
const n = await page.evaluate(dropMarkCopies);
const got = await page.evaluate(() => { const row = (id) => [...document.getElementById(id).children].map((e) => (e.getAttribute('data-pv-gi') ?? '-') + (e.style.display === 'none' ? 'h' : '') + (e.hasAttribute('data-pv-ws-born') ? 'b' : '')).join(' ');
  return { g: row('g'), h: row('h'), r: row('r'), at: document.querySelectorAll('#g [data-pv-at]').length }; });
assert.equal(n, 3, 'three copies found');
assert.equal(got.g, '-hb 0 1 2 -hb -hb', 'the copies are saved hidden and unnumbered, wherever in the row they were put; the cards keep their numbers');
assert.equal(got.at, 1, 'a press recorded inside a card stays the card\'s alone');
assert.equal(got.h, '0 1', 'a carousel with no copies is left alone');
assert.equal(got.r, '0 1 0 1', 'where no part is stamped nothing is touched');
await browser.close();
console.log('capture gallery mark copies: ok');
process.exit(0);
