// A page that scrolled on arrival is saved able to scroll (capture.mjs noteRest / unlockRoot, gap row 137): on
// Takamo's desktop page a store quick view opened during capture and left body.ps-modal-lightbox-open, which sets
// html and body overflow hidden; the quick view itself was dropped as a popup, so the copy could not scroll. Classes
// the site added for other reasons stay, and a page that arrives locked (an intro the visitor dismisses) is left alone.
// Usage: node test-root-unlock.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteRest, unlockRoot } from './capture.mjs';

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

  // Style written straight on the body (a lightbox script) is undone the same way.
  await p.setContent(page('site'));
  await p.evaluate(noteRest);
  await p.evaluate(() => { document.body.style.cssText = 'overflow:hidden;position:fixed;top:-200px;width:100%'; document.documentElement.style.overflow = 'hidden'; });
  assert.ok(await p.evaluate(unlockRoot) >= 1);
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).position), 'static', 'body no longer pinned');
  assert.ok(!/hidden|clip/.test(await p.evaluate(() => getComputedStyle(document.documentElement).overflowY)), 'html scrolls');
  await p.evaluate(() => scrollTo(0, 700)); assert.equal(await p.evaluate(() => scrollY), 700);

  // Arrived locked: left as it was.
  await p.setContent(page('intro'));
  await p.evaluate(noteRest);
  await p.evaluate(() => document.body.classList.add('x'));
  assert.equal(await p.evaluate(unlockRoot), 0, 'nothing undone on a page that arrived locked');
  assert.equal((await st(p)).cls, 'intro x');
  console.log('page saved able to scroll: ok');
} finally { await b.close(); }
