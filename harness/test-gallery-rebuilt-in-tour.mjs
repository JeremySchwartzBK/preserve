// A recorded gallery the site builds anew in another shape while the window goes through other widths is saved as
// the site left it. antonisdakonderhoud.nl's Instagram feed add-on rests on a phone as one view of twelve tiles;
// "next" turns it into a slider of two-tile views (what the recorder marks), and each width of the tour throws that
// away and lays the one view out again. The marks sat on parts that were gone, restoreMarks wrote the thrown-away
// row's width and place onto the new row, and the tiles that came back stayed hidden as "born during the tour"
// (Webflow working set, 2026-12-24). A site that draws the same shape again (Framer) keeps its marks as before.
// Usage: node test-gallery-rebuilt-in-tour.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { noteMarks, restoreMarks, noteGalleries, dropRebuiltGalleries } from './capture.mjs';

const view = (k) => `<div class="view" data-pv-gi="${k}" style="height:25%"><i class="tile"></i><i class="tile"></i></div>`;
const SITE = `<!doctype html><html><body>
<section id="a"><div class="feed" data-pv-gal='{"id":0,"n":4}'><div class="inner" style="width:288px;transform:translate3d(-400%,0,0)">${[0, 1, 2, 3].map(view).join('')}</div>
<button class="next" data-pv-gal-next="0">next</button></div></section>
<section id="b"><div class="reel" data-pv-gal='{"id":1,"n":3}'><div class="track" style="transform:translateX(-10px)"><div class="s" data-pv-gi="0"></div><div class="s" data-pv-gi="1"></div><div class="s" data-pv-gi="2"></div></div>
<button class="next" data-pv-gal-next="1">next</button></div></section>
<p id="c" data-pv-reveal="x">words</p></body></html>`;

const run = async (page, rule) => {
  await page.setContent(SITE);
  await page.evaluate(noteMarks); if (rule) assert.equal(await page.evaluate(noteGalleries), 2);
  await page.evaluate(() => {
    // The feed: thrown away with its box, laid out again as one view of six tiles, four of them hidden by the tour.
    const f = document.querySelector('.feed'), n = f.cloneNode(false); n.removeAttribute('data-pv-gal');
    n.innerHTML = '<div class="inner" style="width:358px"><div class="grid">' + [0, 1, 2, 3, 4, 5].map((i) => '<i class="tile"' + (i > 1 ? ' data-pv-ws-born="" style="display: none !important;"' : '') + '></i>').join('') + '</div></div><button class="next">next</button>';
    f.replaceWith(n);
    // The reel: drawn again just as it was, without our marks.
    const r = document.querySelector('.reel'), m = r.cloneNode(true); for (const x of [m, ...m.querySelectorAll('*')]) for (const a of [...x.attributes]) if (a.name.startsWith('data-pv-')) x.removeAttribute(a.name);
    m.querySelector('.track').removeAttribute('style'); r.replaceWith(m);
  });
  const dropped = rule ? await page.evaluate(dropRebuiltGalleries) : 0;
  await page.evaluate(restoreMarks, true);
  return { dropped, ...(await page.evaluate(() => ({
    feedMarks: [...document.querySelectorAll('#a *')].filter((e) => [...e.attributes].some((a) => a.name.startsWith('data-pv-'))).length,
    inner: document.querySelector('#a .inner').getAttribute('style'), hidden: [...document.querySelectorAll('#a .tile')].filter((e) => getComputedStyle(e).display === 'none').length,
    reel: [document.querySelector('.reel').hasAttribute('data-pv-gal'), document.querySelectorAll('#b [data-pv-gi]').length, document.querySelector('#b .next').getAttribute('data-pv-gal-next'), document.querySelector('.track').getAttribute('style')],
    other: document.getElementById('c').getAttribute('data-pv-reveal') }))) };
};

const browser = await launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage();
  const on = await run(page, true);
  assert.equal(on.dropped, 1, 'only the gallery built in another shape is given up');
  assert.equal(on.feedMarks, 0, 'no gallery mark is left on the rebuilt feed or its button');
  assert.equal(on.inner, 'width:358px', 'the new row keeps the place the site gave it');
  assert.equal(on.hidden, 0, 'tiles the tour hid show again');
  assert.deepEqual(on.reel, [true, 3, '1', 'transform:translateX(-10px)'], 'a gallery drawn again in the same shape keeps its marks and look');
  assert.equal(on.other, 'x');
  const off = await run(page, false);
  assert.ok(off.inner.includes('288px') && off.hidden === 4, 'without the rule the thrown-away look is written on and the tiles stay hidden');
  console.log('ok');
} finally { await browser.close(); }
