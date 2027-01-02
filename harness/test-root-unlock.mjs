// A page that scrolled on arrival is saved able to scroll (capture.mjs noteRest / unlockRoot, gap row 137): on
// Takamo's desktop page a store quick view opened during capture and left body.ps-modal-lightbox-open, which sets
// html and body overflow hidden; the quick view itself was dropped as a popup, so the copy could not scroll. Classes
// the site added for other reasons stay, and a page that arrives locked (an intro the visitor dismisses) is left alone.
// Usage: node test-root-unlock.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteRest, unlockRoot, dropLockTop } from './capture.mjs';

const css = `body{margin:0;height:4000px;overflow-x:hidden}html:has(body.ps-modal-lightbox-open),body.ps-modal-lightbox-open{overflow:hidden}body.intro{overflow:hidden}html:has(body.intro){overflow:hidden}`;
const page = (cls) => `<!doctype html><html><head><style>${css}</style></head><body class="${cls}"><p>Hi</p></body></html>`;
const st = (p) => p.evaluate(() => ({ cls: document.body.className, h: getComputedStyle(document.documentElement).overflowY, b: getComputedStyle(document.body).overflowY }));
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page('site'));
  await p.evaluate(noteRest);
  await p.evaluate(() => { document.body.classList.add('loaded'); document.body.classList.add('ps-modal-lightbox-open'); });
  assert.equal((await st(p)).h, 'hidden', 'the quick view locks the page');
  assert.equal(await p.evaluate(unlockRoot), 1, 'one thing taken off');
  const a = await st(p);
  assert.equal(a.cls, 'site loaded', 'the lock class is gone, the site’s other class stays');
  assert.equal(a.h, 'visible', 'the page scrolls again');
  await p.evaluate(() => scrollTo(0, 500)); assert.equal(await p.evaluate(() => scrollY), 500);

  // A site whose own code puts the lock back (Rosie Ray's review app): the same step frees the page again, and in the
  // instant of saving nothing comes after it.
  await p.evaluate(() => { new MutationObserver(() => { if (!document.body.matches('.ps-modal-lightbox-open')) document.body.classList.add('ps-modal-lightbox-open'); }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); document.body.classList.add('ps-modal-lightbox-open'); });
  assert.equal(await p.evaluate(unlockRoot), 1); assert.match((await st(p)).cls, /ps-modal-lightbox-open/, 'the site locks it again');
  const saved = await p.evaluate(`(() => { (${unlockRoot})(); (${dropLockTop})(); return document.body.outerHTML.split('>')[0]; })()`);
  assert.doesNotMatch(saved, /lightbox-open/, 'the saved page is free'); assert.match(saved, /site loaded/);

  // Style written straight on the body (a lightbox script) is undone the same way.
  await p.setContent(page('site'));
  await p.evaluate(noteRest);
  await p.evaluate(() => { document.body.style.cssText = 'overflow:hidden;position:fixed;top:-200px;width:100%'; document.documentElement.style.overflow = 'hidden'; });
  assert.ok(await p.evaluate(unlockRoot) >= 1);
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).position), 'static', 'body no longer pinned');
  assert.ok(!/hidden|clip/.test(await p.evaluate(() => getComputedStyle(document.documentElement).overflowY)), 'html scrolls');
  await p.evaluate(() => scrollTo(0, 700)); assert.equal(await p.evaluate(() => scrollY), 700);

  // A stylesheet an add-on puts in as its cart opens (My Cure Store) goes; one that locks nothing stays, and with the
  // rule off all is as before.
  for (const off of [false, true]) {
    await p.setContent(page('site'));
    await p.evaluate((off) => { window.__pvNoStyleUnlock = off; }, off);
    await p.evaluate(noteRest);
    await p.evaluate(() => { for (const [id, t] of [['cart-lock', '@media (min-width:1px){html{overflow:hidden!important;touch-action:none!important}} body#cart{overflow:hidden}'], ['cart-look', '.cart{color:red} .html-box{overflow:hidden}']]) { const s = document.createElement('style'); s.id = id; s.textContent = t; document.body.appendChild(s); } });
    const nodes = await p.evaluate(() => document.body.childNodes.length);
    assert.equal(await p.evaluate(unlockRoot), off ? 0 : 1);
    assert.equal((await st(p)).h, off ? 'hidden' : 'visible', off ? 'rule off: still locked' : 'the page scrolls again');
    assert.deepEqual(await p.evaluate(() => [!!document.getElementById('cart-lock'), !!document.getElementById('cart-look'), document.body.childNodes.length]), [off, true, nodes - (off ? 0 : 1)]);
  }

  // The "top" a lock leaves on a body the theme places itself (Little Big Bikes: the copy opened far down the page).
  // Measured from the top of the page, not of the window: the browser may have the page scrolled meanwhile.
  const top = (p) => p.evaluate(() => [document.body.getAttribute('style'), Math.round(document.querySelector('p').getBoundingClientRect().top + scrollY) < 0]);
  const placed = page('site').replace('body{margin:0;', 'body{position:relative;margin:0;').replace('</style>', '.pin{position:fixed}</style>');
  await p.setContent(placed); await p.evaluate(noteRest);
  await p.evaluate(() => { document.body.style.top = '-2414px'; document.body.classList.add('pin'); });
  assert.equal(await p.evaluate(dropLockTop), 0, 'while the lock is on, it stays');
  await p.evaluate(() => { document.body.classList.remove('pin'); scrollTo(0, 300); }); assert.equal((await top(p))[1], true, 'the page is drawn far up');
  assert.equal(await p.evaluate(dropLockTop), 1); assert.deepEqual(await top(p), [null, false], 'and back in its place');
  await p.setContent(placed.replace('<body ', '<body style="top:-20px" ')); await p.evaluate(noteRest);
  assert.equal(await p.evaluate(dropLockTop), 0, 'a page that arrived with one keeps it');

  // Arrived locked: left as it was.
  await p.setContent(page('intro'));
  await p.evaluate(noteRest);
  await p.evaluate(() => document.body.classList.add('x'));
  assert.equal(await p.evaluate(unlockRoot), 0, 'nothing undone on a page that arrived locked');
  assert.equal((await st(p)).cls, 'intro x');
  console.log('page saved able to scroll: ok');
} finally { await b.close(); }
