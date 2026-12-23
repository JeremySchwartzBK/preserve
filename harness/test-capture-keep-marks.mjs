// A press can make the site's own framework draw a whole part of the page again from nothing: on Harvey (Next.js),
// a header button made React take out the part holding all of the page's content and put a new one in its place, and
// every mark the capture had put there went with it, so all 22 scroll entrances were missing from the copy
// (custom-site round 0, 2026-12-22). Marks noted before the presses are put back on the part drawn in the same place
// after; a mark whose element is still there is left alone, and a different element in that place gets nothing.
// Usage: node test-capture-keep-marks.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { noteMarks, restoreMarks } from './capture.mjs';

const PAGE = `<!doctype html><html><body><header><button id="b">Menu</button></header>
<div id="root" class="wrap"><section class="hero a"><h1 class="t">Hello</h1></section><section class="cards">
<div class="card x">One</div><div class="card y">Two</div></section></div><footer class="f">Foot</footer></body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setContent(PAGE);
  await page.evaluate(() => {
    document.querySelector('h1').setAttribute('data-pv-reveal', 'up');
    document.querySelectorAll('.card').forEach((e, i) => e.setAttribute('data-pv-reveal', 'fade' + i));
    document.querySelector('footer').setAttribute('data-pv-spy', '1');
  });
  assert.equal(await page.evaluate(noteMarks), 4);
  // The framework draws the content again: same parts, new elements, state classes changed; one card becomes a link.
  await page.evaluate(() => {
    const root = document.getElementById('root');
    const fresh = document.createElement('div'); fresh.id = 'root'; fresh.className = 'wrap';
    fresh.innerHTML = '<section class="hero b"><h1 class="t open">Hello</h1></section><section class="cards"><div class="card x on">One</div><a class="card y">Two</a></section>';
    root.replaceWith(fresh);
  });
  const r = await page.evaluate(restoreMarks);
  assert.deepEqual(r, { marks: 4, gone: 3, back: 2 }, JSON.stringify(r));
  const got = await page.evaluate(() => ({
    h1: document.querySelector('h1').getAttribute('data-pv-reveal'),
    c0: document.querySelector('.card.x').getAttribute('data-pv-reveal'),
    c1: document.querySelector('a.card').getAttribute('data-pv-reveal'),
    foot: document.querySelector('footer').getAttribute('data-pv-spy'),
  }));
  assert.deepEqual(got, { h1: 'up', c0: 'fade0', c1: null, foot: '1' });
  // The look it had comes back with it: the classes the page had added as it was scrolled (eNavvi's section).
  assert.deepEqual(await page.evaluate(() => [document.querySelector('section').className, document.querySelector('h1').className, document.querySelector('.card.x').className]), ['hero a', 't', 'card x']);
  // A silent film the site played, drawn again without what starts it (a Framer site after the tour of widths).
  await page.evaluate(() => { const v = document.createElement('video'); v.setAttribute('data-pv-played', ''); document.body.appendChild(v); });
  await page.evaluate(noteMarks);
  await page.evaluate(() => { const v = document.querySelector('video'), w = document.createElement('video'); v.replaceWith(w); });
  await page.evaluate(restoreMarks);
  assert.equal(await page.evaluate(() => { const v = document.querySelector('video'); return ['data-pv-played', 'autoplay', 'muted', 'playsinline'].every((a) => v.hasAttribute(a)); }), true, 'the film plays by itself again');
  // A class the old element had when noted, lost before the site threw it away, and set on the new one (an Instagram
  // row's app takes "scrollable" off the old row as it empties it and sets it on the new one): it stays.
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="app"><div class="row seen scrollable"><ul class="track" data-pv-scr="1"><li>a</li></ul></div></div>'); });
  await page.evaluate(noteMarks);
  await page.evaluate(() => { const old = document.querySelector('#app .row'); old.classList.remove('scrollable'); old.remove(); document.getElementById('app').innerHTML = '<div class="row scrollable fresh"><ul class="track"><li>a</li></ul></div>'; });
  await page.evaluate(restoreMarks);
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#app .row').className, document.querySelector('#app .track').getAttribute('data-pv-scr')]), ['row seen scrollable', '1'], 'the old look, plus the class the site moved over; a class new to the part is not taken');
  console.log('capture keep marks: ok');
} finally { await browser.close(); }
process.exit(0);
