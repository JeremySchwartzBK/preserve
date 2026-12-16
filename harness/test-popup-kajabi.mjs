// Kajabi's pop-up sign-up form is left out of the copy and hidden on the live page the check compares with. Its embed
// code writes the form into the page's content; a window-sized dimmed layer inside it is shown later, by a timer.
// One was kept open over a whole copy on both layouts, and nothing under it could be pressed (spot check 2,
// 2026-12-16, gap row 234). The inline form of the same service stays. Made-up page.
// Usage: node test-popup-kajabi.mjs
import assert from 'node:assert/strict';
import { launch, hideOverlays, OVERLAY_SELECTORS } from './lib.mjs';

const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(`<!doctype html><body style="margin:0"><div id="siteWrapper"><main><section style="height:900px"><a href="/a" id="link">A link</a>
<div id="kajabi-form" class="kajabi-form--popup"><div class="kajabi-modal" style="display:block;position:fixed;z-index:1000000;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,.4)"><div style="margin:100px auto;max-width:500px;height:400px;background:#242424"><input><button>Join</button></div></div></div>
<div id="inline" class="kajabi-form--inline" style="height:200px"><input><button>Join</button></div></section></main></div>`);
  const top = () => page.evaluate(() => { const e = document.elementFromPoint(40, 10); return e && (e.id || e.className || e.tagName); });
  assert.equal(await top(), 'kajabi-modal', 'the pop-up covers the page to begin with');
  await hideOverlays(page);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.kajabi-modal')).display === 'none' || getComputedStyle(document.querySelector('.kajabi-form--popup')).display === 'none'), true, 'the pop-up is hidden');
  assert.equal(await page.evaluate(() => { const r = document.querySelector('#link').getBoundingClientRect(); return document.elementFromPoint(r.x + 3, r.y + 3).id; }), 'link', 'and the page under it can be pressed');
  assert.equal(await page.evaluate(() => document.querySelector('#inline').getBoundingClientRect().height), 200, 'the inline form stays');
  assert.ok(OVERLAY_SELECTORS.includes('.kajabi-form--popup'));
  console.log('ok');
} finally { await b.close(); }
process.exit(0);
