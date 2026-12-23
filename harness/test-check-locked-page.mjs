// A copy saved with a pop-up's lock on it (overflow hidden reaching the window while the page runs on below) cannot
// be scrolled by a visitor, though every probe that scrolls by script still moves it: the check calls that a copy
// that did not load (Girlfriend Collective, Shopify round 4, 2026-12-22). Usage: node test-check-locked-page.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { lockedPage } from './check.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const is = async (html) => { await p.setContent(html); return p.evaluate(lockedPage); };
  const tall = '<main style="display:block;height:4000px">page</main>';
  assert.equal(await is(`<!doctype html><body style="margin:0">${tall}</body>`), false, 'a page that scrolls');
  assert.equal(await is(`<!doctype html><body style="margin:0;overflow:hidden">${tall}</body>`), true, 'locked on body');
  assert.equal(await is(`<!doctype html><html style="overflow:hidden"><body style="margin:0">${tall}</body></html>`), true, 'locked on html');
  assert.equal(await is(`<!doctype html><html style="overflow-y:auto"><body style="margin:0;overflow:hidden">${tall}</body></html>`), false, 'html scrolls, body only clips itself');
  assert.equal(await is(`<!doctype html><html style="overflow:hidden"><body style="margin:0"><main style="display:block;height:100vh;overflow:auto"><div style="height:4000px">app</div></main></body></html>`), false, 'a one-window page that scrolls a box of its own');
  // The lock still lets a script scroll, which is why the other probes never saw it.
  await p.setContent(`<!doctype html><body style="margin:0;overflow:hidden">${tall}</body>`);
  await p.evaluate(() => scrollTo(0, 500)); assert.equal(await p.evaluate(() => scrollY), 500);
  await p.evaluate(() => scrollTo(0, 0)); await p.mouse.move(500, 300); await p.mouse.wheel(0, 400); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => scrollY), 0, 'a wheel does not');
  console.log('check locked page: ok');
} finally { await b.close(); }
