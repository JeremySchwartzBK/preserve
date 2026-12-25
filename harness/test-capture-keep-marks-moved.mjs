// A part drawn again somewhere else in the page keeps its marks: Altos Labs' page (Next.js) was drawn again after its
// menu links had switched pages in place and back, with its parts in other places, and 17 of its 33 marks found
// nothing in their old places, its phone menu button among them; the copy's menu did nothing (custom-built sites,
// round 2, 2026-12-22). Such a mark goes on the one element of the same kind, class names and label that has none of
// ours yet; where two such elements could take it, neither does.
// Usage: node test-capture-keep-marks-moved.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { noteMarks, restoreMarks } from './capture.mjs';

const PAGE = `<!doctype html><html><body><header class="top"><a class="logo">Altos</a><button class="burger x" aria-label="Hamburger menu"></button></header>
<main><p class="more">Read more</p><p class="more">Read more</p></main></body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setContent(PAGE);
  await page.evaluate(() => {
    document.querySelector('button').setAttribute('data-pv-at', '0');
    document.querySelector('.more').setAttribute('data-pv-at', '1');
  });
  assert.equal(await page.evaluate(noteMarks), 2);
  // Drawn again: a banner now comes first, and the header holds a wrapper around its parts.
  await page.evaluate(() => {
    document.body.innerHTML = '<div class="banner">News</div><header class="top"><div class="row"><a class="logo">Altos</a><button class="burger x" aria-label="Hamburger menu"></button></div></header><main><p class="more">Read more</p><p class="more">Read more</p></main>';
  });
  const r = await page.evaluate(restoreMarks);
  assert.equal(r.gone, 2);
  assert.equal(await page.evaluate(() => document.querySelector('button').getAttribute('data-pv-at')), '0', 'the menu button got its number back');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.more[data-pv-at]').length), 0, 'of two alike, neither is guessed at');
  console.log('keep marks, moved: ok');
} finally { await browser.close(); }
process.exit(0);
