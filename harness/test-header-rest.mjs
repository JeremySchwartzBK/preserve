// A header saved in its scrolled look although the page is back at the top (gap row 132: Takamo's phone copy kept
// "shrink scrollNav", a half-size logo). Classes the scroll put on the header and the top takes off again are noted by
// headerScroll, and putRest takes any the site's code left on, including ones our own header script switches.
// The site header is found by its id first: a list block's <header> can come ahead of it (Takamo, Dec 8).
// Usage: node test-header-rest.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { headerScroll, noteRest, putRest } from './capture.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 664 } });
  await p.setContent(`<!doctype html><body class="tweak-fixed-header" style="margin:0;height:4000px"><header class="header"><img class="logo"></header>
<script>addEventListener('scroll',function(){var h=document.querySelector('header');h.classList.toggle('shrink',scrollY>20);h.classList.toggle('scrollNav',scrollY>300)})</script></body>`);
  await p.evaluate(noteRest);
  const r = await headerScroll(p);
  assert.deepEqual(r.marks, ['scrollNav@301'], 'shrink is our header script\'s to switch, scrollNav ours to record');
  // The site's code leaves them on (a scroll back to the top it never heard about).
  await p.evaluate(() => { scrollTo(0, 0); document.querySelector('header').classList.add('shrink', 'scrollNav', 'site-ready'); });
  assert.ok(await p.evaluate(putRest) >= 2);
  assert.equal(await p.evaluate(() => document.querySelector('header').className), 'header site-ready', 'scroll classes off, anything else kept');
  // Shrink already on when the scroll pass ran (so never seen to change), but not on arrival: taken off too.
  await p.setContent(`<!doctype html><body class="tweak-fixed-header" style="margin:0;height:4000px"><header class="header"></header></body>`);
  await p.evaluate(noteRest);
  await p.evaluate(() => document.querySelector('header').classList.add('shrink'));
  await headerScroll(p);
  await p.evaluate(putRest);
  assert.equal(await p.evaluate(() => document.querySelector('header').className), 'header', 'shrink off');
  // Shrink already on when the page arrived (Takamo's phone page in our browser): still off at the top.
  await p.setContent(`<!doctype html><body class="tweak-fixed-header" style="margin:0;height:4000px"><header id="header" class="header shrink"></header></body>`);
  await p.evaluate(noteRest);
  await headerScroll(p);
  await p.evaluate(putRest);
  assert.equal(await p.evaluate(() => document.getElementById('header').className), 'header', 'shrink off though it came on arrival');
  // A list block's <header> ahead of the site's (Takamo's phone page): the site header is found by its id.
  await p.setContent(`<!doctype html><body class="tweak-fixed-header" style="margin:0;height:4000px"><header class="summary-block-header">List</header><header id="header" class="header"></header></body>`);
  await p.evaluate(noteRest);
  await p.evaluate(() => document.getElementById('header').classList.add('shrink'));
  await headerScroll(p);
  await p.evaluate(putRest);
  assert.equal(await p.evaluate(() => document.getElementById('header').className), 'header', 'the site header\'s shrink off, not the list header\'s');
  console.log('header rest: ok');
} finally { await b.close(); }
