// A carousel that fills its row with copies of its cards throws the copies away at each change of the window's width
// and makes them anew from the cards (Splide's loop does). Our marks ride along on a copy, so each new copy came with
// the number of the card it was made from, not of the copy it replaces; nothing was put back, the new copies were
// hidden as duplicates, and a gliding row of sixteen was left with six: it stood still and showed a gap
// (monmariagedigital.fr, Webflow clean test, 2026-12-26). A new element standing in a thrown-away one's own place
// takes that one's number over, and shows again if it was hidden as new. Extra copies the row made on the way, where
// nothing was thrown away, stay hidden as before. Usage: node test-gallery-copies-remade.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { noteMarks, restoreMarks, stampGalleryParts, dropMarkCopies } from './capture.mjs';

// Two copies, three cards, two copies; numbered 0 to 6 by the recorder.
const SITE = `<!doctype html><html><body><div class="row" data-pv-gal='{"id":0}'><div class="list">
${[0, 1, 2, 3, 4, 5, 6].map((i) => `<div class="card${i < 2 || i > 4 ? ' card--clone' : ''}" id="c${i}" data-pv-gi="${i}" data-pv-at="${i * 10}"><b>${i}</b></div>`).join('')}
</div></div><p id="p" data-pv-reveal="x">words</p></body></html>`;
// What the site does at a change of width: the copies go, and new ones are made from the cards.
const REMAKE = (hideNew) => {
  const l = document.querySelector('.list'), cards = [...l.children].filter((e) => !e.classList.contains('card--clone'));
  for (const e of [...l.children]) if (e.classList.contains('card--clone')) e.remove();
  const mk = (from, id) => { const c = from.cloneNode(true); c.id = id; c.classList.add('card--clone'); if (hideNew) { c.setAttribute('data-pv-ws-born', ''); c.style.setProperty('display', 'none', 'important'); c.removeAttribute('data-pv-gi'); c.removeAttribute('data-pv-at'); } return c; };
  l.prepend(mk(cards[1], 'n0'), mk(cards[2], 'n1')); l.append(mk(cards[0], 'n5'), mk(cards[1], 'n6'));
};
const state = (page) => page.evaluate(() => [...document.querySelectorAll('.list > *')].map((e) => [e.id, e.getAttribute('data-pv-gi'), e.getAttribute('data-pv-at'), getComputedStyle(e).display !== 'none']));
const run = async (page, { over = true, hideNew = false } = {}) => {
  await page.setContent(SITE);
  await page.evaluate(stampGalleryParts); await page.evaluate(noteMarks);
  await page.evaluate(REMAKE, hideNew);
  const r = await page.evaluate(restoreMarks, [true, over]);
  await page.evaluate(dropMarkCopies);
  return { r, s: await state(page) };
};
const b = await launch();
try {
  const page = await b.newPage();
  const want = [['n0', '0', '0', true], ['n1', '1', '10', true], ['c2', '2', '20', true], ['c3', '3', '30', true], ['c4', '4', '40', true], ['n5', '5', '50', true], ['n6', '6', '60', true]];
  let o = await run(page);
  assert.deepEqual(o.s, want, 'each new copy takes the number and place of the one it replaces');
  assert.equal(o.r.back, 4);
  o = await run(page, { hideNew: true });
  assert.deepEqual(o.s, want, 'and shows again where the tour had hidden it as new');
  o = await run(page, { over: false });
  assert.deepEqual(o.s.map((x) => x[3]), [false, false, true, true, true, false, false], 'rule off: the new copies are hidden as duplicates, as before');
  // Extra copies made on the way, nothing thrown away: they keep no number and stay hidden.
  await page.setContent(SITE); await page.evaluate(stampGalleryParts); await page.evaluate(noteMarks);
  await page.evaluate(() => { const l = document.querySelector('.list'), c = document.getElementById('c3').cloneNode(true); c.id = 'x'; c.classList.add('card--clone'); l.append(c); });
  await page.evaluate(restoreMarks, [true, true]); await page.evaluate(dropMarkCopies);
  const s = await state(page);
  assert.deepEqual(s.slice(0, 7), [0, 1, 2, 3, 4, 5, 6].map((i) => ['c' + i, String(i), String(i * 10), true]), 'the row as recorded is untouched');
  assert.deepEqual(s[7], ['x', null, null, false], 'an extra copy is saved hidden and without a number');
  console.log('gallery copies remade: ok');
} finally { await b.close(); }
process.exit(0);
